// Port of io.portfoliolens.page.LookThroughRefreshController: cancellable, coalescing manual refresh dispatch for the
// look-through status. The controller holds no data itself. Outcomes reach the caller only through the supplied
// listener; the same listener receives one outcome per fund per refresh call, at most.
//
// The gateway is invoked on the calling thread. The injected marshal function is used only to deliver completion: the
// listener is called through it, never while the gateway future completes. The monitor is consulted when the request is
// queued and when the future has completed.
//
// Cancellation is cooperative: it is checked before a request is queued (a cancelled request never reaches the gateway)
// and again after completion (a cancelled wait is reported as CANCELLED without applying any result). Nothing interrupts
// work already handed to the coordinator; that matches its own contract that closing is not an interrupt of an already
// executing provider call.
//
// Requests coalesce per account and identifier map, regardless of the fund label: while one request is in flight,
// further refreshes of the same fund join it and never issue a second gateway call. Each request carries a generation;
// a newer refresh of the same fund makes the outcome of the older request stale, and that request is reported as
// CANCELLED so the caller always learns how a call ended. Mere rendering never triggers requests: building the data
// status needs only the memory-only `read` of the gateway, never this refresh method.
//
// Manual refresh bypasses only cadence, never quota, backoff or suspension. Automatic eligibility passes use the same
// path with manual=false. The owning view schedules those passes independently of rendering.
//
// Port notes. Java guards its state with a lock; here every method runs to its end without a pause, which is the same
// guarantee. A `CompletableFuture` is a promise.
import type { ProviderAccount } from "../core/composition.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import {
  type CompositionRefreshCoordinator,
  type Refresh,
  RejectedExecutionError,
  type Snapshot,
} from "../core/composition_refresh_coordinator.ts";
import { instrumentKey } from "../core/look_through_result.ts";
import { accountKey, identifiersKey } from "../core/session_composition_store.ts";

export type Outcome = "COMPLETED" | "CANCELLED" | "FAILED";

/** One fund to refresh: provider account and fund instrument. */
export interface FundRef {
  readonly account: ProviderAccount;
  readonly fund: CompositionInstrument;
}

/**
 * Isolates the controller from the final composition refresh coordinator. The `read` method is memory-only and never
 * causes a request; the `refresh` method starts or joins the coordinated refresh and enforces quota, backoff,
 * suspension and cadence itself.
 */
export interface RefreshGateway {
  read(account: ProviderAccount, fund: CompositionInstrument): Snapshot;
  refresh(account: ProviderAccount, fund: CompositionInstrument, manual: boolean): Promise<Refresh>;
}

/** Production adapter that delegates to the final coordinator. */
export class CoordinatorGateway implements RefreshGateway {
  readonly #coordinator: CompositionRefreshCoordinator;

  constructor(coordinator: CompositionRefreshCoordinator) {
    this.#coordinator = coordinator;
  }

  read(account: ProviderAccount, fund: CompositionInstrument): Snapshot {
    return this.#coordinator.read(account, fund);
  }

  refresh(account: ProviderAccount, fund: CompositionInstrument, manual: boolean): Promise<Refresh> {
    return this.#coordinator.refresh(account, fund, manual);
  }
}

/** Cooperative cancellation flag, checked before and after completion. */
export type Monitor = () => boolean;

/**
 * One fund outcome. CANCELLED carries no result; FAILED carries none either because coordinator failures keep nothing to
 * apply; COMPLETED carries the refresh result with its disposition, so a deferred or suspended outcome stays
 * distinguishable from fresh data.
 */
export interface Result {
  readonly fund: FundRef;
  readonly outcome: Outcome;
  readonly refresh: Refresh | null;
}

/** Receives at most one outcome per fund per refresh call. */
export type Listener = (result: Result) => void;

/** Java's `Executor`: runs a command now or later; one that takes no more work throws `RejectedExecutionError`. */
export type Marshal = (command: () => void) => void;

