// Port of io.portfoliolens.job.LensRun: one run of the job (design D8): lock, read PP, decide whether anything changed,
// resolve compositions and company data within budget and time, calculate, and write the page data, the new page and the
// status file. Nothing lives between runs except the files in the cache and output directories.
//
// Port notes. The threads of the Java run are promises: the pool of two "lens-provider" threads is an executor that
// starts at most two commands at a time, the pool of "lens-enrichment" threads one that starts them side by side, and
// `shutdownNow` is `Pool.stop`: queued commands never start, and a request in flight is cut by `Interrupt` (the
// HttpGet of the run answers an InterruptedIoError from then on and to every request that waits), so that a lookup ends
// before the state is written. The time limit runs on the wall clock, as in Java; the clock of the environment dates
// the data. The classic page is written by `Environment.classic` (phase 6); the new page and the page data here.
// Differences from the Java run: an instant has milliseconds, where Java's clock may have more digits.
import { join } from "node:path";
import { VERSION } from "../version.ts";
import * as BenchmarkComparison from "../core/benchmark_comparison.ts";
import type { BenchmarkState } from "../core/benchmark_source.ts";
import { BenchmarkFailure } from "../core/benchmark_source.ts";
import type { BenchmarkPrices } from "../core/benchmark_prices.ts";
import { betScoreboard, type Scoreboard } from "../core/bet_scoreboard.ts";
import { betSplit, type Candidate, overlaps as betOverlaps } from "../core/bet_split.ts";
import { type Attempt, type Refresh } from "../core/composition_refresh_coordinator.ts";
import { type Snapshot as RefreshSnapshot } from "../core/composition_refresh_coordinator.ts";
import { type FundComposition, type ProviderAccount, providerAccount } from "../core/composition.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import { effectiveModeDetail } from "../core/composition_persistence_policy.ts";
import type { CompositionRequestBudget } from "../core/composition_request_budget.ts";
import type { Snapshot as StoreSnapshot } from "../core/composition_store.ts";
import { isUsable, RULES_VERSION, validate, validateArithmetic } from "../core/composition_validator.ts";
import { comparisonDate } from "../core/comparison_date.ts";
import { comparisonStart } from "../core/comparison_start.ts";
import { CompanyEnrichmentCache } from "../core/company_enrichment_cache.ts";
import {
  type CompanyEnrichmentService,
  emptySnapshot,
  type Snapshot as CompanySnapshot,
} from "../core/company_enrichment_service.ts";
import { type Clock, instantMillis, instantOfMillis, instantText, minDate, plusMonths } from "../core/dates.ts";
import { Dec } from "../core/decimal.ts";
import { FundOverlap } from "../core/fund_overlap.ts";
import type { HeldInstrument } from "../core/held_instrument.ts";
import { type InstrumentEvidence } from "../core/instrument_evidence.ts";
import { type InstrumentKind, instrumentKindOf } from "../core/instrument_kind.ts";
import {
  InstrumentReturns,
  type InstrumentReturns as InstrumentReturnsType,
  intervalOf,
} from "../core/instrument_returns.ts";
import type { LookThroughResult } from "../core/look_through_result.ts";
import { FACTOR, money } from "../core/money.ts";
import { boundaries, type Interval, MonthlyReturns, risk as monthlyRisk } from "../core/monthly_returns.ts";
import { analyse, firstTradeDate, type PeriodResult } from "../core/performance_analysis.ts";
import { type Period, periodsOf } from "../core/performance_periods.ts";
import { evaluate as evaluateSignals } from "../core/review_signals.ts";
import { type Company as LeaderCompany, largest } from "../core/risk_budget.ts";
import { SecuritiesValuation } from "../core/securities_valuation.ts";
import { evaluate as evaluateStrategy, type StrategyResult, withBets } from "../core/strategy_check.ts";
import { stretchesOf } from "../core/stretches.ts";
import { taxRateOf } from "../core/tax_rate.ts";
import { type Dividend, dividendsOf, tradeMirror } from "../core/trade_mirror.ts";
import { MAIN_PAGE, write as writePageData } from "../data/page_data_writer.ts";
import { InterruptedIoError, IoError } from "../http/io_error.ts";
import type { HttpGet } from "../http/http_get.ts";
import { fundFacts, type GlobalFacts, present as presentDataStatus } from "../page/look_through_data_status.ts";
import { select as selectBanner } from "../page/look_through_banner.ts";
import type { PageInput, ProviderState } from "../page/page_input.ts";
import {
  type Gold,
  type Growth,
  instrumentCount,
  type PerformanceInput,
  type PeriodStretches,
  type Stretch,
  without,
} from "../page/performance_input.ts";
import { CompositionCredentials } from "../provider/composition_credentials.ts";
import { EulerpoolBenchmarkSource } from "../provider/eulerpool_benchmark_source.ts";
import { EulerpoolFundCompositionProvider, ID, transport } from "../provider/eulerpool_fund_composition_provider.ts";
import { GleifCompanyRegister, type Pause, transport as gleifTransport } from "../provider/gleif_company_register.ts";
import { PpClient } from "../source/pp_client.ts";
import { PpException } from "../source/pp_exception.ts";
import type { Holdings, Instrument, InstrumentPerformances, PpFile, Trades } from "../source/pp_model.ts";
import { ISIN, type Scope, value as valueHoldings } from "../source/rest_valuation_adapter.ts";
import { BenchmarkCache, lastPriceDate as cachedLastPriceDate, toPrices } from "./benchmark_cache.ts";
import { BenchmarkLeaderCache, fresh as leaderFresh } from "./benchmark_leader_cache.ts";
import {
  BenchmarkRefresher,
  firstPriceDate as outcomeFirstPriceDate,
  type Outcome as BenchmarkOutcome,
} from "./benchmark_refresher.ts";
import { CountingHttpGet } from "./counting_http_get.ts";
import { CACHE_DIR, OUTPUT_DIR, type Settings, unconfirmedWarning } from "./lens_config.ts";
import * as ExitStatus from "./exit_status.ts";
import { type Entry as CostEntry, fresh as costFresh, FundCostCache } from "./fund_cost_cache.ts";
import { logger } from "./logger.ts";
import { calculate as calculateLookThrough, diagnostics as lookThroughDiagnostics } from "./look_through_analysis.ts";
import { LookThroughSession } from "./look_through_session.ts";
import { CLASSIC, CLASSIC_WRITER, type ClassicPageWriter, newPageTemplate } from "./page_seam.ts";
import { RunState } from "./run_state.ts";
import * as PriceHighs from "./price_highs.ts";
import { highsOf, positionsOf } from "../core/positions.ts";
import * as TodayFigures from "../core/today.ts";
import { signalsSummary, StatusFile } from "./status_file.ts";

export { unconfirmedWarning };

/** The local provider account; an opaque name, never a login. */
export const ACCOUNT: ProviderAccount = providerAccount(ID, "local");

/** Upper bound of the time between two full runs while inputs stay unchanged, in milliseconds. */
export const MAX_SKIP = 24 * 3_600_000;

/** How long a run waits for its lookups to stop after it interrupts them, in milliseconds. */
export const STOP_WAIT = 10_000;

export type Result = "WRITTEN" | "SKIPPED" | "LOCKED";

/**
 * Outside dependencies, replaceable in tests. `zone` is the IANA zone the page words times in; `template` the new
 * page's template (the web build), `undefined` for the web build of this checkout and null for none; `classic` writes
 * the classic page, `undefined` for the page writer of this build and null for none.
 */
export interface Environment {
  readonly http: HttpGet;
  readonly clock: Clock;
  readonly zone: string;
  readonly registerPause: Pause;
  readonly template?: string | null;
  readonly classic?: ClassicPageWriter | null;
}

/** A failure that ends the run, with the exit status it maps to. */
export class Failure extends Error {
  constructor(readonly exitStatus: number, message: string) {
    super(message);
    this.name = "Failure";
  }
}

/** `getClass().getSimpleName()` of a failure, as the messages of the run name it. */
function simpleName(e: unknown): string {
  if (e instanceof IoError) return e.name === "NoSuchFile" ? "NoSuchFileException" : "IOException";
  return e instanceof Error ? e.name : "Error";
}

const isFatalPp = (e: PpException) => e.kind === "UNAUTHORIZED" || e.kind === "FORBIDDEN" || e.kind === "INCOMPATIBLE";

/** The Java enum constant name as the log words it: lower case, `_` as `-`. */
const dashed = (name: string) => name.toLowerCase().replaceAll("_", "-");

/** The PP data of one run. */
interface PpModel {
  readonly file: PpFile;
  readonly holdings: Holdings;
  readonly instruments: readonly Instrument[];
}

/** The performance part with the trades it was built from; the trades are empty when none were read. */
interface PerformanceRead {
  readonly input: PerformanceInput;
  readonly trades: Trades;
  readonly monthly: MonthlyReturns | null;
  readonly bets: BetData | null;
}

/** What the scoreboard of the bets needs beyond the periods (change add-bet-scoreboard). */
interface BetData {
  /** The instruments of the window since the comparison start, when there is one. */
  readonly compared: PeriodResult | null;
  /** The dated dividends per instrument, which the mirror takes out of the benchmark account. */
  readonly dividends: ReadonlyMap<string, readonly Dividend[]>;
  /** The instruments' returns per interval from the comparison start, for the verdicts. */
  readonly returns: InstrumentReturnsType | null;
}

