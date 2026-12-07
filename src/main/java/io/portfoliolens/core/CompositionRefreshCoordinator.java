package io.portfoliolens.core;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import io.portfoliolens.provider.FundCompositionProvider;

/**
 * Application-lifetime, session-only refresh coordination for one provider.
 * Construction and read never submit work. The application explicitly invokes
 * refresh on initial analysis, an automatic eligibility pass or a manual action,
 * never on redraw. There is no internal timer or retry loop. Deferred work needs
 * a later explicit invocation while the application is alive.
 *
 * Automatic cadence is 24 rolling hours from each admitted composition attempt,
 * including failed and manual attempts, not completion or source dates. Manual
 * refresh bypasses only cadence, never quota, backoff or suspension. Identical
 * account/identifier maps coalesce regardless of display label. Configure one
 * coordinator per provider and share its budget with every provider consumer.
 * An instrument that the provider answers without a usable composition is not
 * requested again in the same session: the portfolio model has no fund
 * classification, so one probe per identifier replaces guessing.
 *
 * Costs must cover all requests in each injected bounded operation (including
 * identifier lookup). Answers the lookup already knows take no budget, and
 * reserved units of a lookup that does not run are released. Enrichment
 * admits at most maxEnrichmentLookups operations per refresh through
 * InstrumentResolver's acquirePermit contract. Only usable
 * validated snapshots are enriched. Prior usable data keeps its original dates
 * after retrieval/validation failures; source previews remain separate. A
 * composition that is arithmetically usable but not semantically verified is
 * retained separately as an unverified snapshot: the store may keep it, but it
 * stays labelled unverified and never counts as validated coverage. This is
 * not the retention/persistence store. UI jobs and interruptible transport are
 * separate concerns: close prevents queued requests and further enrichment,
 * discards late responses and clears memory, but cannot interrupt an already
 * executing synchronous provider call. The injected executor remains caller-owned.
 */
public final class CompositionRefreshCoordinator implements AutoCloseable
{
    public enum Disposition
    {
        COMPLETED, CADENCE, DEFERRED, SUSPENDED, BUSY, CLOSED, CONFIGURATION_CHANGED,

        /**
         * The provider already answered that this instrument has no usable
         * composition. It is not asked again in this session.
         */
        NO_COMPOSITION
    }

    public record Snapshot(Optional<Instant> attemptedAt, Optional<CompositionResult> latestAttempt,
                    Optional<FundComposition> usableComposition, Optional<FundComposition> unverifiedComposition,
                    List<InstrumentResolution> resolutions)
    {
        public Snapshot
        {
            Objects.requireNonNull(attemptedAt);
            Objects.requireNonNull(latestAttempt);
            Objects.requireNonNull(usableComposition);
            Objects.requireNonNull(unverifiedComposition);
            resolutions = List.copyOf(resolutions);
        }
    }

    public record Refresh(Disposition disposition, Snapshot snapshot, Optional<Instant> retryAt)
    {
    }

    @FunctionalInterface
    public interface EnrichmentLookup
    {
        /**
         * Runs under a reservation of the enrichment cost; it may release the
         * part of it that its requests did not use.
         */
        List<InstrumentEvidence> lookup(ProviderAccount account, CompositionInstrument instrument) throws IOException;

        /**
         * An answer known without any request, for example from a cache shared
         * with other funds; it needs no budget. Empty when a lookup is needed.
         */
        default Optional<List<InstrumentEvidence>> known(ProviderAccount account, CompositionInstrument instrument)
        {
            return Optional.empty();
        }
    }

    /** Optional sanitized failure signal from an enrichment transport. */
    public static final class EnrichmentFailure extends IOException
    {
        private static final long serialVersionUID = 1L;
        private final CompositionResult result;

        public EnrichmentFailure(CompositionResult result)
        {
            Objects.requireNonNull(result);
            if (result.status() == CompositionResult.Status.RECEIVED)
                throw new IllegalArgumentException();
            this.result = result;
        }

        public CompositionResult result()
        {
            return result;
        }
    }

    private record Key(ProviderAccount account, Map<String, String> identifiers)
    {
    }

    private static final class Entry
    {
        private Snapshot snapshot = emptySnapshot();
        private Instant retryAt = Instant.MIN;
        /** The provider gave a definitive answer without a usable composition. */
        private boolean noComposition;
        /** The latest answer had a composition (verified or unverified), which the store is expected to hold. */
        private boolean composition;
        /** The latest attempt has an answer (or was restored from one); false while it runs. */
        private boolean finished;
        private CompletableFuture<Refresh> pending;
        /** The refresh requests the composition only: its constituents are neither classified nor enriched. */
        private boolean compositionOnly;
    }

