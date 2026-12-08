// Port of io.portfoliolens.core.CompositionStore: application-owned composition storage, independent of portfolio
// serialization. Configure each account before use. A refresh must capture a ticket BEFORE its asynchronous work
// starts, and complete that same ticket with the actual attempt result (not the coordinator's last-valid fallback).
// Reads never fetch data. Coalesced coordinator futures must share one store ticket; do not create a ticket for each
// redraw/subscriber. Wire account policy/preference changes to configure immediately, not merely when the next network
// operation finishes. Configure performs startup cleanup; reads and refresh completion enforce retention again. There
// is no internal timer. The application's eligibility pass must read active funds even when refresh is deferred by
// quota/offline use. DISK_FAILURE preserves permitted session analysis and blocks further disk use until configure
// explicitly retries the filesystem (including failed cleanup). Supply `read().usableComposition.source` to the
// existing engine, with the same evidence-backed resolutions in either mode. Enrichment evidence and calculated results
// are deliberately not serialized by this composition store.
import type { CompositionResult, CompositionStatus, ProviderAccount } from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import type { CompositionPersistencePolicy } from "./composition_persistence_policy.ts";
import type { ValidationResult } from "./composition_validator.ts";

export type State = "SESSION_ONLY" | "PERSISTENT" | "DISK_FAILURE" | "CLOSED";

export type CacheStatus = "MISS" | "AVAILABLE" | "EXPIRED" | "DISCARDED";

export interface Snapshot {
  readonly usableComposition: ValidationResult | null;
  readonly latestAttempt: CompositionStatus | null;
  readonly state: State;
  readonly cacheStatus: CacheStatus;
}

/** Opaque, single-use refresh capability bound to one store and fund. */
export interface Ticket {
  readonly kind: "ticket";
}

export interface CompositionStore {
  configure(policy: CompositionPersistencePolicy, persistencePreference: boolean | null): void;
  read(account: ProviderAccount, fund: CompositionInstrument): Snapshot;
  beginRefresh(account: ProviderAccount, fund: CompositionInstrument): Ticket;
  complete(ticket: Ticket, attempt: CompositionResult): Snapshot;
  /** Deletes only this account's disk data and invalidates pending disk writes. */
  deleteRetained(account: ProviderAccount): void;
  close(): void;
}
