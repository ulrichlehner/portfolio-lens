// Port of CompanyEnrichmentServiceTest: the order, the budget, the cache, the register and the failures of the enrichment
// service, on invented ISINs. The Java tests run the lanes on the calling thread (`Runnable::run`); here `inlineExecutor`
// runs a lane on the spot and `schedule` ends when the lanes have.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { CompanyEnrichmentService, type Register, type State } from "../../src/core/company_enrichment_service.ts";
import { companyProfile } from "../../src/core/company_profile.ts";
import { compositionResult, providerAccount } from "../../src/core/composition.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import { EnrichmentFailure, inlineExecutor } from "../../src/core/composition_refresh_coordinator.ts";
import { Dec } from "../../src/core/decimal.ts";
import { identifier } from "../../src/core/instrument_evidence.ts";
import { company } from "../../src/core/look_through_result.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import { IoError } from "../../src/http/io_error.ts";
import { budgetOf, companyOf, isinKey, memoryCache } from "../support/enrichment_fixture.ts";
import { DAY, HOUR, MutableClock } from "../support/mutable_clock.ts";
import { TempFolder } from "../support/temp_folder.ts";

const ACCOUNT = providerAccount("synthetic", "local");
const SMALL = "US0000000001";
const LARGE = "KY0000000002";
const MEDIUM = "XX0000000003";

const COMPANIES = [
  companyOf(SMALL, "10"),
  companyOf(LARGE, "30"),
  companyOf(MEDIUM, "20"),
  company(identifier("synthetic:id", "no-isin"), new Dec(1), new Dec(0), []),
];

/** The state of one test: the fake sources, the calls they got and the switches. */
class Fixture {
  readonly clock = new MutableClock();
  readonly profileCalls: string[] = [];
  readonly registerCalls: string[][] = [];
  readonly profileFailures = new Map<string, Error>();
  registerEnabled = false;
  profilesEnabled = true;

  budget(capacity: number): CompositionRequestBudget {
    return budgetOf(ACCOUNT, this.clock.clock, capacity);
  }

  service(cache: CompanyEnrichmentCache, budget: CompositionRequestBudget): CompanyEnrichmentService {
    const register: Register = {
      lookup: (isins) => {
        this.registerCalls.push([...isins]);
        const result = new Map<string, ReturnType<typeof registerRecord> | null>();
        for (const isin of isins) {
          result.set(
            isin,
            isin === LARGE ? registerRecord(isin, "SYNTHETICLEI00000001", "HK", "KY", this.clock.instant()) : null,
          );
        }
        return Promise.resolve(result);
      },
    };
    return new CompanyEnrichmentService({
      account: ACCOUNT,
      profiles: (_account, isin) => {
        this.profileCalls.push(isin);
        const failure = this.profileFailures.get(isin);
        if (failure != null) return Promise.reject(failure);
        if (isin === MEDIUM) return Promise.resolve(null);
        return Promise.resolve(
          companyProfile(isin, "US", "USD", "Invented sector", null, null, this.clock.instant()),
        );
      },
      profilesEnabled: () => this.profilesEnabled,
      register,
      registerEnabled: () => this.registerEnabled,
      cache,
      budget,
      clock: this.clock.clock,
      executor: inlineExecutor,
    });
  }

  memory(): CompanyEnrichmentCache {
    return memoryCache(ACCOUNT, this.clock.clock);
  }
}

Deno.test("CompanyEnrichmentServiceTest.testLargestCompaniesFirstWithinBudgetAndRestIsUnknownUntilTheBudgetIsBack", async () => {
  const f = new Fixture();
  const service = f.service(f.memory(), f.budget(2));
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls, [LARGE, MEDIUM]);
  const snapshot = service.snapshot();
  // No pass runs or retries soon, so the rest is unknown rather than pending.
  assertEquals(snapshot.pending, 0);
  assertEquals(snapshot.waiting.size, 0);
  assertEquals(snapshot.progress, { loaded: 2, total: 3, state: "PAUSED", retryAt: f.clock.plusSeconds(DAY) });
  const small = snapshot.attributes.get(isinKey(SMALL))!;
  assertEquals(small.sector, null);
  assertEquals(small.country!.source, "ISIN_PREFIX");
  const large = snapshot.attributes.get(isinKey(LARGE))!;
  assertEquals(large.sector!.value, "Invented sector");
  assertEquals(large.country!.source, "PROVIDER");
  // A company without ISIN is reported, but never requested or pending.
  assertEquals(snapshot.attributes.get(JSON.stringify(["synthetic:id", "no-isin"]))!.country, null);

  // Enrichment continues when budget is available again.
  f.clock.advanceSeconds(25 * HOUR);
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls, [LARGE, MEDIUM, SMALL]);
  assertEquals(service.snapshot().pending, 0);
});

