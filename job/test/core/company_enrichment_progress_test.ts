// Port of CompanyEnrichmentProgressTest: progressive enrichment: independent lanes, incremental storage, register scope,
// backoff and stopping. Identifiers and values are invented; no request leaves the test.
//
// Differences from the Java test, all in how threads are modelled. The tests that run the lanes on a thread pool
// (testProfilesDoNotWaitForTheRegister, testStopInterruptsAWaitingRequest) use an executor that starts a lane and does
// not wait for it, so that the two lanes run side by side, taking turns at their awaits; the latches are promises, the
// waiting sources end through their abort signal as Java's end through the interrupt, and the end of the tests waits for
// the lanes with `isIdle` instead of shutting a pool down. The other tests use `inlineExecutor` (Java's `Runnable::run`).
import { assert, assertEquals, assertFalse } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import {
  CompanyEnrichmentService,
  FAILURE_STREAK,
  FLUSH_EVERY,
  FLUSH_INTERVAL,
  type ProfileSource,
  type Progress,
  progressNone,
  type Register,
  REGISTER_LIMIT,
  RegisterRateLimited,
} from "../../src/core/company_enrichment_service.ts";
import { type CompanyProfile, companyProfile } from "../../src/core/company_profile.ts";
import { providerAccount } from "../../src/core/composition.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import { type Executor, inlineExecutor } from "../../src/core/composition_refresh_coordinator.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { InterruptedIoError, IoError } from "../../src/http/io_error.ts";
import { budgetOf, companyOf, FakeScheduler, isinKey, memoryCache } from "../support/enrichment_fixture.ts";
import { MutableClock } from "../support/mutable_clock.ts";
import { TempFolder } from "../support/temp_folder.ts";

const START = "2026-01-01T12:00:00Z";
const ACCOUNT = providerAccount("synthetic", "local");

const isin = (prefix: string, index: number) => prefix + String(index).padStart(10, "0");

/** Companies with descending values: index 0 is the largest. */
const companies = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => companyOf(isin(prefix, index), 100000 - index));

const sleep = (millis: number) => new Promise((resolve) => setTimeout(resolve, millis));

/** Waits until the condition holds, for at most ten seconds, like the polling of the Java test. */
async function until(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 1000 && !condition(); i++) await sleep(10);
  assert(condition(), "the condition was not reached");
}

/** A promise that is settled from outside, like a CountDownLatch of one. */
function latch(): { promise: Promise<void>; countDown: () => void } {
  let countDown!: () => void;
  const promise = new Promise<void>((resolve) => (countDown = resolve));
  return { promise, countDown };
}

/** The thread pool of the Java tests: a lane is started and runs beside the other. */
const spreadExecutor: Executor = (command) => {
  void command();
};

const registerOf = (
  lookup: (isins: readonly string[], signal?: AbortSignal) => Promise<Map<string, null>>,
): Register => ({
  lookup,
});

const noRegister = registerOf(() => Promise.resolve(new Map()));

class Fixture {
  readonly clock = new MutableClock(START);

  profile(isinText: string, country: string): CompanyProfile {
    return companyProfile(isinText, country, "USD", "Invented sector", null, null, this.clock.instant());
  }

  service(
    profiles: ProfileSource,
    profilesEnabled: () => boolean,
    register: Register,
    registerEnabled: () => boolean,
    cache: CompanyEnrichmentCache,
    executor: Executor,
    scheduler = new FakeScheduler(),
  ): CompanyEnrichmentService {
    return new CompanyEnrichmentService({
      account: ACCOUNT,
      profiles,
      profilesEnabled,
      register,
      registerEnabled,
      cache,
      budget: budgetOf(ACCOUNT, this.clock.clock, 100000),
      clock: this.clock.clock,
      executor,
      scheduler: scheduler.schedule,
    });
  }

  memory(): CompanyEnrichmentCache {
    return memoryCache(ACCOUNT, this.clock.clock);
  }
}

Deno.test("CompanyEnrichmentProgressTest.testProfilesDoNotWaitForTheRegister", async () => {
  const f = new Fixture();
  const registerStarted = latch();
  const release = latch();
  const profiles: string[] = [];
  const service = f.service(
    (_account, isinText) => {
      profiles.push(isinText);
      return Promise.resolve(f.profile(isinText, "KY"));
    },
    () => true,
    registerOf(async (isins, signal) => {
      registerStarted.countDown();
      // A slow register: blocks until the profiles are complete.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          release.promise,
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new IoError("timeout")), 10000);
            signal?.addEventListener("abort", () => reject(new InterruptedIoError()));
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
      return new Map([[isins[0], null]]);
    }),
    () => true,
    f.memory(),
    spreadExecutor,
  );

  await service.schedule(companies("KY", 40));
  await registerStarted.promise;
  await until(() => service.snapshot().progress.loaded >= 40);
  // All profiles arrived while the first register lookup still blocks.
  assertEquals(profiles.length, 40);
  const snapshot = service.snapshot();
  assertEquals(snapshot.progress.loaded, 40);
  assertEquals(snapshot.attributes.get(isinKey(isin("KY", 39)))!.sector!.value, "Invented sector");
  release.countDown();
  service.close();
  await until(() => service.isIdle());
});