interface Intervals {
  readonly returns: MonthlyReturns | null;
  readonly dividends: ReadonlyMap<string, readonly Dividend[]>;
  readonly instruments: InstrumentReturnsType | null;
}

const NO_INTERVALS: Intervals = { returns: null, dividends: new Map(), instruments: null };

/** Below this share of compared money a stretch counts as partial, as on the lead card. */
const STRETCH_COVERAGE = new Dec("0.995");

/** The extra position that stands for the benchmark fund in the analysis of the overlap. */
const BENCHMARK_UUID = "lens-benchmark";

/** Record equality of a source row. */
const sameInstrument = (a: CompositionInstrument, b: CompositionInstrument) =>
  a.label === b.label && Object.keys(a.identifiers).length === Object.keys(b.identifiers).length &&
  Object.entries(a.identifiers).every(([key, value]) => b.identifiers[key] === value);

/** The text of a duration of milliseconds, for the log. */
const sleep = (millis: number) => new Promise<void>((resolve) => setTimeout(resolve, millis));

/** Runs `promise` for at most `millis`; the timer never outlives the call. True where the promise ended in time. */
async function within(promise: Promise<unknown>, millis: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.then(() => true, () => true),
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), Math.max(0, millis));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** `Executors.newFixedThreadPool(width)`: starts commands in order, at most `width` at a time. */
class Pool {
  readonly #width: number;
  readonly #queue: (() => Promise<void>)[] = [];
  readonly #running = new Set<Promise<void>>();
  #stopped = false;

  constructor(width: number) {
    this.#width = width;
  }

  readonly execute = (command: () => Promise<void>): void => {
    if (this.#stopped) return;
    this.#queue.push(command);
    this.#drain();
  };

  #drain(): void {
    while (!this.#stopped && this.#running.size < this.#width && this.#queue.length > 0) {
      const command = this.#queue.shift()!;
      const task: Promise<void> = Promise.resolve().then(command).then(() => {}, () => {}).finally(() => {
        this.#running.delete(task);
        this.#drain();
      });
      this.#running.add(task);
    }
  }

  /** `shutdownNow`: queued commands never start. */
  shutdown(): void {
    this.#stopped = true;
    this.#queue.length = 0;
  }

  /** Whether no command runs. */
  idle(): boolean {
    return this.#running.size === 0;
  }

