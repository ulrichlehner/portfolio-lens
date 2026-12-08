package io.portfoliolens.job;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.channels.FileLock;
import java.nio.channels.OverlappingFileLockException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFileAttributeView;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.function.Function;
import java.util.logging.Level;
import java.util.logging.Logger;

import io.portfoliolens.Version;
import io.portfoliolens.core.BenchmarkComparison;
import io.portfoliolens.core.BenchmarkState;
import io.portfoliolens.core.CompanyEnrichmentCache;
import io.portfoliolens.core.CompanyEnrichmentService;
import io.portfoliolens.core.CompositionInstrument;
import io.portfoliolens.core.CompositionPersistencePolicy;
import io.portfoliolens.core.CompositionPersistencePolicy.StorageMode;
import io.portfoliolens.core.CompositionRefreshCoordinator;
import io.portfoliolens.core.CompositionRefreshCoordinator.Disposition;
import io.portfoliolens.core.CompositionRefreshCoordinator.Refresh;
import io.portfoliolens.core.CompositionRequestBudget;
import io.portfoliolens.core.CompositionStore;
import io.portfoliolens.core.CompositionValidator;
import io.portfoliolens.core.FundOverlap;
import io.portfoliolens.core.InstrumentEvidence;
import io.portfoliolens.core.InstrumentEvidence.AssetType;
import io.portfoliolens.core.InstrumentKind;
import io.portfoliolens.core.PerformanceAnalysis;
import io.portfoliolens.core.ReviewSignals;
import io.portfoliolens.core.PerformanceAnalysis.PeriodResult;
import io.portfoliolens.core.PerformancePeriods;
import io.portfoliolens.core.ProviderAccount;
import io.portfoliolens.http.HttpGet;
import io.portfoliolens.page.LookThroughBanner;
import io.portfoliolens.page.LookThroughDataStatus;
import io.portfoliolens.data.PageData;
import io.portfoliolens.page.PageInput;
import io.portfoliolens.page.PageInput.ProviderState;
import io.portfoliolens.page.PageWriter;
import io.portfoliolens.page.PerformanceInput;
import io.portfoliolens.page.PerformanceInput.State;
import io.portfoliolens.provider.CompositionCredentials;
import io.portfoliolens.provider.EulerpoolBenchmarkSource;
import io.portfoliolens.provider.EulerpoolFundCompositionProvider;
import io.portfoliolens.provider.GleifCompanyRegister;
import io.portfoliolens.source.PpClient;
import io.portfoliolens.source.PpException;
import io.portfoliolens.source.PpModel.Holdings;
import io.portfoliolens.source.PpModel.Instrument;
import io.portfoliolens.source.PpModel.PpFile;
import io.portfoliolens.source.PpModel.Trades;
import io.portfoliolens.source.RestValuationAdapter;

/**
 * One run of the job (design D8): lock, read PP, decide whether anything changed, resolve
 * compositions and company data within budget and time, calculate, and write the page and the
 * status file. Nothing lives between runs except the files in the cache and output directories.
 */
public final class LensRun
{
    private static final Logger LOG = Logger.getLogger(LensRun.class.getName());

    /** The local provider account; an opaque name, never a login. */
    public static final ProviderAccount ACCOUNT = new ProviderAccount(EulerpoolFundCompositionProvider.ID, "local");

    /** Upper bound of the time between two full runs while inputs stay unchanged. */
    static final Duration MAX_SKIP = Duration.ofHours(24);

    public enum Result
    {
        WRITTEN, SKIPPED, LOCKED
    }

    /** Outside dependencies, replaceable in tests. */
    public record Environment(HttpGet http, Clock clock, GleifCompanyRegister.Pause registerPause)
    {
    }

    /** A failure that ends the run, with the exit status it maps to. */
    public static final class Failure extends Exception
    {
        private static final long serialVersionUID = 1L;
        private final int exitStatus;

        public Failure(int exitStatus, String message)
        {
            super(message);
            this.exitStatus = exitStatus;
        }

        public int exitStatus()
        {
            return exitStatus;
        }
    }

    private final LensConfig.Settings settings;
    private final Environment environment;

    public LensRun(LensConfig.Settings settings, Environment environment)
    {
        this.settings = Objects.requireNonNull(settings);
        this.environment = Objects.requireNonNull(environment);
    }

    public Result run() throws Failure
    {
        var cacheDir = settings.cacheDir();
        createPrivateDirectory(cacheDir, LensConfig.CACHE_DIR);
        try (var channel = FileChannel.open(cacheDir.resolve("lens.lock"), StandardOpenOption.CREATE,
                        StandardOpenOption.WRITE))
        {
            FileLock lock;
            try
            {
                lock = channel.tryLock();
            }
            catch (OverlappingFileLockException e)
            {
                lock = null;
            }
            if (lock == null)
            {
                LOG.info("another run is active on this cache directory; nothing to do");
                return Result.LOCKED;
            }
            try (var held = lock)
            {
                return runLocked();
            }
        }
        catch (IOException e)
        {
            throw new Failure(ExitStatus.CANT_CREATE,
                            "cannot use the cache directory (" + LensConfig.CACHE_DIR + "): " + e.getClass().getSimpleName());
        }
    }