Deno.test("CompanyEnrichmentServiceTest.testCachedAnswersAreNotRequestedAgainUntilThirtyDays", async () => {
  const f = new Fixture();
  const service = f.service(f.memory(), f.budget(100));
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls.length, 3);
  // A "no profile" answer is cached as well.
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls.length, 3);

  f.clock.advanceSeconds(29 * DAY);
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls.length, 3);
  f.clock.advanceSeconds(DAY);
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls.length, 6);
});

Deno.test("CompanyEnrichmentServiceTest.testRegisterIsScopedWinsCountryAndCanBeSwitchedOff", async () => {
  const f = new Fixture();
  f.registerEnabled = true;
  const service = f.service(f.memory(), f.budget(100));
  await service.schedule(COMPANIES);
  // Every one of the largest companies is looked up, also with a profile country equal to the ISIN prefix (change
  // merge-share-classes, D2).
  assertEquals(f.registerCalls, [[LARGE], [MEDIUM], [SMALL]]);
  let large = service.snapshot().attributes.get(isinKey(LARGE))!;
  assertEquals(large.country!.value, "HK");
  assertEquals(large.country!.source, "REGISTER");

  await service.schedule(COMPANIES);
  assertEquals(f.registerCalls.length, 3);

  f.registerEnabled = false;
  f.clock.advanceSeconds(31 * DAY);
  await service.schedule(COMPANIES);
  assertEquals(f.registerCalls.length, 3);
  large = service.snapshot().attributes.get(isinKey(LARGE))!;
  assertEquals(large.country!.source, "PROVIDER");
});

Deno.test("CompanyEnrichmentServiceTest.testCompaniesAreNotPendingWithoutProfileAccess", async () => {
  const f = new Fixture();
  f.profilesEnabled = false;
  const service = f.service(f.memory(), f.budget(100));
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls, []);
  assertEquals(service.snapshot().pending, 0);
  assertEquals(service.snapshot().waiting.size, 0);
  assertEquals(service.snapshot().progress.state, "NO_KEY" satisfies State);
});

Deno.test("CompanyEnrichmentServiceTest.testProviderFailureIsRecordedInTheSharedBudgetAndStopsThePass", async () => {
  const f = new Fixture();
  const budget = f.budget(100);
  f.profileFailures.set(
    LARGE,
    new EnrichmentFailure(compositionResult("ENTITLEMENT_FAILED", null)),
  );
  const service = f.service(f.memory(), budget);
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls, [LARGE]);
  assert(budget.isSuspended(ACCOUNT));
  // Denied access is no reason to wait: the companies are unknown.
  assertEquals(service.snapshot().pending, 0);
  assertEquals(service.snapshot().progress.state, "NO_ACCESS");
  assertEquals(service.snapshot().progress.retryAt, null);

  // A single failing company is skipped and not asked again within the hour.
  const otherBudget = f.budget(100);
  const other = f.service(f.memory(), otherBudget);
  f.profileFailures.set(LARGE, new IoError("failed"));
  f.profileCalls.length = 0;
  await other.schedule(COMPANIES);
  await other.schedule(COMPANIES);
  assertEquals(f.profileCalls, [LARGE, MEDIUM, SMALL]);
  assertFalse(otherBudget.isSuspended(ACCOUNT));
  assertEquals(other.snapshot().progress.state, "COMPLETE");

  f.clock.advanceSeconds(HOUR);
  await other.schedule(COMPANIES);
  assertEquals(f.profileCalls, [LARGE, MEDIUM, SMALL, LARGE]);
});

Deno.test("CompanyEnrichmentServiceTest.testRestartWithStoredDataNeedsNoRequests", async () => {
  using temporary = new TempFolder();
  const f = new Fixture();
  f.registerEnabled = true;
  const path = temporary.newFolder();
  const policy = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);
  const cache = new CompanyEnrichmentCache(path, f.clock.clock);
  cache.configure(policy, null);
  await f.service(cache, f.budget(100)).schedule(COMPANIES);
  assertEquals(f.profileCalls.length, 3);
  assertEquals(f.registerCalls.length, 3);

  f.clock.advanceSeconds(DAY);
  const restarted = new CompanyEnrichmentCache(path, f.clock.clock);
  restarted.configure(policy, null);
  const service = f.service(restarted, f.budget(100));
  await service.schedule(COMPANIES);
  assertEquals(f.profileCalls.length, 3);
  assertEquals(f.registerCalls.length, 3);
  assertEquals(service.snapshot().pending, 0);
  assertEquals(service.snapshot().attributes.get(isinKey(LARGE))!.country!.value, "HK");
});