  /** The promise of the running commands, for `awaitTermination`. */
  terminated(): Promise<unknown> {
    return Promise.all([...this.#running]);
  }
}

/** The interrupt of the lookups of a run: once stopped, every request of the lookups ends with an InterruptedIoError. */
class Interrupt {
  #stopped = false;
  readonly #waiting = new Set<() => void>();

  stop(): void {
    this.#stopped = true;
    for (const cut of [...this.#waiting]) cut();
  }

  wrap(http: HttpGet): HttpGet {
    return async (url, headers) => {
      if (this.#stopped) throw new InterruptedIoError();
      let cut!: () => void;
      const stopped = new Promise<never>((_, reject) => {
        cut = () => reject(new InterruptedIoError());
        this.#waiting.add(cut);
      });
      try {
        return await Promise.race([http(url, headers), stopped]);
      } finally {
        this.#waiting.delete(cut);
        // the race ended: a late stop must not leave a rejection nobody handles
        stopped.catch(() => {});
      }
    };
  }
}

/** The state of a future that the run does not wait for. */
interface Pending<T> {
  done: boolean;
  failed: boolean;
  value: T | null;
}

function watch<T>(promise: Promise<T>): Pending<T> {
  const state: Pending<T> = { done: false, failed: false, value: null };
  promise.then((value) => {
    state.done = true;
    state.value = value;
  }, () => {
    state.done = true;
    state.failed = true;
  });
  return state;
}

/** Creates a directory readable only by the owner where the file system supports it. */
export function createPrivateDirectory(directory: string, setting: string): string {
  try {
    Deno.mkdirSync(directory, { recursive: true });
    if (Deno.build.os !== "windows") Deno.chmodSync(directory, 0o700);
    return Deno.realPathSync(directory);
  } catch (e) {
    throw new Failure(
      ExitStatus.CANT_CREATE,
      `cannot create the directory named by ${setting}: ${
        e instanceof Deno.errors.NotFound ? "NoSuchFileException" : "IOException"
      }`,
    );
  }
}

export class LensRun {
  readonly #settings: Settings;
  readonly #environment: Environment;

  constructor(settings: Settings, environment: Environment) {
    this.#settings = settings;
    this.#environment = environment;
  }

  async run(): Promise<Result> {
    const cacheDir = this.#settings.cacheDir;
    createPrivateDirectory(cacheDir, CACHE_DIR);
    let lock: Deno.FsFile;
    let locked: boolean;
    try {
      lock = Deno.openSync(join(cacheDir, "lens.lock"), { create: true, write: true });
    } catch (e) {
      throw this.#cacheFailure(e);
    }
    try {
      try {
        locked = lock.tryLockSync(true);
      } catch (e) {
        throw this.#cacheFailure(e);
      }
      if (!locked) {
        logger.info("another run is active on this cache directory; nothing to do");
        return "LOCKED";
      }
      try {
        return await this.#runLocked();
      } finally {
        try {
          lock.unlockSync();
        } catch {
          // closed with the file below
        }
      }
    } finally {
      lock.close();
    }
  }

  #cacheFailure(e: unknown): Failure {
    return new Failure(
      ExitStatus.CANT_CREATE,
      `cannot use the cache directory (${CACHE_DIR}): ${
        e instanceof Deno.errors.NotFound ? "NoSuchFileException" : "IOException"
      }`,
    );
  }

  async #runLocked(): Promise<Result> {
    const settings = this.#settings;
    const clock = this.#environment.clock;
    const outputDir = settings.outputDir!;
    const started = instantText(clock());
    const status = StatusFile.read(outputDir);
    if (settings.unconfirmedKey()) logger.warning(unconfirmedWarning());

    let state: RunState;
    try {
      state = RunState.read(settings.cacheDir, ACCOUNT) ?? RunState.empty();
    } catch (e) {
      if (!(e instanceof IoError)) throw e;
      logger.warning("the run state file was unreadable and is replaced by an empty state");
      state = RunState.empty();
    }

    // read Portfolio Performance
    let model: PpModel;
    try {
      model = await this.#readPortfolio();
    } catch (e) {
      if (!(e instanceof PpException)) throw e;
      status.failed(started, e.message, this.#providerState());
      this.#writeStatus(status);
      throw new Failure(ExitStatus.of(e), e.message);
    }
    const scope = valueHoldings(model.holdings, model.instruments);

    const providerPool = new Pool(2);
    const enrichmentPool = new Pool(2);
    const interrupt = new Interrupt();
    try {
      // the time limit runs on the wall clock; the clock of the environment dates the data
      const deadlineMillis = Date.now() + settings.runTimeout * 1000;
      const deadline = instantOfMillis(deadlineMillis);
      const providerHttp = new CountingHttpGet(interrupt.wrap(this.#environment.http));
      const provider = new EulerpoolFundCompositionProvider({
        credentials: (account) => Promise.resolve(this.#key(account)),
        transport: transport(providerHttp.get),
        clock,
        localStorageConfirmed: () => settings.localStorageConfirmed,
      });
      const credentials = new CompositionCredentials(
        (account) => Promise.resolve(this.#key(account)),
        () => state.keyRevision(settings.eulerpoolKey),
      );
      const store = LookThroughSession.storeIn(
        createPrivateDirectory(join(settings.cacheDir, "compositions"), CACHE_DIR),
        clock,
      );
      const session = new LookThroughSession(
        provider,
        provider,
        credentials,
        clock,
        providerPool.execute,
        store,
        settings.requestBudget,
      );
      session.budget().restore(state.budget);
      // before the first request, so a new key ends the waits of the earlier one for the prices of this run too (change
      // keep-comparison-with-old-prices, D4); without a key the earlier one stays known
      const earlierKey = state.budget.accounts.some((a) => a.configuration !== 0n);
      const keyChanged = settings.eulerpoolKey != null &&
        session.budget().configurationChanged(ACCOUNT, state.keyRevision(settings.eulerpoolKey)) && earlierKey;

      // the benchmark first: a new price day changes the fingerprint and so recalculates the page
      const reportingCurrency = model.holdings.reportingCurrency;
      const benchmarkCache = new BenchmarkCache(
        createPrivateDirectory(join(settings.cacheDir, "benchmark"), CACHE_DIR),
      );
      const benchmark = await this.#refreshBenchmark(
        settings.benchmark,
        reportingCurrency,
        benchmarkCache,
        session.budget(),
        providerHttp,
        deadlineMillis,
      );
      // gold the same way, in a cache file of its own (change lead-chart-and-gold, D2); it is shown only next to the
      // benchmark, so without one no gold prices are requested
      const goldIsin = settings.benchmark != null ? settings.gold : null;
      const goldCache = new BenchmarkCache(
        createPrivateDirectory(join(settings.cacheDir, "gold"), CACHE_DIR),
        "gold.json",
      );
      const gold = await this.#refreshBenchmark(
        goldIsin,
        reportingCurrency,
        goldCache,
        session.budget(),
        providerHttp,
        deadlineMillis,
      );
      const fingerprint = await this.fingerprint(
        model,
        settings.benchmark == null ? null : benchmarkCache.latestDay(settings.benchmark, reportingCurrency),
        goldIsin == null ? null : goldCache.latestDay(goldIsin, reportingCurrency),
      );

      // skip when nothing changed and no provider work is due
      if (
        !keyChanged && state.fingerprint === fingerprint && state.nextDueAt != null &&
        instantMillis(started) < instantMillis(state.nextDueAt) && exists(join(outputDir, MAIN_PAGE))
      ) {
        logger.info("inputs unchanged and no provider work due; page left as it is");
        status.checked(started, this.#providerState());
        status.benchmark(benchmark.state, outcomeFirstPriceDate(benchmark), benchmark.lastPriceDate);
        status.gold(gold.state, outcomeFirstPriceDate(gold), gold.lastPriceDate);
        this.#writeStatus(status);
        // a benchmark request of this run counts against the budget of the next one
        state.budget = session.budget().snapshot();
        try {
          state.write(settings.cacheDir, ACCOUNT);
        } catch (e) {
          if (!(e instanceof IoError)) throw e;
          logger.warning("the run state could not be saved; the next run starts with an empty state");
        }
        return "SKIPPED";
      }

      const companies = new CompanyEnrichmentCache(
        createPrivateDirectory(join(settings.cacheDir, "companies"), CACHE_DIR),
        clock,
      );
      const policy = provider.getPersistencePolicy(ACCOUNT);
      const preference: boolean | null = null;
      // a withdrawn confirmation deletes the provider data before any other work
      session.configure(policy, preference);
      companies.configure(policy, preference);
      companies.preload();

      // Under older validation rules, an attempt that ended without a usable composition may have been rejected by a
      // rule that no longer applies: it is not restored, so that fund is requested and evaluated again now instead of
      // after its 24-hour cadence. A composition that an earlier run received but did not store, because its time
      // limit or its end cut the write, is requested again instead of after the 24-hour cadence.
      const olderRules = state.validationRules < RULES_VERSION;
      for (const attempt of state.attempts) {
        if (olderRules && !attempt.noComposition && attempt.retryAt !== "-1000000000-01-01T00:00:00Z") continue;
        if (compositionMissing(store, attempt)) continue;
        // a wait of the earlier key does not hold for the new one
        if (keyChanged && instantMillis(attempt.retryAt) > instantMillis(started)) continue;
        session.coordinator().restore(ACCOUNT, attempt);
      }

      const funds = fundsOf(scope);
      const benchmarkFund = this.#benchmarkFund(benchmark.prices != null);
      const refreshes = new Map<CompositionInstrument, Refresh>();
      let pending = 0;
      let enrichment: CompanyEnrichmentService | null = null;
      if (settings.providerEnabled()) {
        // enabled before the refreshes: classification and enrichment then share one profile cache, so each company
        // profile is requested once
        enrichment = session.enableEnrichment({
          account: ACCOUNT,
          profiles: (account, isin) => provider.profile(account, isin),
          revenue: (account, isin) => provider.revenueRegions(account, isin),
          register: new GleifCompanyRegister(
            gleifTransport(providerHttp.get),
            this.#environment.registerPause,
            clock,
          ),
          registerEnabled: () => settings.registerLookup,
          cache: companies,
          executor: enrichmentPool.execute,
          scheduler: () => {
            // retries are left to the next run
          },
        });
        // a company whose answer failed waits for its backoff, also across runs
        if (!keyChanged) enrichment.restoreFailedLookups(state.failedLookups);
        const futures = new Map<CompositionInstrument, Promise<Refresh>>();
        for (const fund of funds) futures.set(fund, session.refresh(ACCOUNT, fund, false));
        // the benchmark fund's composition for the split into core and bets: the same store, cadence and budget as a
        // held fund's, but without classifying or enriching its companies: the one request of the scoreboard. A held
        // benchmark fund is refreshed above (change add-bet-scoreboard)
        if (benchmarkFund != null && !funds.some((fund) => sameInstrument(fund, benchmarkFund))) {
          futures.set(benchmarkFund, session.refreshCompositionOnly(ACCOUNT, benchmarkFund));
        }
        const watched = new Map([...futures].map(([fund, future]) => [fund, watch(future)]));
        const all = Promise.allSettled([...futures.values()]);
        if (!await within(all, deadlineMillis - Date.now())) {
          logger.info("run time limit reached; remaining lookups stay pending for the next run");
        }
        for (const [fund, future] of watched) {
          if (future.done && !future.failed) refreshes.set(fund, future.value!);
          else pending++;
        }
      }

      // constituents of stored compositions without a stored answer are looked up here, so a failure or a limit in an
      // earlier run is made good without a new composition
      const catchUp = settings.providerEnabled()
        ? await session.catchUp(ACCOUNT, funds, deadline, state.lookupBackoff)
        : { looked: 0, due: 0, held: 0, nextAttempt: null };
      if (catchUp.looked + catchUp.due + catchUp.held > 0) {
        logger.info(
          `classification catch-up: ${catchUp.looked} looked up, ${catchUp.due} left for the next run, ${catchUp.held} on hold after failures`,
        );
      }

      const retained = funds.map((fund) => session.read(ACCOUNT, fund));
      const result = calculateLookThrough(
        scope.valuation,
        retained,
        session.classifications(),
        (instrument) => session.answered(ACCOUNT, instrument),
      );
      logger.info(lookThroughDiagnostics(result));
      if (settings.providerEnabled()) {
        session.persistResolutions(
          ACCOUNT,
          result.contributions.flatMap((contribution) =>
            contribution.resolution == null ? [] : [contribution.resolution]
          ),
        );
      }

      let attributes: CompanySnapshot = emptySnapshot();
      if (enrichment != null) {
        await session.enrich(result.companies);
        await waitIdle(enrichment, deadlineMillis);
        attributes = enrichment.snapshot();
        enrichment.close();
        await waitIdle(enrichment, Date.now() + 5000);
        companies.flush();
        const keep = instantMillis(instantText(clock())) - 8 * 24 * 3_600_000;
        state.failedLookups = enrichment.failedLookups().filter((lookup) => instantMillis(lookup.retryAt) > keep);
      }
      // listings the register links to one legal entity count as one company from here on; the snapshot carries no
      // identifier with register lookups off (change merge-share-classes, design D3, D5)
      const companiesResult = result.merged(attributes.entities);

      const effective = effectiveModeDetail(policy, preference);
      const global: GlobalFacts = {
        storeState: effective.mode === "PERSISTENT" ? "PERSISTENT" : "SESSION_ONLY",
        effectiveMode: effective,
      };
      const facts = funds.map((fund) => {
        const refresh = refreshes.get(fund);
        return refresh != null
          ? fundFacts(refresh, ACCOUNT, fund, false)
          : fundFacts(session.read(ACCOUNT, fund), ACCOUNT, fund, false);
      });
      const dataStatus = presentDataStatus(
        { now: clock, zone: this.#environment.zone },
        global,
        facts,
        settings.providerEnabled(),
      );

      const suspended = session.budget().isSuspended(ACCOUNT);
      const banner = selectBanner({
        keyConfigured: settings.eulerpoolKey != null,
        accessSuspended: suspended,
        needsCompositions: funds.length > 0,
        empty: scope.valuation.positions.length === 0 && scope.valuation.diagnostics.length === 0,
        unconfirmed: settings.unconfirmedKey(),
      });

      const retryTimes = [...refreshes.values()].filter((r) => r.disposition !== "COMPLETED")
        .flatMap((r) => r.retryAt == null ? [] : [r.retryAt]);
      const nextAttempt = retryTimes.length === 0
        ? null
        : retryTimes.reduce((a, b) => instantMillis(b) < instantMillis(a) ? b : a);
      const pendingLookups = pending +
        [...refreshes.values()].filter((r) => r.disposition === "DEFERRED" || r.disposition === "BUSY").length +
        attributes.pending + catchUp.due;

      let performanceRead: PerformanceRead;
      let today: TodayFigures.Today;
      try {
        performanceRead = await this.#readPerformance(model, kindOf(model, session.classifications()), benchmark, gold);
        today = await this.#readToday(model, performanceRead);
      } catch (e) {
        if (!(e instanceof PpException)) throw e;
        // authentication and compatibility errors keep their exit status (design D8); a file closed meanwhile is 75
        status.failed(started, e.message, this.#providerState());
        this.#writeStatus(status);
        throw new Failure(ExitStatus.of(e), e.message);
      }
      const performance = performanceRead.input;
      status.performance(performance);
      status.benchmark(benchmark.state, outcomeFirstPriceDate(benchmark), benchmark.lastPriceDate);
      status.gold(gold.state, outcomeFirstPriceDate(gold), gold.lastPriceDate);
      // a pure calculation over what this run already holds; it sends no request
      const overlap = FundOverlap.of(companiesResult);
      const signals = evaluateSignals({
        periods: performance.results,
        benchmark: benchmark.prices == null ? null : { prices: benchmark.prices, periods: performance.benchmarks },
        trades: performanceRead.trades,
        securities: scope.valuation,
        lookThrough: companiesResult,
        overlap,
      });
      status.signals(signals);
      logger.info(signalsSummary(signals));
      const overlaps = this.#benchmarkOverlaps(session, scope, benchmarkFund, retained, attributes);
      const strategy = await this.#strategy(
        performanceRead,
        benchmark,
        kindOf(model, session.classifications()),
        model,
        session.budget(),
        providerHttp,
        overlaps,
      );
      const leader = await this.#benchmarkLeader(
        provider,
        session.budget(),
        benchmark.prices != null,
        benchmarkFund == null ? null : composition(session.read(ACCOUNT, benchmarkFund)),
      );
      // the positions for "What should I do?" (change add-action-plan)
      const positions = positionsOf(
        model.holdings,
        model.instruments,
        performanceRead.bets?.returns ?? null,
        PriceHighs.read(settings.cacheDir),
      );
      const input: PageInput = {
        positions,
        today,
        generatedAt: instantText(clock()),
        zone: this.#environment.zone,
        fileLabel: model.file.label,
        result: companiesResult,
        attributes,
        dataStatus,
        banner,
        provider: this.#providerState(),
        overlap,
        accountCash: scope.accountCash,
        unsupportedHoldingTypes: scope.unsupportedHoldingTypes,
        pendingLookups,
        nextAttempt,
        version: VERSION,
        budget: settings.providerEnabled() ? session.budget().usage() : null,
        performance,
        signals,
        strategy,
        limits: settings.limits,
        benchmarkLeader: leader,
        benchmark: this.#benchmarkLookThrough(session, scope, benchmarkFund, attributes),
      };
      try {
        // the new page as index.html and today's page beside it; without the web build today's page alone
        const template = this.#environment.template === undefined ? newPageTemplate() : this.#environment.template;
        const besideNewPage = writePageData(outputDir, input, template);
        if (!besideNewPage) {
          logger.info(`this build has no new page, so ${MAIN_PAGE} is the classic page`);
          try {
            Deno.removeSync(join(outputDir, CLASSIC));
          } catch (e) {
            if (!(e instanceof Deno.errors.NotFound)) throw new IoError("cannot remove the classic page");
          }
        }
        (this.#environment.classic === undefined ? CLASSIC_WRITER : this.#environment.classic)?.write(
          outputDir,
          input,
          besideNewPage,
        );
      } catch (e) {
        if (!(e instanceof IoError)) throw e;
        status.failed(started, `cannot write the page to ${OUTPUT_DIR}`, this.#providerState());
        this.#writeStatus(status);
        throw new Failure(
          ExitStatus.CANT_CREATE,
          `cannot write the page to the output directory (${OUTPUT_DIR}): ${simpleName(e)}`,
        );
      }

      // Lookups cut by the time limit still run: stop them before the state is taken, so that no late answer changes a
      // cache after the state that describes it is written.
      await stop(interrupt, providerPool, enrichmentPool);

      // what the next run needs
      state.budget = session.budget().snapshot();
      state.attempts = session.coordinator().attempts(ACCOUNT);
      state.validationRules = RULES_VERSION;
      state.fingerprint = fingerprint;
      let due = nextDue(started, refreshes, pendingLookups);
      if (catchUp.nextAttempt != null && instantMillis(catchUp.nextAttempt) > instantMillis(due)) {
        due = catchUp.nextAttempt;
      }
      state.nextDueAt = due;
      try {
        state.write(settings.cacheDir, ACCOUNT);
      } catch (e) {
        if (!(e instanceof IoError)) throw e;
        logger.warning("the run state could not be saved; the next run starts with an empty state");
      }
      if (!PriceHighs.write(settings.cacheDir, highsOf(positions))) {
        logger.warning("the highest prices could not be saved; the next run starts from the price history");
      }
      status.written(started, instantText(clock()), this.#providerState(), pendingLookups, nextAttempt);
      if (settings.providerEnabled()) status.budget(session.budget().usage());
      this.#writeStatus(status);
      logger.info(providerHttp.summary());
      const usage = session.budget().usage();
      logger.info(
        `wrote ${MAIN_PAGE}: ${funds.length} instruments looked at, ${providerHttp.count()} provider and register requests, ${pendingLookups} lookups pending, budget ${usage.used} of ${usage.capacity} units used`,
      );
      if (settings.providerEnabled() && usage.used >= usage.capacity) {
        logger.warning(
          `the provider request budget (LENS_REQUEST_BUDGET) is used up; remaining lookups wait until units free up${
            usage.oldestExpiresAt == null ? "" : ` at ${usage.oldestExpiresAt}`
          }`,
        );
      }
      if (settings.unconfirmedKey()) logger.warning(unconfirmedWarning());
      return "WRITTEN";
    } finally {
      await stop(interrupt, providerPool, enrichmentPool);
    }
  }

  /**
   * Brings the benchmark prices up to date within the run time limit and the shared request budget. The refresher
   * decides by its own day rule whether it requests anything; it never throws.
   */
  async #refreshBenchmark(
    isin: string | null,
    reportingCurrency: string,
    cache: BenchmarkCache,
    budget: CompositionRequestBudget,
    http: CountingHttpGet,
    deadlineMillis: number,
  ): Promise<BenchmarkOutcome> {
    const settings = this.#settings;
    const source = new EulerpoolBenchmarkSource(
      ACCOUNT,
      (account) => Promise.resolve(this.#key(account)),
      transport(http.get),
      this.#environment.clock,
      () => settings.localStorageConfirmed,
      budget,
    );
    const refresher = new BenchmarkRefresher(source, cache, this.#environment.clock);
    const work = refresher.refresh(
      isin,
      reportingCurrency,
      settings.eulerpoolKey != null,
      settings.localStorageConfirmed,
    );
    let outcome: BenchmarkOutcome | null = null;
    const finished = work.then((value) => {
      outcome = value;
      return true;
    }, (e: unknown) => {
      logger.fine(`the benchmark refresh failed ${e instanceof Error ? e.name : "Error"}`);
      return false;
    });
    const timely = await within(finished, deadlineMillis - Date.now());
    if (!timely) logger.info("run time limit reached; the benchmark prices are not refreshed");
    if (timely && outcome != null) return outcome;
    // fall back to what is cached, as the refresher does after a failed request
    const cached = isin == null ? null : cache.load(isin, reportingCurrency);
    return cached != null
      ? {
        state: "STALE" as BenchmarkState,
        lastPriceDate: cachedLastPriceDate(cached),
        prices: toPrices(cached),
        name: cached.name != null && cached.name !== "" ? cached.name : null,
      }
      : { state: "UNAVAILABLE" as BenchmarkState, lastPriceDate: null, prices: null, name: null };
  }

  /**
   * Reads the trades and, for each available period, the portfolio and instrument performance, and compares with the
   * benchmark when prices exist. A PP error other than authentication or compatibility ends in a failed performance
   * state with a short reason, never in a failed run (design D8).
   */
  async #readPerformance(
    model: PpModel,
    kindOf: (uuid: string) => InstrumentKind,
    benchmark: BenchmarkOutcome,
    gold: BenchmarkOutcome,
  ): Promise<PerformanceRead> {
    const settings = this.#settings;
    const currency = model.holdings.reportingCurrency;
    const date = model.holdings.date;
    // the periods close on the day the portfolio and its yardsticks both have prices for (change comparison-date, D1,
    // D2); open lots stay on the valuation date, PP gives their value only for it
    const goldCompared = benchmark.prices != null && settings.benchmark != null && settings.gold != null &&
      gold.prices != null;
    const compared = comparisonDate(
      date,
      benchmark.prices?.lastUsableDate() ?? null,
      goldCompared ? gold.prices!.lastUsableDate() : null,
    );
    const client = new PpClient(settings.ppUrl, settings.ppToken!, this.#environment.http);
    const file = model.file.id;
    try {
      const trades = await client.trades(file, currency);
      const firstTrade = firstTradeDate(trades);
      // prices that end before the first trade leave nothing to compare: the returns then run to the valuation date
      const closing = firstTrade != null && compared < firstTrade ? date : compared;
      if (closing < date) logger.info(`performance: compared up to ${closing}, the newest price day of the yardsticks`);
      const periods = periodsOf(closing, firstTrade);
      if (periods.length === 0) {
        logger.info("performance: no trades in the file, no period evaluated");
        return {
          input: without(
            "NO_TRADES",
            null,
            currency,
            benchmark.state,
            benchmark.lastPriceDate,
            settings.benchmark,
            benchmark.name,
          ),
          trades,
          monthly: null,
          bets: null,
        };
      }
      const results: PeriodResult[] = [];
      for (const period of periods) {
        if (!period.available) continue;
        const performance = await client.performance(file, period.opening, period.closing, currency);
        const instruments = await client.instrumentPerformance(file, period.opening, period.closing, currency);
        results.push(analyse(period, performance, instruments, trades, kindOf));
      }
      // since the first trade the yardsticks are compared from their first common price day when it is later (change
      // comparison-start, design D1, D2): one more read of that window, with its instruments
      const since = periods.find((p) => p.kind === "SINCE_FIRST_TRADE" && p.available);
      const start = since == null ? null : comparisonStart(
        since.opening,
        since.closing,
        outcomeFirstPriceDate(benchmark),
        goldCompared ? outcomeFirstPriceDate(gold) : null,
      );
      let comparedWindow: PeriodResult | null = null;
      if (start != null) {
        const window: Period = { kind: "SINCE_FIRST_TRADE", opening: start, closing, available: true };
        const performance = await client.performance(file, window.opening, window.closing, currency);
        const instruments = await client.instrumentPerformance(file, window.opening, window.closing, currency);
        comparedWindow = analyse(window, performance, instruments, trades, kindOf);
        logger.info(`performance: compared with the yardsticks since ${start}, their first common price day`);
      }
      // the portfolio before taxes from short intervals, only with prices to compare with (change benchmark-best-
      // practice, design D2); a recalculation reads them again, because a changed file can change any of them
      const intervals = benchmark.prices != null
        ? await this.#intervals(client, file, currency, periods, closing, date, start)
        : NO_INTERVALS;
      const monthly = intervals.returns;
      const dividends = intervals.dividends;
      const comparisons = benchmark.prices != null
        ? results.map((result) => compare(result, comparedWindow, benchmark.prices!, monthly, dividends))
        : [];
      // the gap per stretch of each period for "What drove it?" (change add-new-page-drove-view, D2)
      const stretches = benchmark.prices != null
        ? await this.#stretches(
          client,
          file,
          currency,
          results,
          start,
          trades,
          kindOf,
          benchmark.prices,
          monthly,
          dividends,
        )
        : [];
      const openLots = benchmark.prices != null ? BenchmarkComparison.openLots(trades, benchmark.prices, date) : [];
      // gold on the same basis, and the growth of 100 per period for the lead card chart (lead-chart-and-gold)
      const goldInput: Gold | null = benchmark.prices != null && settings.benchmark != null && settings.gold != null
        ? {
          id: settings.gold,
          name: gold.name,
          state: gold.state,
          lastPriceDate: gold.lastPriceDate,
          comparisons: gold.prices != null
            ? results.map((result) => compare(result, comparedWindow, gold.prices!, monthly, dividends))
            : [],
        }
        : null;
      const growth: Growth[] = [];
      if (monthly != null && benchmark.prices != null) {
        for (const result of results) {
          const points = monthly.growth(result.period.opening, result.period.closing, benchmark.prices, gold.prices);
          if (points.length > 0) growth.push({ kind: result.period.kind, points });
        }
      }
      const sinceResult = results.find((r) => r.period.kind === "SINCE_FIRST_TRADE") ?? null;
      const prices = benchmark.prices;
      const risk = monthly != null && prices != null ? monthlyRisk(monthly.months(prices)) : null;
      const input: PerformanceInput = {
        state: "OK",
        failure: null,
        reportingCurrency: currency,
        periods,
        results,
        benchmarkState: benchmark.state,
        benchmarkLastPriceDate: benchmark.lastPriceDate,
        benchmarks: comparisons,
        openLots,
        tradeWarnings: trades.warnings.length,
        benchmarkId: settings.benchmark,
        benchmarkName: benchmark.name,
        taxRate: taxRateOf(settings.taxRate, sinceResult),
        gold: goldInput,
        growth,
        valuationDate: closing < date ? date : null,
        comparisonStart: start,
        // the tracking error of the Strategy view, from the same monthly returns (change add-excess-levels)
        trackingError: risk == null ? null : risk.trackingError,
        stretches,
      };
      logger.info(
        `performance: ${results.length} periods evaluated, ${
          instrumentCount(input)
        } instruments, ${trades.warnings.length} trade warnings, benchmark ${dashed(benchmark.state)}`,
      );
      return {
        input,
        trades,
        monthly,
        bets: { compared: comparedWindow, dividends, returns: intervals.instruments },
      };
    } catch (e) {
      if (!(e instanceof PpException)) throw e;
      if (isFatalPp(e)) throw e;
      const reason = `Portfolio Performance could not deliver the performance data (${dashed(e.kind)})`;
      logger.warning(`performance: ${reason}`);
      return {
        input: without(
          "FAILED",
          reason,
          currency,
          benchmark.state,
          benchmark.lastPriceDate,
          settings.benchmark,
          benchmark.name,
        ),
        trades: { reportingCurrency: currency, valuationDate: date, items: [], warnings: [] },
        monthly: null,
        bets: null,
      };
    }
  }

  /**
   * The figures of "Today" (change add-today-view), which run to the valuation date whatever the comparison date is: the
   * gains per period, the trades with their costs and the holdings of earlier days, GET only. What PP cannot deliver is
   * missing on the page; the value and the prices need no further request. It never fails the run, except for an
   * authentication or compatibility error.
   */
  async #readToday(model: PpModel, read: PerformanceRead): Promise<TodayFigures.Today> {
    const { holdings } = model;
    const { date, reportingCurrency: currency } = holdings;
    const value = TodayFigures.securitiesValue(holdings);
    const priceDay = TodayFigures.lastPriceDay(holdings);
    const started = performance.now();
    const client = new PpClient(this.#settings.ppUrl, this.#settings.ppToken!, this.#environment.http);
    const file = model.file.id;
    let requests = 0;
    const ask = async <T>(request: () => Promise<T>): Promise<T | null> => {
      requests++;
      try {
        return await request();
      } catch (e) {
        if (!(e instanceof PpException) || isFatalPp(e)) throw e;
        return null;
      }
    };
    const trades = await ask(() => client.trades(file, currency, "included"));
    const firstTrade = trades == null ? null : firstTradeDate(trades);
    const figures = { date, value, lastPriceDay: priceDay, firstTrade };
    const noReturn = { rate: null, missing: "NO_DATA" as const };
    if (firstTrade == null || firstTrade > date) {
      const known = TodayFigures.holdingsOf(holdings, priceDay, null, null);
      return { ...figures, periods: [], parts: null, yearly: noReturn, series: [], holdings: known };
    }
    const windows = TodayFigures.windowsOf(date, priceDay, firstTrade);
    const gains = new Map<TodayFigures.TodayPeriodKind, InstrumentPerformances>();
    const periods: TodayFigures.TodayPeriod[] = [];
    for (const window of windows) {
      const answer = await ask(() => client.instrumentGains(file, window.opening, date, currency));
      if (answer == null) continue;
      gains.set(window.kind, answer);
      periods.push(TodayFigures.periodOf(window, answer));
    }
    const all = gains.get("ALL") ?? null;
    const since = periods.find((p) => p.kind === "ALL") ?? null;
    const parts = all == null ? null : TodayFigures.partsOf(all);
    let flows: TodayFigures.MoneyFlow[] | null = null;
    if (since != null && parts != null) {
      const dividends = parts.dividends.isZero()
        ? []
        : await this.#dividendsUntil(date, since.opening, read, ask, client, file, currency);
      flows = TodayFigures.flowsOf(trades!, dividends, since, parts, date);
    }
    const values: { date: string; value: Dec }[] = [];
    let failures = 0;
    for (const day of TodayFigures.seriesDays(date, firstTrade, windows)) {
      const past = await ask(() => client.holdingsOn(file, day, currency));
      // a PP that cannot answer several days in a row will not answer the others either
      if (past == null && ++failures === 3) break;
      if (past == null) continue;
      failures = 0;
      values.push({ date: day, value: TodayFigures.securitiesValue(past) });
    }
    values.push({ date, value });
    logger.info(
      `today: ${periods.length} periods and ${values.length} days read with ${requests} requests in ${
        Math.round(performance.now() - started)
      } ms`,
    );
    return {
      ...figures,
      periods,
      parts,
      yearly: since == null ? noReturn : TodayFigures.yearlyReturn(flows, value, date),
      series: TodayFigures.seriesOf(values, flows),
      holdings: TodayFigures.holdingsOf(holdings, priceDay, gains.get("DAY") ?? null, all),
    };
  }

  /**
   * The dated dividends from the first trade to the valuation date: those the comparison read, up to its last day, and
   * the rest per month, or per quarter when nothing was compared.
   */
  async #dividendsUntil(
    date: string,
    first: string,
    read: PerformanceRead,
    ask: <T>(request: () => Promise<T>) => Promise<T | null>,
    client: PpClient,
    file: string,
    currency: string,
  ): Promise<Dividend[]> {
    const known = read.monthly == null ? null : [...read.bets!.dividends.values()].flat();
    const dividends: Dividend[] = known ?? [];
    let from = known == null ? first : read.input.periods[0].closing;
    while (from < date) {
      const to = minDate(plusMonths(from, known == null ? 3 : 1), date);
      const opening = from;
      const income = await ask(() => client.instrumentIncome(file, opening, to, currency));
      if (income != null) dividends.push(...dividendsOf(income, to).values());
      from = to;
    }
    return dividends;
  }

  /**
   * The money comparison per stretch of each period (change add-new-page-drove-view, design D2): one performance and
   * one instrument performance request per distinct stretch, both GET; periods share the stretches they have in common.
   * Since the first trade the stretches open on the comparison start when it is later. A stretch PP cannot answer is
   * left out and the other stretches of its period are marked partial; it never fails the run.
   */
  async #stretches(
    client: PpClient,
    file: string,
    currency: string,
    results: readonly PeriodResult[],
    start: string | null,
    trades: Trades,
    kindOf: (uuid: string) => InstrumentKind,
    prices: BenchmarkPrices,
    monthly: MonthlyReturns | null,
    dividends: ReadonlyMap<string, readonly Dividend[]>,
  ): Promise<PeriodStretches[]> {
    const answered = new Map<string, BenchmarkComparison.BeforeTax | null>();
    const out: PeriodStretches[] = [];
    let missing = 0;
    for (const result of results) {
      const period = result.period;
      const opening = period.kind === "SINCE_FIRST_TRADE" && start != null ? start : period.opening;
      let found: Stretch[] = [];
      let gap = false;
      for (const window of stretchesOf(opening, period.closing)) {
        const key = JSON.stringify([window.opening, window.closing]);
        let money = answered.get(key);
        if (money === undefined) {
          // a stretch that is a whole period, like the current year, reuses that period's answer
          const same = results.find((r) => r.period.opening === window.opening && r.period.closing === window.closing);
          money = same != null
            ? BenchmarkComparison.compare(same, prices, monthly, dividends).beforeTax
            : await this.#stretch(
              client,
              file,
              currency,
              period.kind,
              window,
              trades,
              kindOf,
              prices,
              monthly,
              dividends,
            );
          answered.set(key, money);
          if (money == null) missing++;
        }
        if (money == null) {
          gap = true;
          continue;
        }
        found.push({
          kind: window.kind,
          opening: window.opening,
          closing: window.closing,
          difference: BenchmarkComparison.difference(money),
          partial: BenchmarkComparison.coverage(money).lt(STRETCH_COVERAGE),
        });
      }
      if (gap) found = found.map((s) => ({ ...s, partial: true }));
      out.push({ kind: period.kind, stretches: found });
    }
    logger.info(
      `performance: ${answered.size} stretches compared${
        missing > 0 ? `, ${missing} without an answer from Portfolio Performance` : ""
      }`,
    );
    return out;
  }

  /** The money comparison of one stretch; null when PP cannot answer or nothing can be compared. */
  async #stretch(
    client: PpClient,
    file: string,
    currency: string,
    kind: Period["kind"],
    window: { readonly opening: string; readonly closing: string },
    trades: Trades,
    kindOf: (uuid: string) => InstrumentKind,
    prices: BenchmarkPrices,
    monthly: MonthlyReturns | null,
    dividends: ReadonlyMap<string, readonly Dividend[]>,
  ): Promise<BenchmarkComparison.BeforeTax | null> {
    try {
      const performance = await client.performance(file, window.opening, window.closing, currency);
      const instruments = await client.instrumentPerformance(file, window.opening, window.closing, currency);
      const period: Period = { kind, opening: window.opening, closing: window.closing, available: true };
      const result = analyse(period, performance, instruments, trades, kindOf);
      return BenchmarkComparison.compare(result, prices, monthly, dividends).beforeTax;
    } catch (e) {
      if (!(e instanceof PpException)) throw e;
      if (isFatalPp(e)) throw e;
      return null;
    }
  }

  /**
   * One performance GET and one income GET per interval between the boundaries since the first trade: the monthly grid
   * on the valuation date's day, every 31 December and every period opening. An interval PP cannot deliver stays out,
   * so the periods and months that need it fall back or are left out; an interval whose income PP cannot deliver adds
   * no dividends. From the comparison start on, one more GET per interval reads the instruments' returns for the bets
   * (GET only, local). Nothing without the period since the first trade.
   */
  async #intervals(
    client: PpClient,
    file: string,
    currency: string,
    periods: readonly Period[],
    closing: string,
    today: string,
    start: string | null,
  ): Promise<Intervals> {
    const since = periods.find((p) => p.kind === "SINCE_FIRST_TRADE" && p.available);
    if (since == null) return NO_INTERVALS;
    const first = since.opening;
    const openings = periods.filter((p) => p.available).map((p) => p.opening);
    // the compared window opens on a boundary too, so its return before taxes is linked from whole intervals
    if (start != null) openings.push(start);
    const bounds = boundaries(first, closing, openings);
    const intervals: Interval[] = [];
    const dividends = new Map<string, Dividend[]>();
    const instrumentIntervals = [];
    const windowOpening = start ?? first;
    let missingIncome = 0;
    for (let i = 1; i < bounds.length; i++) {
      const from = bounds[i - 1];
      const to = bounds[i];
      if (!(from < windowOpening)) {
        try {
          instrumentIntervals.push(intervalOf(await client.instrumentReturns(file, from, to, currency)));
        } catch (e) {
          if (!(e instanceof PpException)) throw e;
          if (isFatalPp(e)) throw e;
        }
      }
      try {
        const p = await client.performance(file, from, to, currency);
        const b = p.breakdown;
        intervals.push({
          opening: from,
          closing: to,
          ttwror: p.ttwror,
          openingValue: b.openingValue,
          netDeposits: b.netDeposits,
          taxes: b.taxes,
        });
      } catch (e) {
        if (!(e instanceof PpException)) throw e;
        if (isFatalPp(e)) throw e;
      }
      try {
        const income = await client.instrumentIncome(file, from, to, currency);
        for (const [uuid, dividend] of dividendsOf(income, to)) {
          const list = dividends.get(uuid);
          if (list == null) dividends.set(uuid, [dividend]);
          else list.push(dividend);
        }
      } catch (e) {
        if (!(e instanceof PpException)) throw e;
        if (isFatalPp(e)) throw e;
        missingIncome++;
      }
    }
    // from the comparison date to today, so the price history of the positions reaches today's price
    if (closing < today) {
      try {
        instrumentIntervals.push(intervalOf(await client.instrumentReturns(file, closing, today, currency)));
      } catch (e) {
        if (!(e instanceof PpException)) throw e;
        if (isFatalPp(e)) throw e;
      }
    }
    if (missingIncome > 0) logger.warning(`performance: ${missingIncome} intervals without dividend data`);
    return {
      returns: new MonthlyReturns(first, closing, intervals),
      dividends,
      instruments: new InstrumentReturns(instrumentIntervals),
    };
  }

  /**
   * The strategy check over the period since the first trade (change strategy-check): the TERs of the held funds and
   * the benchmark from the provider profile, cached and asked again at most every 30 days, the yearly returns read with
   * the performance and the benchmark prices. Null without that period. It never fails the run.
   */
  async #strategy(
    read: PerformanceRead,
    benchmark: BenchmarkOutcome,
    kindOf: (uuid: string) => InstrumentKind,
    model: PpModel,
    budget: CompositionRequestBudget,
    http: CountingHttpGet,
    overlaps: ReadonlyMap<string, Dec> | null,
  ): Promise<StrategyResult | null> {
    const input = read.input;
    const history = input.results.find((r) => r.period.kind === "SINCE_FIRST_TRADE");
    if (history == null) return null;
    try {
      const isinByUuid = new Map<string, string>();
      for (const instrument of model.instruments) {
        if (instrument.isin != null) isinByUuid.set(instrument.uuid, instrument.isin);
      }
      const fundIsins = new Map<string, string>();
      for (const item of history.instruments) {
        const uuid = item.performance.uuid;
        if (kindOf(uuid) === "FUND" && isinByUuid.has(uuid)) fundIsins.set(uuid, isinByUuid.get(uuid)!);
      }
      const ters = await this.#fundCosts(new Set(fundIsins.values()), budget, http);
      const funds = new Map<string, Dec | null>();
      for (const [uuid, isin] of fundIsins) funds.set(uuid, ters.get(isin)?.ter ?? null);
      const benchmarkTer = this.#settings.benchmark == null ? null : ters.get(this.#settings.benchmark)?.ter ?? null;
      const value = history.instruments.reduce(
        (sum, i) => sum.plus(i.performance.valuation?.closingValue ?? new Dec(0)),
        new Dec(0),
      );
      const result = evaluateStrategy({
        history,
        trades: read.trades.items,
        rate: input.taxRate,
        funds,
        benchmarkTer,
        monthly: read.monthly,
        prices: benchmark.prices,
        securitiesValue: value,
        sinceFirst: sinceFirst(input),
        comparisonStart: input.comparisonStart,
      });
      return withBets(result, this.#scoreboard(read, history, benchmark, isinByUuid, overlaps));
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      logger.warning(`strategy check: left out (${e.constructor.name})`);
      return null;
    }
  }

  /**
   * The scoreboard of the core and the bets over the comparison since the comparison start (change add-bet-scoreboard):
   * the mirror of that window grouped by the split. Null without benchmark prices or a compared instrument; it never
   * fails the run.
   */
  #scoreboard(
    read: PerformanceRead,
    history: PeriodResult,
    benchmark: BenchmarkOutcome,
    isinByUuid: ReadonlyMap<string, string>,
    overlaps: ReadonlyMap<string, Dec> | null,
  ): Scoreboard | null {
    if (benchmark.prices == null || read.bets == null) return null;
    try {
      const data = read.bets;
      const window = data.compared ?? history;
      const mirror = tradeMirror(window, data.dividends, benchmark.prices);
      const candidates: Candidate[] = mirror.compared.map((c) => ({
        uuid: c.instrument.performance.uuid,
        name: c.instrument.performance.name,
        isin: isinByUuid.get(c.instrument.performance.uuid) ?? null,
        fund: c.instrument.kind === "FUND",
      }));
      const split = betSplit(candidates, this.#settings.bets, this.#settings.benchmark, overlaps);
      return betScoreboard(mirror, window.period, split, data.returns, benchmark.prices);
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      logger.warning(`bet scoreboard: left out (${e.constructor.name})`);
      return null;
    }
  }

  /**
   * The benchmark fund as a source row, when its composition is needed for the split: with benchmark prices, a
   * confirmed provider key and no `LENS_CORE`, which replaces the measure (change add-bet-scoreboard).
   */
  #benchmarkFund(prices: boolean): CompositionInstrument | null {
    const settings = this.#settings;
    if (!prices || !settings.providerEnabled() || settings.bets.core != null) return null;
    return settings.benchmark == null
      ? null
      : { label: settings.benchmark, identifiers: { [ISIN]: settings.benchmark } };
  }

  /**
   * The weight each held fund shares with the benchmark's composition, by ISIN (change add-bet-scoreboard, design D1):
   * the benchmark fund is one more position in the look-through, so the overlap is measured the way the Funds view
   * measures it, share classes of one company counted together. A pure calculation over what the run already holds; it
   * sends no request. Null when the benchmark's composition is not available.
   */
  #benchmarkOverlaps(
    session: LookThroughSession,
    scope: Scope,
    benchmarkFund: CompositionInstrument | null,
    retained: readonly RefreshSnapshot[],
    attributes: CompanySnapshot,
  ): ReadonlyMap<string, Dec> | null {
    if (benchmarkFund == null) return null;
    try {
      const snapshot = session.read(ACCOUNT, benchmarkFund);
      if (snapshot.usableComposition == null && snapshot.unverifiedComposition == null) return null;
      const all = [...retained, snapshot];
      const valuation = scope.valuation;
      const currency = valuation.valuedSubset.currencyCode;
      const isin = benchmarkFund.identifiers[ISIN];
      const held: HeldInstrument = {
        uuid: BENCHMARK_UUID,
        name: "Benchmark",
        currencyCode: currency,
        identifiers: { [ISIN]: isin },
      };
      const positions = [...valuation.positions];
      const weight = money(currency, 100 * FACTOR);
      positions.push({ security: held, shares: new Dec(1), value: weight });
      const combined = new SecuritiesValuation(
        valuation.date,
        positions,
        valuation.diagnostics,
        money(currency, valuation.valuedSubset.amount + weight.amount),
      );
      const result = calculateLookThrough(
        combined,
        all,
        session.classifications(),
        (instrument) => session.answered(ACCOUNT, instrument),
      ).merged(attributes.entities);
      return betOverlaps(FundOverlap.of(result), BENCHMARK_UUID);
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      logger.warning(`benchmark overlap: left out (${e.constructor.name})`);
      return null;
    }
  }

  /**
   * The look-through of the benchmark fund alone, from the composition the run already holds for the split into core
   * and bets (change add-new-page-own-view, design D1): the page data takes each held company's weight in the benchmark
   * and the benchmark's split from it. A pure calculation; it sends no request and looks up nothing.
   */
  #benchmarkLookThrough(
    session: LookThroughSession,
    scope: Scope,
    benchmarkFund: CompositionInstrument | null,
    attributes: CompanySnapshot,
  ): LookThroughResult | null {
    if (benchmarkFund == null) return null;
    try {
      const snapshot = session.read(ACCOUNT, benchmarkFund);
      if (snapshot.usableComposition == null && snapshot.unverifiedComposition == null) return null;
      const valuation = scope.valuation;
      const currency = valuation.valuedSubset.currencyCode;
      const isin = benchmarkFund.identifiers[ISIN];
      const held: HeldInstrument = {
        uuid: BENCHMARK_UUID,
        name: "Benchmark",
        currencyCode: currency,
        identifiers: { [ISIN]: isin },
      };
      const weight = money(currency, 100 * FACTOR);
      const alone = new SecuritiesValuation(
        valuation.date,
        [{ security: held, shares: new Dec(1), value: weight }],
        valuation.diagnostics,
        weight,
      );
      return calculateLookThrough(
        alone,
        [snapshot],
        session.classifications(),
        (instrument) => session.answered(ACCOUNT, instrument),
      ).merged(attributes.entities);
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      logger.warning(`benchmark look-through: left out (${e.constructor.name})`);
      return null;
    }
  }

  /**
   * The TERs of the given funds and of the benchmark: from the cache when asked less than 30 days ago, else from the
   * provider profile when a key and the local storage confirmation are set. Without the confirmation the cache is
   * deleted, like the other provider data.
   */
  async #fundCosts(
    isins: ReadonlySet<string>,
    budget: CompositionRequestBudget,
    http: CountingHttpGet,
  ): Promise<Map<string, CostEntry>> {
    const settings = this.#settings;
    const cache = new FundCostCache(settings.cacheDir);
    if (!settings.localStorageConfirmed) {
      cache.delete();
      return new Map();
    }
    const entries = cache.load();
    const wanted = new Set(isins);
    if (settings.benchmark != null) wanted.add(settings.benchmark);
    const today = instantText(this.#environment.clock()).substring(0, 10);
    let changed = false;
    if (settings.eulerpoolKey != null) {
      const source = new EulerpoolBenchmarkSource(
        ACCOUNT,
        (account) => Promise.resolve(this.#key(account)),
        transport(http.get),
        this.#environment.clock,
        () => settings.localStorageConfirmed,
        budget,
      );
      for (const isin of [...wanted].sort()) {
        const known = entries.get(isin);
        if (known != null && costFresh(known, today)) continue;
        try {
          entries.set(isin, { ter: (await source.profile(isin)).ter, fetched: today });
          changed = true;
        } catch (e) {
          // asked again with the next run; a known value stays in use
          if (!(e instanceof BenchmarkFailure)) throw e;
        }
      }
    }
    if (changed) {
      try {
        cache.store(entries);
      } catch (e) {
        if (!(e instanceof IoError)) throw e;
        logger.warning("fund costs: the cache could not be written");
      }
    }
    return entries;
  }

  /**
   * The largest constituent of the benchmark fund (change risk-budget, design D4): from the cache when asked less than
   * 30 days ago, else with one composition request under a budget permit, validated, without looking up its
   * constituents. Only the derived name and weight is kept. Without the confirmation the cache is deleted and nothing is
   * requested. It never fails the run.
   */
  async #benchmarkLeader(
    provider: EulerpoolFundCompositionProvider,
    budget: CompositionRequestBudget,
    prices: boolean,
    stored: FundComposition | null,
  ): Promise<LeaderCompany | null> {
    const settings = this.#settings;
    const cache = new BenchmarkLeaderCache(settings.cacheDir);
    if (!settings.localStorageConfirmed || settings.benchmark == null) {
      cache.delete();
      return null;
    }
    // the risk budget is shown only with benchmark prices, so only then is the composition asked
    if (!prices) return null;
    const isin = settings.benchmark;
    const today = instantText(this.#environment.clock()).substring(0, 10);
    const known = cache.load();
    if (known != null && leaderFresh(known, isin, today)) return known.leader;
    const kept = known != null && known.isin === isin ? known.leader : null;
    // the composition the split into core and bets keeps in the store is the same answer: no second request
    if (stored != null) {
      const largestOfStored = largest(stored);
      try {
        cache.store({ isin, leader: largestOfStored, fetched: today });
      } catch (e) {
        if (!(e instanceof IoError)) throw e;
        logger.warning("benchmark composition: the largest company could not be kept");
      }
      return largestOfStored;
    }
    if (settings.eulerpoolKey == null || !budget.acquirePermit(ACCOUNT, 1)) return kept;
    try {
      const fund: CompositionInstrument = { label: isin, identifiers: { [ISIN]: isin } };
      const answer = await provider.getComposition(ACCOUNT, fund);
      budget.record(ACCOUNT, answer);
      let leader: LeaderCompany | null;
      switch (answer.status) {
        // accepted like a held fund's: validated, or arithmetically sound and then shown as unverified
        case "RECEIVED": {
          const c = answer.composition;
          leader = c != null && (isUsable(validate(c)) || isUsable(validateArithmetic(c))) ? largest(c) : null;
          break;
        }
        case "UNAVAILABLE":
        case "UNSUPPORTED":
          leader = null;
          break;
        default:
          // asked again with the next run; a known answer stays in use
          return kept;
      }
      cache.store({ isin, leader, fetched: today });
      return leader;
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      logger.warning(`benchmark composition: left out (${simpleName(e)})`);
      return kept;
    }
  }

  #providerState(): ProviderState {
    if (this.#settings.eulerpoolKey == null) return "NO_KEY";
    return this.#settings.localStorageConfirmed ? "ENABLED" : "UNCONFIRMED";
  }

  #key(account: ProviderAccount): string | null {
    return account.providerId === ACCOUNT.providerId && account.accountId === ACCOUNT.accountId &&
        this.#settings.providerEnabled()
      ? this.#settings.eulerpoolKey
      : null;
  }

  async #readPortfolio(): Promise<PpModel> {
    const settings = this.#settings;
    const client = new PpClient(settings.ppUrl, settings.ppToken!, this.#environment.http);
    const version = await client.version();
    if (Number(version.apiVersion.split(".", 1)[0]) !== 1) {
      throw new PpException(
        "INCOMPATIBLE",
        `Portfolio Performance offers REST API version ${version.apiVersion}; this Lens version needs 1.x`,
      );
    }
    const file = this.selectFile(await client.files());
    const holdings = await client.holdings(file.id, settings.reportingCurrency);
    const instruments = await client.instruments(file.id);
    logger.info(
      `read ${holdings.items.length} holdings and ${instruments.length} instruments (PP REST API ${version.apiVersion})`,
    );
    return { file, holdings, instruments };
  }

  selectFile(files: readonly PpFile[]): PpFile {
    const settings = this.#settings;
    if (settings.ppFile != null) {
      const wanted = settings.ppFile;
      const matches = files.filter((f) => f.id === wanted || f.alias === wanted);
      if (matches.length === 1) return matches[0];
      if (matches.length > 1) {
        throw new PpException(
          "AMBIGUOUS_ALIAS",
          "The configured alias matches several files. Configure the file id instead.",
        );
      }
      throw new PpException(
        "FILE_NOT_OPEN",
        `The file configured in LENS_PP_FILE is not open and enabled in PP. Enabled files: ${describe(files)}`,
      );
    }
    if (files.length === 1) return files[0];
    if (files.length === 0) {
      throw new PpException("FILE_NOT_OPEN", "No file is open and enabled for the REST API in PP.");
    }
    throw new PpException(
      "FILE_SELECTION",
      `Several files are enabled in PP; set LENS_PP_FILE to one of: ${describe(files)}`,
    );
  }

  /**
   * SHA-256 over everything that changes the page except the clock: the holdings report, the instrument identifiers,
   * the non-secret settings and the Lens version.
   */
  async fingerprint(
    model: PpModel,
    benchmarkDay: string | null = null,
    goldDay: string | null = null,
  ): Promise<string> {
    const holdings = model.holdings;
    let text = `${holdings.date}|${holdings.reportingCurrency}|${model.file.id}|${model.file.label}\n`;
    const items = [...holdings.items].sort((a, b) => compareText(a.type + a.uuid, b.type + b.uuid));
    for (const h of items) {
      text += `${h.type}|${h.uuid}|${h.name}|${
        h.shares == null ? "" : h.shares.toFixed()
      }|${h.valuation.value.toFixed()}|${h.valuation.currency}|${
        h.price == null ? "" : h.price.value.toFixed() + h.price.currency + (h.price.date ?? "")
      }|${h.localValuation == null ? "" : h.localValuation.value.toFixed() + h.localValuation.currency}\n`;
    }
    for (const i of [...model.instruments].sort((a, b) => compareText(a.uuid, b.uuid))) {
      text += `${i.uuid}|${i.name}|${i.isin ?? ""}|${i.currencyCode ?? ""}\n`;
    }
    text += `${this.#settings.fingerprintPart()}|${holdings.reportingCurrency}|${benchmarkDay ?? ""}|${
      goldDay == null ? "" : "gold " + goldDay
    }|${VERSION}|rules ${RULES_VERSION}`;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  #writeStatus(status: StatusFile): void {
    try {
      status.write(this.#settings.outputDir!);
    } catch (e) {
      if (!(e instanceof IoError)) throw e;
      throw new Failure(
        ExitStatus.CANT_CREATE,
        `cannot write to the output directory (${OUTPUT_DIR}): ${simpleName(e)}`,
      );
    }
  }
}

const compareText = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

function exists(path: string): boolean {
  try {
    Deno.statSync(path);
    return true;
  } catch {
    return false;
  }
}

function describe(files: readonly PpFile[]): string {
  return files.length === 0
    ? "none"
    : files.map((f) => f.id + (f.alias == null ? "" : ` (alias ${f.alias})`)).join(", ");
}

/** Whether an attempt answered with a composition that the store keeps on disk but does not hold. */
function compositionMissing(
  store: { read(account: ProviderAccount, fund: CompositionInstrument): StoreSnapshot },
  attempt: Attempt,
): boolean {
  if (!attempt.composition) return false;
  const stored = store.read(ACCOUNT, { label: "", identifiers: attempt.identifiers });
  return stored.state === "PERSISTENT" && stored.usableComposition == null;
}

/** The composition a snapshot holds: the verified one, else the arithmetically accepted one the analysis also uses. */
const composition = (snapshot: RefreshSnapshot): FundComposition | null =>
  snapshot.usableComposition ?? snapshot.unverifiedComposition;

/** Asset types by ISIN from the provider classification; held instruments without one are other. */
function kindOf(model: PpModel, evidence: readonly InstrumentEvidence[]): (uuid: string) => InstrumentKind {
  const typeByIsin = new Map<string, NonNullable<InstrumentEvidence["classification"]>["value"]>();
  for (const item of evidence) {
    const isin = item.identifiers[ISIN];
    if (isin != null && item.classification != null && !typeByIsin.has(isin)) {
      typeByIsin.set(isin, item.classification.value);
    }
  }
  const isinByUuid = new Map<string, string>();
  for (const instrument of model.instruments) {
    if (instrument.isin != null) isinByUuid.set(instrument.uuid, instrument.isin);
  }
  return (uuid) => {
    const isin = isinByUuid.get(uuid);
    return instrumentKindOf(isin == null ? null : typeByIsin.get(isin) ?? null);
  };
}

/**
 * A period against a yardstick; since the first trade with the money comparison and the instruments of the compared
 * window when there is one (change comparison-start, D1).
 */
function compare(
  result: PeriodResult,
  compared: PeriodResult | null,
  prices: BenchmarkPrices,
  monthly: MonthlyReturns | null,
  dividends: ReadonlyMap<string, readonly Dividend[]>,
): BenchmarkComparison.PeriodBenchmark {
  const whole = BenchmarkComparison.compare(result, prices, monthly, dividends);
  if (result.period.kind !== "SINCE_FIRST_TRADE" || compared == null) return whole;
  return BenchmarkComparison.since(whole, BenchmarkComparison.compare(compared, prices, monthly, dividends));
}

/**
 * The comparison before taxes in money since the first trade, for the extra taxes of the strategy check; from the
 * comparison start when there is one (change comparison-start, D4).
 */
function sinceFirst(input: PerformanceInput): BenchmarkComparison.BeforeTax | null {
  return input.benchmarks.find((b) => b.period.kind === "SINCE_FIRST_TRADE")?.beforeTax ?? null;
}

/** Held instruments with a value and an ISIN, once per ISIN and largest first, as provider source rows. */
function fundsOf(scope: Scope): CompositionInstrument[] {
  const byIsin = new Map<string, CompositionInstrument>();
  // largest holdings first, so a first fill spread over runs covers the most value early
  const positions = [...scope.valuation.positions].sort((a, b) => b.value.amount - a.value.amount);
  for (const position of positions) {
    const instrument = asComposition(position.security);
    const isin = instrument.identifiers[ISIN];
    if (isin != null && !byIsin.has(isin)) byIsin.set(isin, { label: instrument.label, identifiers: { [ISIN]: isin } });
  }
  return [...byIsin.values()];
}

function asComposition(security: HeldInstrument): CompositionInstrument {
  const requestable = Object.fromEntries(
    Object.entries(security.identifiers).filter(([key]) => !key.startsWith("display:")),
  );
  return { label: security.name, identifiers: requestable };
}

/**
 * When the next run has provider work even with unchanged inputs: at once when lookups are pending, else at the earliest
 * cadence or retry time, at the latest after one day.
 */
function nextDue(now: string, refreshes: ReadonlyMap<CompositionInstrument, Refresh>, pending: number): string {
  if (pending > 0) return now;
  const nowMillis = instantMillis(now);
  let next = nowMillis + MAX_SKIP;
  for (const refresh of refreshes.values()) {
    if (refresh.retryAt == null) continue;
    const at = instantMillis(refresh.retryAt);
    if (at < next) next = at > nowMillis ? at : nowMillis;
  }
  return instantOfMillis(next);
}

async function waitIdle(service: CompanyEnrichmentService, untilMillis: number): Promise<void> {
  while (!service.isIdle() && Date.now() < untilMillis) await sleep(50);
}

/**
 * Interrupts the lookups of the run and waits until they have ended, so that none of them writes to the cache after the
 * run has saved its state or ended.
 */
async function stop(interrupt: Interrupt, ...pools: Pool[]): Promise<void> {
  for (const pool of pools) pool.shutdown();
  interrupt.stop();
  if (pools.every((pool) => pool.idle())) return;
  if (!await within(Promise.all(pools.map((pool) => pool.terminated())), STOP_WAIT)) {
    logger.warning(`lookups did not stop within ${STOP_WAIT / 1000} seconds; the next run checks the cache again`);
  }
}