Deno.test("CompanyEnrichmentProgressTest.testAnswersAreVisibleAtOnceAndStoredIncrementally", async () => {
  using temporary = new TempFolder();
  const f = new Fixture();
  const path = temporary.newFolder();
  const policy = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);
  const cache = new CompanyEnrichmentCache(path, f.clock.clock);
  cache.configure(policy, null);
  const stored: number[] = [];
  const visible: number[] = [];
  let calls = 0;
  const service: CompanyEnrichmentService = f.service(
    (_account, isinText) => {
      calls++;
      // What another session would read from disk before this answer.
      const reader = new CompanyEnrichmentCache(path, f.clock.clock);
      reader.configure(policy, null);
      let count = 0;
      for (let index = 0; index < 40; index++) if (reader.profile(ACCOUNT, isin("XS", index)) != null) count++;
      stored.push(count);
      visible.push(service.snapshot().progress.loaded);
      if (calls === 30) f.clock.advanceSeconds(FLUSH_INTERVAL);
      return Promise.resolve(f.profile(isinText, "US"));
    },
    () => true,
    noRegister,
    () => false,
    cache,
    inlineExecutor,
  );

  await service.schedule(companies("XS", 40));

  // Every answer is visible to the next snapshot.
  for (let index = 0; index < 40; index++) assertEquals(visible[index], index);
  // Written after every 25 answers, and after the flush interval.
  assertEquals(stored[FLUSH_EVERY - 1], 0);
  assertEquals(stored[FLUSH_EVERY], FLUSH_EVERY);
  assertEquals(stored[30], 30);
  assertEquals(service.snapshot().progress, { loaded: 40, total: 40, state: "COMPLETE", retryAt: null });
});

Deno.test("CompanyEnrichmentProgressTest.testRegisterIsLimitedToTheLargestCompaniesWithoutProfiles", async () => {
  const f = new Fixture();
  const registered: string[] = [];
  const service = f.service(
    () => {
      throw new Error("no key");
    },
    () => false,
    registerOf((isins) => {
      registered.push(...isins);
      return Promise.resolve(new Map([[isins[0], null]]));
    }),
    () => true,
    f.memory(),
    inlineExecutor,
  );

  await service.schedule(companies("US", REGISTER_LIMIT + 50));
  assertEquals(registered.length, REGISTER_LIMIT);
  assertEquals(registered[0], isin("US", 0));
  assertEquals(registered[registered.length - 1], isin("US", REGISTER_LIMIT - 1));
  assertEquals(service.snapshot().progress.state, "NO_KEY");
  assertEquals(service.snapshot().pending, 0);
});

Deno.test("CompanyEnrichmentProgressTest.testRegisterScopeCoversTheLargestCompanies", async () => {
  const f = new Fixture();
  const countries = new Map([[isin("US", 0), "US"], [isin("US", 1), "TW"], [isin("DE", 2), "DE"]]);
  const registered: string[] = [];
  const service = f.service(
    (_account, isinText) => {
      const country = countries.get(isinText);
      return Promise.resolve(country == null ? null : f.profile(isinText, country));
    },
    () => true,
    registerOf((isins) => {
      registered.push(...isins);
      return Promise.resolve(new Map([[isins[0], null]]));
    }),
    () => true,
    f.memory(),
    inlineExecutor,
  );

  await service.schedule([
    companyOf(isin("US", 0), 60),
    companyOf(isin("US", 1), 50),
    companyOf(isin("DE", 2), 40),
    companyOf(isin("IE", 3), 30),
  ]);

  // spec "Company with a profile country": every company among the largest, whatever its prefix or profile
  assertEquals(registered, [isin("US", 0), isin("US", 1), isin("DE", 2), isin("IE", 3)]);
  // spec "Smaller company"
  assertFalse(service.inRegisterScope(isin("IE", 3), REGISTER_LIMIT));
});

Deno.test("CompanyEnrichmentProgressTest.testSnapshotCarriesTheRegisterEntity", async () => {
  const f = new Fixture();
  // change merge-share-classes, design D3: the LEI of each answered company, none with the register off
  const lei = "SYNTHETIC00000000LEI";
  const register: Register = {
    lookup: (isins) =>
      Promise.resolve(new Map(isins.map((isinText) => [isinText, registerRecord(isinText, lei, null, null, START)]))),
  };
  const on = f.service(
    (_account, isinText) => Promise.resolve(f.profile(isinText, "US")),
    () => true,
    register,
    () => true,
    f.memory(),
    inlineExecutor,
  );
  await on.schedule(companies("US", 2));
  assertEquals(new Set(on.snapshot().entities.values()), new Set([lei]));
  assertEquals(on.snapshot().entities.size, 2);

  // spec "Register switched off"
  const off = f.service(
    (_account, isinText) => Promise.resolve(f.profile(isinText, "US")),
    () => true,
    register,
    () => false,
    f.memory(),
    inlineExecutor,
  );
  await off.schedule(companies("US", 2));
  assertEquals(off.snapshot().entities.size, 0);
});

