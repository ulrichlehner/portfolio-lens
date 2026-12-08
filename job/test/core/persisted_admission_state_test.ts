// Port of PersistedAdmissionStateTest: budget and attempt state carried from one process to the next, as the job does
// between runs. A process is a budget and a coordinator on a fixed clock; the state travels as a snapshot or an attempt.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { type CompositionResult, providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { type Clock, INSTANT_MIN, instantText } from "../../src/core/dates.ts";
import { CompositionRefreshCoordinator } from "../../src/core/composition_refresh_coordinator.ts";
import { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import type { FundCompositionProvider } from "../../src/provider/fund_composition_provider.ts";
import { DAY, HOUR } from "../support/mutable_clock.ts";

const START = "2026-03-01T08:00:00Z";
const account = providerAccount("synthetic", "first");

/** `Instant.plus(Duration)`. */
const plus = (instant: string, seconds: number) => instantText(new Date(Date.parse(instant) + seconds * 1000));

/** `Clock.fixed(instant, UTC)`. */
const fixed = (instant: string): Clock => () => new Date(Date.parse(instant));

const budget = (now: string) => new CompositionRequestBudget("synthetic", fixed(now), 10, DAY, 15 * 60);

Deno.test("PersistedAdmissionStateTest.testRestoredBudgetRefusesBeyondCapacityWithinWindow", () => {
  const first = budget(START);
  assert(first.acquirePermit(account, 8));
  const later = budget(plus(START, 3 * HOUR));
  later.restore(first.snapshot());
  assertFalse(later.acquirePermit(account, 3));
  assert(later.acquirePermit(account, 2));
});

Deno.test("PersistedAdmissionStateTest.testRestoredChargesExpireAfterWindow", () => {
  const first = budget(START);
  assert(first.acquirePermit(account, 10));
  const nextDay = budget(plus(START, 25 * HOUR));
  nextDay.restore(first.snapshot());
  assert(nextDay.acquirePermit(account, 10));
  assert(nextDay.snapshot().charges.every((c) => c.at > START));
});

Deno.test("PersistedAdmissionStateTest.testRestoredRetryDeadlineDefersRequests", () => {
  const first = budget(START);
  first.record(account, { status: "RATE_LIMITED", composition: null, retryAfter: plus(START, 30 * 60) });
  const later = budget(plus(START, 5 * 60));
  later.restore(first.snapshot());
  assertFalse(later.acquirePermit(account, 1));
  assertEquals(later.nextAvailable(account, 1), plus(START, 30 * 60));
  const after = budget(plus(START, 31 * 60));
  after.restore(first.snapshot());
  assert(after.acquirePermit(account, 1));
});

Deno.test("PersistedAdmissionStateTest.testRestoredSuspensionLiftsOnlyWithNewConfiguration", () => {
  const first = budget(START);
  first.configurationChanged(account, 7n);
  first.record(account, { status: "AUTHENTICATION_FAILED", composition: null, retryAfter: null });
  const later = budget(plus(START, HOUR));
  later.restore(first.snapshot());
  assert(later.isSuspended(account));
  assertFalse(later.configurationChanged(account, 7n));
  assert(later.isSuspended(account));
  assert(later.configurationChanged(account, 8n));
  assertFalse(later.isSuspended(account));
});

/** The provider of the Java test: it must not be asked. */
function provider(message: string): FundCompositionProvider {
  return {
    getId: () => "synthetic",
    getPersistencePolicy: () => {
      throw new Error("AssertionError");
    },
    getComposition: (): Promise<CompositionResult> => {
      throw new Error(message);
    },
  };
}

const FUND: CompositionInstrument = { label: "Synthetic fund", identifiers: { isin: "XX0000000017" } };

Deno.test("PersistedAdmissionStateTest.testRestoredAttemptKeepsCadenceAcrossProcesses", async () => {
  const now = plus(START, 2 * HOUR);
  const coordinator = new CompositionRefreshCoordinator(
    provider("A fund within its cadence must not be requested"),
    budget(now),
    fixed(now),
    (command) => command(),
    1,
    1,
    0,
    1,
    { lookup: () => Promise.resolve([]) },
  );
  coordinator.restore(account, {
    identifiers: FUND.identifiers,
    attemptedAt: START,
    retryAt: INSTANT_MIN,
    noComposition: false,
    composition: false,
  });

  const refresh = await coordinator.refresh(account, FUND, false);

  assertEquals(refresh.disposition, "CADENCE");
  assertEquals(refresh.retryAt, plus(START, DAY));
  assertEquals(coordinator.attempts(account), [{
    identifiers: FUND.identifiers,
    attemptedAt: START,
    retryAt: INSTANT_MIN,
    noComposition: false,
    composition: false,
  }]);
});

Deno.test("PersistedAdmissionStateTest.testUnfinishedAttemptIsNotPersisted", () => {
  const queued: (() => Promise<void>)[] = [];
  const coordinator = new CompositionRefreshCoordinator(
    // the process ends before the answer arrives
    provider("not reached in this test"),
    budget(START),
    fixed(START),
    (command) => {
      queued.push(command);
    },
    1,
    1,
    0,
    1,
    { lookup: () => Promise.resolve([]) },
  );
  coordinator.refresh(account, FUND, false);
  assertEquals(queued.length, 1);
  assertEquals(coordinator.attempts(account), []);
});
