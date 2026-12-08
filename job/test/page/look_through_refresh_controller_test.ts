// LookThroughRefreshController has no Java test class of its own (the Java suite reached it through the view). These
// tests cover its contract: one outcome per fund, coalescing, cancellation and a marshal that refuses work.
import { assertEquals } from "@std/assert";
import { type ProviderAccount, providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import {
  type CompositionRefreshCoordinator,
  type Refresh,
  RejectedExecutionError,
  type Snapshot,
} from "../../src/core/composition_refresh_coordinator.ts";
import {
  CoordinatorGateway,
  type FundRef,
  LookThroughRefreshController,
  type RefreshGateway,
  type Result,
} from "../../src/page/look_through_refresh_controller.ts";

const ACCOUNT = providerAccount("synthetic", "test");
const fund = (id: string, label = `Synthetic ${id}`): FundRef => ({
  account: ACCOUNT,
  fund: { label, identifiers: { "synthetic:instrument": id } },
});
const SNAPSHOT: Snapshot = {
  attemptedAt: null,
  latestAttempt: null,
  usableComposition: null,
  unverifiedComposition: null,
  resolutions: [],
};
const REFRESH: Refresh = { disposition: "COMPLETED", snapshot: SNAPSHOT, retryAt: null };

/** A gateway whose refreshes the test completes by hand. */
class ManualGateway implements RefreshGateway {
  readonly requests: { manual: boolean; resolve: (r: Refresh) => void; reject: (e: Error) => void }[] = [];
  throws = false;

  read(): Snapshot {
    return SNAPSHOT;
  }

  refresh(_account: ProviderAccount, _fund: CompositionInstrument, manual: boolean): Promise<Refresh> {
    if (this.throws) throw new Error("synthetic");
    return new Promise((resolve, reject) => this.requests.push({ manual, resolve, reject }));
  }
}

const inline = (command: () => void) => command();
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const never = () => false;

Deno.test("LookThroughRefreshController: a completed refresh reaches the listener through the marshal", async () => {
  const gateway = new ManualGateway();
  const marshalled: string[] = [];
  const controller = new LookThroughRefreshController(gateway, (command) => {
    marshalled.push("marshal");
    command();
  });
  const results: Result[] = [];

  const expected = controller.refresh([fund("a")], true, never, (r) => results.push(r));

  assertEquals(expected, 1);
  assertEquals(gateway.requests.map((r) => r.manual), [true]);
  assertEquals(results, []);
  gateway.requests[0].resolve(REFRESH);
  await settle();
  assertEquals(results.map((r) => r.outcome), ["COMPLETED"]);
  assertEquals(results[0].refresh, REFRESH);
  assertEquals(marshalled.length >= 2, true);
});

Deno.test("LookThroughRefreshController: duplicates and the same fund under another label join one request", async () => {
  const gateway = new ManualGateway();
  const controller = new LookThroughRefreshController(gateway, inline);
  const results: Result[] = [];

  const expected = controller.refresh([fund("a"), fund("a")], false, never, (r) => results.push(r));
  const second = controller.refresh([fund("a", "Another label")], false, never, (r) => results.push(r));

  assertEquals([expected, second], [1, 1]);
  assertEquals(gateway.requests.length, 1);
  gateway.requests[0].resolve(REFRESH);
  await settle();
  // the older waiting is superseded by the newer refresh of the same fund
  assertEquals(results.map((r) => r.outcome), ["CANCELLED", "COMPLETED"]);
  assertEquals(results[1].fund.fund.label, "Another label");
});

Deno.test("LookThroughRefreshController: a cancelled request never reaches the gateway", () => {
  const gateway = new ManualGateway();
  const controller = new LookThroughRefreshController(gateway, inline);
  const results: Result[] = [];

  controller.refresh([fund("a")], true, () => true, (r) => results.push(r));

  assertEquals(gateway.requests.length, 0);
  assertEquals(results.map((r) => r.outcome), ["CANCELLED"]);
});

Deno.test("LookThroughRefreshController: a wait cancelled meanwhile applies no result", async () => {
  const gateway = new ManualGateway();
  const controller = new LookThroughRefreshController(gateway, inline);
  const results: Result[] = [];
  let cancelled = false;

  controller.refresh([fund("a")], true, () => cancelled, (r) => results.push(r));
  cancelled = true;
  gateway.requests[0].resolve(REFRESH);
  await settle();

  assertEquals(results.map((r) => [r.outcome, r.refresh]), [["CANCELLED", null]]);
});

Deno.test("LookThroughRefreshController: a fund without identifiers, a throwing gateway and a failed future are FAILED", async () => {
  const gateway = new ManualGateway();
  const controller = new LookThroughRefreshController(gateway, inline);
  const results: Result[] = [];
  const listener = (r: Result) => results.push(r);

  controller.refresh([{ account: ACCOUNT, fund: { label: "Unidentified", identifiers: {} } }], true, never, listener);
  assertEquals(results.map((r) => r.outcome), ["FAILED"]);

  gateway.throws = true;
  controller.refresh([fund("a")], true, never, listener);
  assertEquals(results.map((r) => r.outcome), ["FAILED", "FAILED"]);

  gateway.throws = false;
  controller.refresh([fund("b")], true, never, listener);
  gateway.requests[0].reject(new Error("synthetic"));
  await settle();
  assertEquals(results.map((r) => r.outcome), ["FAILED", "FAILED", "FAILED"]);
});

Deno.test("LookThroughRefreshController: a marshal that refuses work drops the delivery", async () => {
  const gateway = new ManualGateway();
  const controller = new LookThroughRefreshController(gateway, () => {
    throw new RejectedExecutionError();
  });
  const results: Result[] = [];

  controller.refresh([fund("a")], true, () => true, (r) => results.push(r));
  controller.refresh([fund("b")], true, never, (r) => results.push(r));
  gateway.requests[0].resolve(REFRESH);
  await settle();

  assertEquals(results, []);
});

Deno.test("LookThroughRefreshController: another error of the marshal is not swallowed", () => {
  const controller = new LookThroughRefreshController(new ManualGateway(), () => {
    throw new TypeError("synthetic");
  });

  let thrown: unknown = null;
  try {
    controller.refresh([fund("a")], true, () => true, () => {});
  } catch (e) {
    thrown = e;
  }
  assertEquals(thrown instanceof TypeError, true);
});

Deno.test("CoordinatorGateway: reads and refreshes through the coordinator", async () => {
  const calls: string[] = [];
  const coordinator = {
    read: () => {
      calls.push("read");
      return SNAPSHOT;
    },
    refresh: (_a: unknown, _f: unknown, manual: boolean) => {
      calls.push(`refresh ${manual}`);
      return Promise.resolve(REFRESH);
    },
  } as unknown as CompositionRefreshCoordinator;
  const gateway = new CoordinatorGateway(coordinator);

  assertEquals(gateway.read(ACCOUNT, fund("a").fund), SNAPSHOT);
  assertEquals(await gateway.refresh(ACCOUNT, fund("a").fund, true), REFRESH);
  assertEquals(calls, ["read", "refresh true"]);
});
