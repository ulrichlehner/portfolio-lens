// Port of io.portfoliolens.core.CompanyEnrichmentService: resolves descriptive attributes of the companies of a
// look-through result outside the calculation. Scheduling never blocks. Two independent background lanes work on the
// latest scheduled companies, so a slow register never delays provider profiles:
//
// - The provider lane requests profiles in descending order of value, in chunks of CHUNK companies, each chunk followed
//   by the revenue splits of the same companies. Each request takes one unit of the shared provider budget. Revenue
//   requests, which the provider weighs higher, leave room in the budget for the profiles still outstanding, so they never
//   starve profiles; revenue skipped for that reason follows once all profiles are answered. Profiles that
//   classification fetched are shared through the cache and not requested again.
// - The register lane looks up one ISIN per request, paced by the register, and only where the register adds value (see
//   `inRegisterScope`).
//
// Every answer is visible in `snapshot` at once. Answers are written to disk every FLUSH_EVERY answers or FLUSH_INTERVAL,
// whichever comes first, so quitting during a long pass keeps the progress. Cached answers younger than REFRESH_AFTER
// (revenue: REVENUE_REFRESH_AFTER) cause no request.
//
// Failures never escape: a single failing company is skipped and tried again after FAILED_RETRY_AFTER, then four times
// later each failure, at most after a week (see `failedLookups` to keep this between runs); FAILURE_STREAK failures in a
// row mean the source is unavailable and the lane backs off exponentially. When the budget is exhausted, the provider
// rate-limits or denies access, the lane stops. A retry is scheduled when its time is known. Companies wait ("pending")
// only while their lane runs or retries soon; otherwise they are reported without the attribute ("unknown").
//
// Only ISINs leave the application: no names, amounts or portfolio data.
//
// Port notes. A lane is an asynchronous function, not a thread; the executor is the one of the refresh coordinator: a
// function that starts a command and returns its promise where it runs the command on the spot (`inlineExecutor`, Java's
// `Runnable::run`), so that `schedule` can be waited for; an executor that spreads the command returns nothing, and then
// `schedule` returns at once and the two lanes run side by side, taking turns at their awaits. Durations are seconds, as
// in the budget. A source is interrupted by `stop` through the abort signal it is given, as Java interrupts the lane's
// thread: a source that does not wait is not affected, one that waits ends with an InterruptedIoError. Maps and sets of
// Java identifiers are keyed by `identifierKey`. The log lines of Java are not written.
import { IoError } from "../http/io_error.ts";
import { InterruptedIoError } from "../http/io_error.ts";
import { type CompanyAttributes, resolve } from "./company_attributes.ts";
import type { CompanyEnrichmentCache } from "./company_enrichment_cache.ts";
import type { CompanyProfile } from "./company_profile.ts";
import type { ProviderAccount } from "./composition.ts";
import { EnrichmentFailure, type Executor, RejectedExecutionError } from "./composition_refresh_coordinator.ts";
import type { CompositionRequestBudget } from "./composition_request_budget.ts";
import { type Clock, instantMillis, instantOfMillis, instantText } from "./dates.ts";
import { type Identifier, ISIN } from "./instrument_evidence.ts";
import { type Company, companyTotal, identifierKey } from "./look_through_result.ts";
import type { RegisterRecord } from "./register_record.ts";
import type { RevenueSplit } from "./revenue_split.ts";

const DAY = 24 * 3600;

export const REFRESH_AFTER = 30 * DAY;
export const REVENUE_REFRESH_AFTER = 90 * DAY;
/** The most ISINs of one register request. */
export const REGISTER_BATCH = 200;

/**
 * Register lookups are limited to this many of the largest companies. The register needs one request per ISIN (about one
 * per second), so the limit bounds a first pass to minutes instead of hours while covering the companies that matter for
 * the country breakdown.
 */
export const REGISTER_LIMIT = 500;

export const CHUNK = 100;
export const FLUSH_EVERY = 25;
export const FLUSH_INTERVAL = 5;
export const FAILURE_STREAK = 3;
export const FIRST_BACKOFF = 60;
export const MAX_BACKOFF = 30 * 60;
export const FAILED_RETRY_AFTER = 3600;
/** A lane retrying within this time still counts as loading. */
export const SOON = 120;

