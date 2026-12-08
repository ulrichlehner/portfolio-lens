// Port of io.portfoliolens.core.CompositionRefreshCoordinator: application-lifetime, session-only refresh coordination
// for one provider. Construction and read never submit work. The application explicitly invokes refresh on initial
// analysis, an automatic eligibility pass or a manual action, never on redraw. There is no internal timer or retry
// loop. Deferred work needs a later explicit invocation while the application is alive.
//
// Automatic cadence is 24 rolling hours from each admitted composition attempt, including failed and manual attempts,
// not completion or source dates. Manual refresh bypasses only cadence, never quota, backoff or suspension. Identical
// account/identifier maps coalesce regardless of display label. Configure one coordinator per provider and share its
// budget with every provider consumer. An instrument that the provider answers without a usable composition is not
// requested again in the same session: the portfolio model has no fund classification, so one probe per identifier
// replaces guessing.
//
// Costs must cover all requests in each injected bounded operation (including identifier lookup). Answers the lookup
// already knows take no budget, and reserved units of a lookup that does not run are released. Enrichment admits at most
// maxEnrichmentLookups operations per refresh through InstrumentResolver's acquirePermit contract. Only usable
// validated snapshots are enriched. Prior usable data keeps its original dates after retrieval/validation failures;
// source previews remain separate. A composition that is arithmetically usable but not semantically verified is
// retained separately as an unverified snapshot: the store may keep it, but it stays labelled unverified and never
// counts as validated coverage. This is not the retention/persistence store. UI jobs and interruptible transport are
// separate concerns: close prevents queued requests and further enrichment, discards late responses and clears memory,
// but cannot interrupt an already executing provider call. The injected executors remain caller-owned.
//
// Port notes. Java runs `retrieve` on an executor thread and waits for the classification tasks with a 100 ms poll;
// here an executor is a function that starts a command, the future is a promise, and the wait for the tasks races them
// against the cancellation of the refresh (close or a configuration change), which needs no timer. The monitor is not
// needed: the code between two awaits runs without interruption, which is what each synchronized block guarantees.
import { IoError } from "../http/io_error.ts";
import type { FundCompositionProvider } from "../provider/fund_composition_provider.ts";
import { type CompositionResult, type FundComposition, type ProviderAccount } from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import { accountKey, identifiersKey, sameAccount, sameIdentifiers } from "./session_composition_store.ts";
import type { CompositionRequestBudget } from "./composition_request_budget.ts";
import { isUsable, validate, validateArithmetic } from "./composition_validator.ts";
import { type Clock, instantMillis, instantOfMillis } from "./dates.ts";
import { type InstrumentEvidence, type InstrumentResolution, withLookupStatus } from "./instrument_evidence.ts";
import { resolve } from "./instrument_resolver.ts";
import { hashMapOrderOfHashes, recordHashCode, stringHashCode, stringMapHashCode } from "./java_hash_map.ts";

export type Disposition =
  | "COMPLETED"
  | "CADENCE"
  | "DEFERRED"
  | "SUSPENDED"
  | "BUSY"
  | "CLOSED"
  | "CONFIGURATION_CHANGED"
  /** The provider already answered that this instrument has no usable composition. It is not asked again in this session. */
  | "NO_COMPOSITION";

export interface Snapshot {
  /** ISO instant. */
  readonly attemptedAt: string | null;
  readonly latestAttempt: CompositionResult | null;
  readonly usableComposition: FundComposition | null;
  readonly unverifiedComposition: FundComposition | null;
  readonly resolutions: readonly InstrumentResolution[];
}

export interface Refresh {
  readonly disposition: Disposition;
  readonly snapshot: Snapshot;
  readonly retryAt: string | null;
}

