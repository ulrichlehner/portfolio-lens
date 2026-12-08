// A stand-in for the profile part of io.portfoliolens.core.CompanyEnrichmentCache (ported in part 4c): it keeps what
// the provider puts and gives it back, in memory, for the account of the test. Tests of the provider's use of the cache
// need nothing more; the cache's own rules (retention, generations, storage) belong to its own tests.
import type { CompanyProfile } from "../../src/core/company_profile.ts";
import type { ProviderAccount } from "../../src/core/composition.ts";
import type { Cached, ProfileCache } from "../../src/core/enrichment_ports.ts";

export class MemoryProfileCache implements ProfileCache {
  readonly #profiles = new Map<string, Cached<CompanyProfile>>();

  profile(account: ProviderAccount, isin: string): Cached<CompanyProfile> | null {
    return this.#profiles.get(`${account.providerId}/${account.accountId}/${isin}`) ?? null;
  }

  generation(): number {
    return 0;
  }

  putProfile(account: ProviderAccount, isin: string, profile: CompanyProfile | null): void {
    this.#profiles.set(`${account.providerId}/${account.accountId}/${isin}`, {
      value: profile,
      retrievedAt: profile?.retrievedAt ?? "2026-01-03T12:00:00Z",
    });
  }
}