    private Result runLocked() throws Failure
    {
        var clock = environment.clock();
        var started = clock.instant();
        var status = StatusFile.read(settings.outputDir().orElseThrow());
        if (settings.unconfirmedKey())
            LOG.warning(unconfirmedWarning());

        RunState state;
        try
        {
            state = RunState.read(settings.cacheDir(), ACCOUNT).orElseGet(RunState::empty);
        }
        catch (IOException e)
        {
            LOG.warning("the run state file was unreadable and is replaced by an empty state");
            state = RunState.empty();
        }

        // read Portfolio Performance
        PpModel model;
        try
        {
            model = readPortfolio();
        }
        catch (PpException e)
        {
            status.failed(started, e.getMessage(), providerState());
            writeStatus(status);
            throw new Failure(ExitStatus.of(e), e.getMessage());
        }
        var scope = new RestValuationAdapter().value(model.holdings(), model.instruments());

        var executor = Executors.newFixedThreadPool(2, daemon("lens-provider"));
        var enrichmentExecutor = Executors.newFixedThreadPool(2, daemon("lens-enrichment"));
        try
        {
            // the time limit runs on the wall clock; the clock of the environment dates the data
            var deadline = Instant.now().plus(settings.runTimeout());
            var providerHttp = new CountingHttpGet(environment.http());
            var provider = new EulerpoolFundCompositionProvider(this::key,
                            EulerpoolFundCompositionProvider.transport(providerHttp), clock,
                            account -> settings.localStorageConfirmed());
            var finalState = state;
            var credentials = new CompositionCredentials(account -> key(account),
                            account -> finalState.keyRevision(settings.eulerpoolKey()));
            var store = LookThroughSession.storeIn(createPrivateDirectory(settings.cacheDir().resolve("compositions"),
                            LensConfig.CACHE_DIR), clock);
            var session = new LookThroughSession(provider, provider, credentials, clock, executor, store,
                            settings.requestBudget());
            session.budget().restore(state.budget());

            // the benchmark first: a new price day changes the fingerprint and so recalculates the page
            var benchmarkCache = new BenchmarkCache(createPrivateDirectory(settings.cacheDir().resolve("benchmark"),
                            LensConfig.CACHE_DIR));
            var benchmark = refreshBenchmark(settings.benchmark(), model.holdings().reportingCurrency(), benchmarkCache,
                            session.budget(), providerHttp, executor, deadline);
            // gold the same way, in a cache file of its own (change lead-chart-and-gold, D2); it is shown only next to
            // the benchmark, so without one no gold prices are requested
            var goldIsin = settings.benchmark().isPresent() ? settings.gold() : Optional.<String>empty();
            var goldCache = new BenchmarkCache(createPrivateDirectory(settings.cacheDir().resolve("gold"),
                            LensConfig.CACHE_DIR), "gold.json");
            var gold = refreshBenchmark(goldIsin, model.holdings().reportingCurrency(), goldCache,
                            session.budget(), providerHttp, executor, deadline);
            var fingerprint = fingerprint(model, settings.benchmark()
                            .flatMap(isin -> benchmarkCache.latestDay(isin, model.holdings().reportingCurrency())),
                            goldIsin.flatMap(isin -> goldCache.latestDay(isin, model.holdings().reportingCurrency())));

            // skip when nothing changed and no provider work is due
            if (state.fingerprint().equals(Optional.of(fingerprint)) && state.nextDueAt().filter(started::isBefore).isPresent()
                            && Files.exists(settings.outputDir().orElseThrow().resolve(PageWriter.PAGE)))
            {
                LOG.info("inputs unchanged and no provider work due; page left as it is");
                status.checked(started, providerState());
                status.benchmark(benchmark.state(), benchmark.firstPriceDate(), benchmark.lastPriceDate());
                status.gold(gold.state(), gold.firstPriceDate(), gold.lastPriceDate());
                writeStatus(status);
                // a benchmark request of this run counts against the budget of the next one
                state.setBudget(session.budget().snapshot());
                try
                {
                    state.write(settings.cacheDir(), ACCOUNT);
                }
                catch (IOException e)
                {
                    LOG.warning("the run state could not be saved; the next run starts with an empty state");
                }
                return Result.SKIPPED;
            }

            var companies = new CompanyEnrichmentCache(createPrivateDirectory(settings.cacheDir().resolve("companies"),
                            LensConfig.CACHE_DIR), clock);
            var policy = provider.getPersistencePolicy(ACCOUNT);
            var preference = Optional.<Boolean>empty();
            // a withdrawn confirmation deletes the provider data before any other work
            session.configure(policy, preference);
            companies.configure(policy, preference);
            companies.preload();

            // Under older validation rules, an attempt that ended without a usable composition may
            // have been rejected by a rule that no longer applies: it is not restored, so that fund
            // is requested and evaluated again now instead of after its 24-hour cadence.
            var olderRules = state.validationRules() < CompositionValidator.RULES_VERSION;
            // A composition that an earlier run received but did not store, because its time limit
            // or its end cut the write, is requested again instead of after the 24-hour cadence.
            state.attempts().stream()
                            .filter(attempt -> !olderRules || attempt.noComposition()
                                            || attempt.retryAt().equals(Instant.MIN))
                            .filter(attempt -> !compositionMissing(store, attempt))
                            .forEach(attempt -> session.coordinator().restore(ACCOUNT, attempt));

            var funds = funds(scope);
            var benchmarkFund = benchmarkFund(benchmark.prices().isPresent());
            var refreshes = new LinkedHashMap<CompositionInstrument, Refresh>();
            int pending = 0;
            CompanyEnrichmentService enrichment = null;
            if (settings.providerEnabled())
            {
                // enabled before the refreshes: classification and enrichment then share one
                // profile cache, so each company profile is requested once
                enrichment = session.enableEnrichment(ACCOUNT, provider::profile, provider::revenueRegions,
                                new GleifCompanyRegister(GleifCompanyRegister.transport(providerHttp),
                                                environment.registerPause(), clock),
                                settings::registerLookup, companies, enrichmentExecutor,
                                (task, delay) -> {
                                    // retries are left to the next run
                                });
                // a company whose answer failed waits for its backoff, also across runs
                enrichment.restoreFailedLookups(state.failedLookups());
                var futures = new LinkedHashMap<CompositionInstrument, CompletableFuture<Refresh>>();
                for (var fund : funds)
                    futures.put(fund, session.refresh(ACCOUNT, fund, false));
                // the benchmark fund's composition for the split into core and bets: the same store, cadence and
                // budget as a held fund's, but without classifying or enriching its companies: the one request of the
                // scoreboard. A held benchmark fund is refreshed above (change add-bet-scoreboard)
                benchmarkFund.filter(fund -> !funds.contains(fund))
                                .ifPresent(fund -> futures.put(fund, session.refreshCompositionOnly(ACCOUNT, fund)));
                await(futures.values(), deadline);
                for (var entry : futures.entrySet())
                {
                    var future = entry.getValue();
                    if (future.isDone() && !future.isCompletedExceptionally())
                        refreshes.put(entry.getKey(), future.join());
                    else
                        pending++;
                }
            }

            // constituents of stored compositions without a stored answer are looked up here,
            // so a failure or a limit in an earlier run is made good without a new composition
            var catchUp = settings.providerEnabled()
                            ? session.catchUp(ACCOUNT, funds, deadline, state.lookupBackoff())
                            : new LookThroughSession.CatchUp(0, 0, 0, Optional.empty());
            if (catchUp.looked() + catchUp.due() + catchUp.held() > 0)
                LOG.info("classification catch-up: " + catchUp.looked() + " looked up, " + catchUp.due()
                                + " left for the next run, " + catchUp.held() + " on hold after failures");

            var retained = funds.stream().map(fund -> session.read(ACCOUNT, fund)).toList();
            var result = new LookThroughAnalysis().calculate(scope.valuation(), retained, session.classifications(),
                            instrument -> session.answered(ACCOUNT, instrument));
            LOG.info(LookThroughAnalysis.diagnostics(result));
            if (settings.providerEnabled())
                session.persistResolutions(ACCOUNT, result.contributions().stream()
                                .flatMap(contribution -> contribution.resolution().stream()).toList());

            var attributes = CompanyEnrichmentService.Snapshot.empty();
            if (enrichment != null)
            {
                session.enrich(result.companies());
                waitIdle(enrichment, deadline);
                attributes = enrichment.snapshot();
                enrichment.close();
                waitIdle(enrichment, Instant.now().plusSeconds(5));
                companies.flush();
                var keep = clock.instant().minus(java.time.Duration.ofDays(8));
                state.setFailedLookups(enrichment.failedLookups().stream()
                                .filter(lookup -> lookup.retryAt().isAfter(keep)).toList());
            }
            // listings the register links to one legal entity count as one company from here on; the snapshot
            // carries no identifier with register lookups off (change merge-share-classes, design D3, D5)
            var companiesResult = result.merged(attributes.entities());

            var effective = policy.effectiveModeDetail(preference);
            var global = new LookThroughDataStatus.GlobalFacts(
                            effective.mode() == StorageMode.PERSISTENT ? CompositionStore.State.PERSISTENT
                                            : CompositionStore.State.SESSION_ONLY,
                            effective);
            var facts = funds.stream().map(fund -> {
                var refresh = refreshes.get(fund);
                return refresh != null ? LookThroughDataStatus.fundFacts(refresh, ACCOUNT, fund, false)
                                : LookThroughDataStatus.fundFacts(session.read(ACCOUNT, fund), ACCOUNT, fund, false);
            }).toList();
            var dataStatus = LookThroughDataStatus.present(clock, global, facts,
                            Optional.of(settings.providerEnabled()));

            var suspended = session.budget().isSuspended(ACCOUNT);
            var banner = LookThroughBanner.select(new LookThroughBanner.Facts(
                            Optional.of(settings.eulerpoolKey().isPresent()), suspended,
                            !funds.isEmpty(), scope.valuation().positions().isEmpty()
                                            && scope.valuation().diagnostics().isEmpty(),
                            settings.unconfirmedKey()));

            var nextAttempt = refreshes.values().stream().filter(r -> r.disposition() != Disposition.COMPLETED)
                            .flatMap(r -> r.retryAt().stream()).min(Comparator.naturalOrder());
            var pendingLookups = pending + (int) refreshes.values().stream()
                            .filter(r -> r.disposition() == Disposition.DEFERRED || r.disposition() == Disposition.BUSY)
                            .count() + attributes.pending() + catchUp.due();

            PerformanceRead performanceRead;
            try
            {
                performanceRead = readPerformance(model, kindOf(model, session.classifications()), benchmark, gold);
            }
            catch (PpException e)
            {
                // authentication and compatibility errors keep their exit status (design D8); a file closed meanwhile is 75
                status.failed(started, e.getMessage(), providerState());
                writeStatus(status);
                throw new Failure(ExitStatus.of(e), e.getMessage());
            }
            var performance = performanceRead.input();
            status.performance(performance);
            status.benchmark(benchmark.state(), benchmark.firstPriceDate(), benchmark.lastPriceDate());
            status.gold(gold.state(), gold.firstPriceDate(), gold.lastPriceDate());
            // a pure calculation over what this run already holds; it sends no request
            var overlap = FundOverlap.of(companiesResult);
            var signals = ReviewSignals.evaluate(new ReviewSignals.Input(performance.results(),
                            benchmark.prices().map(prices -> new ReviewSignals.BenchmarkInput(prices,
                                            performance.benchmarks())),
                            performanceRead.trades(), Optional.of(scope.valuation()), Optional.of(companiesResult),
                            Optional.of(overlap)));
            status.signals(signals);
            LOG.info(StatusFile.signalsSummary(signals));
            var overlaps = benchmarkOverlaps(session, scope, benchmarkFund, retained, attributes);
            var strategy = strategy(performanceRead, benchmark, kindOf(model, session.classifications()), model,
                            session.budget(), providerHttp, overlaps);
            var leader = benchmarkLeader(provider, session.budget(), benchmark.prices().isPresent(),
                            benchmarkFund.flatMap(fund -> composition(session.read(ACCOUNT, fund))));
            var input = new PageInput(clock.instant(), clock.getZone(), model.file().label(), companiesResult, attributes,
                            dataStatus, banner, providerState(), overlap, scope.accountCash(),
                            scope.unsupportedHoldingTypes(), pendingLookups, nextAttempt, Version.get(),
                            settings.providerEnabled() ? Optional.of(session.budget().usage()) : Optional.empty(), performance,
                            signals, strategy, settings.limits(), leader,
                            benchmarkLookThrough(session, scope, benchmarkFund, attributes));
            try
            {
                // the new page as index.html and today's page beside it; without the web build today's page alone
                var dir = settings.outputDir().orElseThrow();
                var besideNewPage = PageData.write(dir, input);
                if (!besideNewPage)
                {
                    LOG.info("this build has no new page, so " + PageWriter.PAGE + " is the classic page");
                    Files.deleteIfExists(dir.resolve(PageWriter.CLASSIC));
                }
                PageWriter.write(dir, input, besideNewPage);
            }
            catch (IOException e)
            {
                status.failed(started, "cannot write the page to " + LensConfig.OUTPUT_DIR, providerState());
                writeStatus(status);
                throw new Failure(ExitStatus.CANT_CREATE, "cannot write the page to the output directory ("
                                + LensConfig.OUTPUT_DIR + "): " + e.getClass().getSimpleName());
            }

            // Lookups cut by the time limit still run: stop them before the state is taken, so that
            // no late answer changes a cache after the state that describes it is written.
            stop(executor, enrichmentExecutor);

            // what the next run needs
            state.setBudget(session.budget().snapshot());
            state.setAttempts(session.coordinator().attempts(ACCOUNT));
            state.setValidationRules(CompositionValidator.RULES_VERSION);
            state.setFingerprint(Optional.of(fingerprint));
            var due = nextDue(started, refreshes, pendingLookups);
            if (catchUp.nextAttempt().filter(due::isAfter).isPresent())
                due = catchUp.nextAttempt().get();
            state.setNextDueAt(Optional.of(due));
            try
            {
                state.write(settings.cacheDir(), ACCOUNT);
            }
            catch (IOException e)
            {
                LOG.warning("the run state could not be saved; the next run starts with an empty state");
            }
            status.written(started, clock.instant(), providerState(), pendingLookups, nextAttempt);
            if (settings.providerEnabled())
                status.budget(session.budget().usage());
            writeStatus(status);
            LOG.info(providerHttp.summary());
            var usage = session.budget().usage();
            LOG.info("wrote " + PageWriter.PAGE + ": " + funds.size() + " instruments looked at, "
                            + providerHttp.count() + " provider and register requests, " + pendingLookups
                            + " lookups pending, budget " + usage.used() + " of " + usage.capacity() + " units used");
            if (settings.providerEnabled() && usage.exhausted())
                LOG.warning("the provider request budget (" + LensConfig.REQUEST_BUDGET
                                + ") is used up; remaining lookups wait until units free up"
                                + usage.oldestExpiresAt().map(at -> " at " + at).orElse(""));
            if (settings.unconfirmedKey())
                LOG.warning(unconfirmedWarning());
            return Result.WRITTEN;
        }
        finally
        {
            stop(executor, enrichmentExecutor);
        }
    }

