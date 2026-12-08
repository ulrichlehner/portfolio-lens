// Port of CompositionRefreshCoordinatorTest: refresh, cadence, backoff, coalescing and enrichment of the coordinator on a
// provider, an executor and a clock that the test controls. Differences from the Java test, all in how threads are
// modelled: an executor is a function that starts a command; the Java tests that run `retrieve` on a Thread start the
// command and wait for it with a promise, and their latches are promises. The coordinator waits for its classification
// tasks by racing them against the end of the refresh, not by polling, so no test waits for a timer.
import { assert, assertEquals, assertFalse, assertStrictEquals, assertThrows } from "@std/assert";
import {
  type CompositionResult,
  compositionResult,
  type CompositionStatus,
  type FundComposition,
  type ProviderAccount,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import {
  CompositionRefreshCoordinator,
  type Disposition,
  EnrichmentFailure,
  type EnrichmentLookup,
  type Executor,
  RejectedExecutionError,
} from "../../src/core/composition_refresh_coordinator.ts";
import { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import {
  identifier,
  type InstrumentEvidence,
  instrumentEvidence,
  provenance,
} from "../../src/core/instrument_evidence.ts";
import type { FundCompositionProvider } from "../../src/provider/fund_composition_provider.ts";
import {
  hashMapOrderOfHashes,
  recordHashCode,
  stringHashCode,
  stringMapHashCode,
} from "../../src/core/java_hash_map.ts";
import { DAY, HOUR, MutableClock } from "../support/mutable_clock.ts";

const account = providerAccount("synthetic", "first");
const other = providerAccount("synthetic", "second");
const FUND = instrument("fund");

function instrument(id: string): CompositionInstrument {
  return { label: "Synthetic", identifiers: { "synthetic:id": id } };
}

const failed = (status: CompositionStatus): CompositionResult => ({ status, composition: null, retryAfter: null });

/** The executor of the Java test: it keeps the commands until the test runs them. */
class QueueExecutor {
  readonly tasks: (() => Promise<void>)[] = [];
  readonly execute: Executor = (command) => {
    this.tasks.push(command);
  };

  async runAll(): Promise<void> {
    while (this.tasks.length > 0) await this.tasks.shift()!();
  }
}

/** Waits until the condition holds; the commands that the test waits for are started by promises already. */
async function until(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 2000 && !condition(); i++) await new Promise((r) => setTimeout(r, 1));
  assert(condition(), "the condition was not reached");
}

/** A promise that fails after the given time (the latch.await(2, SECONDS) of the Java tests); the timer is cleared. */
async function within<T>(promise: Promise<T>, millis: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), millis))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

class Fixture {
  readonly clock = new MutableClock();
  readonly executor = new QueueExecutor();
  calls = 0;
  readonly budget = new CompositionRequestBudget("synthetic", this.clock.clock, 100, DAY, 600);
  response: (requested: ProviderAccount, fund: CompositionInstrument) => CompositionResult = (a, f) =>
    this.received(a, f);

  readonly provider: FundCompositionProvider = {
    getId: () => "synthetic",
    getPersistencePolicy: () => {
      throw new Error("Refresh must not activate storage");
    },
    getComposition: (requested, requestedFund) => {
      this.calls++;
      return Promise.resolve().then(() => this.response(requested, requestedFund));
    },
  };

