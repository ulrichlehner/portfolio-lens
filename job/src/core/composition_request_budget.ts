// Port of io.portfoliolens.core.CompositionRequestBudget: shared, in-memory provider admission control. Supply the same
// instance to all consumers of a provider's allowance, including enrichment and other features. Limits and request
// costs are caller-supplied known units, not inferred plan entitlements. Admission charges the complete bounded
// operation up front; a caller that knows how many requests the operation actually made returns the unused units with
// `release`, so the budget reflects real usage. This cannot account for external clients. No timers, waiting, network
// calls or disk writes are performed.
//
// Instants are ISO text at the interface and milliseconds inside; durations are seconds; the configuration revision is a
// bigint, as it is a Java long (the job's key revision uses all 64 bits). Java guards every method with
// a monitor; the single thread of the job needs none.
import { type Clock, instantMillis, instantOfMillis } from "./dates.ts";
import type { CompositionResult, ProviderAccount } from "./composition.ts";
import type { LookupStatus } from "./instrument_evidence.ts";

/** Units admitted at one instant; part of the persisted state. */
export interface Charge {
  readonly at: string;
  readonly units: number;
}

/**
 * Persisted per-account state: suspension, its configuration revision and the backoff deadline. Java keys these by
 * account in a map; here each entry names its account.
 */
export interface AccountSnapshot {
  readonly account: ProviderAccount;
  readonly configuration: bigint;
  readonly suspended: boolean;
  readonly retryAt: string;
}

/**
 * The complete admission state, so a later process can continue with the same limits. It contains no provider payload,
 * no credentials and no amounts.
 */
export interface BudgetSnapshot {
  readonly charges: readonly Charge[];
  readonly providerRetryAt: string;
  readonly accounts: readonly AccountSnapshot[];
}

/**
 * Units used in the current window, the capacity, and when the oldest charge leaves the window (null when nothing is
 * charged).
 */
export interface Usage {
  readonly used: number;
  readonly capacity: number;
  readonly windowSeconds: number;
  readonly oldestExpiresAt: string | null;
}

export const exhausted = (usage: Usage) => usage.used >= usage.capacity;

interface AccountState {
  configuration: bigint;
  suspended: boolean;
  retryAt: number;
  /** Failures in a row; a single failure concerns one instrument, not the account. */
  consecutiveFailures: number;
}

/** Failures in a row after which the whole account backs off. */
export const FAILURES_BEFORE_BACKOFF = 3;

const accountKey = (account: ProviderAccount) => JSON.stringify([account.providerId, account.accountId]);

export class CompositionRequestBudget {
  readonly #providerId: string;
  readonly #clock: Clock;
  readonly #capacity: number;
  readonly #windowMs: number;
  readonly #failureBackoffMs: number;
  /** Oldest first, in time order. */
  #charges: { at: number; units: number }[] = [];
  readonly #accounts = new Map<string, { account: ProviderAccount; state: AccountState }>();
  #used = 0;
  #providerRetryAt = -Infinity;
  #observedAt = -Infinity;

  /** A RangeError (IllegalArgumentException) where the provider is blank or a number is not positive. */
  constructor(
    providerId: string,
    clock: Clock,
    capacity: number,
    windowSeconds: number,
    failureBackoffSeconds: number,
  ) {
    if (providerId.trim() === "" || capacity < 0 || windowSeconds <= 0 || failureBackoffSeconds <= 0) {
      throw new RangeError("invalid budget");
    }
    this.#providerId = providerId;
    this.#clock = clock;
    this.#capacity = capacity;
    this.#windowMs = windowSeconds * 1000;
    this.#failureBackoffMs = failureBackoffSeconds * 1000;
  }

  usage(): Usage {
    this.#now();
    return {
      used: this.#used,
      capacity: this.#capacity,
      windowSeconds: this.#windowMs / 1000,
      oldestExpiresAt: this.#charges.length === 0 ? null : instantOfMillis(this.#charges[0].at + this.#windowMs),
    };
  }

  /** The current admission state; expired charges are dropped first. */
  snapshot(): BudgetSnapshot {
    this.#now();
    return {
      charges: this.#charges.map((c) => ({ at: instantOfMillis(c.at), units: c.units })),
      providerRetryAt: instantOfMillis(this.#providerRetryAt),
      // parity: Java's HashMap order is unspecified; the accounts are listed by key so that equal states give equal text
      accounts: [...this.#accounts.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map((
        [, { account, state }],
      ) => ({
        account,
        configuration: state.configuration,
        suspended: state.suspended,
        retryAt: instantOfMillis(state.retryAt),
      })),
    };
  }

  /**
   * Replaces the admission state with one taken earlier, possibly by another process. Charges outside the window are
   * ignored; charges are kept in time order.
   */
  restore(snapshot: BudgetSnapshot): void {
    this.#charges = [];
    this.#used = 0;
    const kept = snapshot.charges.filter((c) => c.units > 0).map((c) => ({ at: instantMillis(c.at), units: c.units }))
      .sort((a, b) => a.at - b.at);
    for (const charge of kept) {
      this.#charges.push(charge);
      this.#used += charge.units;
    }
    this.#providerRetryAt = instantMillis(snapshot.providerRetryAt);
    this.#accounts.clear();
    for (const value of snapshot.accounts) {
      const state = this.#account(value.account);
      state.configuration = value.configuration;
      state.suspended = value.suspended;
      state.retryAt = instantMillis(value.retryAt);
    }
    this.#now();
  }

  /** Delay in seconds used by the coordinator for an instrument-specific failure. */
  get failureBackoffSeconds(): number {
    return this.#failureBackoffMs / 1000;
  }