export interface EnrichmentLookup {
  /** Runs under a reservation of the enrichment cost; it may release the part of it that its requests did not use. */
  lookup(account: ProviderAccount, instrument: CompositionInstrument): Promise<readonly InstrumentEvidence[]>;
  /**
   * An answer known without any request, for example from a cache shared with other funds; it needs no budget. Null
   * (or no such method) when a lookup is needed.
   */
  known?(account: ProviderAccount, instrument: CompositionInstrument): readonly InstrumentEvidence[] | null;
}

/** Optional sanitized failure signal from an enrichment transport. */
export class EnrichmentFailure extends IoError {
  constructor(readonly result: CompositionResult) {
    super("enrichment failure");
    this.name = "EnrichmentFailure";
    if (result.status === "RECEIVED") throw new RangeError("a failure is no received result");
  }
}

/** java.util.concurrent.RejectedExecutionException: an executor that takes no more work. */
export class RejectedExecutionError extends Error {
  constructor() {
    super("rejected");
    this.name = "RejectedExecutionError";
  }
}

/**
 * Java's `Executor`: starts the command. The command's promise says when it ends; an executor that runs a command on
 * the spot returns it, so that the caller can wait, and one that queues or spreads it returns nothing.
 */
export type Executor = (command: () => Promise<void>) => void | Promise<void>;

/** `Runnable::run`: the default of the classification, one lookup after the other. */
export const inlineExecutor: Executor = (command) => command();

/**
 * Attempt time and instrument backoff of one fund, persisted between processes. `composition` says that the answer had
 * a composition (verified or unverified), so the store should hold one. `retryAt` is Instant.MIN where there is none.
 */
export interface Attempt {
  readonly identifiers: Readonly<Record<string, string>>;
  readonly attemptedAt: string;
  readonly retryAt: string;
  readonly noComposition: boolean;
  readonly composition: boolean;
}

interface Pending {
  readonly promise: Promise<Refresh>;
  readonly resolve: (refresh: Refresh) => void;
  /** Settles when the refresh ends from outside (close, configuration change). */
  readonly ended: Promise<typeof ENDED>;
  readonly end: () => void;
}

const ENDED = Symbol("ended");

interface Entry {
  readonly account: ProviderAccount;
  readonly identifiers: Readonly<Record<string, string>>;
  snapshot: Snapshot;
  retryAt: number;
  /** The provider gave a definitive answer without a usable composition. */
  noComposition: boolean;
  /** The latest answer had a composition (verified or unverified), which the store is expected to hold. */
  composition: boolean;
  /** The latest attempt has an answer (or was restored from one); false while it runs. */
  finished: boolean;
  pending: Pending | null;
  /** The refresh requests the composition only: its constituents are neither classified nor enriched. */
  compositionOnly: boolean;
}

const DAY_MS = 24 * 3_600_000;

const emptySnapshot = (): Snapshot => ({
  attemptedAt: null,
  latestAttempt: null,
  usableComposition: null,
  unverifiedComposition: null,
  resolutions: [],
});

const failure = (status: CompositionResult["status"]): CompositionResult => ({
  status,
  composition: null,
  retryAfter: null,
});

function newPending(): Pending {
  let resolveRefresh!: (refresh: Refresh) => void;
  let end!: () => void;
  const promise = new Promise<Refresh>((r) => (resolveRefresh = r));
  const ended = new Promise<typeof ENDED>((r) => (end = () => r(ENDED)));
  return { promise, resolve: resolveRefresh, ended, end };
}

export class CompositionRefreshCoordinator {
  readonly #provider: FundCompositionProvider;
  readonly #budget: CompositionRequestBudget;
  readonly #clock: Clock;
  readonly #executor: Executor;
  readonly #classificationExecutor: Executor;
  readonly #compositionCost: number;
  readonly #enrichmentCost: number;
  readonly #maxEnrichmentLookups: number;
  readonly #maxPending: number;
  readonly #lookup: EnrichmentLookup;
  readonly #entries = new Map<string, Entry>();
  #closed = false;
  #pendingCount = 0;