    /** Whether an attempt answered with a composition that the store keeps on disk but does not hold. */
    private static boolean compositionMissing(CompositionStore store, CompositionRefreshCoordinator.Attempt attempt)
    {
        if (!attempt.composition())
            return false;
        var stored = store.read(ACCOUNT, new CompositionInstrument("", attempt.identifiers()));
        return stored.state() == CompositionStore.State.PERSISTENT && stored.usableComposition().isEmpty();
    }

    /** How long a run waits for its lookups to stop after it interrupts them. */
    static final java.time.Duration STOP_WAIT = java.time.Duration.ofSeconds(10);

    /**
     * Interrupts the lookups of the run and waits until they have ended, so that none of them
     * writes to the cache after the run has saved its state or ended.
     */
    private static void stop(ExecutorService... executors)
    {
        for (var executor : executors)
            executor.shutdownNow();
        var until = System.nanoTime() + STOP_WAIT.toNanos();
        try
        {
            for (var executor : executors)
                if (!executor.awaitTermination(Math.max(0, until - System.nanoTime()), TimeUnit.NANOSECONDS))
                {
                    LOG.warning("lookups did not stop within " + STOP_WAIT.toSeconds()
                                    + " seconds; the next run checks the cache again");
                    return;
                }
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
        }
    }

    /**
     * Brings the benchmark prices up to date within the run time limit and the shared request budget. The
     * refresher decides by its own day rule whether it requests anything; it never throws.
     */
    private BenchmarkRefresher.Outcome refreshBenchmark(Optional<String> isin, String reportingCurrency, BenchmarkCache cache,
                    CompositionRequestBudget budget, CountingHttpGet http, ExecutorService executor, Instant deadline)
    {
        var source = new EulerpoolBenchmarkSource(ACCOUNT, this::key,
                        EulerpoolFundCompositionProvider.transport(http), environment.clock(),
                        settings::localStorageConfirmed, budget);
        var refresher = new BenchmarkRefresher(source, cache, environment.clock());
        var work = executor.submit(() -> refresher.refresh(isin, reportingCurrency,
                        settings.eulerpoolKey().isPresent(), settings.localStorageConfirmed()));
        try
        {
            return work.get(Math.max(0, Duration.between(Instant.now(), deadline).toMillis()), TimeUnit.MILLISECONDS);
        }
        catch (TimeoutException e)
        {
            LOG.info("run time limit reached; the benchmark prices are not refreshed");
        }
        catch (ExecutionException e)
        {
            LOG.log(Level.FINE, "the benchmark refresh failed", e.getCause().getClass().getSimpleName());
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
        }
        work.cancel(true);
        // fall back to what is cached, as the refresher does after a failed request
        var cached = isin.flatMap(id -> cache.load(id, reportingCurrency));
        return cached.map(data -> new BenchmarkRefresher.Outcome(BenchmarkState.STALE, data.lastPriceDate(),
                        Optional.of(data.toPrices()), data.name().filter(n -> !n.isEmpty())))
                        .orElseGet(() -> new BenchmarkRefresher.Outcome(BenchmarkState.UNAVAILABLE, Optional.empty(),
                                        Optional.empty(), Optional.empty()));
    }

    /** Asset types by ISIN from the provider classification; held instruments without one are other. */
    private static Function<String, InstrumentKind> kindOf(PpModel model, List<InstrumentEvidence> evidence)
    {
        var typeByIsin = new HashMap<String, AssetType>();
        for (var item : evidence)
        {
            var isin = item.identifiers().get(RestValuationAdapter.ISIN);
            if (isin != null && item.classification().isPresent())
                typeByIsin.putIfAbsent(isin, item.classification().get().value());
        }
        var isinByUuid = new HashMap<String, String>();
        for (var instrument : model.instruments())
            instrument.isin().ifPresent(isin -> isinByUuid.put(instrument.uuid(), isin));
        return uuid -> InstrumentKind.of(Optional.ofNullable(isinByUuid.get(uuid)).map(typeByIsin::get));
    }

