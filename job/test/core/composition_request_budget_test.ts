// Port of CompositionRequestBudgetTest: the admission control of a provider on a clock that the tests move.
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { type CompositionResult, type CompositionStatus, providerAccount } from "../../src/core/composition.ts";
import {
  CompositionRequestBudget,
  exhausted,
  FAILURES_BEFORE_BACKOFF,
} from "../../src/core/composition_request_budget.ts";
import { INSTANT_MIN } from "../../src/core/dates.ts";
import { DAY, HOUR, MutableClock } from "../support/mutable_clock.ts";

const first = providerAccount("synthetic", "first");
const second = providerAccount("synthetic", "second");

class Fixture {
  readonly clock = new MutableClock();

  budget(units: number): CompositionRequestBudget {
    return new CompositionRequestBudget("synthetic", this.clock.clock, units, 24 * HOUR, 600);
  }
}

const result = (status: CompositionStatus, retry: string | null): CompositionResult => ({
  status,
  composition: null,
  retryAfter: retry,
});

Deno.test("CompositionRequestBudgetTest.testWeightedProviderWideRollingAllowance", () => {
  const f = new Fixture();
  const budget = f.budget(12);
  const start = f.clock.instant();
  const plus = (hours: number) => new Date(Date.parse(start) + hours * HOUR * 1000).toISOString().replace(".000Z", "Z");
  assert(budget.acquirePermit(first, 10));
  f.clock.advanceSeconds(HOUR);
  assert(budget.acquirePermit(second, 2));
  assertFalse(budget.acquirePermit(second, 1));
  assertEquals(budget.nextAvailable(second, 10), plus(24));
  assertEquals(budget.nextAvailable(first, 12), plus(25));
  f.clock.advanceSeconds(23 * HOUR);
  assert(budget.acquirePermit(second, 10));
  assertFalse(budget.acquirePermit(first, 1));
  f.clock.advanceSeconds(HOUR);
  assert(budget.acquirePermit(first, 2));
});

Deno.test("CompositionRequestBudgetTest.testRetryAfterProtectsAllAccountsAndCannotBeShortened", () => {
  const f = new Fixture();
  const budget = f.budget(100);
  const deadline = f.clock.plusSeconds(2 * HOUR);
  budget.record(first, result("RATE_LIMITED", deadline));
  budget.record(second, result("RATE_LIMITED", f.clock.plusSeconds(1)));
  assertFalse(budget.acquirePermit(second, 1));
  assertEquals(budget.nextAvailable(second, 1), deadline);
  budget.configurationChanged(first, 1n);
  assertFalse(budget.acquirePermit(first, 1));
  f.clock.advanceSeconds(2 * HOUR);
  assert(budget.acquirePermit(second, 1));
});

Deno.test("CompositionRequestBudgetTest.testAuthenticationAndEntitlementSuspensionIsAccountLocal", () => {
  for (const status of ["AUTHENTICATION_FAILED", "ENTITLEMENT_FAILED"] as const) {
    const f = new Fixture();
    const budget = f.budget(2);
    assert(budget.acquirePermit(first, 1));
    budget.record(first, result(status, null));
    f.clock.advanceSeconds(3 * DAY);
    assert(budget.isSuspended(first));
    assertFalse(budget.acquirePermit(first, 1));
    assert(budget.acquirePermit(second, 1));
    assertFalse(budget.configurationChanged(first, 0n));
    assertFalse(budget.acquirePermit(first, 1));
    assert(budget.configurationChanged(first, 1n));
    assert(budget.acquirePermit(first, 1));
    assertFalse(budget.acquirePermit(first, 1));
  }
});

Deno.test("CompositionRequestBudgetTest.testMissingOrExpiredRetryAfterUsesPositiveFallback", () => {
  const f = new Fixture();
  const budget = f.budget(100);
  budget.record(first, result("RATE_LIMITED", f.clock.plusSeconds(-1)));
  assertEquals(budget.nextAvailable(second, 1), f.clock.plusSeconds(600));
  f.clock.advanceSeconds(600);
  budget.record(second, result("RATE_LIMITED", null));
  assertFalse(budget.acquirePermit(first, 1));
  f.clock.advanceSeconds(600);
  assert(budget.acquirePermit(first, 1));
});

Deno.test("CompositionRequestBudgetTest.testClockRollbackDoesNotRestoreQuota", () => {
  const f = new Fixture();
  const budget = f.budget(1);
  assert(budget.acquirePermit(first, 1));
  f.clock.advanceSeconds(-HOUR);
  assertFalse(budget.acquirePermit(first, 1));
  f.clock.advanceSeconds(24 * HOUR);
  assertFalse(budget.acquirePermit(first, 1));
  f.clock.advanceSeconds(HOUR);
  assert(budget.acquirePermit(first, 1));
});

Deno.test("CompositionRequestBudgetTest.testUnknownOrInsufficientAllowanceDoesNotInventQuota", () => {
  const f = new Fixture();
  const budget = f.budget(0);
  assertFalse(budget.acquirePermit(first, 1));
  assertEquals(budget.nextAvailable(first, 1), null);
  assertThrows(() => budget.acquirePermit(first, 0), RangeError);
  assertThrows(() => budget.acquirePermit(providerAccount("other", "first"), 1), RangeError);
  assertThrows(() => new CompositionRequestBudget("synthetic", f.clock.clock, 1, 0, 60), RangeError);
});

