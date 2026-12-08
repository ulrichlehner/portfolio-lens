// Port of io.portfoliolens.job.LookThroughSession: one provider session shared across clients. Serial admission drains
// the held portfolio without overflowing the coordinator's bounded transport capacity. Queued and running requests
// coalesce by account and identifiers, independent of labels. Credential storage and all request admission run off the
// caller's turn.
//
// Port notes. A future is a promise; a thread pool is the executor function that starts a command (`Executor`). The
// monitors are not needed: the code between two awaits runs without interruption. A cached classification is a promise
// with its state, so that a read knows whether it is done. Java maps keyed by records are keyed by text: `keyOf` for
// an account with identifiers, `backoffKey` for the identifiers of a lookup on hold. Parity: `classifications()` lists
// the answers in the order they were cached, where Java lists them in the order of its HashMap of record keys; the
// analysis takes them as a set of evidence, so the order does not reach the page data.
import { chmodSync, mkdirSync, realpathSync } from "node:fs";
import type { CompositionResult, FundComposition, ProviderAccount } from "../core/composition.ts";
import type { CompanyEnrichmentCache } from "../core/company_enrichment_cache.ts";
import {
  CompanyEnrichmentService,
  emptySnapshot as emptyCompanySnapshot,
  type ProfileSource,
  type Register,
  type RevenueSource,
  type Scheduler,
  type Snapshot as CompanySnapshot,
} from "../core/company_enrichment_service.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import type { CompositionPersistencePolicy } from "../core/composition_persistence_policy.ts";
import { type Clock, instantMillis, instantOfMillis } from "../core/dates.ts";
import {
  CompositionRefreshCoordinator,
  type Disposition,
  EnrichmentFailure,
  type EnrichmentLookup,
  type Executor,
  type Refresh,
  type Snapshot,
} from "../core/composition_refresh_coordinator.ts";
import { CompositionRequestBudget } from "../core/composition_request_budget.ts";
import type { ValidationResult } from "../core/composition_validator.ts";
import type { InstrumentClassifier } from "../core/instrument_classifier.ts";
import {
  type InstrumentEvidence,
  type InstrumentResolution,
  ISIN,
  withLookupStatus,
} from "../core/instrument_evidence.ts";
import { resolveKnown } from "../core/instrument_resolver.ts";
import type { Company } from "../core/look_through_result.ts";
import {
  accountKey,
  identifiersKey,
  type NoComposition,
  SessionCompositionStore,
} from "../core/session_composition_store.ts";
import { VersionedCompositionStore } from "../core/versioned_composition_store.ts";
import { io } from "../core/file_io.ts";
import type { CompositionCredentials } from "../provider/composition_credentials.ts";
import {
  CLASSIFICATION_REQUEST_COST,
  EulerpoolFundCompositionProvider,
} from "../provider/eulerpool_fund_composition_provider.ts";
import type { FundCompositionProvider } from "../provider/fund_composition_provider.ts";
import type { RefreshGateway } from "../page/look_through_refresh_controller.ts";
import { type BackoffEntry, backoffKey } from "./run_state.ts";
import { logger } from "./logger.ts";

/** Request units per rolling 24 hours when nothing else is configured. */
export const DEFAULT_CAPACITY = 20000;

/** Retry state of one classification lookup that failed, kept between runs; `nextAttempt` is an ISO instant. */
export interface LookupBackoff {
  readonly failures: number;
  readonly nextAttempt: string;
}

/** What a catch-up did: lookups made, lookups still due (stopped by the time limit or the budget), lookups on hold after failures, and the earliest retry (ISO instant) of those on hold. */
export interface CatchUp {
  readonly looked: number;
  readonly due: number;
  readonly held: number;
  readonly nextAttempt: string | null;
}

/** An account with identifiers, as the key of the session's maps. */
interface Key {
  readonly account: ProviderAccount;
  readonly identifiers: Readonly<Record<string, string>>;
}

const keyOf = (key: Key) => JSON.stringify([accountKey(key.account), identifiersKey(key.identifiers)]);

/** A classification answer of the session: pending until the lookup ends, then the evidence or a failure. */
interface Cached {
  readonly promise: Promise<readonly InstrumentEvidence[]>;
  state: "PENDING" | "DONE" | "FAILED";
  value: readonly InstrumentEvidence[];
}