    /**
     * Reads the trades and, for each available period, the portfolio and instrument performance, and
     * compares with the benchmark when prices exist. A PP error other than authentication or compatibility
     * ends in a failed performance state with a short reason, never in a failed run (design D8).
     */
    private PerformanceRead readPerformance(PpModel model, Function<String, InstrumentKind> kindOf,
                    BenchmarkRefresher.Outcome benchmark, BenchmarkRefresher.Outcome gold) throws PpException
    {
        var currency = model.holdings().reportingCurrency();
        var date = model.holdings().date();
        // the periods close on the day the portfolio and its yardsticks both have prices for (change
        // comparison-date, D1, D2); open lots stay on the valuation date, PP gives their value only for it
        var goldCompared = benchmark.prices().isPresent() && settings.benchmark().isPresent() && settings.gold().isPresent()
                        && gold.prices().isPresent();
        var closing = io.portfoliolens.core.ComparisonDate.of(date,
                        benchmark.prices().isPresent() ? benchmark.lastPriceDate() : Optional.empty(),
                        goldCompared ? gold.lastPriceDate() : Optional.empty());
        if (closing.isBefore(date))
            LOG.info("performance: compared up to " + closing + ", the newest price day of the yardsticks");
        var client = new PpClient(settings.ppUrl(), settings.ppToken().orElseThrow(), environment.http());
        try
        {
            var trades = client.trades(model.file().id(), currency);
            var periods = PerformancePeriods.of(closing, PerformanceAnalysis.firstTradeDate(trades));
            if (periods.isEmpty())
            {
                LOG.info("performance: no trades in the file, no period evaluated");
                return new PerformanceRead(PerformanceInput.without(State.NO_TRADES, Optional.empty(), currency,
                                benchmark.state(), benchmark.lastPriceDate(), settings.benchmark(), benchmark.name()), trades);
            }
            var results = new ArrayList<PeriodResult>();
            for (var period : periods)
            {
                if (!period.available())
                    continue;
                var performance = client.performance(model.file().id(), period.opening(), period.closing(),
                                Optional.of(currency));
                var instruments = client.instrumentPerformance(model.file().id(), period.opening(), period.closing(),
                                currency);
                results.add(PerformanceAnalysis.analyse(period, performance, instruments, trades, kindOf));
            }
            // since the first trade the yardsticks are compared from their first common price day when it is later
            // (change comparison-start, design D1, D2): one more read of that window, with its instruments
            var since = periods.stream().filter(p -> p.kind() == io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE
                            && p.available()).findFirst();
            var start = since.flatMap(p -> io.portfoliolens.core.ComparisonStart.of(p.opening(), p.closing(),
                            benchmark.firstPriceDate(), goldCompared ? gold.firstPriceDate() : Optional.empty()));
            var compared = Optional.<PeriodResult>empty();
            if (start.isPresent())
            {
                var window = new io.portfoliolens.core.PerformancePeriods.Period(
                                io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE, start.get(), closing, true);
                var performance = client.performance(model.file().id(), window.opening(), window.closing(),
                                Optional.of(currency));
                var instruments = client.instrumentPerformance(model.file().id(), window.opening(), window.closing(),
                                currency);
                compared = Optional.of(PerformanceAnalysis.analyse(window, performance, instruments, trades, kindOf));
                LOG.info("performance: compared with the yardsticks since " + start.get()
                                + ", their first common price day");
            }
            var comparedWindow = compared;
            // the portfolio before taxes from short intervals, only with prices to compare with (change
            // benchmark-best-practice, design D2); a recalculation reads them again, because a changed file can
            // change any of them
            var intervals = benchmark.prices().isPresent()
                            ? intervals(client, model.file().id(), currency, periods, closing, start)
                            : Intervals.NONE;
            var monthly = intervals.returns();
            var dividends = intervals.dividends();
            var comparisons = benchmark.prices().map(prices -> results.stream()
                            .map(result -> compare(result, comparedWindow, prices, monthly, dividends)).toList())
                            .orElse(List.of());
            // the gap per stretch of each period for "What drove it?" (change add-new-page-drove-view, D2)
            var stretches = benchmark.prices().isPresent()
                            ? stretches(client, model.file().id(), currency, results, start, trades, kindOf,
                                            benchmark.prices().get(), monthly, dividends)
                            : List.<PerformanceInput.PeriodStretches>of();
            var openLots = benchmark.prices().map(prices -> BenchmarkComparison.openLots(trades, prices, date))
                            .orElse(List.of());
            // gold on the same basis, and the growth of 100 per period for the lead card chart (lead-chart-and-gold)
            var goldInput = benchmark.prices().isPresent() ? settings.benchmark().flatMap(b -> settings.gold()).map(id -> new PerformanceInput.Gold(id,
                            gold.name(), gold.state(), gold.lastPriceDate(), gold.prices().map(prices -> results.stream()
                                            .map(result -> compare(result, comparedWindow, prices, monthly, dividends))
                                            .toList())
                                            .orElse(List.of())))
                            : Optional.<PerformanceInput.Gold>empty();
            var growth = new ArrayList<PerformanceInput.Growth>();
            if (monthly.isPresent() && benchmark.prices().isPresent())
                for (var result : results)
                {
                    var points = monthly.get().growth(result.period().opening(), result.period().closing(),
                                    benchmark.prices().get(), gold.prices());
                    if (!points.isEmpty())
                        growth.add(new PerformanceInput.Growth(result.period().kind(), points));
                }
            var input = new PerformanceInput(State.OK, Optional.empty(), currency, periods, results,
                            benchmark.state(), benchmark.lastPriceDate(), comparisons, openLots,
                            trades.warnings().size(), settings.benchmark(), benchmark.name(),
                            io.portfoliolens.core.TaxRate.of(settings.taxRate(), results.stream()
                                            .filter(r -> r.period().kind() == io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE)
                                            .findFirst()),
                            goldInput, growth, closing.isBefore(date) ? Optional.of(date) : Optional.empty(), start,
                            // the tracking error of the Strategy view, from the same monthly returns (change add-excess-levels)
                            monthly.flatMap(m -> benchmark.prices().flatMap(p -> io.portfoliolens.core.MonthlyReturns.risk(m.months(p))))
                                            .map(io.portfoliolens.core.MonthlyReturns.Risk::trackingError),
                            stretches);
            LOG.info("performance: " + results.size() + " periods evaluated, " + input.instrumentCount()
                            + " instruments, " + trades.warnings().size() + " trade warnings, benchmark "
                            + benchmark.state().name().toLowerCase(java.util.Locale.ROOT).replace('_', '-'));
            return new PerformanceRead(input, trades, monthly,
                            Optional.of(new BetData(comparedWindow, dividends, intervals.instruments())));
        }
        catch (PpException e)
        {
            if (e.kind() == PpException.Kind.UNAUTHORIZED || e.kind() == PpException.Kind.FORBIDDEN
                            || e.kind() == PpException.Kind.INCOMPATIBLE)
                throw e;
            var reason = "Portfolio Performance could not deliver the performance data ("
                            + e.kind().name().toLowerCase(java.util.Locale.ROOT).replace('_', '-') + ")";
            LOG.warning("performance: " + reason);
            return new PerformanceRead(PerformanceInput.without(State.FAILED, Optional.of(reason), currency,
                            benchmark.state(), benchmark.lastPriceDate(), settings.benchmark(), benchmark.name()),
                            new Trades(currency, date, List.of(), List.of()));
        }
    }

    /** Below this share of compared money a stretch counts as partial, as on the lead card. */
    private static final BigDecimal STRETCH_COVERAGE = new BigDecimal("0.995");