  /**
   * `classificationExecutor` is the second Java constructor's: where it is not given, the lookups of one refresh run one
   * after the other. A RangeError (IllegalArgumentException) where a cost or limit is out of range.
   */
  constructor(
    provider: FundCompositionProvider,
    budget: CompositionRequestBudget,
    clock: Clock,
    executor: Executor,
    compositionCost: number,
    enrichmentCost: number,
    maxEnrichmentLookups: number,
    maxPending: number,
    lookup: EnrichmentLookup,
    classificationExecutor: Executor = inlineExecutor,
  ) {
    if (compositionCost <= 0 || enrichmentCost <= 0 || maxEnrichmentLookups < 0 || maxPending <= 0) {
      throw new RangeError("invalid cost or limit");
    }
    this.#provider = provider;
    this.#budget = budget;
    this.#clock = clock;
    this.#executor = executor;
    this.#classificationExecutor = classificationExecutor;
    this.#compositionCost = compositionCost;
    this.#enrichmentCost = enrichmentCost;
    this.#maxEnrichmentLookups = maxEnrichmentLookups;
    this.#maxPending = maxPending;
    this.#lookup = lookup;
  }

  #now(): number {
    return this.#clock().getTime();
  }

  #key(account: ProviderAccount, fund: CompositionInstrument): string {
    const items = Object.entries(fund.identifiers);
    if (
      this.#provider.getId() !== account.providerId || items.length === 0 ||
      items.some(([k, v]) => k.trim() === "" || v.trim() === "")
    ) {
      throw new RangeError("another provider or unusable identifiers");
    }
    return JSON.stringify([accountKey(account), identifiersKey(fund.identifiers)]);
  }

  #entry(key: string, account: ProviderAccount, identifiers: Readonly<Record<string, string>>): Entry {
    let entry = this.#entries.get(key);
    if (entry == null) {
      entry = {
        account,
        identifiers,
        snapshot: emptySnapshot(),
        retryAt: -Infinity,
        noComposition: false,
        composition: false,
        finished: false,
        pending: null,
        compositionOnly: false,
      };
      this.#entries.set(key, entry);
    }
    return entry;
  }

  /** The attempts of an account, so a later process keeps the cadence and backoff. */
  attempts(account: ProviderAccount): Attempt[] {
    const result: Attempt[] = [];
    // Java iterates its HashMap of entries, keyed by the record (account, identifiers): the same order here
    const entries = [...this.#entries.values()];
    const order = hashMapOrderOfHashes(entries.map((entry) =>
      recordHashCode(
        recordHashCode(stringHashCode(entry.account.providerId), stringHashCode(entry.account.accountId)),
        stringMapHashCode(entry.identifiers),
      )
    ));
    for (const entry of order.map((index) => entries[index])) {
      // an attempt that a process ended before its answer is not kept, so the next process retries the fund instead of
      // waiting for the cadence
      if (sameAccount(entry.account, account) && entry.snapshot.attemptedAt != null && entry.finished) {
        result.push({
          identifiers: entry.identifiers,
          attemptedAt: entry.snapshot.attemptedAt,
          retryAt: instantOfMillis(entry.retryAt),
          noComposition: entry.noComposition,
          composition: entry.composition,
        });
      }
    }
    return result;
  }

  /**
   * Restores an attempt taken by an earlier process. Only the attempt time, the instrument backoff and the
   * no-composition answer are restored; compositions come from the store.
   */
  restore(account: ProviderAccount, attempt: Attempt): void {
    const fund: CompositionInstrument = { label: "", identifiers: attempt.identifiers };
    const entry = this.#entry(this.#key(account, fund), account, attempt.identifiers);
    if (entry.pending != null) return;
    entry.snapshot = { ...entry.snapshot, attemptedAt: attempt.attemptedAt };
    entry.retryAt = instantMillis(attempt.retryAt);
    entry.noComposition = attempt.noComposition;
    entry.composition = attempt.composition;
    entry.finished = true;
  }

  read(account: ProviderAccount, fund: CompositionInstrument): Snapshot {
    const entry = this.#entries.get(this.#key(account, fund));
    return entry == null ? emptySnapshot() : entry.snapshot;
  }

  /**
   * `compositionOnly` requests the composition and nothing else: no constituent is looked up, so no classification,
   * profile or revenue request follows (change add-bet-scoreboard, for the benchmark fund).
   */
  refresh(
    account: ProviderAccount,
    fund: CompositionInstrument,
    manual: boolean,
    compositionOnly = false,
  ): Promise<Refresh> {
    const key = this.#key(account, fund);
    if (this.#closed) return Promise.resolve({ disposition: "CLOSED", snapshot: emptySnapshot(), retryAt: null });
    const entry = this.#entry(key, account, fund.identifiers);
    if (entry.pending != null) return entry.pending.promise;
    const deferred = this.#deferred(account, entry, manual);
    if (deferred != null) return Promise.resolve(deferred);
    if (this.#pendingCount >= this.#maxPending) {
      return Promise.resolve({ disposition: "BUSY", snapshot: entry.snapshot, retryAt: null });
    }
    const pending = newPending();
    entry.pending = pending;
    entry.compositionOnly = compositionOnly;
    this.#pendingCount++;
    try {
      this.#executor(() => this.#retrieve(account, fund, entry, pending, manual));
    } catch (e) {
      if (!(e instanceof RejectedExecutionError)) throw e;
      this.#finish(entry, pending, { disposition: "BUSY", snapshot: entry.snapshot, retryAt: null });
    }
    return pending.promise;
  }

  #deferred(account: ProviderAccount, entry: Entry, manual: boolean): Refresh | null {
    if (entry.noComposition) return { disposition: "NO_COMPOSITION", snapshot: entry.snapshot, retryAt: null };
    if (this.#budget.isSuspended(account)) return { disposition: "SUSPENDED", snapshot: entry.snapshot, retryAt: null };
    const next = this.#budget.nextAvailable(account, this.#compositionCost);
    const now = this.#now();
    if (next == null || instantMillis(next) > now) {
      return { disposition: "DEFERRED", snapshot: entry.snapshot, retryAt: next };
    }
    if (entry.retryAt > now) {
      return { disposition: "DEFERRED", snapshot: entry.snapshot, retryAt: instantOfMillis(entry.retryAt) };
    }
    const cadence = entry.snapshot.attemptedAt == null ? null : instantMillis(entry.snapshot.attemptedAt) + DAY_MS;
    if (!manual && cadence != null && cadence > now) {
      return { disposition: "CADENCE", snapshot: entry.snapshot, retryAt: instantOfMillis(cadence) };
    }
    return null;
  }

  #active(entry: Entry, pending: Pending): boolean {
    return !this.#closed && entry.pending === pending;
  }

  async #retrieve(
    account: ProviderAccount,
    fund: CompositionInstrument,
    entry: Entry,
    pending: Pending,
    manual: boolean,
  ): Promise<void> {
    if (!this.#active(entry, pending)) return;
    const deferred = this.#deferred(account, entry, manual);
    if (deferred != null || !this.#budget.acquirePermit(account, this.#compositionCost)) {
      this.#finish(
        entry,
        pending,
        deferred ?? {
          disposition: "DEFERRED",
          snapshot: entry.snapshot,
          retryAt: this.#budget.nextAvailable(account, this.#compositionCost),
        },
      );
      return;
    }
    entry.snapshot = { ...entry.snapshot, attemptedAt: instantOfMillis(this.#now()) };
    entry.finished = false;

    let result: CompositionResult;
    try {
      const answer = await this.#provider.getComposition(account, fund);
      if (answer == null) throw new TypeError("no result");
      result = answer;
      const source = result.composition;
      if (
        source != null &&
        (!sameAccount(source.provenance.source, account) ||
          !sameIdentifiers(source.provenance.fund.identifiers, entry.identifiers))
      ) {
        result = failure("MALFORMED_RESPONSE");
      }
    } catch {
      // Do not retain exception messages or provider payloads.
      result = failure("FAILED");
    }

    if (!this.#active(entry, pending)) return;
    this.#budget.record(account, result);
    const received = result.composition;
    const usable = received != null && isUsable(validate(received)) ? received : null;
    // Arithmetic acceptance only, explicitly unverified. Never stored as validated data; it is classified and displayed.
    const unverified = usable == null && received != null && isUsable(validateArithmetic(received)) ? received : null;
    if (this.#active(entry, pending)) {
      // A provider answer without any usable composition is definitive for this session: ask the instrument once and
      // skip it afterwards, so a stock never costs a request per refresh. It concerns this instrument only, never the
      // account's other funds.
      const noComposition = result.status === "UNAVAILABLE" || result.status === "UNSUPPORTED";
      entry.noComposition = noComposition;
      entry.composition = usable != null || unverified != null;
      const unusableComposition = !noComposition && received != null && usable == null && unverified == null;
      // a failed answer holds this instrument only; the account backs off on its own rules (rate limits,
      // authentication, failures in a row)
      let failed: boolean;
      switch (result.status) {
        case "RECEIVED":
        case "UNAVAILABLE":
        case "UNSUPPORTED":
        case "CANCELLED":
        // account-wide states, lifted by a new key or the provider's retry time
        case "AUTHENTICATION_FAILED":
        case "ENTITLEMENT_FAILED":
        case "RATE_LIMITED":
          failed = false;
          break;
        default:
          failed = true;
      }
      entry.retryAt = unusableComposition || failed
        ? this.#now() + this.#budget.failureBackoffSeconds * 1000
        : -Infinity;
    }
    // Classify the constituents of a received composition (verified or unverified) so the analysis can resolve them to
    // issuers.
    const source = usable ?? unverified;
    const resolutions = source != null && !entry.compositionOnly
      ? await this.#enrich(account, source, entry, pending)
      : [];
    if (!this.#active(entry, pending)) return;
    const nextUsable = usable ?? entry.snapshot.usableComposition;
    const nextUnverified = usable != null ? null : unverified ?? entry.snapshot.unverifiedComposition;
    entry.snapshot = {
      attemptedAt: entry.snapshot.attemptedAt,
      latestAttempt: result,
      usableComposition: nextUsable,
      unverifiedComposition: nextUnverified,
      resolutions,
    };
    entry.finished = true;
    this.#finish(entry, pending, { disposition: "COMPLETED", snapshot: entry.snapshot, retryAt: null });
  }

  async #enrich(
    account: ProviderAccount,
    composition: FundComposition,
    entry: Entry,
    pending: Pending,
  ): Promise<InstrumentResolution[]> {
    // a task ends with its resolution, null where the refresh ended first, or the Error that a bug threw
    type Outcome = InstrumentResolution | null | Error;
    const tasks: Promise<Outcome>[] = [];
    const distinct = new Map<string, Promise<Outcome>>();
    const evidence = new Map<string, readonly InstrumentEvidence[]>();
    for (const previous of entry.snapshot.resolutions) {
      evidence.set(identifiersKey(previous.source.identifiers), previous.evidence);
    }
    let permits = 0;
    for (const row of composition.constituents) {
      const source = row.instrument;
      const key = identifiersKey(source.identifiers);
      const existing = distinct.get(key);
      if (existing != null) {
        tasks.push(existing);
        continue;
      }
      const known = evidence.get(key) ?? [];
      let complete!: (outcome: Outcome) => void;
      const task = new Promise<Outcome>((r) => (complete = r));
      tasks.push(task);
      distinct.set(key, task);
      const initial = await resolve(source, known, () => Promise.resolve([]), () => false);
      if (initial.lookupStatus === "BUDGET_EXHAUSTED") {
        // A constituent of an overlapping fund is answered already.
        const answered = this.#lookup.known?.(account, source) ?? null;
        if (answered != null) {
          complete(await resolve(source, known, () => Promise.resolve(answered), () => true));
          continue;
        }
      }
      if (!this.#active(entry, pending)) return [];
      const admitted = initial.lookupStatus === "BUDGET_EXHAUSTED" && permits < this.#maxEnrichmentLookups &&
        this.#budget.acquirePermit(account, this.#enrichmentCost);
      if (admitted) permits++;
      if (!admitted) {
        // name the limit that stopped the lookup
        const limit = permits >= this.#maxEnrichmentLookups
          ? "LOOKUP_LIMIT" as const
          : this.#budget.refusal(account, this.#enrichmentCost) ?? "BUDGET_EXHAUSTED" as const;
        complete(initial.lookupStatus === "BUDGET_EXHAUSTED" ? withLookupStatus(initial, limit) : initial);
        continue;
      }
      try {
        const started = this.#classificationExecutor(async () => {
          if (!this.#active(entry, pending)) {
            this.#budget.release(account, this.#enrichmentCost);
            complete(null);
            return;
          }
          if (!this.#budget.canExecuteReserved(account)) {
            // a backoff began after the permit was granted
            this.#budget.release(account, this.#enrichmentCost);
            complete(withLookupStatus(initial, "BACKOFF"));
            return;
          }
          try {
            complete(
              await resolve(source, known, async (item) => {
                try {
                  return [...await this.#lookup.lookup(account, item)];
                } catch (e) {
                  if (this.#active(entry, pending)) {
                    this.#budget.record(account, e instanceof EnrichmentFailure ? e.result : failure("FAILED"));
                  }
                  throw new IoError("lookup failed");
                }
              }, () => true),
            );
          } catch (e) {
            complete(e instanceof Error ? e : new Error(String(e)));
          }
        });
        if (started instanceof Promise) await started;
      } catch (e) {
        if (!(e instanceof RejectedExecutionError)) throw e;
        this.#budget.release(account, this.#enrichmentCost);
        complete(initial);
      }
    }
    const resolved: InstrumentResolution[] = [];
    for (let index = 0; index < tasks.length; index++) {
      if (!this.#active(entry, pending)) return [];
      const outcome = await Promise.race([tasks[index], pending.ended]);
      if (outcome === ENDED) return [];
      if (outcome instanceof Error) throw new Error("classification failed", { cause: outcome });
      if (outcome != null) resolved.push({ ...outcome, source: composition.constituents[index].instrument });
    }
    if (!this.#active(entry, pending)) return [];
    return resolved;
  }

  #finish(entry: Entry, pending: Pending, result: Refresh): void {
    entry.pending = null;
    this.#pendingCount--;
    pending.resolve(result);
    pending.end();
  }

  configurationChanged(account: ProviderAccount, revision: bigint): void {
    if (this.#closed || !this.#budget.configurationChanged(account, revision)) return;
    for (const entry of this.#entries.values()) {
      if (!sameAccount(entry.account, account)) continue;
      const status = entry.snapshot.latestAttempt?.status;
      if (status === "AUTHENTICATION_FAILED" || status === "ENTITLEMENT_FAILED") {
        entry.snapshot = { ...entry.snapshot, attemptedAt: null };
      }
      if (entry.pending != null) {
        this.#finish(entry, entry.pending, {
          disposition: "CONFIGURATION_CHANGED",
          snapshot: entry.snapshot,
          retryAt: null,
        });
      }
    }
  }

  close(): void {
    this.#closed = true;
    for (const entry of this.#entries.values()) {
      if (entry.pending != null) {
        this.#finish(entry, entry.pending, { disposition: "CLOSED", snapshot: emptySnapshot(), retryAt: null });
      }
    }
    this.#entries.clear();
  }
}
