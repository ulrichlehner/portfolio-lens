// The small contracts the provider clients need from classes that part 4c ports (CompanyEnrichmentCache,
// CompanyEnrichmentService). Each is the part of the Java type that the providers use; the ported classes implement or
// replace them and these definitions move there.
import { IoError } from "../http/io_error.ts";
import type { CompanyProfile } from "./company_profile.ts";
import type { ProviderAccount } from "./composition.ts";
import type { RegisterRecord } from "./register_record.ts";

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