    /**
     * The money comparison per stretch of each period (change add-new-page-drove-view, design D2): one performance and
     * one instrument performance request per distinct stretch, both GET; periods share the stretches they have in
     * common. Since the first trade the stretches open on the comparison start when it is later. A stretch PP cannot
     * answer is left out and the other stretches of its period are marked partial; it never fails the run.
     */
    private static List<PerformanceInput.PeriodStretches> stretches(PpClient client, String file, String currency,
                    List<PeriodResult> results, Optional<LocalDate> start, Trades trades,
                    Function<String, InstrumentKind> kindOf, io.portfoliolens.core.BenchmarkPrices prices,
                    Optional<io.portfoliolens.core.MonthlyReturns> monthly,
                    Map<String, List<io.portfoliolens.core.TradeMirror.Dividend>> dividends) throws PpException
    {
        var answered = new java.util.HashMap<List<LocalDate>, Optional<BenchmarkComparison.BeforeTax>>();
        var out = new ArrayList<PerformanceInput.PeriodStretches>();
        int missing = 0;
        for (var result : results)
        {
            var period = result.period();
            var opening = period.kind() == io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE
                            && start.isPresent() ? start.get() : period.opening();
            var found = new ArrayList<PerformanceInput.Stretch>();
            boolean gap = false;
            for (var window : io.portfoliolens.core.Stretches.of(opening, period.closing()))
            {
                var key = List.of(window.opening(), window.closing());
                var money = answered.get(key);
                if (money == null)
                {
                    // a stretch that is a whole period, like the current year, reuses that period's answer
                    var same = results.stream().filter(r -> r.period().opening().equals(window.opening())
                                    && r.period().closing().equals(window.closing())).findFirst();
                    money = same.isPresent() ? BenchmarkComparison.compare(same.get(), prices, monthly, dividends).beforeTax()
                                    : stretch(client, file, currency, period.kind(), window, trades, kindOf, prices,
                                                    monthly, dividends);
                    answered.put(key, money);
                    if (money.isEmpty())
                        missing++;
                }
                if (money.isEmpty())
                {
                    gap = true;
                    continue;
                }
                found.add(new PerformanceInput.Stretch(window.kind(), window.opening(), window.closing(),
                                money.get().difference(), money.get().coverage().compareTo(STRETCH_COVERAGE) < 0));
            }
            if (gap)
                found.replaceAll(s -> new PerformanceInput.Stretch(s.kind(), s.opening(), s.closing(), s.difference(), true));
            out.add(new PerformanceInput.PeriodStretches(period.kind(), found));
        }
        LOG.info("performance: " + answered.size() + " stretches compared"
                        + (missing > 0 ? ", " + missing + " without an answer from Portfolio Performance" : ""));
        return out;
    }

    /** The money comparison of one stretch; empty when PP cannot answer or nothing can be compared. */
    private static Optional<BenchmarkComparison.BeforeTax> stretch(PpClient client, String file, String currency,
                    io.portfoliolens.core.PerformancePeriods.Kind kind, io.portfoliolens.core.Stretches.Window window,
                    Trades trades, Function<String, InstrumentKind> kindOf, io.portfoliolens.core.BenchmarkPrices prices,
                    Optional<io.portfoliolens.core.MonthlyReturns> monthly,
                    Map<String, List<io.portfoliolens.core.TradeMirror.Dividend>> dividends) throws PpException
    {
        try
        {
            var performance = client.performance(file, window.opening(), window.closing(), Optional.of(currency));
            var instruments = client.instrumentPerformance(file, window.opening(), window.closing(), currency);
            var period = new io.portfoliolens.core.PerformancePeriods.Period(kind, window.opening(), window.closing(), true);
            var result = PerformanceAnalysis.analyse(period, performance, instruments, trades, kindOf);
            return BenchmarkComparison.compare(result, prices, monthly, dividends).beforeTax();
        }
        catch (PpException e)
        {
            if (e.kind() == PpException.Kind.UNAUTHORIZED || e.kind() == PpException.Kind.FORBIDDEN
                            || e.kind() == PpException.Kind.INCOMPATIBLE)
                throw e;
            return Optional.empty();
        }
    }

    /**
     * A period against a yardstick; since the first trade with the money comparison and the instruments of the compared
     * window when there is one (change comparison-start, D1).
     */
    private static BenchmarkComparison.PeriodBenchmark compare(PeriodResult result, Optional<PeriodResult> compared,
                    io.portfoliolens.core.BenchmarkPrices prices, Optional<io.portfoliolens.core.MonthlyReturns> monthly,
                    Map<String, List<io.portfoliolens.core.TradeMirror.Dividend>> dividends)
    {
        var whole = BenchmarkComparison.compare(result, prices, monthly, dividends);
        if (result.period().kind() != io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE || compared.isEmpty())
            return whole;
        return BenchmarkComparison.since(whole, BenchmarkComparison.compare(compared.get(), prices, monthly, dividends));
    }

    /** The performance part with the trades it was built from; the trades are empty when none were read. */
    /**
     * @param monthly
     *            the portfolio's returns before taxes from short intervals since the first trade, read only with
     *            benchmark prices (change benchmark-best-practice, design D2)
     * @param bets
     *            what the scoreboard of the bets needs beyond the periods (change add-bet-scoreboard)
     */
    private record PerformanceRead(PerformanceInput input, Trades trades,
                    Optional<io.portfoliolens.core.MonthlyReturns> monthly, Optional<BetData> bets)
    {
        PerformanceRead(PerformanceInput input, Trades trades)
        {
            this(input, trades, Optional.empty(), Optional.empty());
        }
    }

    /**
     * @param compared
     *            the instruments of the window since the comparison start, when there is one
     * @param dividends
     *            the dated dividends per instrument, which the mirror takes out of the benchmark account
     * @param returns
     *            the instruments' returns per interval from the comparison start, for the verdicts
     */
    private record BetData(Optional<PeriodResult> compared,
                    Map<String, List<io.portfoliolens.core.TradeMirror.Dividend>> dividends,
                    Optional<io.portfoliolens.core.InstrumentReturns> returns)
    {
    }

    /**
     * The reads per interval: the portfolio's returns before taxes, each instrument's dividends dated within the
     * interval (change trade-mirror, design D4) and the instruments' returns from the comparison start (change
     * add-bet-scoreboard, design D4).
     */
    private record Intervals(Optional<io.portfoliolens.core.MonthlyReturns> returns,
                    Map<String, List<io.portfoliolens.core.TradeMirror.Dividend>> dividends,
                    Optional<io.portfoliolens.core.InstrumentReturns> instruments)
    {
        static final Intervals NONE = new Intervals(Optional.empty(), Map.of(), Optional.empty());
    }

    /**
     * One performance GET and one income GET per interval between the boundaries since the first trade: the monthly
     * grid on the valuation date's day, every 31 December and every period opening. An interval PP cannot deliver stays
     * out, so the periods and months that need it fall back or are left out; an interval whose income PP cannot deliver
     * adds no dividends. From the comparison start on, one more GET per interval reads the instruments' returns for the
     * bets (GET only, local). Nothing without the period since the first trade.
     */
    private static Intervals intervals(PpClient client, String file, String currency,
                    List<io.portfoliolens.core.PerformancePeriods.Period> periods, LocalDate valuation, Optional<LocalDate> start)
                    throws PpException
    {
        var since = periods.stream().filter(p -> p.kind() == io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE
                        && p.available()).findFirst();
        if (since.isEmpty())
            return Intervals.NONE;
        var first = since.get().opening();
        var openings = new ArrayList<>(periods.stream().filter(p -> p.available()).map(p -> p.opening()).toList());
        // the compared window opens on a boundary too, so its return before taxes is linked from whole intervals
        start.ifPresent(openings::add);
        var bounds = io.portfoliolens.core.MonthlyReturns.boundaries(first, valuation, openings);
        var intervals = new ArrayList<io.portfoliolens.core.MonthlyReturns.Interval>();
        var dividends = new HashMap<String, List<io.portfoliolens.core.TradeMirror.Dividend>>();
        var instrumentIntervals = new ArrayList<io.portfoliolens.core.InstrumentReturns.Interval>();
        var windowOpening = start.orElse(first);
        int missingIncome = 0;
        for (int i = 1; i < bounds.size(); i++)
        {
            var from = bounds.get(i - 1);
            var to = bounds.get(i);
            if (!from.isBefore(windowOpening))
                try
                {
                    instrumentIntervals.add(io.portfoliolens.core.InstrumentReturns.Interval
                                    .of(client.instrumentReturns(file, from, to, currency)));
                }
                catch (PpException e)
                {
                    if (e.kind() == PpException.Kind.UNAUTHORIZED || e.kind() == PpException.Kind.FORBIDDEN
                                    || e.kind() == PpException.Kind.INCOMPATIBLE)
                        throw e;
                }
            try
            {
                var p = client.performance(file, from, to, Optional.of(currency));
                var b = p.breakdown();
                intervals.add(new io.portfoliolens.core.MonthlyReturns.Interval(from, to, p.ttwror(), b.openingValue(),
                                b.netDeposits(), b.taxes()));
            }
            catch (PpException e)
            {
                if (e.kind() == PpException.Kind.UNAUTHORIZED || e.kind() == PpException.Kind.FORBIDDEN
                                || e.kind() == PpException.Kind.INCOMPATIBLE)
                    throw e;
            }
            try
            {
                io.portfoliolens.core.TradeMirror.dividends(client.instrumentIncome(file, from, to, currency), to)
                                .forEach((uuid, dividend) -> dividends.computeIfAbsent(uuid, u -> new ArrayList<>())
                                                .add(dividend));
            }
            catch (PpException e)
            {
                if (e.kind() == PpException.Kind.UNAUTHORIZED || e.kind() == PpException.Kind.FORBIDDEN
                                || e.kind() == PpException.Kind.INCOMPATIBLE)
                    throw e;
                missingIncome++;
            }
        }
        if (missingIncome > 0)
            LOG.warning("performance: " + missingIncome + " intervals without dividend data");
        return new Intervals(Optional.of(new io.portfoliolens.core.MonthlyReturns(first, valuation, intervals)),
                        dividends, Optional.of(new io.portfoliolens.core.InstrumentReturns(instrumentIntervals)));
    }

