// The small contracts the provider clients need from classes that later parts port (4b: CompositionRequestBudget,
// CompositionRefreshCoordinator; 4c: CompanyEnrichmentCache, CompanyEnrichmentService). Each is the part of the Java
// type that the providers use; the ported classes implement or replace them and these definitions move there.
import { IoError } from "../http/io_error.ts";
import type { CompanyProfile } from "./company_profile.ts";
import type { CompositionResult, ProviderAccount } from "./composition.ts";
import type { RegisterRecord } from "./register_record.ts";

/** CompositionRefreshCoordinator.EnrichmentFailure: an optional sanitized failure signal from an enrichment transport. */
export class EnrichmentFailure extends IoError {
  constructor(readonly result: CompositionResult) {
    super("enrichment failure");
    this.name = "EnrichmentFailure";
    if (result.status === "RECEIVED") throw new RangeError("a failure is no received result");
  }
}

/** CompositionRequestBudget: the request allowance of a provider account. */
export interface RequestBudget {
  /** Admits the units, or refuses them. */
  acquirePermit(account: ProviderAccount, units: number): boolean;
  /** Notes the outcome of a request: a status the budget counts, and when to retry. */
  record(account: ProviderAccount, result: CompositionResult): void;
}

/** CompanyEnrichmentCache.Cached: a cached answer; a null value is a stored "not found". */
export interface Cached<T> {
  readonly value: T | null;
  readonly retrievedAt: string;
}

/** CompanyEnrichmentCache: the profile part that classification shares with enrichment. */
export interface ProfileCache {
  profile(account: ProviderAccount, isin: string): Cached<CompanyProfile> | null;
  /** Generation of the account's configuration; capture it before a profile request. */
  generation(account: ProviderAccount): number;
  putProfile(account: ProviderAccount, isin: string, profile: CompanyProfile | null, generation: number): void;
}

/** CompanyEnrichmentService.REGISTER_BATCH: the most ISINs of one register request. */
export const REGISTER_BATCH = 200;

/** CompanyEnrichmentService.Register: the legal entity register that enrichment asks. */
export interface Register {
  lookup(isins: readonly string[]): Promise<Map<string, RegisterRecord | null>>;
}

/** CompanyEnrichmentService.RegisterRateLimited: the register asked to pause requests; `retryAt` is an ISO instant. */
export class RegisterRateLimited extends IoError {
  constructor(readonly retryAt: string | null) {
    super("register rate limited");
    this.name = "RegisterRateLimited";
  }
}