/** The provider's company profile; null when the provider has none. */
export type ProfileSource = (
  account: ProviderAccount,
  isin: string,
  signal: AbortSignal,
) => Promise<CompanyProfile | null>;

/** The provider's latest revenue by geography; null when the provider has none. */
export type RevenueSource = (
  account: ProviderAccount,
  isin: string,
  signal: AbortSignal,
) => Promise<RevenueSplit | null>;

/**
 * Batched register lookup. The result contains each ISIN that was answered definitively, with a null value when no
 * record exists; ISINs missing from the result stay unknown.
 */
export interface Register {
  lookup(isins: readonly string[], signal?: AbortSignal): Promise<Map<string, RegisterRecord | null>>;
}

/** Runs a task once after a delay in seconds; used for retries. The task starts the lane again. */
export type Scheduler = (task: () => Promise<void>, delaySeconds: number) => void;

/** The register asked to pause requests; `retryAt` is an ISO instant. */
export class RegisterRateLimited extends IoError {
  constructor(readonly retryAt: string | null) {
    super("register rate limited");
    this.name = "RegisterRateLimited";
  }
}

/** State of the provider data of the scheduled companies. */
export type State =
  /** Nothing scheduled or nothing to do. */
  | "COMPLETE"
  /** Requests are running or retry soon. */
  | "LOADING"
  /** No key is configured; no profile can be requested. */
  | "NO_KEY"
  /** The provider denied access (authentication or entitlement). */
  | "NO_ACCESS"
  /** The budget is exhausted or the provider asked to pause. */
  | "PAUSED"
  /** The provider is not reachable or keeps failing. */
  | "UNAVAILABLE";

/** How many companies with an ISIN have a provider answer, of how many, and why the rest is missing; the retry time (ISO instant) when one is known. */
export interface Progress {
  readonly loaded: number;
  readonly total: number;
  readonly state: State;
  readonly retryAt: string | null;
}

export const progressNone = (): Progress => ({ loaded: 0, total: 0, state: "COMPLETE", retryAt: null });

/**
 * Attributes of the scheduled companies, the number still waiting for an answer and those companies. `entities` holds
 * the legal entity identifier (LEI) of each company the register answered for, while register lookups are on (change
 * merge-share-classes, design D3). The maps and sets are keyed by `identifierKey`.
 */
export interface Snapshot {
  readonly attributes: ReadonlyMap<string, CompanyAttributes>;
  readonly pending: number;
  readonly waiting: ReadonlySet<string>;
  readonly revenue: ReadonlyMap<string, RevenueSplit>;
  readonly revenueWaiting: ReadonlySet<string>;
  readonly progress: Progress;
  readonly entities: ReadonlyMap<string, string>;
}

export const emptySnapshot = (): Snapshot => ({
  attributes: new Map(),
  pending: 0,
  waiting: new Set(),
  revenue: new Map(),
  revenueWaiting: new Set(),
  progress: progressNone(),
  entities: new Map(),
});

type Kind = "PROFILE" | "REVENUE" | "REGISTER";
const KINDS: readonly Kind[] = ["PROFILE", "REVENUE", "REGISTER"];

interface Failure {
  readonly failures: number;
  /** Milliseconds since the epoch. */
  readonly retryAt: number;
}

/**
 * A lookup of one company that failed, kept between runs so that an answer that always fails is not requested again by
 * every run. `retryAt` is an ISO instant.
 */
export interface FailedLookup {
  readonly kind: Kind;
  readonly isin: string;
  readonly failures: number;
  readonly retryAt: string;
}

/** A failed lookup; a RangeError (IllegalArgumentException) where the kind is none of PROFILE, REVENUE, REGISTER. */
export function failedLookup(kind: string, isin: string, failures: number, retryAt: string): FailedLookup {
  if (!KINDS.includes(kind as Kind)) throw new RangeError("unknown kind");
  return { kind: kind as Kind, isin, failures, retryAt };
}