    /**
     * The strategy check over the period since the first trade (change strategy-check): the TERs of the held funds
     * and the benchmark from the provider profile, cached and asked again at most every 30 days, the yearly returns
     * read with the performance and the benchmark prices. Empty without that period. It never fails the run.
     */
    private Optional<io.portfoliolens.core.StrategyCheck.Result> strategy(PerformanceRead read,
                    BenchmarkRefresher.Outcome benchmark, Function<String, InstrumentKind> kindOf, PpModel model,
                    CompositionRequestBudget budget, CountingHttpGet http, Optional<Map<String, BigDecimal>> overlaps)
    {
        var input = read.input();
        var history = input.results().stream()
                        .filter(r -> r.period().kind() == io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE)
                        .findFirst();
        if (history.isEmpty())
            return Optional.empty();
        try
        {
            var isinByUuid = new HashMap<String, String>();
            for (var instrument : model.instruments())
                instrument.isin().ifPresent(isin -> isinByUuid.put(instrument.uuid(), isin));
            var fundIsins = new HashMap<String, String>();
            for (var item : history.get().instruments())
                if (kindOf.apply(item.uuid()) == InstrumentKind.FUND && isinByUuid.containsKey(item.uuid()))
                    fundIsins.put(item.uuid(), isinByUuid.get(item.uuid()));
            var ters = fundCosts(new java.util.TreeSet<>(fundIsins.values()), budget, http);
            var funds = new HashMap<String, Optional<BigDecimal>>();
            fundIsins.forEach((uuid, isin) -> funds.put(uuid, Optional.ofNullable(ters.get(isin)).flatMap(e -> e.ter())));
            var benchmarkTer = settings.benchmark().map(ters::get).flatMap(e -> e == null ? Optional.empty() : e.ter());
            var value = history.get().instruments().stream()
                            .map(i -> i.performance().valuation().map(v -> v.closingValue()).orElse(BigDecimal.ZERO))
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
            var result = io.portfoliolens.core.StrategyCheck.evaluate(new io.portfoliolens.core.StrategyCheck.Input(
                            history.get(), read.trades().items(), input.taxRate(), funds, benchmarkTer, read.monthly(),
                            benchmark.prices(), value, sinceFirst(input), input.comparisonStart()));
            return Optional.of(result.withBets(scoreboard(read, history.get(), benchmark, isinByUuid, overlaps)));
        }
        catch (RuntimeException e)
        {
            LOG.warning("strategy check: left out (" + e.getClass().getSimpleName() + ")");
            return Optional.empty();
        }
    }

    /**
     * The scoreboard of the core and the bets over the comparison since the comparison start (change add-bet-scoreboard):
     * the mirror of that window grouped by the split. Empty without benchmark prices or a compared instrument; it never
     * fails the run.
     */
    private Optional<io.portfoliolens.core.BetScoreboard.Result> scoreboard(PerformanceRead read, PeriodResult history,
                    BenchmarkRefresher.Outcome benchmark, Map<String, String> isinByUuid,
                    Optional<Map<String, BigDecimal>> overlaps)
    {
        if (benchmark.prices().isEmpty() || read.bets().isEmpty())
            return Optional.empty();
        try
        {
            var data = read.bets().get();
            var window = data.compared().orElse(history);
            var mirror = io.portfoliolens.core.TradeMirror.of(window, data.dividends(), benchmark.prices().get());
            var candidates = mirror.compared().stream().map(c -> new io.portfoliolens.core.BetSplit.Candidate(
                            c.instrument().uuid(), c.instrument().performance().name(),
                            Optional.ofNullable(isinByUuid.get(c.instrument().uuid())),
                            c.instrument().kind() == InstrumentKind.FUND)).toList();
            var split = io.portfoliolens.core.BetSplit.of(candidates, settings.bets(), settings.benchmark(), overlaps);
            return io.portfoliolens.core.BetScoreboard.of(mirror, window.period(), split, data.returns(),
                            benchmark.prices().get());
        }
        catch (RuntimeException e)
        {
            LOG.warning("bet scoreboard: left out (" + e.getClass().getSimpleName() + ")");
            return Optional.empty();
        }
    }

    /** The extra position that stands for the benchmark fund in the analysis of the overlap. */
    private static final String BENCHMARK_UUID = "lens-benchmark";

    /** The composition a snapshot holds: the verified one, else the arithmetically accepted one the analysis also uses. */
    private static Optional<io.portfoliolens.core.FundComposition> composition(
                    CompositionRefreshCoordinator.Snapshot snapshot)
    {
        return snapshot.usableComposition().or(snapshot::unverifiedComposition);
    }

    /**
     * The benchmark fund as a source row, when its composition is needed for the split: with benchmark prices, a
     * confirmed provider key and no {@code LENS_CORE}, which replaces the measure (change add-bet-scoreboard).
     */
    private Optional<CompositionInstrument> benchmarkFund(boolean prices)
    {
        if (!prices || !settings.providerEnabled() || settings.bets().core().isPresent())
            return Optional.empty();
        return settings.benchmark().map(isin -> new CompositionInstrument(isin, Map.of(RestValuationAdapter.ISIN, isin)));
    }

    /**
     * The weight each held fund shares with the benchmark's composition, by ISIN (change add-bet-scoreboard, design D1):
     * the benchmark fund is one more position in the look-through, so the overlap is measured the way the Funds view
     * measures it, share classes of one company counted together. A pure calculation over what the run already holds;
     * it sends no request. Empty when the benchmark's composition is not available.
     */
    private Optional<Map<String, BigDecimal>> benchmarkOverlaps(LookThroughSession session,
                    RestValuationAdapter.Scope scope, Optional<CompositionInstrument> benchmarkFund,
                    List<CompositionRefreshCoordinator.Snapshot> retained, CompanyEnrichmentService.Snapshot attributes)
    {
        if (benchmarkFund.isEmpty())
            return Optional.empty();
        try
        {
            var snapshot = session.read(ACCOUNT, benchmarkFund.get());
            if (snapshot.usableComposition().isEmpty() && snapshot.unverifiedComposition().isEmpty())
                return Optional.empty();
            var all = new ArrayList<>(retained);
            all.add(snapshot);
            var valuation = scope.valuation();
            var currency = valuation.valuedSubset().getCurrencyCode();
            var isin = benchmarkFund.get().identifiers().get(RestValuationAdapter.ISIN);
            var held = new io.portfoliolens.core.HeldInstrument(BENCHMARK_UUID, "Benchmark", currency,
                            Map.of(RestValuationAdapter.ISIN, isin));
            var positions = new ArrayList<>(valuation.positions());
            var weight = io.portfoliolens.core.Money.of(currency, 100 * io.portfoliolens.core.Money.FACTOR);
            positions.add(new io.portfoliolens.core.SecuritiesValuation.Position(held, BigDecimal.ONE, weight));
            var combined = new io.portfoliolens.core.SecuritiesValuation(valuation.date(), positions,
                            valuation.diagnostics(),
                            io.portfoliolens.core.Money.of(currency, valuation.valuedSubset().getAmount() + weight.getAmount()));
            var result = new LookThroughAnalysis().calculate(combined, all, session.classifications(),
                            instrument -> session.answered(ACCOUNT, instrument)).merged(attributes.entities());
            return io.portfoliolens.core.BetSplit.overlaps(FundOverlap.of(result), BENCHMARK_UUID);
        }
        catch (RuntimeException e)
        {
            LOG.warning("benchmark overlap: left out (" + e.getClass().getSimpleName() + ")");
            return Optional.empty();
        }
    }