    private final FundCompositionProvider provider;
    private final CompositionRequestBudget budget;
    private final Clock clock;
    private final Executor executor;
    private final Executor classificationExecutor;
    private final long compositionCost;
    private final long enrichmentCost;
    private final int maxEnrichmentLookups;
    private final int maxPending;
    private final EnrichmentLookup lookup;
    private final Map<Key, Entry> entries = new HashMap<>();
    private boolean closed;
    private int pendingCount;

    public CompositionRefreshCoordinator(FundCompositionProvider provider, CompositionRequestBudget budget,
                    Clock clock, Executor executor, long compositionCost, long enrichmentCost,
                    int maxEnrichmentLookups, int maxPending, EnrichmentLookup lookup)
    {
        this(provider, budget, clock, executor, Runnable::run, compositionCost, enrichmentCost,
                        maxEnrichmentLookups, maxPending, lookup);
    }

    public CompositionRefreshCoordinator(FundCompositionProvider provider, CompositionRequestBudget budget,
                    Clock clock, Executor executor, Executor classificationExecutor, long compositionCost,
                    long enrichmentCost, int maxEnrichmentLookups, int maxPending, EnrichmentLookup lookup)
    {
        this.provider = Objects.requireNonNull(provider);
        this.budget = Objects.requireNonNull(budget);
        this.clock = Objects.requireNonNull(clock);
        this.executor = Objects.requireNonNull(executor);
        this.classificationExecutor = Objects.requireNonNull(classificationExecutor);
        this.lookup = Objects.requireNonNull(lookup);
        if (compositionCost <= 0 || enrichmentCost <= 0 || maxEnrichmentLookups < 0 || maxPending <= 0)
            throw new IllegalArgumentException();
        this.compositionCost = compositionCost;
        this.enrichmentCost = enrichmentCost;
        this.maxEnrichmentLookups = maxEnrichmentLookups;
        this.maxPending = maxPending;
    }

    private static Snapshot emptySnapshot()
    {
        return new Snapshot(Optional.empty(), Optional.empty(), Optional.empty(), Optional.empty(), List.of());
    }

    private Key key(ProviderAccount account, CompositionInstrument fund)
    {
        if (!provider.getId().equals(account.providerId()) || fund.identifiers().isEmpty()
                        || fund.identifiers().entrySet().stream()
                                        .anyMatch(item -> item.getKey().isBlank() || item.getValue().isBlank()))
            throw new IllegalArgumentException();
        return new Key(account, fund.identifiers());
    }

    /**
     * Attempt time and instrument backoff of one fund, persisted between processes. {@code composition}
     * says that the answer had a composition (verified or unverified), so the store should hold one.
     */
    public record Attempt(Map<String, String> identifiers, Instant attemptedAt, Instant retryAt, boolean noComposition,
                    boolean composition)
    {
        public Attempt
        {
            identifiers = Map.copyOf(identifiers);
            Objects.requireNonNull(attemptedAt);
            Objects.requireNonNull(retryAt);
        }

        public Attempt(Map<String, String> identifiers, Instant attemptedAt, Instant retryAt, boolean noComposition)
        {
            this(identifiers, attemptedAt, retryAt, noComposition, false);
        }
    }

    /** The attempts of an account, so a later process keeps the cadence and backoff. */
    public synchronized List<Attempt> attempts(ProviderAccount account)
    {
        var result = new ArrayList<Attempt>();
        entries.forEach((key, entry) -> {
            // an attempt that a process ended before its answer is not kept, so the
            // next process retries the fund instead of waiting for the cadence
            if (key.account().equals(account) && entry.snapshot.attemptedAt().isPresent() && entry.finished)
                result.add(new Attempt(key.identifiers(), entry.snapshot.attemptedAt().orElseThrow(), entry.retryAt,
                                entry.noComposition, entry.composition));
        });
        return result;
    }

    /**
     * Restores an attempt taken by an earlier process. Only the attempt time, the instrument
     * backoff and the no-composition answer are restored; compositions come from the store.
     */
    public synchronized void restore(ProviderAccount account, Attempt attempt)
    {
        var entry = entries.computeIfAbsent(key(account, new CompositionInstrument("", attempt.identifiers())),
                        ignored -> new Entry());
        if (entry.pending != null)
            return;
        entry.snapshot = new Snapshot(Optional.of(attempt.attemptedAt()), entry.snapshot.latestAttempt(),
                        entry.snapshot.usableComposition(), entry.snapshot.unverifiedComposition(),
                        entry.snapshot.resolutions());
        entry.retryAt = attempt.retryAt();
        entry.noComposition = attempt.noComposition();
        entry.composition = attempt.composition();
        entry.finished = true;
    }