/** First retry after FAILED_RETRY_AFTER, then four times longer each failure, at most a week. */
export function retryDelay(failures: number): number {
  const hours = Math.min(7 * 24, (FAILED_RETRY_AFTER / 3600) * Math.floor(Math.pow(4, Math.max(0, failures - 1))));
  return hours * 3600;
}

/** One background lane; its fields are guarded by the service. */
interface Lane {
  running: boolean;
  rerun: boolean;
  /** Interrupts the running pass. */
  abort: AbortController | null;
  state: State;
  /** Milliseconds since the epoch; -Infinity is Instant.MIN. */
  retryAt: number;
  retryScheduled: boolean;
  backoffs: number;
}

const newLane = (): Lane => ({
  running: false,
  rerun: false,
  abort: null,
  state: "COMPLETE",
  retryAt: -Infinity,
  retryScheduled: false,
  backoffs: 0,
});

/** Counts answers of one pass and decides when to write and publish them. */
class Publication {
  #answers = 0;
  #last: number;

  constructor(
    private readonly service: CompanyEnrichmentService,
    private readonly now: () => number,
    private readonly flush: () => void,
  ) {
    this.#last = now();
  }

  answered(): boolean {
    this.#answers++;
    const now = this.now();
    if (this.#answers % FLUSH_EVERY !== 0 && now < this.#last + FLUSH_INTERVAL * 1000) return false;
    this.#last = now;
    this.flush();
    this.service.notifyListeners();
    return true;
  }
}

export interface ServiceOptions {
  readonly account: ProviderAccount;
  readonly profiles: ProfileSource;
  /** The revenue source, requested under the same conditions as profiles, or null for none. */
  readonly revenue?: RevenueSource | null;
  /** Whether profile requests may run, for example only with a configured key; consulted on the background only. */
  readonly profilesEnabled: () => boolean | Promise<boolean>;
  readonly register: Register;
  /** The user's register switch; when off, no register request is made and stored register data is not used. */
  readonly registerEnabled: () => boolean;
  readonly cache: CompanyEnrichmentCache;
  readonly budget: CompositionRequestBudget;
  readonly clock: Clock;
  /** Runs the two lanes; it must not wait for one to end before it starts the other, for them to run side by side. */
  readonly executor: Executor;
  /** Runs retries after a backoff or pause; the default makes no automatic retry, the next schedule continues. */
  readonly scheduler?: Scheduler;
}

const byValue = (a: Company, b: Company) =>
  companyTotal(b).cmp(companyTotal(a)) || compareText(a.identity.value, b.identity.value) ||
  compareText(a.identity.namespace, b.identity.namespace);

const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const RESOLVED = Promise.resolve();

/** The ISIN of an identity, null where it is no ISIN. */
export function isinOf(identity: Identifier): string | null {
  return identity.namespace === ISIN && /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(identity.value) ? identity.value : null;
}

const isinsOf = (identities: readonly Identifier[]) =>
  identities.map(isinOf).filter((isin): isin is string => isin != null);

export class CompanyEnrichmentService {
  readonly #account: ProviderAccount;
  readonly #profiles: ProfileSource;
  readonly #revenue: RevenueSource | null;
  readonly #profilesEnabled: () => boolean | Promise<boolean>;
  readonly #register: Register;
  readonly #registerEnabled: () => boolean;
  readonly #cache: CompanyEnrichmentCache;
  readonly #budget: CompositionRequestBudget;
  readonly #clock: Clock;
  readonly #executor: Executor;
  readonly #scheduler: Scheduler;
  readonly #listeners: (() => void)[] = [];
  readonly #providerLane = newLane();
  readonly #registerLane = newLane();
  /** Companies whose last request failed individually, with the number of failures and the next retry. */
  readonly #failed = new Map<string, { kind: Kind; isin: string; failure: Failure }>();
  #companies: Identifier[] = [];
  #generation = 0;
  #closed = false;
  /** Whether profiles can be requested, as seen by the last provider pass; null before the first. */
  #profilesPossible: boolean | null = null;

