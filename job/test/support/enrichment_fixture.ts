// What the tests of the company enrichment service share: companies of invented ISINs, a budget and an in-memory cache.
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { type ProviderAccount } from "../../src/core/composition.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import { CompositionRequestBudget } from "../../src/core/composition_request_budget.ts";
import { type Clock } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { identifier, ISIN } from "../../src/core/instrument_evidence.ts";
import { type Company, company, identifierKey } from "../../src/core/look_through_result.ts";
import { type Scheduler } from "../../src/core/company_enrichment_service.ts";
import { DAY } from "./mutable_clock.ts";

/** A company of an ISIN with the given total value. */
export const companyOf = (isin: string, value: string | number): Company =>
  company(identifier(ISIN, isin), new Dec(value), new Dec(0), []);

/** The key of the ISIN's identity in the maps of a snapshot. */
export const isinKey = (isin: string) => identifierKey(identifier(ISIN, isin));

export const budgetOf = (account: ProviderAccount, clock: Clock, capacity: number) =>
  new CompositionRequestBudget(account.providerId, clock, capacity, DAY, 15 * 60);

/** A cache without directory whose profiles stay in the session, as the Java tests configure it. */
export function memoryCache(account: ProviderAccount, clock: Clock): CompanyEnrichmentCache {
  const cache = new CompanyEnrichmentCache(null, clock);
  cache.configure(compositionPersistencePolicy(account, "UNVERIFIED", null), null);
  return cache;
}

/** Collects retries instead of running them (the FakeScheduler of the Java tests); delays are seconds. */
export class FakeScheduler {
  readonly tasks: (() => Promise<void>)[] = [];
  readonly delays: number[] = [];

  readonly schedule: Scheduler = (task, delay) => {
    this.tasks.push(task);
    this.delays.push(delay);
  };

  async runLast(): Promise<void> {
    await this.tasks.pop()!();
  }
}