Deno.test("CompanyEnrichmentProgressTest.testUnreachableProviderBacksOffAndCompaniesBecomeUnknown", async () => {
  const f = new Fixture();
  const calls: string[] = [];
  let online = false;
  const scheduler = new FakeScheduler();
  const service = f.service(
    (_account, isinText) => {
      calls.push(isinText);
      if (!online) return Promise.reject(new IoError("offline"));
      return Promise.resolve(f.profile(isinText, "US"));
    },
    () => true,
    noRegister,
    () => false,
    f.memory(),
    inlineExecutor,
    scheduler,
  );

  await service.schedule(companies("XS", 5));
  assertEquals(calls.length, FAILURE_STREAK);
  const progress = service.snapshot().progress;
  assertEquals(progress.state, "UNAVAILABLE");
  assertEquals(progress.retryAt, f.clock.plusSeconds(60));
  assertEquals(scheduler.delays, [60]);
  // A retry within the next minutes keeps the companies pending.
  assertEquals(service.snapshot().pending, 5);

  f.clock.advanceSeconds(60);
  await scheduler.runLast();
  assertEquals(scheduler.delays[1], 120);
  f.clock.advanceSeconds(120);
  await scheduler.runLast();
  assertEquals(scheduler.delays[2], 240);
  // No retry soon: unknown, not pending.
  assertEquals(service.snapshot().pending, 0);
  assertEquals(service.snapshot().progress.state, "UNAVAILABLE");
  assertEquals(calls.length, 3 * FAILURE_STREAK);

  online = true;
  f.clock.advanceSeconds(240);
  await scheduler.runLast();
  assertEquals(service.snapshot().progress, { loaded: 5, total: 5, state: "COMPLETE", retryAt: null } as Progress);
  assertEquals(scheduler.tasks.length, 0);
});

Deno.test("CompanyEnrichmentProgressTest.testRateLimitedRegisterDoesNotStopProfiles", async () => {
  const f = new Fixture();
  const scheduler = new FakeScheduler();
  const profiles: string[] = [];
  const service = f.service(
    (_account, isinText) => {
      profiles.push(isinText);
      return Promise.resolve(f.profile(isinText, "KY"));
    },
    () => true,
    registerOf(() => Promise.reject(new RegisterRateLimited(f.clock.plusSeconds(30)))),
    () => true,
    f.memory(),
    inlineExecutor,
    scheduler,
  );

  await service.schedule(companies("KY", 3));
  assertEquals(profiles.length, 3);
  assertEquals(scheduler.delays, [30]);
  assertEquals(service.snapshot().progress.state, "COMPLETE");
});

Deno.test("CompanyEnrichmentProgressTest.testStopEndsThePassAndKeepsTheAnswers", async () => {
  const f = new Fixture();
  const calls: string[] = [];
  const cache = f.memory();
  const service: CompanyEnrichmentService = f.service(
    (_account, isinText) => {
      calls.push(isinText);
      if (calls.length === 2) service.stop();
      return Promise.resolve(f.profile(isinText, "US"));
    },
    () => true,
    noRegister,
    () => false,
    cache,
    inlineExecutor,
  );

  const list = companies("XS", 5);
  await service.schedule(list);
  assertEquals(calls.length, 2);
  assert(cache.profile(ACCOUNT, isin("XS", 1)) != null);
  assertEquals(service.snapshot().progress, progressNone());

  await service.schedule(list);
  assertEquals(calls.length, 5);
});

Deno.test("CompanyEnrichmentProgressTest.testStopInterruptsAWaitingRequest", async () => {
  const f = new Fixture();
  const started = latch();
  const ended = latch();
  const service = f.service(
    (_account, _isin, signal) => {
      started.countDown();
      // A source that waits ends with the interrupt of the stop, as Java's ends with the interrupt of its thread.
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(null), 30000);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          ended.countDown();
          reject(new InterruptedIoError());
        });
      });
    },
    () => true,
    noRegister,
    () => false,
    f.memory(),
    spreadExecutor,
  );

  await service.schedule(companies("XS", 3));
  await started.promise;
  service.stop();
  await ended.promise;
  await until(() => service.isIdle());
});

Deno.test("CompanyEnrichmentProgressTest.testIndividualFailuresAreRememberedPerCompany", async () => {
  const f = new Fixture();
  const failing = new Set([isin("XS", 1)]);
  const calls = new Map<string, number>();
  const service = f.service(
    (_account, isinText) => {
      calls.set(isinText, (calls.get(isinText) ?? 0) + 1);
      if (failing.has(isinText)) return Promise.reject(new IoError("failed"));
      return Promise.resolve(f.profile(isinText, "US"));
    },
    () => true,
    noRegister,
    () => false,
    f.memory(),
    inlineExecutor,
  );

  await service.schedule(companies("XS", 4));
  await service.schedule(companies("XS", 4));
  assertEquals(calls.get(isin("XS", 1)), 1);
  assertEquals(service.snapshot().progress, { loaded: 3, total: 4, state: "COMPLETE", retryAt: null });
  assertEquals(service.snapshot().pending, 0);
});