  received(requested: ProviderAccount, requestedFund: CompositionInstrument): CompositionResult {
    const composition: FundComposition = {
      provenance: {
        source: requested,
        fund: requestedFund,
        retrievedAt: this.clock.instant(),
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "TOTAL_FUND_NAV",
      exposureBasis: "PHYSICAL_HOLDINGS",
      completeness: "PARTIAL",
      constituents: [
        { instrument: instrument("one"), weight: "0.4" },
        { instrument: instrument("two"), weight: "0.3" },
        { instrument: instrument("three"), weight: "0.2" },
      ],
    };
    return compositionResult("RECEIVED", composition);
  }

  coordinator(): CompositionRefreshCoordinator {
    return new CompositionRefreshCoordinator(
      this.provider,
      this.budget,
      this.clock.clock,
      this.executor.execute,
      2,
      1,
      0,
      2,
      {
        lookup: () => {
          throw new Error("No enrichment configured");
        },
      },
    );
  }

  /** A coordinator with its own budget, classification executor and lookup. */
  custom(
    budget: CompositionRequestBudget,
    costs: [number, number, number, number],
    lookup: EnrichmentLookup,
    classification?: Executor,
  ): CompositionRefreshCoordinator {
    return new CompositionRefreshCoordinator(
      this.provider,
      budget,
      this.clock.clock,
      this.executor.execute,
      ...costs,
      lookup,
      classification,
    );
  }

  limited(units: number, backoffSeconds = 600): CompositionRequestBudget {
    return new CompositionRequestBudget("synthetic", this.clock.clock, units, DAY, backoffSeconds);
  }
}

const dispositionOf = async (refresh: Promise<{ disposition: Disposition }>) => (await refresh).disposition;

Deno.test("CompositionRefreshCoordinatorTest.testDuplicateConstituentsShareResolutionAndKeepSourceLabels", async () => {
  const f = new Fixture();
  const duplicate: CompositionInstrument = {
    label: "Synthetic second occurrence",
    identifiers: instrument("one").identifiers,
  };
  f.response = (requested, source) =>
    compositionResult("RECEIVED", {
      provenance: {
        source: requested,
        fund: source,
        retrievedAt: f.clock.instant(),
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "TOTAL_FUND_NAV",
      exposureBasis: "PHYSICAL_HOLDINGS",
      completeness: "COMPLETE",
      constituents: [{ instrument: instrument("one"), weight: "0.5" }, { instrument: duplicate, weight: "0.5" }],
    });
  let lookups = 0;
  const coordinator = f.custom(f.budget, [1, 1, 10, 1], {
    lookup: () => {
      lookups++;
      return Promise.resolve([]);
    },
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    const resolutions = (await refresh).snapshot.resolutions;
    assertEquals(lookups, 1);
    assertEquals(resolutions.length, 2);
    assertEquals(resolutions[1].source, duplicate);
    assertEquals(resolutions[1].lookupStatus, "ATTEMPTED");
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testKnownAnswersOfOverlappingFundsNeedNoBudget", async () => {
  const f = new Fixture();
  const limited = f.limited(1);
  let lookups = 0;
  const coordinator = f.custom(limited, [1, 3, 10, 1], {
    lookup: () => {
      lookups++;
      return Promise.resolve([]);
    },
    known: (_requested, source) => source.identifiers["synthetic:id"] === "three" ? null : [],
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    const resolutions = (await refresh).snapshot.resolutions;
    // The composition took the whole budget; known answers still resolve.
    assertEquals(lookups, 0);
    assertEquals(resolutions[0].lookupStatus, "ATTEMPTED");
    assertEquals(resolutions[1].lookupStatus, "ATTEMPTED");
    assertEquals(resolutions[2].lookupStatus, "BUDGET_EXHAUSTED");
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testLookupReleasesTheUnusedPartOfItsReservation", async () => {
  const f = new Fixture();
  const limited = f.limited(7);
  let lookups = 0;
  const coordinator = f.custom(limited, [1, 3, 10, 1], {
    lookup: (requested) => {
      lookups++;
      // One request made of the three reserved.
      limited.release(requested, 2);
      return Promise.resolve([]);
    },
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    await refresh;
    // Without the release only two of the three constituents fit.
    assertEquals(lookups, 3);
    assert(limited.acquirePermit(account, 3));
    assertFalse(limited.acquirePermit(account, 1));
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testAuthenticationFailureStopsReservedClassificationWork", async () => {
  const f = new Fixture();
  let lookups = 0;
  const queued: (() => Promise<void>)[] = [];
  const coordinator = f.custom(f.budget, [1, 1, 10, 1], {
    lookup: () => {
      lookups++;
      throw new EnrichmentFailure(failed("AUTHENTICATION_FAILED"));
    },
  }, (command) => {
    queued.push(command);
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true);
    // the retrieval runs "on its own thread" while the test holds back the three classification commands
    const retrieval = f.executor.tasks.shift()!();
    await within(until(() => queued.length === 3), 2000, "the commands were not submitted");
    for (let index = 0; index < 3; index++) await queued.shift()!();
    await within(retrieval, 2000, "the retrieval did not end");
    assertEquals(lookups, 1);
    assert(f.budget.isSuspended(account));
    assertEquals((await refresh).snapshot.resolutions.length, 3);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testConstructionReadAndRedrawNeverScheduleRequests", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    for (let i = 0; i < 100; i++) assertEquals(coordinator.read(account, FUND).latestAttempt, null);
    assertEquals(f.executor.tasks.length, 0);
    assertEquals(f.calls, 0);
    const request = coordinator.refresh(account, FUND, false);
    let done = false;
    request.then(() => done = true);
    assertFalse(done);
    await f.executor.runAll();
    assertEquals((await request).disposition, "COMPLETED");
    for (let i = 0; i < 100; i++) assert(coordinator.read(account, FUND).usableComposition != null);
    assertEquals(f.calls, 1);
    f.clock.advanceSeconds(10 * DAY);
    await f.executor.runAll();
    assertEquals(f.calls, 1);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testCoalescesLabelsAndManualWithAutomaticButNotAccounts", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    const first = coordinator.refresh(account, FUND, false);
    const alias: CompositionInstrument = { label: "Different label", identifiers: FUND.identifiers };
    assertStrictEquals(coordinator.refresh(account, alias, true), first);
    const second = coordinator.refresh(other, FUND, false);
    await f.executor.runAll();
    assertEquals(f.calls, 2);
    assertEquals((await first).snapshot.usableComposition!.provenance.source, account);
    assertEquals((await second).snapshot.usableComposition!.provenance.source, other);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testCoalescesWhileProviderIsExecuting", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    const inFlight = coordinator.refresh(account, FUND, false);
    f.response = (requested, source) => {
      assertStrictEquals(coordinator.refresh(account, FUND, true), inFlight);
      return f.received(requested, source);
    };
    await f.executor.runAll();
    assertEquals((await inFlight).disposition, "COMPLETED");
    assertEquals(f.calls, 1);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testRollingCadenceIncludesFailedAndManualAttempts", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    f.response = () => failed("FAILED");
    const start = f.clock.instant();
    coordinator.refresh(account, FUND, false);
    await f.executor.runAll();
    f.clock.advanceSeconds(600);
    assertEquals(await dispositionOf(coordinator.refresh(account, FUND, false)), "CADENCE");
    assertEquals(
      (await coordinator.refresh(account, FUND, false)).retryAt,
      new Date(Date.parse(start) + DAY * 1000).toISOString().replace(".000Z", "Z"),
    );
    f.response = (a, fund) => f.received(a, fund);
    const manual = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals((await manual).disposition, "COMPLETED");
    f.clock.advanceSeconds(DAY - 1);
    assertEquals(await dispositionOf(coordinator.refresh(account, FUND, false)), "CADENCE");
    f.clock.advanceSeconds(1);
    coordinator.refresh(account, FUND, false);
    await f.executor.runAll();
    assertEquals(f.calls, 3);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testManualRefreshCannotBypassRetryAfterOrTransientBackoff", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    const deadline = f.clock.plusSeconds(2 * HOUR);
    f.response = () => compositionResult("RATE_LIMITED", null, deadline);
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals(await dispositionOf(coordinator.refresh(other, FUND, true)), "DEFERRED");
    assertEquals((await coordinator.refresh(account, FUND, true)).retryAt, deadline);
    assertEquals(f.calls, 1);
    f.clock.advanceSeconds(2 * HOUR);
    f.response = () => failed("FAILED");
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals(await dispositionOf(coordinator.refresh(account, FUND, true)), "DEFERRED");
    assertEquals(f.calls, 2);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testAuthAndEntitlementRequireActualConfigurationChange", async () => {
  // the revision is the ordinal of the status in the Java enum: 5 and 6
  for (const [status, ordinal] of [["AUTHENTICATION_FAILED", 5], ["ENTITLEMENT_FAILED", 6]] as const) {
    const f = new Fixture();
    const coordinator = f.coordinator();
    try {
      const tested = providerAccount("synthetic", status);
      f.response = () => failed(status);
      coordinator.refresh(tested, FUND, true);
      await f.executor.runAll();
      f.clock.advanceSeconds(2 * DAY);
      assertEquals(await dispositionOf(coordinator.refresh(tested, FUND, true)), "SUSPENDED");
      coordinator.configurationChanged(tested, 0n);
      assertEquals(await dispositionOf(coordinator.refresh(tested, FUND, true)), "SUSPENDED");
      coordinator.configurationChanged(tested, BigInt(ordinal));
      f.response = (a, fund) => f.received(a, fund);
      const request = coordinator.refresh(tested, FUND, true);
      await f.executor.runAll();
      assertEquals((await request).disposition, "COMPLETED");
    } finally {
      coordinator.close();
    }
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testQueuedWorkRechecksProviderBackoff", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    f.response = () => compositionResult("RATE_LIMITED", null, f.clock.plusSeconds(30));
    coordinator.refresh(account, FUND, true);
    const second = coordinator.refresh(other, FUND, true);
    await f.executor.runAll();
    assertEquals((await second).disposition, "DEFERRED");
    assertEquals((await second).snapshot.attemptedAt, null);
    assertEquals(f.calls, 1);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testMissingInstrumentDoesNotDelayOtherFunds", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    f.response = () => failed("UNAVAILABLE");
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    const repeated = await coordinator.refresh(account, FUND, true);
    assertEquals(repeated.disposition, "NO_COMPOSITION");
    assertEquals(repeated.retryAt, null);
    assertEquals(f.calls, 1);
    f.response = (a, fund) => f.received(a, fund);
    const next = coordinator.refresh(account, instrument("other-fund"), true);
    await f.executor.runAll();
    assertEquals((await next).disposition, "COMPLETED");
    assertEquals(f.calls, 2);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testFailureAndInvalidSnapshotsKeepPriorUsableDataAndDates", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    const prior = coordinator.read(account, FUND).usableComposition!;
    f.clock.advanceSeconds(HOUR);
    f.response = () => failed("FAILED");
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertStrictEquals(coordinator.read(account, FUND).usableComposition, prior);
    assertEquals(coordinator.read(account, FUND).latestAttempt!.status, "FAILED");
    f.clock.advanceSeconds(600);
    f.response = (requested, source) => {
      const valid = f.received(requested, source).composition!;
      return compositionResult("RECEIVED", { ...valid, denominator: "UNKNOWN" });
    };
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertStrictEquals(coordinator.read(account, FUND).usableComposition, prior);
    assertEquals(coordinator.read(account, FUND).latestAttempt!.composition!.denominator, "UNKNOWN");
    assert(coordinator.read(account, FUND).unverifiedComposition != null);
    // Arithmetically usable but semantically unverified data is a definitive per-session answer: it is displayed and
    // does not set a retry backoff, so a manual refresh may be admitted immediately.
    const repeated = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals((await repeated).disposition, "COMPLETED");
    f.response = (a, fund) => f.received(a, fund);
    const next = coordinator.refresh(account, instrument("other-fund"), true);
    await f.executor.runAll();
    assertEquals((await next).disposition, "COMPLETED");
  } finally {
    coordinator.close();
  }
});

/** The evidence of the Java test: an identity and the classification OTHER_NON_EQUITY. */
function evidenceOf(requested: ProviderAccount, source: CompositionInstrument, at: string): InstrumentEvidence {
  const origin = provenance(requested, "synthetic evidence", at);
  return instrumentEvidence(
    source.identifiers,
    { value: identifier("synthetic:id", source.identifiers["synthetic:id"]), provenance: origin },
    { value: "OTHER_NON_EQUITY", provenance: origin },
    null,
  );
}

Deno.test("CompositionRefreshCoordinatorTest.testEnrichmentIsBoundedAndSharesCompositionBudget", async () => {
  const f = new Fixture();
  let lookups = 0;
  const limited = f.limited(4, 60);
  const coordinator = f.custom(limited, [2, 1, 1, 2], {
    lookup: (requested, source) => {
      lookups++;
      return Promise.resolve([evidenceOf(requested, source, f.clock.instant())]);
    },
  });
  try {
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals(lookups, 1);
    assertEquals(coordinator.read(account, FUND).resolutions.length, 3);
    assertEquals(coordinator.read(account, FUND).resolutions[0].state, "CASH_OR_OTHER");
    // the cap of one lookup per refresh stopped it, and the status names that limit
    assertEquals(coordinator.read(account, FUND).resolutions[1].lookupStatus, "LOOKUP_LIMIT");
    assertEquals(await dispositionOf(coordinator.refresh(other, FUND, true)), "DEFERRED");
    assertEquals(f.calls, 1);
    f.clock.advanceSeconds(DAY);
    coordinator.refresh(account, FUND, false);
    await f.executor.runAll();
    assertEquals(lookups, 2);
    assertEquals(coordinator.read(account, FUND).resolutions[0].lookupStatus, "NOT_NEEDED");
    assertEquals(coordinator.read(account, FUND).resolutions[1].state, "CASH_OR_OTHER");
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testEnrichmentRunsConcurrentlyWithinLookupCapAndKeepsRowOrder", async () => {
  const f = new Fixture();
  let entered = 0;
  let overlapping = 0;
  let lookups = 0;
  let bothEntered!: () => void;
  const latch = new Promise<void>((resolve) => (bothEntered = resolve));
  const limited = f.limited(20, 60);
  const coordinator = f.custom(limited, [2, 1, 2, 2], {
    lookup: async () => {
      lookups++;
      if (++entered === 2) bothEntered();
      await within(latch, 2000, "classification did not overlap");
      overlapping++;
      return [];
    },
  }, (command) => {
    // a pool of threads: every command starts at once and nobody waits for it
    command();
  });
  try {
    const pending = coordinator.refresh(account, FUND, true);
    await within(f.executor.tasks.shift()!(), 3000, "the retrieval did not end");
    const snapshot = (await pending).snapshot;
    assertEquals(lookups, 2);
    assertEquals(overlapping, 2);
    assertEquals(snapshot.resolutions.map((r) => r.source.identifiers["synthetic:id"]), ["one", "two", "three"]);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testCloseSkipsQueuedClassificationAndDiscardsRefresh", async () => {
  const f = new Fixture();
  const queued: (() => Promise<void>)[] = [];
  let lookups = 0;
  const limited = f.limited(20, 60);
  const coordinator = f.custom(limited, [2, 1, 3, 2], {
    lookup: () => {
      lookups++;
      return Promise.resolve([]);
    },
  }, (command) => {
    queued.push(command);
  });
  try {
    const pending = coordinator.refresh(account, FUND, true);
    const retrieval = f.executor.tasks.shift()!();
    await within(until(() => queued.length === 3), 2000, "the commands were not submitted");
    coordinator.close();
    await within(retrieval, 2000, "the retrieval did not end");
    while (queued.length > 0) await queued.shift()!();
    assertEquals(lookups, 0);
    assertEquals((await pending).disposition, "CLOSED");
    assertEquals(coordinator.read(account, FUND).latestAttempt, null);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testEnrichmentAuthenticationFailureSuspendsFurtherLookupsAndRefresh", async () => {
  const f = new Fixture();
  let lookups = 0;
  const coordinator = f.custom(f.budget, [2, 1, 10, 2], {
    lookup: () => {
      lookups++;
      throw new EnrichmentFailure(failed("AUTHENTICATION_FAILED"));
    },
  });
  try {
    coordinator.refresh(account, FUND, false);
    await f.executor.runAll();
    assertEquals(lookups, 1);
    assertEquals(await dispositionOf(coordinator.refresh(account, FUND, true)), "SUSPENDED");
    assert(coordinator.read(account, FUND).usableComposition != null);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testEnrichmentRetryAfterIsSharedWithOtherAccounts", async () => {
  const f = new Fixture();
  let lookups = 0;
  const deadline = f.clock.plusSeconds(2 * HOUR);
  const coordinator = f.custom(f.budget, [2, 1, 10, 2], {
    lookup: () => {
      lookups++;
      throw new EnrichmentFailure(compositionResult("RATE_LIMITED", null, deadline));
    },
  });
  try {
    coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals(lookups, 1);
    assertEquals((await coordinator.refresh(other, FUND, true)).retryAt, deadline);
    assertEquals(f.calls, 1);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testDuplicateRowsDoNotMultiplyUnsuccessfulEnrichment", async () => {
  const f = new Fixture();
  let lookups = 0;
  f.response = (requested, source) => {
    const original = f.received(requested, source).composition!;
    const row = { instrument: instrument("duplicate"), weight: "0.2" };
    return compositionResult("RECEIVED", { ...original, constituents: [row, row, row] });
  };
  const coordinator = f.custom(f.budget, [2, 1, 10, 2], {
    lookup: () => {
      lookups++;
      return Promise.resolve([]);
    },
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals(lookups, 1);
    assertEquals((await refresh).snapshot.resolutions.length, 3);
    assertEquals((await refresh).snapshot.usableComposition!.constituents.length, 3);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testUnexpectedProviderFailureIsSanitizedAndDoesNotSpin", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    f.response = () => {
      throw new Error("Synthetic transport message must not escape");
    };
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals((await refresh).snapshot.latestAttempt!.status, "FAILED");
    assertEquals(await dispositionOf(coordinator.refresh(account, FUND, true)), "DEFERRED");
    assertEquals(f.calls, 1);
    assertEquals(f.executor.tasks.length, 0);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testWrongAccountSnapshotCannotCrossAccountBoundary", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    f.response = (_requested, source) => f.received(other, source);
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals((await refresh).snapshot.latestAttempt!.status, "MALFORMED_RESPONSE");
    assertEquals((await refresh).snapshot.usableComposition, null);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testCloseCancelsQueuedWorkAndDiscardsLateCompletion", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  const queued = coordinator.refresh(account, FUND, false);
  coordinator.close();
  await f.executor.runAll();
  assertEquals(f.calls, 0);
  assertEquals((await queued).disposition, "CLOSED");
  assertEquals(await dispositionOf(coordinator.refresh(account, FUND, true)), "CLOSED");

  const running = f.coordinator();
  f.response = (requested, source) => {
    running.close();
    return f.received(requested, source);
  };
  const late = running.refresh(account, FUND, false);
  await f.executor.runAll();
  assertEquals((await late).disposition, "CLOSED");
  assertEquals(running.read(account, FUND).latestAttempt, null);
  assertEquals(f.executor.tasks.length, 0);
});

Deno.test("CompositionRefreshCoordinatorTest.testBoundedQueueAndExecutorRejectionDoNotConsumeQuotaOrCadence", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    coordinator.refresh(account, FUND, true);
    coordinator.refresh(other, FUND, true);
    assertEquals(await dispositionOf(coordinator.refresh(account, instrument("another fund"), true)), "BUSY");
  } finally {
    coordinator.close();
  }
  await f.executor.runAll();
  const rejected = new CompositionRefreshCoordinator(
    f.provider,
    f.budget,
    f.clock.clock,
    () => {
      throw new RejectedExecutionError();
    },
    2,
    1,
    0,
    1,
    { lookup: () => Promise.resolve([]) },
  );
  try {
    assertEquals(await dispositionOf(rejected.refresh(account, FUND, false)), "BUSY");
    assertEquals(await dispositionOf(rejected.refresh(account, FUND, false)), "BUSY");
    assertEquals(rejected.read(account, FUND).attemptedAt, null);
  } finally {
    rejected.close();
  }
  assertEquals(f.calls, 0);
});

Deno.test("CompositionRefreshCoordinatorTest.testUnverifiedCompositionIsKeptForDisplayButNeverAsUsable", async () => {
  const f = new Fixture();
  f.response = (requested, requestedFund) =>
    compositionResult("RECEIVED", {
      provenance: {
        source: requested,
        fund: requestedFund,
        retrievedAt: f.clock.instant(),
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "UNKNOWN",
      exposureBasis: "UNKNOWN",
      completeness: "UNKNOWN",
      constituents: [{ instrument: instrument("one"), weight: "0.5" }, {
        instrument: instrument("two"),
        weight: "0.5",
      }],
    });
  const coordinator = f.coordinator();
  try {
    const pending = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    const refresh = await pending;
    assertEquals(refresh.disposition, "COMPLETED");
    assertEquals(refresh.snapshot.usableComposition, null);
    assert(refresh.snapshot.unverifiedComposition != null);
    assertEquals(refresh.retryAt, null);
    // A received, arithmetically usable answer is a definitive per-session answer: the automatic pass waits for the
    // daily cadence, not backoff.
    assertEquals(await dispositionOf(coordinator.refresh(account, FUND, false)), "CADENCE");
    assertEquals(f.calls, 1);
  } finally {
    coordinator.close();
  }
});

Deno.test("CompositionRefreshCoordinatorTest.testConfigurationChangeInvalidatesQueuedAndLateResponses", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    const queued = coordinator.refresh(account, FUND, true);
    coordinator.configurationChanged(account, 1n);
    await f.executor.runAll();
    assertEquals((await queued).disposition, "CONFIGURATION_CHANGED");
    assertEquals(f.calls, 0);
    f.response = () => {
      coordinator.configurationChanged(account, 2n);
      return failed("AUTHENTICATION_FAILED");
    };
    const late = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    assertEquals((await late).disposition, "CONFIGURATION_CHANGED");
    assertFalse(f.budget.isSuspended(account));
    assertEquals(coordinator.read(account, FUND).latestAttempt, null);
  } finally {
    coordinator.close();
  }
});

Deno.test("coordinator: attempts are kept for the next process, which restores cadence, backoff and the missing answer", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    const known = instrument("known");
    const missing = instrument("missing");
    f.response = (a, fund) =>
      fund.identifiers["synthetic:id"] === "missing" ? failed("UNAVAILABLE") : f.received(a, fund);
    coordinator.refresh(account, known, true);
    coordinator.refresh(account, missing, true);
    await f.executor.runAll();
    // a refresh that is still waiting for its answer is not kept
    const interrupted = coordinator.refresh(account, instrument("interrupted"), true);
    const running = f.executor.tasks.shift()!();
    const attempts = coordinator.attempts(account);
    await running;
    await interrupted;
    assertEquals(attempts.length, 2);
    assertEquals(coordinator.attempts(other), []);
    const byId = (id: string) => attempts.find((a) => a.identifiers["synthetic:id"] === id)!;
    assertEquals(byId("known").composition, true);
    assertEquals(byId("missing").noComposition, true);
    assertEquals(byId("known").attemptedAt, f.clock.instant());

    const next = new Fixture();
    const restarted = next.coordinator();
    try {
      for (const attempt of attempts) restarted.restore(account, attempt);
      assertEquals((await restarted.refresh(account, missing, true)).disposition, "NO_COMPOSITION");
      assertEquals((await restarted.refresh(account, known, false)).disposition, "CADENCE");
      assertEquals(restarted.read(account, known).attemptedAt, byId("known").attemptedAt);
      // a restore does not replace a refresh that runs
      const running = restarted.refresh(account, instrument("running"), true);
      restarted.restore(account, { ...byId("known"), identifiers: instrument("running").identifiers });
      await next.executor.runAll();
      assertEquals((await running).disposition, "COMPLETED");
    } finally {
      restarted.close();
    }
  } finally {
    coordinator.close();
  }
});

Deno.test("coordinator: a refresh for the composition only classifies and enriches nothing", async () => {
  const f = new Fixture();
  let lookups = 0;
  const coordinator = f.custom(f.budget, [2, 1, 10, 2], {
    lookup: () => {
      lookups++;
      return Promise.resolve([]);
    },
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true, true);
    await f.executor.runAll();
    const result = await refresh;
    assertEquals(result.disposition, "COMPLETED");
    assert(result.snapshot.usableComposition != null);
    assertEquals(result.snapshot.resolutions, []);
    assertEquals(lookups, 0);
  } finally {
    coordinator.close();
  }
});

Deno.test("coordinator: costs and limits must be positive, an account of another provider and blank identifiers are refused", () => {
  const f = new Fixture();
  const lookup: EnrichmentLookup = { lookup: () => Promise.resolve([]) };
  for (const costs of [[0, 1, 0, 1], [1, 0, 0, 1], [1, 1, -1, 1], [1, 1, 0, 0]] as [number, number, number, number][]) {
    let refused = false;
    try {
      f.custom(f.budget, costs, lookup);
    } catch (e) {
      refused = e instanceof RangeError;
    }
    assert(refused, costs.join());
  }
  const coordinator = f.coordinator();
  try {
    assertThrows(() => coordinator.refresh(providerAccount("another", "first"), FUND, true), RangeError);
    assertThrows(() => coordinator.refresh(account, { label: "", identifiers: {} }, true), RangeError);
    assertThrows(() => coordinator.read(account, { label: "", identifiers: { a: " " } }), RangeError);
  } finally {
    coordinator.close();
  }
  assertEquals(new EnrichmentFailure(failed("FAILED")).result.status, "FAILED");
  let refusedReceived = false;
  try {
    new EnrichmentFailure(f.received(account, FUND));
  } catch (e) {
    refusedReceived = e instanceof RangeError;
  }
  assert(refusedReceived);
});

Deno.test("coordinator: a classification that the executor rejects is released and left unresolved, and a backoff stops reserved work", async () => {
  const f = new Fixture();
  let lookups = 0;
  const limited = f.limited(20, 60);
  const coordinator = f.custom(limited, [2, 1, 3, 2], {
    lookup: () => {
      lookups++;
      return Promise.resolve([]);
    },
  }, () => {
    throw new RejectedExecutionError();
  });
  try {
    const refresh = coordinator.refresh(account, FUND, true);
    await f.executor.runAll();
    const resolutions = (await refresh).snapshot.resolutions;
    assertEquals(lookups, 0);
    assertEquals(resolutions.map((r) => r.lookupStatus), ["BUDGET_EXHAUSTED", "BUDGET_EXHAUSTED", "BUDGET_EXHAUSTED"]);
    // the reservations of the rejected commands are given back: only the composition is charged
    assertEquals(limited.usage().used, 2);
  } finally {
    coordinator.close();
  }
});

Deno.test("coordinator: attempts come in the order of Java's HashMap of entries, so the run state's file is Java's", async () => {
  const f = new Fixture();
  const coordinator = f.coordinator();
  try {
    const ids = Array.from({ length: 14 }, (_, i) => `fund-${i}`);
    for (const id of ids) {
      f.clock.advanceMillis(DAY);
      coordinator.refresh(account, instrument(id), true);
      await f.executor.runAll();
    }
    const accountHash = recordHashCode(stringHashCode(account.providerId), stringHashCode(account.accountId));
    const order = hashMapOrderOfHashes(
      ids.map((id) => recordHashCode(accountHash, stringMapHashCode({ "synthetic:id": id }))),
    );
    const attempted = coordinator.attempts(account).map((a) => a.identifiers["synthetic:id"]);
    assert(attempted.length >= 10, `only ${attempted.length} attempts`);
    assertEquals(attempted, order.map((i) => ids[i]).filter((id) => attempted.includes(id)));
  } finally {
    coordinator.close();
  }
});