    /**
     * The look-through of the benchmark fund alone, from the composition the run already holds for the split into core
     * and bets (change add-new-page-own-view, design D1): the page data takes each held company's weight in the
     * benchmark and the benchmark's split from it. A pure calculation; it sends no request and looks up nothing.
     */
    private Optional<io.portfoliolens.core.LookThroughResult> benchmarkLookThrough(LookThroughSession session,
                    RestValuationAdapter.Scope scope, Optional<CompositionInstrument> benchmarkFund,
                    CompanyEnrichmentService.Snapshot attributes)
    {
        if (benchmarkFund.isEmpty())
            return Optional.empty();
        try
        {
            var snapshot = session.read(ACCOUNT, benchmarkFund.get());
            if (snapshot.usableComposition().isEmpty() && snapshot.unverifiedComposition().isEmpty())
                return Optional.empty();
            var valuation = scope.valuation();
            var currency = valuation.valuedSubset().getCurrencyCode();
            var isin = benchmarkFund.get().identifiers().get(RestValuationAdapter.ISIN);
            var held = new io.portfoliolens.core.HeldInstrument(BENCHMARK_UUID, "Benchmark", currency,
                            Map.of(RestValuationAdapter.ISIN, isin));
            var weight = io.portfoliolens.core.Money.of(currency, 100 * io.portfoliolens.core.Money.FACTOR);
            var alone = new io.portfoliolens.core.SecuritiesValuation(valuation.date(),
                            List.of(new io.portfoliolens.core.SecuritiesValuation.Position(held, BigDecimal.ONE, weight)),
                            valuation.diagnostics(), weight);
            return Optional.of(new LookThroughAnalysis().calculate(alone, List.of(snapshot), session.classifications(),
                            instrument -> session.answered(ACCOUNT, instrument)).merged(attributes.entities()));
        }
        catch (RuntimeException e)
        {
            LOG.warning("benchmark look-through: left out (" + e.getClass().getSimpleName() + ")");
            return Optional.empty();
        }
    }

    /**
     * The comparison before taxes in money since the first trade, for the extra taxes of the strategy check; from the
     * comparison start when there is one (change comparison-start, D4).
     */
    private static Optional<BenchmarkComparison.BeforeTax> sinceFirst(PerformanceInput input)
    {
        return input.benchmarks().stream()
                        .filter(b -> b.period().kind() == io.portfoliolens.core.PerformancePeriods.Kind.SINCE_FIRST_TRADE)
                        .findFirst().flatMap(BenchmarkComparison.PeriodBenchmark::beforeTax);
    }

    /**
     * The TERs of the given funds and of the benchmark: from the cache when asked less than 30 days ago, else from the
     * provider profile when a key and the local storage confirmation are set. Without the confirmation the cache is
     * deleted, like the other provider data.
     */
    private Map<String, FundCostCache.Entry> fundCosts(java.util.Set<String> isins, CompositionRequestBudget budget,
                    CountingHttpGet http)
    {
        var cache = new FundCostCache(settings.cacheDir());
        if (!settings.localStorageConfirmed())
        {
            cache.delete();
            return Map.of();
        }
        var entries = cache.load();
        var wanted = new java.util.TreeSet<>(isins);
        settings.benchmark().ifPresent(wanted::add);
        var today = environment.clock().instant().atZone(java.time.ZoneOffset.UTC).toLocalDate();
        var changed = false;
        if (settings.eulerpoolKey().isPresent())
        {
            var source = new EulerpoolBenchmarkSource(ACCOUNT, this::key, EulerpoolFundCompositionProvider.transport(http),
                            environment.clock(), settings::localStorageConfirmed, budget);
            for (var isin : wanted)
            {
                var known = entries.get(isin);
                if (known != null && known.fresh(today))
                    continue;
                try
                {
                    entries.put(isin, new FundCostCache.Entry(source.profile(isin).ter(), today));
                    changed = true;
                }
                catch (io.portfoliolens.core.BenchmarkSource.BenchmarkFailure e)
                {
                    // asked again with the next run; a known value stays in use
                }
            }
        }
        if (changed)
        {
            try
            {
                cache.store(entries);
            }
            catch (java.io.IOException e)
            {
                LOG.warning("fund costs: the cache could not be written");
            }
        }
        return entries;
    }

    /**
     * The largest constituent of the benchmark fund (change risk-budget, design D4): from the cache when asked less than
     * 30 days ago, else with one composition request under a budget permit, validated, without looking up its
     * constituents. Only the derived name and weight is kept. Without the confirmation the cache is deleted and nothing
     * is requested. It never fails the run.
     */
    private Optional<io.portfoliolens.core.RiskBudget.Company> benchmarkLeader(
                    io.portfoliolens.provider.FundCompositionProvider provider, CompositionRequestBudget budget,
                    boolean prices, Optional<io.portfoliolens.core.FundComposition> stored)
    {
        var cache = new BenchmarkLeaderCache(settings.cacheDir());
        if (!settings.localStorageConfirmed() || settings.benchmark().isEmpty())
        {
            cache.delete();
            return Optional.empty();
        }
        // the risk budget is shown only with benchmark prices, so only then is the composition asked
        if (!prices)
            return Optional.empty();
        var isin = settings.benchmark().get();
        var today = environment.clock().instant().atZone(java.time.ZoneOffset.UTC).toLocalDate();
        var known = cache.load();
        if (known.isPresent() && known.get().fresh(isin, today))
            return known.get().leader();
        var kept = known.filter(k -> k.isin().equals(isin)).flatMap(BenchmarkLeaderCache.Entry::leader);
        // the composition the split into core and bets keeps in the store is the same answer: no second request
        if (stored.isPresent())
        {
            var largest = io.portfoliolens.core.RiskBudget.largest(stored.get());
            try
            {
                cache.store(new BenchmarkLeaderCache.Entry(isin, largest, today));
            }
            catch (IOException e)
            {
                LOG.warning("benchmark composition: the largest company could not be kept");
            }
            return largest;
        }
        if (settings.eulerpoolKey().isEmpty() || !budget.acquirePermit(ACCOUNT, 1))
            return kept;
        try
        {
            var fund = new CompositionInstrument(isin, Map.of(RestValuationAdapter.ISIN, isin));
            var answer = provider.getComposition(ACCOUNT, fund);
            budget.record(ACCOUNT, answer);
            Optional<io.portfoliolens.core.RiskBudget.Company> leader;
            switch (answer.status())
            {
                // accepted like a held fund's: validated, or arithmetically sound and then shown as unverified
                case RECEIVED -> leader = answer.composition().filter(c -> {
                    var validator = new io.portfoliolens.core.CompositionValidator();
                    return validator.validate(c).isUsable() || validator.validateArithmetic(c).isUsable();
                }).flatMap(io.portfoliolens.core.RiskBudget::largest);
                case UNAVAILABLE, UNSUPPORTED -> leader = Optional.empty();
                default -> {
                    // asked again with the next run; a known answer stays in use
                    return kept;
                }
            }
            cache.store(new BenchmarkLeaderCache.Entry(isin, leader, today));
            return leader;
        }
        catch (IOException | RuntimeException e)
        {
            LOG.warning("benchmark composition: left out (" + e.getClass().getSimpleName() + ")");
            return kept;
        }
    }

    /** The warning for a key without the local storage confirmation (design D6). */
    public static String unconfirmedWarning()
    {
        return "an Eulerpool API key is configured, but " + LensConfig.LOCAL_STORAGE_CONFIRMED
                        + " is not true: no provider data is requested or used. Set " + LensConfig.CONFIRMATION_HINT
                        + " if your Eulerpool plan allows storing its data locally.";
    }

    private ProviderState providerState()
    {
        if (settings.eulerpoolKey().isEmpty())
            return ProviderState.NO_KEY;
        return settings.localStorageConfirmed() ? ProviderState.ENABLED : ProviderState.UNCONFIRMED;
    }

    private Optional<String> key(ProviderAccount account)
    {
        return ACCOUNT.equals(account) && settings.providerEnabled() ? settings.eulerpoolKey() : Optional.empty();
    }