  #account(account: ProviderAccount): AccountState {
    if (this.#providerId !== account.providerId) throw new RangeError("another provider");
    const key = accountKey(account);
    let entry = this.#accounts.get(key);
    if (entry == null) {
      entry = { account, state: { configuration: 0n, suspended: false, retryAt: -Infinity, consecutiveFailures: 0 } };
      this.#accounts.set(key, entry);
    }
    return entry.state;
  }

  /** The latest instant seen: a clock that runs backwards does not give quota back. */
  #now(): number {
    const current = this.#clock().getTime();
    if (current > this.#observedAt) this.#observedAt = current;
    while (this.#charges.length > 0 && !(this.#charges[0].at + this.#windowMs > this.#observedAt)) {
      this.#used -= this.#charges.shift()!.units;
    }
    return this.#observedAt;
  }

  /**
   * Admits the units only while at least the given headroom stays available afterwards, so requests of lower priority
   * leave room for other requests. A RangeError where the units are not positive or the headroom is negative.
   */
  acquirePermit(account: ProviderAccount, units: number, headroom = 0): boolean {
    if (units <= 0 || headroom < 0) throw new RangeError("invalid units");
    const state = this.#account(account);
    const current = this.#now();
    if (
      state.suspended || current < this.#providerRetryAt || current < state.retryAt ||
      units > this.#capacity - this.#used - headroom
    ) {
      return false;
    }
    this.#charges.push({ at: current, units });
    this.#used += units;
    return true;
  }

  /**
   * Returns reserved units that an admitted operation did not use. They are taken from the oldest charges in the
   * window, so capacity never becomes available earlier than with exact accounting.
   */
  release(account: ProviderAccount, units: number): void {
    if (units < 0) throw new RangeError("negative units");
    this.#account(account);
    this.#now();
    let remaining = Math.min(units, this.#used);
    this.#used -= remaining;
    while (remaining > 0) {
      const oldest = this.#charges.shift()!;
      if (oldest.units > remaining) {
        this.#charges.unshift({ at: oldest.at, units: oldest.units - remaining });
        remaining = 0;
      } else {
        remaining -= oldest.units;
      }
    }
  }

  isSuspended(account: ProviderAccount): boolean {
    return this.#account(account).suspended;
  }

  /** Recheck suspension/backoff before executing work whose cost is already reserved. */
  canExecuteReserved(account: ProviderAccount): boolean {
    const state = this.#account(account);
    const current = this.#now();
    return !state.suspended && !(current < this.#providerRetryAt) && !(current < state.retryAt);
  }

  /** Why a permit for the given units would be refused now; null when it would be granted. */
  refusal(account: ProviderAccount, units: number): LookupStatus | null {
    const state = this.#account(account);
    const current = this.#now();
    if (state.suspended || current < this.#providerRetryAt || current < state.retryAt) return "BACKOFF";
    if (units > this.#capacity - this.#used) return "BUDGET_EXHAUSTED";
    return null;
  }

  /** The instant from which the units can be admitted; null when no finite deadline exists (suspended or cost exceeds capacity). */
  nextAvailable(account: ProviderAccount, units: number): string | null {
    if (units <= 0) throw new RangeError("invalid units");
    const state = this.#account(account);
    const current = this.#now();
    if (state.suspended || units > this.#capacity) return null;
    let deadline = Math.max(current, this.#providerRetryAt, state.retryAt);
    let remaining = this.#used;
    for (const charge of this.#charges) {
      if (units <= this.#capacity - remaining) break;
      remaining -= charge.units;
      deadline = Math.max(deadline, charge.at + this.#windowMs);
    }
    return instantOfMillis(deadline);
  }

  /** Rate limits protect the shared provider allowance; auth is account-local. */
  record(account: ProviderAccount, result: CompositionResult): void {
    const state = this.#account(account);
    const current = this.#now();
    switch (result.status) {
      case "AUTHENTICATION_FAILED":
      case "ENTITLEMENT_FAILED":
        state.suspended = true;
        break;
      case "RATE_LIMITED": {
        const given = result.retryAfter == null ? NaN : instantMillis(result.retryAfter);
        const deadline = given > current ? given : current + this.#failureBackoffMs;
        if (deadline > this.#providerRetryAt) this.#providerRetryAt = deadline;
        break;
      }
      case "RECEIVED":
      case "UNAVAILABLE":
      case "UNSUPPORTED":
        // Success cannot clear an overlapping failure or suspension.
        state.consecutiveFailures = 0;
        break;
      case "CANCELLED":
        // not an answer of the provider
        break;
      default:
        // One failing instrument must not stop the lookups of all others; repeated failures in a row point to the
        // provider and pause the account.
        state.consecutiveFailures++;
        if (state.consecutiveFailures >= FAILURES_BEFORE_BACKOFF) state.retryAt = current + this.#failureBackoffMs;
    }
  }

  /**
   * An opaque, non-secret configuration revision, changed only by configuration events. Repeating the same revision
   * does not unlock authentication retries. A revision that replaces an earlier one also ends the wait the provider
   * asked of the earlier key (change keep-comparison-with-old-prices, D4). Configuration never restores spent quota.
   */
  configurationChanged(account: ProviderAccount, revision: bigint): boolean {
    const state = this.#account(account);
    if (state.configuration === revision) return false;
    if (state.configuration !== 0n) this.#providerRetryAt = -Infinity;
    state.configuration = revision;
    state.suspended = false;
    state.retryAt = -Infinity;
    return true;
  }
}