    public synchronized Snapshot read(ProviderAccount account, CompositionInstrument fund)
    {
        var entry = entries.get(key(account, fund));
        return entry == null ? emptySnapshot() : entry.snapshot;
    }

    public CompletableFuture<Refresh> refresh(ProviderAccount account, CompositionInstrument fund, boolean manual)
    {
        return refresh(account, fund, manual, false);
    }

    /**
     * @param compositionOnly
     *            request the composition and nothing else: no constituent is looked up, so no classification, profile
     *            or revenue request follows (change add-bet-scoreboard, for the benchmark fund)
     */
    public synchronized CompletableFuture<Refresh> refresh(ProviderAccount account, CompositionInstrument fund,
                    boolean manual, boolean compositionOnly)
    {
        var key = key(account, fund);
        if (closed)
            return CompletableFuture.completedFuture(new Refresh(Disposition.CLOSED, emptySnapshot(), Optional.empty()));
        var entry = entries.computeIfAbsent(key, ignored -> new Entry());
        if (entry.pending != null)
            return entry.pending;
        var deferred = deferred(account, entry, manual);
        if (deferred.isPresent())
            return CompletableFuture.completedFuture(deferred.orElseThrow());
        if (pendingCount >= maxPending)
            return CompletableFuture.completedFuture(new Refresh(Disposition.BUSY, entry.snapshot, Optional.empty()));
        var future = new CompletableFuture<Refresh>();
        entry.pending = future;
        entry.compositionOnly = compositionOnly;
        pendingCount++;
        try
        {
            executor.execute(() -> retrieve(key, fund, entry, future, manual));
        }
        catch (RejectedExecutionException e)
        {
            finish(entry, future, new Refresh(Disposition.BUSY, entry.snapshot, Optional.empty()));
        }
        return future;
    }

    private Optional<Refresh> deferred(ProviderAccount account, Entry entry, boolean manual)
    {
        if (entry.noComposition)
            return Optional.of(new Refresh(Disposition.NO_COMPOSITION, entry.snapshot, Optional.empty()));
        if (budget.isSuspended(account))
            return Optional.of(new Refresh(Disposition.SUSPENDED, entry.snapshot, Optional.empty()));
        var next = budget.nextAvailable(account, compositionCost);
        if (next.isEmpty() || next.orElseThrow().isAfter(clock.instant()))
            return Optional.of(new Refresh(Disposition.DEFERRED, entry.snapshot, next));
        if (entry.retryAt.isAfter(clock.instant()))
            return Optional.of(new Refresh(Disposition.DEFERRED, entry.snapshot, Optional.of(entry.retryAt)));
        var cadence = entry.snapshot.attemptedAt().map(value -> value.plus(Duration.ofHours(24)));
        if (!manual && cadence.filter(value -> value.isAfter(clock.instant())).isPresent())
            return Optional.of(new Refresh(Disposition.CADENCE, entry.snapshot, cadence));
        return Optional.empty();
    }

    private boolean active(Entry entry, CompletableFuture<Refresh> future)
    {
        return !closed && entry.pending == future;
    }