Deno.test("CompositionRequestBudgetTest.testUnusedReservationIsReleasedFromTheOldestCharges", () => {
  const f = new Fixture();
  const budget = f.budget(10);
  const start = Date.parse(f.clock.instant());
  assert(budget.acquirePermit(first, 3));
  f.clock.advanceSeconds(HOUR);
  assert(budget.acquirePermit(first, 3));
  assert(budget.acquirePermit(first, 4));
  assertFalse(budget.acquirePermit(first, 1));

  // Two operations made one request each instead of three.
  budget.release(first, 2);
  budget.release(first, 2);
  assert(budget.acquirePermit(first, 4));
  assertFalse(budget.acquirePermit(first, 1));
  // The oldest charge is gone, so nothing frees up at its expiry.
  assertEquals(budget.nextAvailable(first, 1), new Date(start + 25 * HOUR * 1000).toISOString().replace(".000Z", "Z"));

  // Releasing more than was charged cannot create capacity.
  budget.release(first, 100);
  assert(budget.acquirePermit(first, 10));
  assertFalse(budget.acquirePermit(first, 1));
  assertThrows(() => budget.release(first, -1), RangeError);
});

Deno.test("CompositionRequestBudgetTest.testHeadroomKeepsUnitsForOtherRequests", () => {
  const f = new Fixture();
  const budget = f.budget(10);
  assert(budget.acquirePermit(first, 5, 4));
  assertFalse(budget.acquirePermit(first, 2, 4));
  assert(budget.acquirePermit(first, 1, 4));
  assert(budget.acquirePermit(first, 4));
  assertThrows(() => budget.acquirePermit(first, 1, -1), RangeError);
});

Deno.test("budget: usage names the units, the capacity and when the oldest charge leaves the window", () => {
  const f = new Fixture();
  const budget = f.budget(2);
  assertEquals(budget.usage(), { used: 0, capacity: 2, windowSeconds: DAY, oldestExpiresAt: null });
  assertFalse(exhausted(budget.usage()));
  budget.acquirePermit(first, 2);
  const usage = budget.usage();
  assertEquals(usage.used, 2);
  assertEquals(usage.oldestExpiresAt, f.clock.plusSeconds(DAY));
  assert(exhausted(usage));
});

Deno.test("budget: the snapshot carries the state to a new budget, which restores it in time order", () => {
  const f = new Fixture();
  const budget = f.budget(10);
  budget.acquirePermit(first, 3);
  f.clock.advanceSeconds(60);
  budget.acquirePermit(second, 2);
  budget.record(second, result("AUTHENTICATION_FAILED", null));
  budget.record(first, result("RATE_LIMITED", f.clock.plusSeconds(3600)));
  budget.configurationChanged(first, 7n);
  const snapshot = budget.snapshot();
  assertEquals(snapshot.charges.map((c) => c.units), [3, 2]);
  assertEquals(snapshot.providerRetryAt, f.clock.plusSeconds(3600));
  assertEquals(snapshot.accounts.map((a) => [a.account.accountId, a.configuration, a.suspended, a.retryAt]), [
    ["first", 7n, false, INSTANT_MIN],
    ["second", 0n, true, INSTANT_MIN],
  ]);

  const restored = f.budget(10);
  restored.restore({
    ...snapshot,
    // out of order and without units: restore sorts and drops what is not a charge
    charges: [snapshot.charges[1], { at: snapshot.charges[0].at, units: 0 }, snapshot.charges[0]],
  });
  assertEquals(restored.snapshot(), snapshot);
  assertEquals(restored.usage().used, 5);
  assert(restored.isSuspended(second));
  assertFalse(restored.canExecuteReserved(first));
  f.clock.advanceSeconds(3600);
  assert(restored.canExecuteReserved(first));
  // a charge outside the window is ignored
  f.clock.advanceSeconds(DAY);
  restored.restore(snapshot);
  assertEquals(restored.usage().used, 0);
});

Deno.test("budget: failures in a row back the account off, an answer or success counts them from the start", () => {
  const f = new Fixture();
  const budget = f.budget(100);
  for (let i = 0; i < FAILURES_BEFORE_BACKOFF - 1; i++) budget.record(first, result("FAILED", null));
  assert(budget.canExecuteReserved(first));
  budget.record(first, result("UNAVAILABLE", null));
  budget.record(first, result("MALFORMED_RESPONSE", null));
  budget.record(first, result("CANCELLED", null));
  assert(budget.canExecuteReserved(first));
  budget.record(first, result("FAILED", null));
  budget.record(first, result("FAILED", null));
  assertFalse(budget.canExecuteReserved(first));
  assertEquals(budget.refusal(first, 1), "BACKOFF");
  assertEquals(budget.refusal(second, 1), null);
  assertEquals(budget.refusal(second, 101), "BUDGET_EXHAUSTED");
  assertEquals(budget.failureBackoffSeconds, 600);
  assertEquals(budget.nextAvailable(first, 1), f.clock.plusSeconds(600));
  assertThrows(() => budget.nextAvailable(first, 0), RangeError);
  f.clock.advanceSeconds(600);
  assert(budget.acquirePermit(first, 1));
});

Deno.test("request budget: a new key ends the provider's wait, the same key does not", () => {
  const f = new Fixture();
  const budget = f.budget(100);
  budget.configurationChanged(first, 1n);
  assert(budget.acquirePermit(first, 1));
  budget.record(first, result("RATE_LIMITED", f.clock.plusSeconds(10 * DAY)));
  assertFalse(budget.configurationChanged(first, 1n));
  assertFalse(budget.acquirePermit(first, 1));
  assert(budget.configurationChanged(first, 2n));
  assert(budget.acquirePermit(first, 1));
  // used units stay counted
  assertEquals(budget.usage().used, 2);
});