/** Resolutions built from stored data for one stored composition. */
interface Restored {
  readonly composition: FundComposition;
  readonly resolutions: readonly InstrumentResolution[];
}

interface Configuration {
  readonly policy: CompositionPersistencePolicy;
  readonly preference: boolean | null;
}

const HOUR_MS = 3_600_000;

/** First retry after one hour, then four times longer each failure, at most a week. */
export function nextAttempt(now: string, failures: number): string {
  const hours = Math.min(7 * 24, Math.trunc(Math.pow(4, Math.max(0, failures - 1))));
  return instantOfMillis(instantMillis(now) + hours * HOUR_MS);
}

/** The options of `enableEnrichment`; `scheduler` runs retries after a backoff or pause. */
export interface EnrichmentOptions {
  readonly account: ProviderAccount;
  readonly profiles: ProfileSource;
  readonly revenue?: RevenueSource | null;
  readonly register: Register;
  readonly registerEnabled: () => boolean;
  readonly cache: CompanyEnrichmentCache;
  /** Runs the provider and the register lane; they run side by side where it starts both at once. */
  readonly executor: Executor;
  readonly scheduler?: Scheduler;
}

const notRetrieved = (resolution: InstrumentResolution): InstrumentResolution =>
  resolution.lookupStatus === "BUDGET_EXHAUSTED" ? withLookupStatus(resolution, "NOT_RETRIEVED") : resolution;

const sameConfiguration = (a: Configuration, b: Configuration) =>
  a.preference === b.preference && a.policy.permission === b.policy.permission &&
  a.policy.maximumAgeSeconds === b.policy.maximumAgeSeconds &&
  accountKey(a.policy.account) === accountKey(b.policy.account);

interface Deferred<T> {
  readonly promise: Promise<T>;
  readonly resolve: (value: T) => void;
  readonly reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export class LookThroughSession implements RefreshGateway {
  readonly #credentials: CompositionCredentials;
  readonly #clock: Clock;
  readonly #executor: Executor;
  readonly #store: SessionCompositionStore;
  readonly #coordinator: CompositionRefreshCoordinator;
  readonly #classifier: InstrumentClassifier | EulerpoolFundCompositionProvider;
  readonly #budget: CompositionRequestBudget;
  readonly #classificationCost: number;
  readonly #evidenceCache = new Map<string, Cached>();
  /** Identifiers known to have no stored answer, so reads do not repeat disk lookups. */
  readonly #storeMisses = new Set<string>();
  /** Stored answers without composition per fund, read from the store once per configuration. */
  readonly #noCompositions = new Map<string, NoComposition | null>();
  /** Resolutions of stored compositions, so repeated reads (status updates) do not resolve every constituent again. */
  readonly #restored = new Map<string, Restored>();
  readonly #pending = new Map<string, Promise<Refresh>>();
  readonly #configurations = new Map<string, Configuration>();
  #tail: Promise<void> = Promise.resolve();
  #enrichment: CompanyEnrichmentService | null = null;
  /** Company profiles shared by classification and enrichment; null before enrichment is enabled. */
  #companies: CompanyEnrichmentCache | null = null;
  readonly #enrichmentListeners: (() => void)[] = [];

  /**
   * The store keeps compositions and classifications on disk only while its effective mode is persistent. `capacity`
   * is the provider request units per rolling 24 hours, shared by compositions, classifications and enrichment.
   * `classifier` is a function, or the Eulerpool provider, which shares its profiles with enrichment.
   */
  constructor(
    provider: FundCompositionProvider,
    classifier: InstrumentClassifier | EulerpoolFundCompositionProvider,
    credentials: CompositionCredentials,
    clock: Clock,
    executor: Executor,
    store: SessionCompositionStore = new SessionCompositionStore(clock),
    capacity: number = DEFAULT_CAPACITY,
  ) {
    this.#credentials = credentials;
    this.#clock = clock;
    this.#executor = executor;
    this.#classifier = classifier;
    this.#store = store;
    // Conservative application budget, not a statement of plan entitlement. Reserve the adapter's worst-case request
    // count, including fallbacks; the part a classification did not use is released afterwards.
    this.#classificationCost = classifier instanceof EulerpoolFundCompositionProvider ? CLASSIFICATION_REQUEST_COST : 1;
    this.#budget = new CompositionRequestBudget(provider.getId(), clock, capacity, 24 * 3600, 15 * 60);
    const lookup: EnrichmentLookup = {
      lookup: async (account, instrument) => {
        const requests = { count: 0 };
        try {
          return await this.#classifyCached(account, instrument, true, requests);
        } finally {
          this.#release(account, requests);
        }
      },
      known: (account, instrument) => this.#knownEvidence(account, instrument),
    };
    // the Java classification pool has 8 threads: here the lookups of one refresh run one after the other
    this.#coordinator = new CompositionRefreshCoordinator(
      provider,
      this.#budget,
      clock,
      executor,
      1,
      this.#classificationCost,
      5000,
      1,
      lookup,
    );
  }