    private void retrieve(Key key, CompositionInstrument fund, Entry entry, CompletableFuture<Refresh> future,
                    boolean manual)
    {
        synchronized (this)
        {
            if (!active(entry, future))
                return;
            var deferred = deferred(key.account(), entry, manual);
            if (deferred.isPresent() || !budget.acquirePermit(key.account(), compositionCost))
            {
                finish(entry, future, deferred.orElseGet(() -> new Refresh(Disposition.DEFERRED, entry.snapshot,
                                budget.nextAvailable(key.account(), compositionCost))));
                return;
            }
            entry.snapshot = new Snapshot(Optional.of(clock.instant()), entry.snapshot.latestAttempt(),
                            entry.snapshot.usableComposition(), entry.snapshot.unverifiedComposition(),
                            entry.snapshot.resolutions());
            entry.finished = false;
        }

        CompositionResult result;
        try
        {
            result = Objects.requireNonNull(provider.getComposition(key.account(), fund));
            if (result.composition().filter(value -> !value.provenance().source().equals(key.account())
                            || !value.provenance().fund().identifiers().equals(key.identifiers())).isPresent())
                result = failure(CompositionResult.Status.MALFORMED_RESPONSE);
        }
        catch (RuntimeException e)
        {
            // Do not retain exception messages or provider payloads.
            result = failure(CompositionResult.Status.FAILED);
        }

        synchronized (this)
        {
            if (!active(entry, future))
                return;
            budget.record(key.account(), result);
        }
        var validator = new CompositionValidator();
        var received = result.composition();
        var usable = received.filter(value -> validator.validate(value).isUsable());
        // Arithmetic acceptance only, explicitly unverified. Never stored as
        // validated data; it is classified and displayed.
        var unverified = usable.isEmpty()
                        ? received.filter(value -> validator.validateArithmetic(value).isUsable())
                        : Optional.<FundComposition>empty();
        synchronized (this)
        {
            if (active(entry, future))
            {
                // A provider answer without any usable composition is definitive
                // for this session: ask the instrument once and skip it
                // afterwards, so a stock never costs a request per refresh. It
                // concerns this instrument only, never the account's other funds.
                boolean noComposition = result.status() == CompositionResult.Status.UNAVAILABLE
                                || result.status() == CompositionResult.Status.UNSUPPORTED;
                entry.noComposition = noComposition;
                entry.composition = usable.isPresent() || unverified.isPresent();
                boolean unusableComposition = !noComposition && received.isPresent() && usable.isEmpty()
                                && unverified.isEmpty();
                // a failed answer holds this instrument only; the account backs off on its own
                // rules (rate limits, authentication, failures in a row)
                boolean failed = switch (result.status())
                {
                    case RECEIVED, UNAVAILABLE, UNSUPPORTED, CANCELLED -> false;
                    // account-wide states, lifted by a new key or the provider's retry time
                    case AUTHENTICATION_FAILED, ENTITLEMENT_FAILED, RATE_LIMITED -> false;
                    default -> true;
                };
                entry.retryAt = unusableComposition || failed ? clock.instant().plus(budget.getFailureBackoff())
                                : Instant.MIN;
            }
        }
        // Classify the constituents of a received composition (verified or
        // unverified) so the analysis can resolve them to issuers.
        var source = usable.isPresent() ? usable : unverified;
        var resolutions = source.isPresent() && !entry.compositionOnly
                        ? enrich(key.account(), source.orElseThrow(), entry, future)
                        : new ArrayList<InstrumentResolution>();
        synchronized (this)
        {
            if (!active(entry, future))
                return;
            var nextUsable = entry.snapshot.usableComposition();
            var nextUnverified = entry.snapshot.unverifiedComposition();
            if (usable.isPresent())
            {
                nextUsable = usable;
                nextUnverified = Optional.empty();
            }
            else if (unverified.isPresent())
                nextUnverified = unverified;
            entry.snapshot = new Snapshot(entry.snapshot.attemptedAt(), Optional.of(result), nextUsable,
                            nextUnverified, resolutions);
            entry.finished = true;
            finish(entry, future, new Refresh(Disposition.COMPLETED, entry.snapshot, Optional.empty()));
        }
    }