  constructor(options: ServiceOptions) {
    this.#account = options.account;
    this.#profiles = options.profiles;
    this.#revenue = options.revenue ?? null;
    this.#profilesEnabled = options.profilesEnabled;
    this.#register = options.register;
    this.#registerEnabled = options.registerEnabled;
    this.#cache = options.cache;
    this.#budget = options.budget;
    this.#clock = options.clock;
    this.#executor = options.executor;
    this.#scheduler = options.scheduler ?? (() => {
      // No automatic retry; the next schedule continues.
    });
  }

  #now(): number {
    return this.#clock().getTime();
  }

  /** Called whenever attributes or the progress changed. */
  addListener(listener: () => void): void {
    this.#listeners.push(listener);
  }

  removeListener(listener: () => void): void {
    const index = this.#listeners.indexOf(listener);
    if (index >= 0) this.#listeners.splice(index, 1);
  }

  /**
   * Makes the companies of a new result the current ones and starts both lanes unless they run; a running lane continues
   * with them. The promise ends when the lanes that this call started have ended, where the executor runs them on the
   * spot; otherwise it ends at once.
   */
  async schedule(result: readonly Company[]): Promise<void> {
    const seen = new Set<string>();
    const ordered: Identifier[] = [];
    for (const company of [...result].sort(byValue)) {
      const key = identifierKey(company.identity);
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(company.identity);
      }
    }
    if (this.#closed) return;
    this.#companies = ordered;
    await this.#start(this.#providerLane);
    await this.#start(this.#registerLane);
  }

  #start(lane: Lane): Promise<void> {
    if (this.#closed || this.#companies.length === 0) return RESOLVED;
    if (lane.running) {
      lane.rerun = true;
      return RESOLVED;
    }
    lane.running = true;
    lane.rerun = false;
    try {
      return this.#executor(() => this.#run(lane)) ?? RESOLVED;
    } catch (e) {
      if (!(e instanceof RejectedExecutionError)) throw e;
      lane.running = false;
      return RESOLVED;
    }
  }

  async #run(lane: Lane): Promise<void> {
    try {
      while (true) {
        if (this.#closed) return;
        lane.rerun = false;
        const current = this.#companies;
        const started = this.#generation;
        lane.abort = new AbortController();
        if (lane === this.#providerLane) await this.#providerPass(current, started, lane.abort.signal);
        else await this.#registerPass(current, started, lane.abort.signal);
        this.#cache.flush();
        // A stop clears the rerun, a later schedule sets it again.
        if (!lane.rerun || this.#closed) return;
      }
    } finally {
      lane.running = false;
      lane.abort = null;
      this.#scheduleRetry(lane);
      this.notifyListeners();
    }
  }

  #scheduleRetry(lane: Lane): void {
    const now = this.#now();
    if (this.#closed || lane.retryScheduled || !(lane.retryAt > now)) return;
    lane.retryScheduled = true;
    const delay = (lane.retryAt - now) / 1000;
    try {
      this.#scheduler(() => {
        lane.retryScheduled = false;
        return this.#start(lane);
      }, delay);
    } catch {
      lane.retryScheduled = false;
    }
  }

  #stopped(started: number): boolean {
    return this.#closed || this.#generation !== started;
  }

  #retryDue(lane: Lane): boolean {
    return !(lane.retryAt > this.#now());
  }

  #settle(lane: Lane, state: State, retryAt: number): void {
    lane.state = state;
    lane.retryAt = retryAt;
    if (state === "COMPLETE" || state === "LOADING") lane.backoffs = 0;
  }

  /** Exponential backoff after a streak of failures: 1, 2, 4 ... up to 30 minutes. */
  #backOff(lane: Lane): void {
    const delay = Math.min(FIRST_BACKOFF * 2 ** Math.min(lane.backoffs, 10), MAX_BACKOFF);
    lane.backoffs++;
    lane.state = "UNAVAILABLE";
    lane.retryAt = this.#now() + delay * 1000;
  }

  #due(cached: { readonly retrievedAt: string } | null, refreshAfter: number): boolean {
    return cached == null || instantMillis(cached.retrievedAt) + refreshAfter * 1000 <= this.#now();
  }

  #recentlyFailed(kind: Kind, isin: string): boolean {
    const known = this.#failed.get(`${kind}:${isin}`);
    return known != null && known.failure.retryAt > this.#now();
  }

  #succeeded(kind: Kind, isin: string): void {
    this.#failed.delete(`${kind}:${isin}`);
  }

  /** The company lookups on hold after failures, for the next run. */
  failedLookups(): FailedLookup[] {
    return [...this.#failed.values()].map((item) => ({
      kind: item.kind,
      isin: item.isin,
      failures: item.failure.failures,
      retryAt: instantOfMillis(item.failure.retryAt),
    }));
  }

  /** Restores the lookups on hold that an earlier run reported with `failedLookups`. */
  restoreFailedLookups(lookups: readonly FailedLookup[]): void {
    for (const lookup of lookups) {
      this.#failed.set(`${lookup.kind}:${lookup.isin}`, {
        kind: lookup.kind,
        isin: lookup.isin,
        failure: { failures: lookup.failures, retryAt: instantMillis(lookup.retryAt) },
      });
    }
  }

  /**
   * Records a failed request. Returns true when the streak shows that the source itself fails; its companies are then not
   * blamed individually.
   */
  #failure(kind: Kind, isin: string, streak: { kind: Kind; isin: string }[]): boolean {
    streak.push({ kind, isin });
    if (streak.length < FAILURE_STREAK) {
      const earlier = this.#failed.get(`${kind}:${isin}`);
      const failures = earlier == null ? 1 : earlier.failure.failures + 1;
      this.#failed.set(`${kind}:${isin}`, {
        kind,
        isin,
        failure: { failures, retryAt: this.#now() + retryDelay(failures) * 1000 },
      });
      return false;
    }
    for (const item of streak) this.#failed.delete(`${item.kind}:${item.isin}`);
    return true;
  }

  async #providerPass(current: readonly Identifier[], started: number, signal: AbortSignal): Promise<void> {
    const lane = this.#providerLane;
    if (!this.#retryDue(lane)) return;
    const enabled = await this.#profilesEnabled();
    this.#profilesPossible = enabled;
    if (!enabled) {
      this.#settle(lane, "NO_KEY", -Infinity);
      return;
    }
    lane.state = "LOADING";
    const isins = isinsOf(current);
    const publication = this.#publication();
    const streak: { kind: Kind; isin: string }[] = [];
    for (let start = 0; start < isins.length; start += CHUNK) {
      const end = Math.min(isins.length, start + CHUNK);
      const chunk = isins.slice(start, end);
      for (const isin of chunk) {
        if (!await this.#request("PROFILE", isin, started, publication, streak, 0, signal)) return;
      }
      if (this.#revenue != null) {
        const outstanding = this.#outstandingProfiles(isins.slice(end));
        for (const isin of chunk) {
          if (!await this.#request("REVENUE", isin, started, publication, streak, outstanding, signal)) return;
        }
      }
    }
    if (this.#revenue != null) {
      // Revenue skipped to leave room for profiles; cached answers cost nothing.
      for (const isin of isins) {
        if (!await this.#request("REVENUE", isin, started, publication, streak, 0, signal)) return;
      }
    }
    this.#settle(lane, "COMPLETE", -Infinity);
  }

  #publication(): Publication {
    return new Publication(this, () => this.#now(), () => this.#cache.flush());
  }

  /** Profiles of the given ISINs that a pass would still request. */
  #outstandingProfiles(isins: readonly string[]): number {
    return isins.filter((isin) =>
      this.#due(this.#cache.profile(this.#account, isin), REFRESH_AFTER) && !this.#recentlyFailed("PROFILE", isin)
    ).length;
  }

  /**
   * Requests one provider answer if due; returns false when the pass must stop. With a headroom, the request is skipped
   * unless that many units stay available afterwards.
   */
  async #request(
    kind: Kind,
    isin: string,
    started: number,
    publication: Publication,
    streak: { kind: Kind; isin: string }[],
    headroom: number,
    signal: AbortSignal,
  ): Promise<boolean> {
    if (this.#stopped(started)) return false;
    const cached = kind === "PROFILE"
      ? this.#cache.profile(this.#account, isin)
      : this.#cache.revenue(this.#account, isin);
    if (
      !this.#due(cached, kind === "PROFILE" ? REFRESH_AFTER : REVENUE_REFRESH_AFTER) || this.#recentlyFailed(kind, isin)
    ) {
      return true;
    }
    if (!this.#budget.acquirePermit(this.#account, 1, headroom)) {
      // Skipped to leave room for profiles; asked again at the end of the pass.
      if (headroom > 0) return true;
      this.#paused();
      return false;
    }
    // Captured before the request, so an answer arriving after a withdrawal of local storage is kept for the session only.
    const configuration = this.#cache.generation(this.#account);
    try {
      if (kind === "PROFILE") {
        this.#cache.putProfile(this.#account, isin, await this.#profiles(this.#account, isin, signal), configuration);
      } else {
        this.#cache.putRevenue(
          this.#account,
          isin,
          await this.#revenue!(this.#account, isin, signal),
          configuration,
        );
      }
    } catch (e) {
      if (e instanceof EnrichmentFailure) {
        this.#budget.record(this.#account, e.result);
        this.#paused();
        return false;
      }
      if (e instanceof InterruptedIoError) return false;
      if (this.#stopped(started)) return false;
      if (this.#failure(kind, isin, streak)) {
        this.#backOff(this.#providerLane);
        return false;
      }
      return true;
    }
    this.#succeeded(kind, isin);
    streak.length = 0;
    if (publication.answered()) await this.#start(this.#registerLane);
    return true;
  }

  /** The budget or the provider stopped requests; the reason decides about a retry. */
  #paused(): void {
    const lane = this.#providerLane;
    if (this.#budget.isSuspended(this.#account)) {
      this.#settle(lane, "NO_ACCESS", -Infinity);
      return;
    }
    const next = this.#budget.nextAvailable(this.#account, 1);
    if (next != null && instantMillis(next) > this.#now()) this.#settle(lane, "PAUSED", instantMillis(next));
    else if (next != null) this.#backOff(lane);
    else this.#settle(lane, "PAUSED", -Infinity);
  }

  /**
   * Whether the register is asked for the company of the given rank in descending order of value: each of the
   * REGISTER_LIMIT largest companies, for its headquarters country and for the legal entity that links its listings
   * (change merge-share-classes, design D2).
   */
  inRegisterScope(_isin: string, rank: number): boolean {
    return rank < REGISTER_LIMIT;
  }

  async #registerPass(current: readonly Identifier[], started: number, signal: AbortSignal): Promise<void> {
    const lane = this.#registerLane;
    if (!this.#registerEnabled()) {
      this.#settle(lane, "COMPLETE", -Infinity);
      return;
    }
    if (!this.#retryDue(lane)) return;
    const isins = isinsOf(current);
    const attempted = new Set<string>();
    const publication = this.#publication();
    const streak: { kind: Kind; isin: string }[] = [];
    while (true) {
      if (this.#stopped(started) || !this.#registerEnabled()) return;
      const isin = this.#nextRegisterLookup(isins, attempted);
      if (isin == null) break;
      attempted.add(isin);
      try {
        const answers = await this.#register.lookup([isin], signal);
        const answer = answers.get(isin);
        if (answer !== undefined) {
          this.#cache.putRegister(isin, answer);
          this.#succeeded("REGISTER", isin);
        } else this.#failure("REGISTER", isin, []);
      } catch (e) {
        if (e instanceof RegisterRateLimited) {
          const now = this.#now();
          const at = e.retryAt == null ? -Infinity : instantMillis(e.retryAt);
          this.#settle(lane, "PAUSED", at > now ? at : now + FIRST_BACKOFF * 1000);
          return;
        }
        if (e instanceof InterruptedIoError) return;
        if (this.#stopped(started)) return;
        if (this.#failure("REGISTER", isin, streak)) {
          this.#backOff(lane);
          return;
        }
        continue;
      }
      streak.length = 0;
      publication.answered();
    }
    // More companies come into scope as profiles arrive; the provider lane starts this lane again when it publishes
    // answers.
    this.#settle(lane, "COMPLETE", -Infinity);
  }

  #nextRegisterLookup(isins: readonly string[], attempted: ReadonlySet<string>): string | null {
    for (let rank = 0; rank < Math.min(isins.length, REGISTER_LIMIT); rank++) {
      const isin = isins[rank];
      if (
        !attempted.has(isin) && this.#due(this.#cache.register(isin), REFRESH_AFTER) &&
        !this.#recentlyFailed("REGISTER", isin) && this.inRegisterScope(isin, rank)
      ) return isin;
    }
    return null;
  }

  /** Calls the listeners; a failing listener must not stop enrichment. */
  notifyListeners(): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener();
      } catch {
        // A failing listener must not stop enrichment.
      }
    }
  }

  /** Whether neither lane runs. A job that must end waits for this; retries that a lane scheduled are left to the next run. */
  isIdle(): boolean {
    return !this.#providerLane.running && !this.#registerLane.running;
  }

  #active(lane: Lane, now: number): boolean {
    return lane.running || (lane.retryScheduled && !(lane.retryAt > now + SOON * 1000));
  }

  /**
   * Attributes of the latest scheduled companies; reads only memory and the register switch, never credentials, so it is
   * cheap to call. A company with an ISIN waits for its profile only while the provider lane is loading or retries soon;
   * without profile access it waits for the register within its scope the same way. Otherwise a missing attribute is
   * unknown, not pending.
   */
  snapshot(): Snapshot {
    const nowDate = this.#clock();
    const now = nowDate.getTime();
    const current = this.#companies;
    const providerActive = this.#active(this.#providerLane, now);
    const registerActive = this.#active(this.#registerLane, now);
    const state = this.#providerLane.running ? "LOADING" : this.#providerLane.state;
    const retryAt = this.#providerLane.retryAt;
    const withRegister = this.#registerEnabled();
    const withoutProfiles = this.#profilesPossible === false;
    const attributes = new Map<string, CompanyAttributes>();
    const waiting = new Set<string>();
    const splits = new Map<string, RevenueSplit>();
    const revenueWaiting = new Set<string>();
    const entities = new Map<string, string>();
    let pending = 0;
    let rank = 0;
    let loaded = 0;
    let total = 0;
    for (const identity of current) {
      const key = identifierKey(identity);
      const isin = isinOf(identity);
      const profile = isin == null ? null : this.#cache.profile(this.#account, isin);
      const record = withRegister && isin != null ? this.#cache.register(isin) : null;
      if (isin != null) {
        total++;
        if (profile != null) loaded++;
        const waitsForProfile = providerActive && !withoutProfiles && profile == null;
        const waitsForRegister = withoutProfiles && withRegister && registerActive && record == null &&
          rank < REGISTER_LIMIT;
        if (waitsForProfile || waitsForRegister) {
          pending++;
          waiting.add(key);
        }
        rank++;
      }
      if (record?.value != null) entities.set(key, record.value.lei);
      attributes.set(key, resolve(identity, profile?.value ?? null, record?.value ?? null, instantText(nowDate)));
      if (this.#revenue != null && isin != null) {
        const cached = this.#cache.revenue(this.#account, isin);
        if (cached != null) {
          if (cached.value != null) splits.set(key, cached.value);
        } else if (providerActive && !withoutProfiles) revenueWaiting.add(key);
      }
    }
    const progress: Progress = { loaded, total, state, retryAt: retryAt > now ? instantOfMillis(retryAt) : null };
    return { attributes, pending, waiting, revenue: splits, revenueWaiting, progress, entities };
  }

  /**
   * Stops the running passes after their current request and interrupts waiting ones; nothing is requested until the next
   * schedule. A stopped pass writes the answers received so far on its own, so this method does no disk access.
   */
  stop(): void {
    this.#generation++;
    this.#companies = [];
    for (const lane of [this.#providerLane, this.#registerLane]) {
      lane.rerun = false;
      if (lane.state === "LOADING") lane.state = "COMPLETE";
      lane.abort?.abort();
    }
    this.notifyListeners();
  }

  /** Stops scheduling and the running passes. */
  close(): void {
    this.#closed = true;
    this.stop();
  }
}