  /** The shared request budget, so a job can persist and restore it between runs. */
  budget(): CompositionRequestBudget {
    return this.#budget;
  }

  /** The refresh coordinator, so a job can persist and restore attempts between runs. */
  coordinator(): CompositionRefreshCoordinator {
    return this.#coordinator;
  }

  /**
   * Versioned store in the given private cache directory; session-only memory when the directory is missing or cannot
   * be prepared. The store writes nothing until the account's effective mode is persistent.
   */
  static storeIn(directory: string | null, clock: Clock): SessionCompositionStore {
    if (directory == null) return new SessionCompositionStore(clock);
    try {
      io(() => mkdirSync(directory, { recursive: true }));
      // best effort: a file system without permissions keeps its own
      try {
        chmodSync(directory, 0o700);
      } catch {
        // not a POSIX file system
      }
      // The store refuses directories reached through links.
      return new VersionedCompositionStore(io(() => realpathSync(directory)), clock);
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      logger.warning(`composition cache unavailable, keeping data in memory: ${e.constructor.name}`);
      return new SessionCompositionStore(clock);
    }
  }

  #instant(): string {
    return instantOfMillis(this.#clock().getTime());
  }

  /** Returns the part of a classification reservation that the requests made did not use. */
  #release(account: ProviderAccount, requests: { count: number }): void {
    this.#budget.release(account, Math.max(0, this.#classificationCost - requests.count));
  }

  /** A classification answer of this session or the store, without any request. */
  #knownEvidence(account: ProviderAccount, instrument: CompositionInstrument): readonly InstrumentEvidence[] | null {
    if (!this.#restoreEvidence(account, instrument)) return null;
    const cached = this.#evidenceCache.get(keyOf(this.#classificationKey(account, instrument)));
    return cached != null && cached.state === "DONE" ? cached.value : null;
  }

  /**
   * Constituents are classified from their company profile first, which enrichment needs anyway; held instruments by
   * search first, where a fund is more likely.
   */
  async #classify(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    profileFirst: boolean,
    requests: { count: number },
  ): Promise<InstrumentEvidence | null> {
    if (this.#classifier instanceof EulerpoolFundCompositionProvider) {
      return await this.#classifier.classify(account, instrument, {
        profiles: this.#companies,
        profileFirst,
        requests,
      });
    }
    // Other classifiers do not report their requests; the reservation stays.
    requests.count += this.#classificationCost;
    return await this.#classifier(account, instrument);
  }

  /**
   * Session-wide classification cache: one provider answer per identifier, so overlapping funds share their
   * constituents without repeated lookups. `requests` counts the provider requests this call made.
   */
  async #classifyCached(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    profileFirst: boolean,
    requests: { count: number },
  ): Promise<readonly InstrumentEvidence[]> {
    const key = this.#classificationKey(account, instrument);
    const text = keyOf(key);
    const created = deferred<readonly InstrumentEvidence[]>();
    let future = this.#evidenceCache.get(text);
    let mine = false;
    if (future == null) {
      future = { promise: created.promise, state: "PENDING", value: [] };
      this.#evidenceCache.set(text, future);
      mine = true;
    }
    if (mine) {
      const entry = future;
      try {
        // Captured before the lookup, so an answer arriving after a withdrawal of local storage is not written.
        const generation = this.#store.generation(account);
        const stored = this.#store.readEvidence(account, key.identifiers);
        if (stored != null) {
          entry.value = stored;
          entry.state = "DONE";
          created.resolve(stored);
        } else {
          const found = await this.#classify(account, instrument, profileFirst, requests);
          const evidence = found == null ? [] : [found];
          this.#store.writeEvidence(account, key.identifiers, evidence, generation);
          entry.value = evidence;
          entry.state = "DONE";
          created.resolve(evidence);
        }
      } catch (e) {
        if (this.#evidenceCache.get(text) === entry) this.#evidenceCache.delete(text);
        entry.state = "FAILED";
        created.reject(e);
      }
    }
    return await future.promise;
  }

  #classificationKey(account: ProviderAccount, instrument: CompositionInstrument): Key {
    const isin = instrument.identifiers[ISIN];
    return { account, identifiers: isin == null || isin.trim() === "" ? instrument.identifiers : { [ISIN]: isin } };
  }

  /** Loads a stored classification answer into the session cache; returns whether one is known. */
  #restoreEvidence(account: ProviderAccount, instrument: CompositionInstrument): boolean {
    const key = this.#classificationKey(account, instrument);
    const text = keyOf(key);
    if (this.#evidenceCache.has(text)) return true;
    if (this.#storeMisses.has(text)) return false;
    const stored = this.#store.readEvidence(account, key.identifiers);
    if (stored == null) {
      this.#storeMisses.add(text);
      return false;
    }
    if (!this.#evidenceCache.has(text)) {
      this.#evidenceCache.set(text, { promise: Promise.resolve(stored), state: "DONE", value: stored });
    }
    return true;
  }

  /** Resolutions of a stored composition from stored classifications, without any provider request. */
  #storedResolutions(account: ProviderAccount, composition: FundComposition): readonly InstrumentResolution[] {
    const resolutions: InstrumentResolution[] = [];
    for (const row of composition.constituents) {
      const instrument = row.instrument;
      this.#restoreEvidence(account, instrument);
      const cached = this.#evidenceCache.get(keyOf(this.#classificationKey(account, instrument)));
      const answer = cached != null && cached.state === "DONE" ? cached.value : null;
      // A stored answer counts as the answered lookup, as in the refresh. Without a stored answer the constituent waits
      // for the catch-up of a later run.
      resolutions.push(
        answer != null
          ? resolveKnown(instrument, [], () => answer, () => true)
          : notRetrieved(resolveKnown(instrument, [], () => [], () => false)),
      );
    }
    return resolutions;
  }

  /**
   * Looks up the constituents of retained compositions, and the held instruments without a retained composition,
   * that have no stored classification yet, for example because an earlier lookup failed or a limit stopped it,
   * without requesting the composition again. Lookups that failed before wait for their backoff; new failures extend
   * it. Stops at the deadline (ISO instant) or when the budget refuses. `backoff` is keyed by `backoffKey`.
   */
  async catchUp(
    account: ProviderAccount,
    funds: readonly CompositionInstrument[],
    deadline: string,
    backoff: Map<string, BackoffEntry>,
  ): Promise<CatchUp> {
    const tally: Tally = { looked: 0, due: 0, onHold: 0, next: null };
    const seen = new Set<string>();
    for (const fund of funds) {
      const retained = this.#store.read(account, fund).usableComposition;
      if (retained == null) {
        // a held instrument without composition, such as a share, is classified itself, by search first as in the refresh
        await this.#catchUpOne(account, fund, false, deadline, backoff, seen, tally);
        continue;
      }
      for (const row of retained.source.constituents) {
        await this.#catchUpOne(account, row.instrument, true, deadline, backoff, seen, tally);
      }
    }
    this.#restored.clear();
    return { looked: tally.looked, due: tally.due, held: tally.onHold, nextAttempt: tally.next };
  }

  async #catchUpOne(
    account: ProviderAccount,
    instrument: CompositionInstrument,
    profileFirst: boolean,
    deadline: string,
    backoff: Map<string, BackoffEntry>,
    seen: Set<string>,
    tally: Tally,
  ): Promise<void> {
    if (Object.keys(instrument.identifiers).length === 0) return;
    const key = this.#classificationKey(account, instrument);
    const text = keyOf(key);
    if (seen.has(text)) return;
    seen.add(text);
    if (this.#restoreEvidence(account, instrument)) return;
    const held = backoff.get(backoffKey(key.identifiers))?.backoff ?? null;
    if (held != null && instantMillis(held.nextAttempt) > this.#clock().getTime()) {
      hold(tally, held.nextAttempt);
      return;
    }
    if (Date.now() > instantMillis(deadline) || !this.#budget.acquirePermit(account, this.#classificationCost)) {
      tally.due++;
      return;
    }
    const requests = { count: 0 };
    try {
      await this.#classifyCached(account, instrument, profileFirst, requests);
      backoff.delete(backoffKey(key.identifiers));
      tally.looked++;
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      const failures = held == null ? 1 : held.failures + 1;
      const retry = nextAttempt(this.#instant(), failures);
      backoff.set(backoffKey(key.identifiers), {
        identifiers: key.identifiers,
        backoff: { failures, nextAttempt: retry },
      });
      if (e instanceof EnrichmentFailure) this.#budget.record(account, e.result);
      hold(tally, retry);
    } finally {
      this.#release(account, requests);
    }
  }

  /** Stores the classification answers that a result used and the store does not hold yet, so a later run can restore every resolution of this one. */
  persistResolutions(account: ProviderAccount, resolutions: readonly InstrumentResolution[]): void {
    const generation = this.#store.generation(account);
    for (const resolution of resolutions) {
      const status = resolution.lookupStatus;
      if (
        resolution.state === "UNRESOLVED" || Object.keys(resolution.source.identifiers).length === 0 ||
        (status !== "ATTEMPTED" && status !== "NOT_NEEDED")
      ) continue;
      const key = this.#classificationKey(account, resolution.source);
      if (this.#store.readEvidence(account, key.identifiers) != null) continue;
      this.#store.writeEvidence(account, key.identifiers, resolution.evidence, generation);
    }
  }

  configure(policy: CompositionPersistencePolicy, preference: boolean | null): void {
    const configuration: Configuration = { policy, preference };
    const id = accountKey(policy.account);
    const previous = this.#configurations.get(id);
    this.#configurations.set(id, configuration);
    if (previous == null || !sameConfiguration(previous, configuration)) {
      this.#store.configure(policy, preference);
      this.#storeMisses.clear();
      this.#noCompositions.clear();
      this.#restored.clear();
    }
  }

  /** The stored provider answer that the fund has no composition, if known. */
  #storedNoComposition(account: ProviderAccount, fund: CompositionInstrument): NoComposition | null {
    const text = keyOf({ account, identifiers: fund.identifiers });
    if (this.#noCompositions.has(text)) return this.#noCompositions.get(text) ?? null;
    const stored = this.#store.readNoComposition(account, fund.identifiers);
    this.#noCompositions.set(text, stored);
    return stored;
  }

  read(account: ProviderAccount, fund: CompositionInstrument): Snapshot {
    // The held instrument's own stored classification, for example of a directly held share, is known whether or not
    // this run refreshed it: a deferred refresh classifies nothing.
    this.#restoreEvidence(account, fund);
    const latest = this.#coordinator.read(account, fund);
    const retained = this.#store.read(account, fund);
    let resolutions = latest.resolutions;
    // In a new process a stored composition is shown from stored classifications until a successful refresh replaces
    // them. This also holds when the latest attempt of this run failed: a failed refresh must not lose the
    // classifications that the retained composition already had.
    if (resolutions.length === 0 && retained.usableComposition != null) {
      const composition = retained.usableComposition.source;
      const text = keyOf({ account, identifiers: fund.identifiers });
      const known = this.#restored.get(text);
      if (known != null && known.composition === composition) resolutions = known.resolutions;
      else {
        resolutions = this.#storedResolutions(account, composition);
        this.#restored.set(text, { composition, resolutions });
      }
    }
    // A stored answer without composition shows as such after a restart.
    if (latest.latestAttempt == null && latest.attemptedAt == null && retained.usableComposition == null) {
      const absent = this.#storedNoComposition(account, fund);
      if (absent != null) {
        return {
          attemptedAt: absent.storedAt,
          latestAttempt: { status: absent.status, composition: null, retryAfter: null },
          usableComposition: null,
          unverifiedComposition: latest.unverifiedComposition,
          resolutions,
        };
      }
    }
    // Keep source previews and attempt dates even when validation rejected the payload. Only the store decides whether
    // data is usable/retained. Stored provider weights without verified semantics stay unverified.
    const usable = retained.usableComposition;
    const verified = usable != null && usable.semanticsVerified ? usable.source : null;
    const unverified = latest.unverifiedComposition ??
      (usable != null && !usable.semanticsVerified ? usable.source : null);
    return {
      attemptedAt: latest.attemptedAt,
      latestAttempt: latest.latestAttempt,
      usableComposition: verified,
      unverifiedComposition: unverified,
      resolutions,
    };
  }

  refresh(account: ProviderAccount, fund: CompositionInstrument, manual: boolean): Promise<Refresh> {
    return this.#refresh(account, fund, manual, false);
  }

  /**
   * Refreshes the composition of a fund that is not held, for a comparison: the composition is requested, kept and
   * cached like any other, but its constituents are not classified or enriched and the fund itself is not classified,
   * so it causes exactly one provider request (change add-bet-scoreboard).
   */
  refreshCompositionOnly(account: ProviderAccount, fund: CompositionInstrument): Promise<Refresh> {
    return this.#refresh(account, fund, false, true);
  }

  #refresh(
    account: ProviderAccount,
    fund: CompositionInstrument,
    manual: boolean,
    compositionOnly: boolean,
  ): Promise<Refresh> {
    const text = keyOf({ account, identifiers: fund.identifiers });
    const existing = this.#pending.get(text);
    if (existing != null) return existing;

    const result = deferred<Refresh>();
    this.#pending.set(text, result.promise);
    // the next fund is admitted when this one has ended, also by a failure; the retrieval runs on the executor
    const work = this.#tail.then(() =>
      new Promise<Refresh>((resolve, reject) => {
        const run = async () => {
          try {
            resolve(await this.#retrieve(account, fund, manual, compositionOnly));
          } catch (e) {
            reject(e);
          }
        };
        try {
          this.#executor(run);
        } catch (e) {
          reject(e);
        }
      })
    );
    this.#tail = work.then(() => {}, () => {});
    work.then((value) => {
      if (this.#pending.get(text) === result.promise) this.#pending.delete(text);
      result.resolve(value);
    }, (failure) => {
      if (this.#pending.get(text) === result.promise) this.#pending.delete(text);
      result.reject(failure);
    });
    return result.promise;
  }

  async #retrieve(
    account: ProviderAccount,
    fund: CompositionInstrument,
    manual: boolean,
    compositionOnly: boolean,
  ): Promise<Refresh> {
    const state = await this.#credentials.state(account);
    this.#coordinator.configurationChanged(account, state.revision);
    if (!manual && state.mode !== "CONFIGURED") {
      return { disposition: "SUSPENDED", snapshot: this.read(account, fund), retryAt: null };
    }

    // A composition stored within the last cadence interval is current enough: an automatic pass after a restart does
    // not request it again.
    if (!manual) {
      const untouched = this.#coordinator.read(account, fund).attemptedAt == null;
      const stored: ValidationResult | null = untouched ? this.#store.read(account, fund).usableComposition : null;
      if (stored != null) {
        const next = instantMillis(stored.source.provenance.retrievedAt) + 24 * HOUR_MS;
        if (next > this.#clock().getTime()) {
          this.#restoreEvidence(account, fund);
          return { disposition: "CADENCE", snapshot: this.read(account, fund), retryAt: instantOfMillis(next) };
        }
      }
      // The same applies to a stored answer without composition, such as for a directly held share.
      const absent = untouched && stored == null ? this.#storedNoComposition(account, fund) : null;
      if (absent != null && instantMillis(absent.storedAt) + 24 * HOUR_MS > this.#clock().getTime()) {
        if (!compositionOnly) await this.#classifyHeld(account, fund);
        return { disposition: "NO_COMPOSITION", snapshot: this.read(account, fund), retryAt: null };
      }
    }

    const ticket = this.#store.beginRefresh(account, fund);
    // Captured before the request, so an answer arriving after a withdrawal of local storage is not written.
    const generation = this.#store.generation(account);
    const refresh = await this.#coordinator.refresh(account, fund, manual, compositionOnly);
    const disposition: Disposition = refresh.disposition;
    if (!compositionOnly && (disposition === "COMPLETED" || disposition === "NO_COMPOSITION")) {
      await this.#classifyHeld(account, fund);
    }
    const status = refresh.snapshot.latestAttempt?.status ?? null;
    if (disposition === "COMPLETED" && (status === "UNAVAILABLE" || status === "UNSUPPORTED")) {
      this.#store.writeNoComposition(account, fund.identifiers, status, generation);
      this.#noCompositions.delete(keyOf({ account, identifiers: fund.identifiers }));
    }
    // Deferred reads are not new attempts and must not rewrite the store.
    if (disposition === "COMPLETED" && refresh.snapshot.latestAttempt != null) {
      this.#store.complete(ticket, refresh.snapshot.latestAttempt);
    }
    return { disposition, snapshot: this.read(account, fund), retryAt: refresh.retryAt };
  }

  /** Classifies the held instrument itself (fund, stock or bond) so a direct holding resolves to an issuer, not to an unresolved row. */
  async #classifyHeld(account: ProviderAccount, fund: CompositionInstrument): Promise<void> {
    try {
      // A stored answer needs no provider request and no budget.
      if (this.#restoreEvidence(account, fund)) {
        await this.#classifyCached(account, fund, false, { count: 0 });
      } else if (this.#budget.acquirePermit(account, this.#classificationCost)) {
        const requests = { count: 0 };
        try {
          await this.#classifyCached(account, fund, false, requests);
        } finally {
          this.#release(account, requests);
        }
      }
    } catch (e) {
      if (!(e instanceof Error)) throw e;
      // A failed classification does not discard the composition or make the refresh fail; it remains uncached for the
      // next pass.
      const result: CompositionResult = e instanceof EnrichmentFailure
        ? e.result
        : { status: "FAILED", composition: null, retryAfter: null };
      this.#budget.record(account, result);
    }
  }

  /**
   * Enables company enrichment with this session's provider budget, so profile requests and composition requests
   * share one allowance. Profile requests run only while a key is configured for the account.
   */
  enableEnrichment(options: EnrichmentOptions): CompanyEnrichmentService {
    const { account } = options;
    // The credential state is read on the enrichment lane only, never for a snapshot.
    const service = new CompanyEnrichmentService({
      account,
      profiles: options.profiles,
      revenue: options.revenue ?? null,
      profilesEnabled: async () => (await this.#credentials.state(account)).mode === "CONFIGURED",
      register: options.register,
      registerEnabled: options.registerEnabled,
      cache: options.cache,
      budget: this.#budget,
      clock: this.#clock,
      executor: options.executor,
      scheduler: options.scheduler,
    });
    service.addListener(() => this.#notifyEnrichmentListeners());
    this.#companies = options.cache;
    this.#enrichment = service;
    return service;
  }

  /** Calls the listener whenever company attributes changed. Returns the action that removes the listener. */
  addEnrichmentListener(listener: () => void): () => void {
    this.#enrichmentListeners.push(listener);
    return () => {
      const index = this.#enrichmentListeners.indexOf(listener);
      if (index >= 0) this.#enrichmentListeners.splice(index, 1);
    };
  }

  #notifyEnrichmentListeners(): void {
    for (const listener of [...this.#enrichmentListeners]) listener();
  }

  /**
   * Schedules the enrichment of a result's companies. It does not change the calculation; companies with fresh cached
   * attributes cause no request. The promise ends when the scheduled work has run.
   */
  async enrich(companies: readonly Company[]): Promise<void> {
    await this.#enrichment?.schedule(companies);
  }

  /** Stops the running enrichment; answers so far are kept. */
  stopEnrichment(): void {
    this.#enrichment?.stop();
  }

  /** Company attributes and pending count of the latest scheduled result; memory-only. */
  companyAttributes(): CompanySnapshot {
    return this.#enrichment == null ? emptyCompanySnapshot() : this.#enrichment.snapshot();
  }

  /** Whether this session or the store holds an answered classification lookup of the instrument. */
  answered(account: ProviderAccount, instrument: CompositionInstrument): boolean {
    return Object.keys(instrument.identifiers).length > 0 && this.#knownEvidence(account, instrument) != null;
  }

  /** Cached classification of held instruments and constituents, exposed to the analysis. */
  classifications(): InstrumentEvidence[] {
    return [...this.#evidenceCache.values()].filter((cached) => cached.state === "DONE").flatMap((
      cached,
    ) => [...cached.value]);
  }
}

interface Tally {
  looked: number;
  due: number;
  onHold: number;
  next: string | null;
}

function hold(tally: Tally, until: string): void {
  tally.onHold++;
  tally.next = tally.next != null && instantMillis(tally.next) < instantMillis(until) ? tally.next : until;
}