    private List<InstrumentResolution> enrich(ProviderAccount account, FundComposition composition, Entry entry,
                    CompletableFuture<Refresh> future)
    {
        var resolver = new InstrumentResolver();
        var tasks = new ArrayList<CompletableFuture<InstrumentResolution>>();
        var distinct = new HashMap<Map<String, String>, CompletableFuture<InstrumentResolution>>();
        var evidence = new HashMap<Map<String, String>, List<InstrumentEvidence>>();
        synchronized (this)
        {
            for (var previous : entry.snapshot.resolutions())
                evidence.put(previous.source().identifiers(), previous.evidence());
        }
        int permits = 0;
        for (var row : composition.constituents())
        {
            var source = row.instrument();
            var existing = distinct.get(source.identifiers());
            if (existing != null)
            {
                tasks.add(existing);
                continue;
            }
            var known = evidence.getOrDefault(source.identifiers(), List.of());
            var task = new CompletableFuture<InstrumentResolution>();
            tasks.add(task);
            distinct.put(source.identifiers(), task);
            var initial = resolver.resolve(source, known, ignored -> List.of(), () -> false);
            if (initial.lookupStatus() == InstrumentResolution.LookupStatus.BUDGET_EXHAUSTED)
            {
                // A constituent of an overlapping fund is answered already.
                var answered = lookup.known(account, source);
                if (answered.isPresent())
                {
                    task.complete(resolver.resolve(source, known, ignored -> answered.get(), () -> true));
                    continue;
                }
            }
            boolean admitted;
            synchronized (this)
            {
                if (!active(entry, future))
                    return List.of();
                admitted = initial.lookupStatus() == InstrumentResolution.LookupStatus.BUDGET_EXHAUSTED
                                && permits < maxEnrichmentLookups && budget.acquirePermit(account, enrichmentCost);
                if (admitted)
                    permits++;
            }
            if (!admitted)
            {
                // name the limit that stopped the lookup
                var limit = permits >= maxEnrichmentLookups ? InstrumentResolution.LookupStatus.LOOKUP_LIMIT
                                : budget.refusal(account, enrichmentCost)
                                                .orElse(InstrumentResolution.LookupStatus.BUDGET_EXHAUSTED);
                task.complete(initial.lookupStatus() == InstrumentResolution.LookupStatus.BUDGET_EXHAUSTED
                                ? initial.withLookupStatus(limit)
                                : initial);
                continue;
            }
            try
            {
                classificationExecutor.execute(() -> {
                    synchronized (this)
                    {
                        if (!active(entry, future))
                        {
                            budget.release(account, enrichmentCost);
                            task.complete(null);
                            return;
                        }
                        if (!budget.canExecuteReserved(account))
                        {
                            // a backoff began after the permit was granted
                            budget.release(account, enrichmentCost);
                            task.complete(initial.withLookupStatus(InstrumentResolution.LookupStatus.BACKOFF));
                            return;
                        }
                    }
                    try
                    {
                        task.complete(resolver.resolve(source, known, item -> {
                            try
                            {
                                return List.copyOf(lookup.lookup(account, item));
                            }
                            catch (IOException | RuntimeException e)
                            {
                                synchronized (this)
                                {
                                    if (active(entry, future))
                                        budget.record(account, e instanceof EnrichmentFailure failure
                                                        ? failure.result : failure(CompositionResult.Status.FAILED));
                                }
                                throw new IOException();
                            }
                        }, () -> true));
                    }
                    catch (RuntimeException e)
                    {
                        task.completeExceptionally(e);
                    }
                });
            }
            catch (RejectedExecutionException e)
            {
                budget.release(account, enrichmentCost);
                task.complete(initial);
            }
        }
        var resolved = new ArrayList<InstrumentResolution>();
        for (int index = 0; index < tasks.size(); index++)
        {
            var task = tasks.get(index);
            InstrumentResolution resolution = null;
            while (resolution == null)
            {
                synchronized (this)
                {
                    if (!active(entry, future))
                        return List.of();
                }
                try
                {
                    resolution = task.get(100, TimeUnit.MILLISECONDS);
                    if (resolution == null)
                        break;
                }
                catch (TimeoutException e)
                {
                    // Keep cancellation responsive while a transport is blocked.
                }
                catch (InterruptedException e)
                {
                    Thread.currentThread().interrupt();
                    return List.of();
                }
                catch (ExecutionException e)
                {
                    throw new IllegalStateException(e.getCause());
                }
            }
            if (resolution != null)
                resolved.add(new InstrumentResolution(composition.constituents().get(index).instrument(),
                                resolution.state(), resolution.reason(), resolution.instrument(),
                                resolution.classification(), resolution.company(), resolution.evidence(),
                                resolution.lookupStatus()));
        }
        synchronized (this)
        {
            if (!active(entry, future))
                return List.of();
        }
        return List.copyOf(resolved);
    }

    private static CompositionResult failure(CompositionResult.Status status)
    {
        return new CompositionResult(status, Optional.empty(), Optional.empty());
    }

    private void finish(Entry entry, CompletableFuture<Refresh> future, Refresh result)
    {
        entry.pending = null;
        pendingCount--;
        future.complete(result);
    }

    public synchronized void configurationChanged(ProviderAccount account, long revision)
    {
        if (closed || !budget.configurationChanged(account, revision))
            return;
        for (var item : List.copyOf(entries.entrySet()))
        {
            if (!item.getKey().account().equals(account))
                continue;
            var entry = item.getValue();
            if (entry.snapshot.latestAttempt().map(CompositionResult::status)
                            .filter(status -> status == CompositionResult.Status.AUTHENTICATION_FAILED
                                            || status == CompositionResult.Status.ENTITLEMENT_FAILED).isPresent())
                entry.snapshot = new Snapshot(Optional.empty(), entry.snapshot.latestAttempt(),
                                entry.snapshot.usableComposition(), entry.snapshot.unverifiedComposition(),
                                entry.snapshot.resolutions());
            if (entry.pending != null)
                finish(entry, entry.pending,
                                new Refresh(Disposition.CONFIGURATION_CHANGED, entry.snapshot, Optional.empty()));
        }
    }

    @Override
    public synchronized void close()
    {
        closed = true;
        for (var entry : entries.values())
        {
            if (entry.pending != null)
                finish(entry, entry.pending, new Refresh(Disposition.CLOSED, emptySnapshot(), Optional.empty()));
        }
        entries.clear();
    }
}