interface Waiting {
  readonly generation: number;
  readonly ref: FundRef;
  readonly monitor: Monitor;
  readonly listener: Listener;
}

interface Pending {
  readonly waitings: Waiting[];
}

const refKey = (ref: FundRef) => JSON.stringify([accountKey(ref.account), instrumentKey(ref.fund)]);

export class LookThroughRefreshController {
  readonly #gateway: RefreshGateway;
  readonly #marshal: Marshal;
  readonly #pending = new Map<string, Pending>();
  #generation = 0;

  constructor(gateway: RefreshGateway, marshal: Marshal) {
    this.#gateway = gateway;
    this.#marshal = marshal;
  }

  /**
   * Refreshes the given funds. Duplicate funds are joined into one request; each waiting request still reports once. A
   * fund without identifiers is refused per fund with FAILED because the coordinator assigns no request to an
   * unidentified source.
   *
   * Returns the number of outcomes that will be delivered to this listener for this call, so a caller can track when
   * the call has fully ended. Every distinct fund of the list contributes exactly one outcome, either immediately or
   * after completion.
   */
  refresh(funds: readonly FundRef[], manual: boolean, monitor: Monitor, listener: Listener): number {
    const immediate: Result[] = [];
    let expected = 0;

    const requested = ++this.#generation;
    const distinct = new Map<string, FundRef>();
    for (const fund of funds) if (!distinct.has(refKey(fund))) distinct.set(refKey(fund), fund);

    for (const fund of distinct.values()) {
      expected++;

      if (monitor()) {
        immediate.push({ fund, outcome: "CANCELLED", refresh: null });
        continue;
      }

      if (Object.keys(fund.fund.identifiers).length === 0) {
        immediate.push({ fund, outcome: "FAILED", refresh: null });
        continue;
      }

      const key = JSON.stringify([accountKey(fund.account), identifiersKey(fund.fund.identifiers)]);
      const current = this.#pending.get(key);
      if (current != null) {
        current.waitings.push({ generation: requested, ref: fund, monitor, listener });
        continue;
      }

      let future: Promise<Refresh>;
      try {
        future = this.#gateway.refresh(fund.account, fund.fund, manual);
      } catch {
        immediate.push({ fund, outcome: "FAILED", refresh: null });
        continue;
      }

      const entry: Pending = { waitings: [{ generation: requested, ref: fund, monitor, listener }] };
      this.#pending.set(key, entry);
      // like CompletableFuture.handle, an executor that refuses the completion drops it without any error
      future.then(
        (value) => this.#marshal(() => this.#complete(key, entry, value)),
        () => this.#marshal(() => this.#complete(key, entry, null)),
      ).catch(() => {});
    }

    for (const result of immediate) this.#deliver(listener, result);

    return expected;
  }

  #complete(key: string, entry: Pending, value: Refresh | null): void {
    if (this.#pending.get(key) !== entry) return;
    const waitings = [...entry.waitings];
    this.#pending.delete(key);

    // The newest generation wins; an older waiting for the same fund is superseded, applies nothing and is reported as
    // CANCELLED.
    const applied = Math.max(...waitings.map((w) => w.generation));

    for (const waiting of waitings) {
      if (waiting.monitor() || waiting.generation < applied) {
        this.#deliver(waiting.listener, { fund: waiting.ref, outcome: "CANCELLED", refresh: null });
      } else if (value == null) {
        this.#deliver(waiting.listener, { fund: waiting.ref, outcome: "FAILED", refresh: null });
      } else {
        this.#deliver(waiting.listener, { fund: waiting.ref, outcome: "COMPLETED", refresh: value });
      }
    }
  }

  /**
   * Marshals one outcome. Rejections from an executor that is already shutting down drop the delivery; they never
   * propagate into coordinator completion.
   */
  #deliver(listener: Listener, result: Result): void {
    try {
      this.#marshal(() => listener(result));
    } catch (e) {
      // Delivery is dropped because the owning context is gone.
      if (!(e instanceof RejectedExecutionError)) throw e;
    }
  }
}