    /** The PP data of one run. */
    record PpModel(PpFile file, Holdings holdings, List<Instrument> instruments)
    {
    }

    private PpModel readPortfolio() throws PpException
    {
        var client = new PpClient(settings.ppUrl(), settings.ppToken().orElseThrow(), environment.http());
        var version = client.version();
        if (version.major() != 1)
            throw new PpException(PpException.Kind.INCOMPATIBLE, "Portfolio Performance offers REST API version "
                            + version.apiVersion() + "; this Lens version needs 1.x");
        var file = selectFile(client.files());
        var holdings = client.holdings(file.id(), settings.reportingCurrency());
        var instruments = client.instruments(file.id());
        LOG.info("read " + holdings.items().size() + " holdings and " + instruments.size()
                        + " instruments (PP REST API " + version.apiVersion() + ")");
        return new PpModel(file, holdings, instruments);
    }

    PpFile selectFile(List<PpFile> files) throws PpException
    {
        if (settings.ppFile().isPresent())
        {
            var wanted = settings.ppFile().get();
            var matches = files.stream()
                            .filter(f -> f.id().equals(wanted) || f.alias().filter(wanted::equals).isPresent()).toList();
            if (matches.size() == 1)
                return matches.get(0);
            if (matches.size() > 1)
                throw new PpException(PpException.Kind.AMBIGUOUS_ALIAS,
                                "The configured alias matches several files. Configure the file id instead.");
            throw new PpException(PpException.Kind.FILE_NOT_OPEN, "The file configured in " + LensConfig.PP_FILE
                            + " is not open and enabled in PP. Enabled files: " + describe(files));
        }
        if (files.size() == 1)
            return files.get(0);
        if (files.isEmpty())
            throw new PpException(PpException.Kind.FILE_NOT_OPEN,
                            "No file is open and enabled for the REST API in PP.");
        throw new PpException(PpException.Kind.FILE_SELECTION,
                        "Several files are enabled in PP; set " + LensConfig.PP_FILE + " to one of: " + describe(files));
    }

    private static String describe(List<PpFile> files)
    {
        return files.isEmpty() ? "none"
                        : String.join(", ", files.stream()
                                        .map(f -> f.id() + f.alias().map(a -> " (alias " + a + ")").orElse("")).toList());
    }

    /** Held instruments with a value and an ISIN, once per ISIN and largest first, as provider source rows. */
    private static List<CompositionInstrument> funds(RestValuationAdapter.Scope scope)
    {
        var byIsin = new LinkedHashMap<String, CompositionInstrument>();
        // largest holdings first, so a first fill spread over runs covers the most value early
        var positions = scope.valuation().positions().stream()
                        .sorted(Comparator.comparingLong((io.portfoliolens.core.SecuritiesValuation.Position p) -> p
                                        .value().getAmount()).reversed())
                        .toList();
        for (var position : positions)
        {
            var instrument = position.security().asCompositionInstrument();
            var isin = instrument.identifiers().get(RestValuationAdapter.ISIN);
            if (isin != null)
                byIsin.putIfAbsent(isin, new CompositionInstrument(instrument.label(), Map.of(RestValuationAdapter.ISIN, isin)));
        }
        return List.copyOf(byIsin.values());
    }

    /**
     * SHA-256 over everything that changes the page except the clock: the holdings report, the
     * instrument identifiers, the non-secret settings and the Lens version.
     */
    String fingerprint(PpModel model)
    {
        return fingerprint(model, Optional.empty());
    }

    /**
     * @param benchmarkDay
     *            the newest cached benchmark price day, so a new benchmark price recalculates the page
     */
    String fingerprint(PpModel model, Optional<LocalDate> benchmarkDay)
    {
        return fingerprint(model, benchmarkDay, Optional.empty());
    }

    /**
     * @param goldDay
     *            the newest cached gold price day, so a new gold price recalculates the page too
     */
    String fingerprint(PpModel model, Optional<LocalDate> benchmarkDay, Optional<LocalDate> goldDay)
    {
        var text = new StringBuilder();
        var holdings = model.holdings();
        text.append(holdings.date()).append('|').append(holdings.reportingCurrency()).append('|')
                        .append(model.file().id()).append('|').append(model.file().label()).append('\n');
        holdings.items().stream().sorted(Comparator.comparing(h -> h.type() + h.uuid())).forEach(h -> text
                        .append(h.type()).append('|').append(h.uuid()).append('|').append(h.name()).append('|')
                        .append(h.shares().map(s -> s.stripTrailingZeros().toPlainString()).orElse("")).append('|')
                        .append(h.valuation().value().stripTrailingZeros().toPlainString()).append('|')
                        .append(h.valuation().currency()).append('|')
                        .append(h.price().map(p -> p.value().stripTrailingZeros().toPlainString() + p.currency()
                                        + p.date().map(Object::toString).orElse("")).orElse(""))
                        .append('|').append(h.localValuation()
                                        .map(l -> l.value().stripTrailingZeros().toPlainString() + l.currency()).orElse(""))
                        .append('\n'));
        model.instruments().stream().sorted(Comparator.comparing(Instrument::uuid)).forEach(i -> text.append(i.uuid())
                        .append('|').append(i.name()).append('|').append(i.isin().orElse("")).append('|')
                        .append(i.currencyCode().orElse("")).append('\n'));
        text.append(settings.fingerprintPart()).append('|').append(holdings.reportingCurrency()).append('|')
                        .append(benchmarkDay.map(Object::toString).orElse("")).append('|')
                        .append(goldDay.map(d -> "gold " + d).orElse("")).append('|').append(Version.get()).append("|rules ")
                        .append(CompositionValidator.RULES_VERSION);
        try
        {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                            .digest(text.toString().getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException e)
        {
            throw new IllegalStateException(e);
        }
    }

    /**
     * When the next run has provider work even with unchanged inputs: at once when lookups are
     * pending, else at the earliest cadence or retry time, at the latest after one day.
     */
    private Instant nextDue(Instant now, Map<CompositionInstrument, Refresh> refreshes, int pending)
    {
        if (pending > 0)
            return now;
        var next = now.plus(MAX_SKIP);
        for (var refresh : refreshes.values())
            for (var at : refresh.retryAt().stream().toList())
                if (at.isBefore(next))
                    next = at.isAfter(now) ? at : now;
        return next;
    }

    private static void await(java.util.Collection<CompletableFuture<Refresh>> futures, Instant deadline)
    {
        var all = CompletableFuture.allOf(futures.toArray(CompletableFuture[]::new));
        try
        {
            all.get(Math.max(0, Duration.between(Instant.now(), deadline).toMillis()), TimeUnit.MILLISECONDS);
        }
        catch (TimeoutException e)
        {
            LOG.info("run time limit reached; remaining lookups stay pending for the next run");
        }
        catch (ExecutionException e)
        {
            LOG.log(Level.FINE, "a lookup failed", e.getCause().getClass().getSimpleName());
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
        }
    }

    private static void waitIdle(CompanyEnrichmentService service, Instant deadline)
    {
        try
        {
            while (!service.isIdle() && Instant.now().isBefore(deadline))
                Thread.sleep(50);
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
        }
    }

    private void writeStatus(StatusFile status) throws Failure
    {
        try
        {
            status.write(settings.outputDir().orElseThrow());
        }
        catch (IOException e)
        {
            throw new Failure(ExitStatus.CANT_CREATE, "cannot write to the output directory (" + LensConfig.OUTPUT_DIR
                            + "): " + e.getClass().getSimpleName());
        }
    }

    private static java.util.concurrent.ThreadFactory daemon(String name)
    {
        return task -> {
            var thread = new Thread(task, name);
            thread.setDaemon(true);
            return thread;
        };
    }

    /** Creates a directory readable only by the owner where the file system supports it. */
    static Path createPrivateDirectory(Path directory, String setting) throws Failure
    {
        try
        {
            Files.createDirectories(directory);
            if (Files.getFileAttributeView(directory, PosixFileAttributeView.class) != null)
                Files.setPosixFilePermissions(directory, PosixFilePermissions.fromString("rwx------"));
            return directory.toRealPath();
        }
        catch (IOException | RuntimeException e)
        {
            throw new Failure(ExitStatus.CANT_CREATE,
                            "cannot create the directory named by " + setting + ": " + e.getClass().getSimpleName());
        }
    }

}
