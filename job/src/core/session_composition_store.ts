// Port of io.portfoliolens.core.SessionCompositionStore: in-memory implementation and common validation/retention
// semantics. Closing discards all session data. A permitted maximum age is measured from the original retrieval
// instant, with expiry inclusive at the boundary. Future retrieval dates are rejected rather than extending retention.
// Policy withdrawal retains permitted session analysis, but never grants runtime rights in itself.
//
// Java guards every public method with the object's monitor, so that policy changes, deletion and the commit of a
// refresh cannot interleave. Here every method runs to its end without a pause, which is the same guarantee.
import { IoError } from "../http/io_error.ts";
import { type Clock, instantMillis } from "./dates.ts";
import type { CompositionResult, CompositionStatus, FundComposition, ProviderAccount } from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import { validate } from "./composition_cache_codec.ts";
import type { CompositionPersistencePolicy } from "./composition_persistence_policy.ts";
import type { ValidationResult } from "./composition_validator.ts";
import { effectiveMode } from "./composition_persistence_policy.ts";
import type { CacheStatus, CompositionStore, Snapshot, State, Ticket } from "./composition_store.ts";
import type { InstrumentEvidence } from "./instrument_evidence.ts";

/** A stored provider answer that the fund has no composition. */
export interface NoComposition {
  readonly storedAt: string;
  readonly status: "UNAVAILABLE" | "UNSUPPORTED";
}

interface AccountSettings {
  policy: CompositionPersistencePolicy;
  persistent: boolean;
  diskFailure: boolean;
  generation: number;
  /** Reads prune the whole account at most once per interval. */
  nextPrune: number;
}

/**
 * A full prune reads every record of the account. Reads repeat it at most this often; a read of an expired record
 * removes it at once.
 */
const PRUNE_INTERVAL_MS = 3_600_000;

interface Entry {
  account: ProviderAccount;
  usable: ValidationResult | null;
  attempt: CompositionStatus | null;
  status: CacheStatus;
  sequence: number;
}

class RefreshTicket implements Ticket {
  readonly kind = "ticket" as const;
  consumed = false;

  constructor(
    readonly owner: SessionCompositionStore,
    readonly key: string,
    readonly account: ProviderAccount,
    readonly identifiers: Readonly<Record<string, string>>,
    readonly generation: number,
    readonly sequence: number,
  ) {}
}

