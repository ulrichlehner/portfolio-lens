// Tests of the enrichment service that Java does not have: listeners, the lookups on hold between runs, a closed service,
// an executor that refuses work, budgets that never refill, register failures and the revenue left over at the end of a
// pass. Identifiers and values are invented.
import { assert, assertEquals, assertThrows } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import {
  CompanyEnrichmentService,
  emptySnapshot,
  failedLookup,
  isinOf,
  type ProfileSource,
  type Register,
  RegisterRateLimited,
  retryDelay,
  type RevenueSource,
  type Scheduler,
} from "../../src/core/company_enrichment_service.ts";
import { companyProfile } from "../../src/core/company_profile.ts";
import { compositionResult, providerAccount } from "../../src/core/composition.ts";
import {
  EnrichmentFailure,
  type Executor,
  inlineExecutor,
  RejectedExecutionError,
} from "../../src/core/composition_refresh_coordinator.ts";
import type { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import { Dec } from "../../src/core/decimal.ts";
import { identifier, ISIN } from "../../src/core/instrument_evidence.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { revenueSplitOf } from "../../src/core/revenue_split.ts";
import { InterruptedIoError, IoError } from "../../src/http/io_error.ts";
import { budgetOf, companyOf, FakeScheduler, memoryCache } from "../support/enrichment_fixture.ts";
import { HOUR, MutableClock } from "../support/mutable_clock.ts";

const ACCOUNT = providerAccount("synthetic", "local");
const isin = (index: number) => "XS" + String(index).padStart(10, "0");
const list = (count: number) => Array.from({ length: count }, (_, index) => companyOf(isin(index), 1000 - index));

interface Options {
  profiles?: ProfileSource;
  revenue?: RevenueSource | null;
  register?: Register;
  registerEnabled?: boolean;
  capacity?: number;
  budget?: CompositionRequestBudget;
  executor?: Executor;
  scheduler?: Scheduler;
  cache?: CompanyEnrichmentCache;
}

class Fixture {
  readonly clock = new MutableClock();
  readonly cache = memoryCache(ACCOUNT, this.clock.clock);

  profile(isinText: string) {
    return companyProfile(isinText, "US", "USD", "Invented sector", null, null, this.clock.instant());
  }

  service(options: Options = {}): CompanyEnrichmentService {
    return new CompanyEnrichmentService({
      account: ACCOUNT,
      profiles: options.profiles ?? ((_account, isinText) => Promise.resolve(this.profile(isinText))),
      revenue: options.revenue,
      profilesEnabled: () => true,
      register: options.register ?? { lookup: () => Promise.resolve(new Map()) },
      registerEnabled: () => options.registerEnabled ?? false,
      cache: options.cache ?? this.cache,
      budget: options.budget ?? budgetOf(ACCOUNT, this.clock.clock, options.capacity ?? 100000),
      clock: this.clock.clock,
      executor: options.executor ?? inlineExecutor,
      scheduler: options.scheduler,
    });
  }
}

Deno.test("enrichment edge: listeners hear the answers, and a listener that fails does not stop the pass", async () => {
  const f = new Fixture();
  const service = f.service();
  let heard = 0;
  const counting = () => heard++;
  service.addListener(() => {
    throw new Error("a failing listener");
  });
  service.addListener(counting);
  await service.schedule(list(30));
  assert(heard >= 2);
  assertEquals(service.snapshot().progress.loaded, 30);
  service.removeListener(counting);
  service.removeListener(counting);
  const before = heard;
  service.stop();
  assertEquals(heard, before);
});

Deno.test("enrichment edge: the lookups on hold are given away and taken back", async () => {
  const f = new Fixture();
  const service = f.service({ profiles: () => Promise.reject(new IoError("failed")) });
  await service.schedule(list(2));
  const held = service.failedLookups();
  assertEquals(held.map((item) => [item.kind, item.isin, item.failures]), [["PROFILE", isin(0), 1], [
    "PROFILE",
    isin(1),
    1,
  ]]);
  assertEquals(held[0].retryAt, f.clock.plusSeconds(HOUR));

  const calls: string[] = [];
  const next = f.service({
    profiles: (_account, isinText) => {
      calls.push(isinText);
      return Promise.resolve(f.profile(isinText));
    },
  });
  next.restoreFailedLookups(held);
  await next.schedule(list(2));
  assertEquals(calls, []);
  f.clock.advanceSeconds(HOUR);
  await next.schedule(list(2));
  assertEquals(calls, [isin(0), isin(1)]);
  assertEquals(next.failedLookups(), []);
  assertThrows(() => failedLookup("OTHER", isin(0), 1, f.clock.instant()), RangeError);
  assertEquals(failedLookup("REGISTER", isin(0), 2, f.clock.instant()).kind, "REGISTER");
});

Deno.test("enrichment edge: the delay of a retry grows fourfold and stops at a week", () => {
  assertEquals([1, 2, 3, 4, 5, 9].map(retryDelay), [3600, 4 * 3600, 16 * 3600, 64 * 3600, 168 * 3600, 168 * 3600]);
});

Deno.test("enrichment edge: only an ISIN is an ISIN, and the empty snapshot is empty", () => {
  assertEquals(isinOf(identifier(ISIN, "US0000000001")), "US0000000001");
  assertEquals(isinOf(identifier(ISIN, "NOT-AN-ISIN")), null);
  assertEquals(isinOf(identifier("other", "US0000000001")), null);
  const empty = emptySnapshot();
  assertEquals([empty.attributes.size, empty.pending, empty.progress.state], [0, 0, "COMPLETE"]);
});

Deno.test("enrichment edge: a closed service starts nothing, also from a lane that was queued", async () => {
  const f = new Fixture();
  const queued: (() => Promise<void>)[] = [];
  const calls: string[] = [];
  const service = f.service({
    executor: (command) => void queued.push(command),
    profiles: (_account, isinText) => {
      calls.push(isinText);
      return Promise.resolve(f.profile(isinText));
    },
  });
  await service.schedule(list(3));
  assertEquals(queued.length, 2);
  assertEquals(service.isIdle(), false);
  service.close();
  for (const command of queued) await command();
  assertEquals(calls, []);
  assert(service.isIdle());
  await service.schedule(list(3));
  assertEquals(queued.length, 2);
});

Deno.test("enrichment edge: an executor that refuses the lane leaves the service idle", async () => {
  const f = new Fixture();
  const service = f.service({
    executor: () => {
      throw new RejectedExecutionError();
    },
  });
  await service.schedule(list(2));
  assert(service.isIdle());
  const broken = f.service({
    executor: () => {
      throw new TypeError("not a refusal");
    },
  });
  let failure: unknown;
  try {
    await broken.schedule(list(2));
  } catch (e) {
    failure = e;
  }
  assert(failure instanceof TypeError);
});

Deno.test("enrichment edge: a scheduler that fails does not keep the lane from being scheduled again", async () => {
  const f = new Fixture();
  let attempts = 0;
  const service = f.service({
    profiles: () => Promise.reject(new IoError("offline")),
    scheduler: () => {
      attempts++;
      throw new Error("no scheduler");
    },
  });
  await service.schedule(list(5));
  f.clock.advanceSeconds(60);
  await service.schedule(list(5));
  assertEquals(attempts, 2);
});

Deno.test("enrichment edge: a budget that never refills pauses the pass without a retry", async () => {
  const f = new Fixture();
  const scheduler = new FakeScheduler();
  const service = f.service({ capacity: 0, scheduler: scheduler.schedule });
  await service.schedule(list(3));
  assertEquals(service.snapshot().progress, { loaded: 0, total: 3, state: "PAUSED", retryAt: null });
  assertEquals(scheduler.tasks.length, 0);
});

Deno.test("enrichment edge: a failed answer of the provider that costs a retry backs the lane off", async () => {
  const f = new Fixture();
  const scheduler = new FakeScheduler();
  const service = f.service({
    profiles: () => Promise.reject(new EnrichmentFailure(compositionResult("FAILED", null))),
    scheduler: scheduler.schedule,
  });
  await service.schedule(list(3));
  assertEquals(service.snapshot().progress.state, "UNAVAILABLE");
  assertEquals(scheduler.delays, [60]);
});

Deno.test("enrichment edge: a stop during a failing request blames no company", async () => {
  const f = new Fixture();
  const service: CompanyEnrichmentService = f.service({
    profiles: () => {
      service.stop();
      return Promise.reject(new IoError("failed"));
    },
  });
  await service.schedule(list(3));
  assertEquals(service.failedLookups(), []);
});

Deno.test("enrichment edge: revenue that was left for the profiles is asked at the end of the pass", async () => {
  const f = new Fixture();
  const events: string[] = [];
  const many = list(150);
  // the revenue of the second chunk is known already, so the pass reaches its end with revenue still to ask
  for (const company of many.slice(100)) {
    const key = company.identity.value;
    f.cache.putRevenue(
      ACCOUNT,
      key,
      revenueSplitOf(
        key,
        "2025-06-30",
        [{ label: "United States", member: "country_US", percentage: new Dec("100") }],
        f.clock.instant(),
      ),
      f.cache.generation(ACCOUNT),
    );
  }
  const service = f.service({
    capacity: 160,
    profiles: (_account, isinText) => {
      events.push("profile");
      return Promise.resolve(f.profile(isinText));
    },
    revenue: () => {
      events.push("revenue");
      return Promise.resolve(null);
    },
  });
  await service.schedule(many);
  assertEquals(events.filter((event) => event === "profile").length, 150);
  assertEquals(events.filter((event) => event === "revenue").length, 10);
  assertEquals(service.snapshot().progress.state, "PAUSED");
});

Deno.test("enrichment edge: an interrupted request ends the pass without blame", async () => {
  const f = new Fixture();
  const service = f.service({ profiles: () => Promise.reject(new InterruptedIoError()) });
  await service.schedule(list(3));
  assertEquals(service.failedLookups(), []);
  assertEquals(service.snapshot().progress.state, "LOADING");
});

Deno.test("enrichment edge: a register that is rate limited is not asked again before its time", async () => {
  const f = new Fixture();
  let calls = 0;
  const service = f.service({
    registerEnabled: true,
    register: {
      lookup: () => {
        calls++;
        return Promise.reject(new RegisterRateLimited(null));
      },
    },
  });
  await service.schedule(list(2));
  assertEquals(calls, 1);
  await service.schedule(list(2));
  assertEquals(calls, 1);
  f.clock.advanceSeconds(60);
  await service.schedule(list(2));
  assertEquals(calls, 2);
});

Deno.test("enrichment edge: a register that does not answer for an ISIN counts as a failure of that company", async () => {
  const f = new Fixture();
  const asked: string[] = [];
  const service = f.service({
    registerEnabled: true,
    register: {
      lookup: (isins) => {
        asked.push(...isins);
        return Promise.resolve(new Map());
      },
    },
  });
  await service.schedule(list(2));
  assertEquals(asked, [isin(0), isin(1)]);
  assertEquals(service.failedLookups().map((item) => item.kind), ["REGISTER", "REGISTER"]);
  await service.schedule(list(2));
  assertEquals(asked.length, 2);
});

Deno.test("enrichment edge: failing register lookups are skipped one by one and back the lane off in a row", async () => {
  const f = new Fixture();
  const scheduler = new FakeScheduler();
  const asked: string[] = [];
  const service = f.service({
    registerEnabled: true,
    scheduler: scheduler.schedule,
    register: {
      lookup: (isins) => {
        asked.push(isins[0]);
        if (asked.length === 1) return Promise.reject(new IoError("failed"));
        return Promise.resolve(
          new Map([[isins[0], registerRecord(isins[0], "SYNTHETICLEI00000001", null, null, f.clock.instant())]]),
        );
      },
    },
  });
  await service.schedule(list(3));
  // the first failed, the others were asked after it
  assertEquals(asked, [isin(0), isin(1), isin(2)]);

  const failing = f.service({
    registerEnabled: true,
    scheduler: scheduler.schedule,
    cache: new CompanyEnrichmentCache(null, f.clock.clock),
    register: { lookup: () => Promise.reject(new IoError("offline")) },
  });
  await failing.schedule(list(5));
  assertEquals(scheduler.delays, [60]);
  assertEquals(failing.failedLookups(), []);
});

Deno.test("enrichment edge: an interrupted or stopped register lookup ends the pass without blame", async () => {
  const f = new Fixture();
  const interrupted = f.service({
    registerEnabled: true,
    register: { lookup: () => Promise.reject(new InterruptedIoError()) },
  });
  await interrupted.schedule(list(3));
  assertEquals(interrupted.failedLookups(), []);

  const stopped: CompanyEnrichmentService = f.service({
    registerEnabled: true,
    cache: new CompanyEnrichmentCache(null, f.clock.clock),
    register: {
      lookup: () => {
        stopped.stop();
        return Promise.reject(new IoError("failed"));
      },
    },
  });
  await stopped.schedule(list(3));
  assertEquals(stopped.failedLookups(), []);
});
