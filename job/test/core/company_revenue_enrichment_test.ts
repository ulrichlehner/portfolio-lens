// Port of CompanyRevenueEnrichmentTest: the revenue splits that follow the profiles in the enrichment service, on
// invented ISINs.
import { assert, assertEquals } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { CompanyEnrichmentService } from "../../src/core/company_enrichment_service.ts";
import { providerAccount } from "../../src/core/composition.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import type { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import { inlineExecutor } from "../../src/core/composition_refresh_coordinator.ts";
import { Dec } from "../../src/core/decimal.ts";
import { member, percentOf, revenueSplitOf } from "../../src/core/revenue_split.ts";
import { IoError } from "../../src/http/io_error.ts";
import { assertDec } from "../support/decimal.ts";
import { budgetOf, companyOf, isinKey, memoryCache } from "../support/enrichment_fixture.ts";
import { DAY, HOUR, MutableClock } from "../support/mutable_clock.ts";
import { TempFolder } from "../support/temp_folder.ts";

const ACCOUNT = providerAccount("synthetic", "local");
const SMALL = "US0000000001";
const LARGE = "KY0000000002";
const MEDIUM = "XX0000000003";

const COMPANIES = [companyOf(SMALL, "10"), companyOf(LARGE, "30"), companyOf(MEDIUM, "20")];

class Fixture {
  readonly clock = new MutableClock();
  readonly events: string[] = [];
  readonly failures = new Map<string, Error>();

  service(cache: CompanyEnrichmentCache, budget: CompositionRequestBudget): CompanyEnrichmentService {
    return new CompanyEnrichmentService({
      account: ACCOUNT,
      profiles: (_account, isin) => {
        this.events.push("profile " + isin);
        return Promise.resolve(null);
      },
      revenue: (_account, isin) => {
        this.events.push("revenue " + isin);
        const failure = this.failures.get(isin);
        if (failure != null) return Promise.reject(failure);
        if (isin === MEDIUM) return Promise.resolve(null);
        return Promise.resolve(revenueSplitOf(isin, "2025-06-30", [
          { label: "United States", member: "country_US", percentage: new Dec("60") },
          { label: "Europe", member: "srt_EuropeMember", percentage: new Dec("40") },
        ], this.clock.instant()));
      },
      profilesEnabled: () => true,
      register: { lookup: () => Promise.resolve(new Map()) },
      registerEnabled: () => false,
      cache,
      budget,
      clock: this.clock.clock,
      executor: inlineExecutor,
    });
  }

  budget(capacity: number): CompositionRequestBudget {
    return budgetOf(ACCOUNT, this.clock.clock, capacity);
  }

  memory(): CompanyEnrichmentCache {
    return memoryCache(ACCOUNT, this.clock.clock);
  }

  count(kind: string): number {
    return this.events.filter((event) => event.startsWith(kind)).length;
  }
}

Deno.test("CompanyRevenueEnrichmentTest.testRevenueFollowsProfilesInOrderOfValueWithinBudget", async () => {
  const f = new Fixture();
  const service = f.service(f.memory(), f.budget(5));
  await service.schedule(COMPANIES);
  assertEquals(f.events, [
    "profile " + LARGE,
    "profile " + MEDIUM,
    "profile " + SMALL,
    "revenue " + LARGE,
    "revenue " + MEDIUM,
  ]);
  const snapshot = service.snapshot();
  // The budget is back only tomorrow, so the rest is not pending.
  assertEquals(snapshot.revenueWaiting.size, 0);
  assertEquals([...snapshot.revenue.keys()], [isinKey(LARGE)]);
  assertDec(percentOf(snapshot.revenue.get(isinKey(LARGE))!, member("COUNTRY", "US")), "60");

  // Continues with the rest when the budget is available again; "no data" is an answer.
  f.clock.advanceSeconds(25 * HOUR);
  await service.schedule(COMPANIES);
  assertEquals(f.events.at(-1), "revenue " + SMALL);
  assertEquals(service.snapshot().revenueWaiting.size, 0);
  assertEquals(service.snapshot().revenue.size, 2);
});