/** The same identifiers whatever the order of their keys. */
export function identifiersKey(identifiers: Readonly<Record<string, string>>): string {
  return JSON.stringify(Object.entries(identifiers).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

export const accountKey = (account: ProviderAccount) => JSON.stringify([account.providerId, account.accountId]);

export const sameAccount = (a: ProviderAccount, b: ProviderAccount) =>
  a.providerId === b.providerId && a.accountId === b.accountId;

export const sameIdentifiers = (a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) =>
  identifiersKey(a) === identifiersKey(b);

export class SessionCompositionStore implements CompositionStore {
  protected readonly clock: Clock;
  readonly #accounts = new Map<string, AccountSettings>();
  readonly #entries = new Map<string, Entry>();
  #closed = false;

  constructor(clock: Clock) {
    this.clock = clock;
  }

  protected supportsPersistence(): boolean {
    return false;
  }

  /** The current instant, in milliseconds. */
  protected now(): number {
    return this.clock().getTime();
  }

  /** An IoError is the failure of the disk: it ends the use of the disk, never the session data. */
  static #diskFailed(e: unknown): boolean {
    if (e instanceof IoError) return true;
    throw e;
  }

  configure(policy: CompositionPersistencePolicy, preference: boolean | null): void {
    if (this.#closed) throw new Error("closed");
    const accountId = accountKey(policy.account);
    let account = this.#accounts.get(accountId);
    if (account == null) {
      account = { policy, persistent: false, diskFailure: false, generation: 0, nextPrune: -Infinity };
      this.#accounts.set(accountId, account);
    }
    account.generation++;
    account.policy = policy;
    account.persistent = this.supportsPersistence() && effectiveMode(policy, preference) === "PERSISTENT";
    account.diskFailure = false;
    try {
      if (account.persistent) {
        this.pruneDisk(policy);
        account.nextPrune = this.now() + PRUNE_INTERVAL_MS;
      } else this.deleteDisk(policy.account);
    } catch (e) {
      account.diskFailure = SessionCompositionStore.#diskFailed(e);
    }
    for (const entry of this.#entries.values()) {
      if (sameAccount(entry.account, policy.account)) this.#expire(entry, policy);
    }
  }

  #key(account: ProviderAccount, fund: CompositionInstrument): string {
    const items = Object.entries(fund.identifiers);
    if (
      !this.#accounts.has(accountKey(account)) || items.length === 0 ||
      items.some(([k, v]) => k.trim() === "" || v.trim() === "")
    ) {
      throw new RangeError("unknown account or unusable identifiers");
    }
    return JSON.stringify([accountKey(account), identifiersKey(fund.identifiers)]);
  }

  /** Whether a composition is beyond its retention (or retrieved in the future). */
  protected expired(retrieved: FundComposition | string, policy: CompositionPersistencePolicy): boolean {
    const at = instantMillis(typeof retrieved === "string" ? retrieved : retrieved.provenance.retrievedAt);
    const now = this.now();
    return at > now ||
      (policy.maximumAgeSeconds != null && now - at >= policy.maximumAgeSeconds * 1000);
  }

  #expire(entry: Entry, policy: CompositionPersistencePolicy): void {
    if (entry.usable != null && this.expired(entry.usable.source, policy)) {
      entry.usable = null;
      entry.status = "EXPIRED";
    }
  }

  #snapshot(account: ProviderAccount, entry: Entry): Snapshot {
    const settings = this.#accounts.get(accountKey(account))!;
    const state: State = this.#closed
      ? "CLOSED"
      : settings.diskFailure
      ? "DISK_FAILURE"
      : settings.persistent
      ? "PERSISTENT"
      : "SESSION_ONLY";
    return { usableComposition: entry.usable, latestAttempt: entry.attempt, state, cacheStatus: entry.status };
  }

  read(account: ProviderAccount, fund: CompositionInstrument): Snapshot {
    const key = this.#key(account, fund);
    if (this.#closed) return { usableComposition: null, latestAttempt: null, state: "CLOSED", cacheStatus: "MISS" };
    const settings = this.#accounts.get(accountKey(account))!;
    let entry = this.#entries.get(key);
    if (entry == null) {
      entry = { account, usable: null, attempt: null, status: "MISS", sequence: 0 };
      this.#entries.set(key, entry);
    }
    this.#expire(entry, settings.policy);
    if (settings.persistent && !settings.diskFailure) {
      try {
        // Also remove expired files when session memory already exists.
        if (this.now() >= settings.nextPrune) {
          this.pruneDisk(settings.policy);
          settings.nextPrune = this.now() + PRUNE_INTERVAL_MS;
        }
        if (entry.usable == null) {
          const loaded = this.readDisk(account, fund);
          entry.status = loaded.cacheStatus;
          entry.usable = loaded.usableComposition;
          this.#expire(entry, settings.policy);
          if (entry.status === "EXPIRED") this.pruneDisk(settings.policy);
        }
      } catch (e) {
        settings.diskFailure = SessionCompositionStore.#diskFailed(e);
      }
    }
    return this.#snapshot(account, entry);
  }

  beginRefresh(account: ProviderAccount, fund: CompositionInstrument): Ticket {
    if (this.#closed) throw new Error("closed");
    this.read(account, fund);
    const key = this.#key(account, fund);
    const entry = this.#entries.get(key)!;
    return new RefreshTicket(
      this,
      key,
      account,
      fund.identifiers,
      this.#accounts.get(accountKey(account))!.generation,
      ++entry.sequence,
    );
  }

  complete(ticket: Ticket, attempt: CompositionResult): Snapshot {
    if (!(ticket instanceof RefreshTicket) || ticket.owner !== this || ticket.consumed) {
      throw new RangeError("not a pending ticket of this store");
    }
    const pending = ticket;
    pending.consumed = true;
    const settings = this.#accounts.get(accountKey(pending.account))!;
    if (this.#closed) return { usableComposition: null, latestAttempt: null, state: "CLOSED", cacheStatus: "MISS" };
    const fund: CompositionInstrument = { label: "", identifiers: pending.identifiers };
    this.read(pending.account, fund);
    const entry = this.#entries.get(pending.key)!;
    if (pending.sequence !== entry.sequence) return this.#snapshot(pending.account, entry);
    entry.attempt = attempt.status;
    const source = attempt.composition;
    const validated = source == null ? null : (
      !sameAccount(source.provenance.source, pending.account) ||
        !sameIdentifiers(source.provenance.fund.identifiers, pending.identifiers) ||
        instantMillis(source.provenance.retrievedAt) > this.now()
        ? null
        : validate(source)
    );
    if (source != null && validated == null) entry.attempt = "MALFORMED_RESPONSE";
    if (validated != null && !this.expired(validated.source, settings.policy)) {
      entry.usable = validated;
      entry.status = "AVAILABLE";
      // Same exclusivity protects policy changes, deletion AND the atomic commit.
      if (settings.persistent && !settings.diskFailure && pending.generation === settings.generation) {
        try {
          this.writeDisk(entry.usable.source, settings.policy);
          this.#expire(entry, settings.policy);
        } catch (e) {
          settings.diskFailure = SessionCompositionStore.#diskFailed(e);
        }
      }
    }
    return this.#snapshot(pending.account, entry);
  }

  /**
   * Generation of the account's current storage configuration. Capture it before an asynchronous lookup and pass it to
   * `writeEvidence`, so an answer that arrives after a policy change or deletion cannot be stored. -1 for an account
   * that was never configured.
   */
  generation(account: ProviderAccount): number {
    return this.#accounts.get(accountKey(account))?.generation ?? -1;
  }

  /** The settings of the account when its disk may be used, else null. */
  #usableDisk(account: ProviderAccount): AccountSettings | null {
    const settings = this.#accounts.get(accountKey(account));
    return this.#closed || settings == null || !settings.persistent || settings.diskFailure ? null : settings;
  }

  /**
   * Classification answers stored for the identifiers, if any. Null means unknown (never stored, expired, not
   * persistent or discarded); an empty list is a stored answer without evidence.
   */
  readEvidence(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
  ): readonly InstrumentEvidence[] | null {
    const settings = this.#usableDisk(account);
    if (settings == null) return null;
    try {
      return this.readEvidenceDisk(account, identifiers, settings.policy);
    } catch (e) {
      settings.diskFailure = SessionCompositionStore.#diskFailed(e);
      return null;
    }
  }

  /** Stores a classification answer unless the account's configuration changed since the generation. */
  writeEvidence(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
    evidence: readonly InstrumentEvidence[],
    generation: number,
  ): void {
    const copy = [...evidence];
    const settings = this.#usableDisk(account);
    if (settings == null || settings.generation !== generation || Object.keys(identifiers).length === 0) return;
    try {
      this.writeEvidenceDisk(account, identifiers, copy, settings.policy);
    } catch (e) {
      settings.diskFailure = SessionCompositionStore.#diskFailed(e);
    }
  }

  /** Stored answer that the fund has no composition, if any. Null means unknown (never stored, expired, not persistent or discarded). */
  readNoComposition(account: ProviderAccount, identifiers: Readonly<Record<string, string>>): NoComposition | null {
    const settings = this.#usableDisk(account);
    if (settings == null) return null;
    try {
      return this.readNoCompositionDisk(account, identifiers, settings.policy);
    } catch (e) {
      settings.diskFailure = SessionCompositionStore.#diskFailed(e);
      return null;
    }
  }

  /**
   * Stores the provider answer that the fund has no composition (status unavailable or unsupported) unless the
   * account's configuration changed since the generation.
   */
  writeNoComposition(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
    status: CompositionStatus,
    generation: number,
  ): void {
    if (status !== "UNAVAILABLE" && status !== "UNSUPPORTED") throw new RangeError("not an answer without composition");
    const settings = this.#usableDisk(account);
    if (settings == null || settings.generation !== generation || Object.keys(identifiers).length === 0) return;
    try {
      this.writeNoCompositionDisk(account, identifiers, status, settings.policy);
    } catch (e) {
      settings.diskFailure = SessionCompositionStore.#diskFailed(e);
    }
  }

  deleteRetained(account: ProviderAccount): void {
    const settings = this.#accounts.get(accountKey(account));
    if (settings == null) throw new TypeError("account was never configured");
    settings.generation++;
    try {
      this.deleteDisk(account);
    } catch (e) {
      settings.diskFailure = SessionCompositionStore.#diskFailed(e);
    }
  }

  protected pruneDisk(_policy: CompositionPersistencePolicy): void {
    // Session-only stores never touch the filesystem.
  }

  protected deleteDisk(_account: ProviderAccount): void {
    // Session-only stores never touch the filesystem.
  }

  protected readDisk(_account: ProviderAccount, _fund: CompositionInstrument): Snapshot {
    return { usableComposition: null, latestAttempt: null, state: "SESSION_ONLY", cacheStatus: "MISS" };
  }

  protected writeDisk(_composition: FundComposition, _policy: CompositionPersistencePolicy): void {
    // Session-only stores never touch the filesystem.
  }

  protected readEvidenceDisk(
    _account: ProviderAccount,
    _identifiers: Readonly<Record<string, string>>,
    _policy: CompositionPersistencePolicy,
  ): readonly InstrumentEvidence[] | null {
    return null;
  }

  protected writeEvidenceDisk(
    _account: ProviderAccount,
    _identifiers: Readonly<Record<string, string>>,
    _evidence: readonly InstrumentEvidence[],
    _policy: CompositionPersistencePolicy,
  ): void {
    // Session-only stores never touch the filesystem.
  }

  protected readNoCompositionDisk(
    _account: ProviderAccount,
    _identifiers: Readonly<Record<string, string>>,
    _policy: CompositionPersistencePolicy,
  ): NoComposition | null {
    return null;
  }

  protected writeNoCompositionDisk(
    _account: ProviderAccount,
    _identifiers: Readonly<Record<string, string>>,
    _status: "UNAVAILABLE" | "UNSUPPORTED",
    _policy: CompositionPersistencePolicy,
  ): void {
    // Session-only stores never touch the filesystem.
  }

  close(): void {
    this.#closed = true;
    this.#entries.clear();
    // Tickets remain consumable after close, but can neither publish nor write.
  }
}