Deno.test("CompanyRevenueEnrichmentTest.testRevenueLeavesRoomForTheProfilesOfLaterChunks", async () => {
  const f = new Fixture();
  const many = [];
  for (let index = 0; index < 150; index++) {
    many.push(companyOf(`XX${String(index).padStart(10, "0")}`, String(1000 - index)));
  }
  const service = f.service(f.memory(), f.budget(160));
  await service.schedule(many);
  // Every profile is answered; revenue took only what the profiles did not need.
  assertEquals(f.count("profile"), 150);
  assertEquals(f.count("revenue"), 10);
  assertEquals(service.snapshot().progress.loaded, 150);

  // Skipped revenue follows once the budget is back.
  f.clock.advanceSeconds(25 * HOUR);
  await service.schedule(many);
  assertEquals(f.count("revenue"), 150);
  assertEquals(f.count("profile"), 150);
});

Deno.test("CompanyRevenueEnrichmentTest.testRevenueIsCachedForNinetyDaysAndNotFoundToo", async () => {
  const f = new Fixture();
  const service = f.service(f.memory(), f.budget(1000));
  await service.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);

  f.clock.advanceSeconds(89 * DAY);
  await service.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);

  f.clock.advanceSeconds(DAY);
  await service.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 6);
});

Deno.test("CompanyRevenueEnrichmentTest.testAFailingCompanyIsSkippedAndRepeatedFailuresStopThePass", async () => {
  const f = new Fixture();
  f.failures.set(LARGE, new IoError("failed"));
  const service = f.service(f.memory(), f.budget(1000));
  await service.schedule(COMPANIES);
  await service.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);
  assertEquals(service.snapshot().revenueWaiting.size, 0);

  // Three failures in a row: the provider is unavailable and the pass backs off.
  f.events.length = 0;
  f.failures.set(MEDIUM, new IoError("failed"));
  f.failures.set(SMALL, new IoError("failed"));
  const failing = f.service(f.memory(), f.budget(1000));
  await failing.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);
  assertEquals(failing.snapshot().progress.state, "UNAVAILABLE");
  await failing.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);
});

Deno.test("CompanyRevenueEnrichmentTest.testRestartWithinNinetyDaysNeedsNoRequestsAndWithdrawalKeepsSessionData", async () => {
  using temporary = new TempFolder();
  const f = new Fixture();
  const path = temporary.newFolder();
  const policy = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);
  const cache = new CompanyEnrichmentCache(path, f.clock.clock);
  cache.configure(policy, null);
  await f.service(cache, f.budget(1000)).schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);

  f.clock.advanceSeconds(60 * DAY);
  const restarted = new CompanyEnrichmentCache(path, f.clock.clock);
  restarted.configure(policy, null);
  const service = f.service(restarted, f.budget(1000));
  await service.schedule(COMPANIES);
  assertEquals(f.count("revenue"), 3);
  assertEquals(service.snapshot().revenue.size, 2);

  // Withdrawn storage: nothing is read back after a restart, answers stay in the session.
  restarted.configure(policy, false);
  const withdrawn = new CompanyEnrichmentCache(path, f.clock.clock);
  withdrawn.configure(policy, null);
  assertEquals(withdrawn.revenue(ACCOUNT, LARGE), null);
  assertEquals(service.snapshot().revenue.size, 2);
});

Deno.test("CompanyRevenueEnrichmentTest.testServiceWithoutRevenueSourceReportsNoRevenue", async () => {
  const f = new Fixture();
  const service = new CompanyEnrichmentService({
    account: ACCOUNT,
    profiles: () => Promise.resolve(null),
    profilesEnabled: () => true,
    register: { lookup: () => Promise.resolve(new Map()) },
    registerEnabled: () => false,
    cache: f.memory(),
    budget: f.budget(10),
    clock: f.clock.clock,
    executor: inlineExecutor,
  });
  await service.schedule(COMPANIES);
  assert(service.snapshot().revenue.size === 0);
  assert(service.snapshot().revenueWaiting.size === 0);
});
