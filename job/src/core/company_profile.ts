// Port of io.portfoliolens.core.CompanyProfile: descriptive fields of a provider's company profile. The country is an ISO
// 3166 alpha-2 code, the currency an ISO 4217 code and the market capitalization in millions of that currency. Only
// these fields are kept; no description, logo or raw payload.
import { isCountryCode } from "./company_attributes.ts";
import type { Dec } from "./decimal.ts";

/** `retrievedAt` is an ISO instant. */
export interface CompanyProfile {
  readonly isin: string;
  readonly country: string | null;
  readonly currency: string | null;
  readonly sector: string | null;
  readonly industry: string | null;
  readonly marketCapMillions: Dec | null;
  readonly retrievedAt: string;
}

/** A profile; a RangeError (IllegalArgumentException) where a field is invalid. */
export function companyProfile(
  isin: string,
  country: string | null,
  currency: string | null,
  sector: string | null,
  industry: string | null,
  marketCapMillions: Dec | null,
  retrievedAt: string,
): CompanyProfile {
  if (
    isin.trim() === "" || (country != null && !isCountryCode(country)) ||
    (currency != null && !/^[A-Z]{3}$/.test(currency)) || (sector != null && sector.trim() === "") ||
    (industry != null && industry.trim() === "") || (marketCapMillions != null && marketCapMillions.lt(0))
  ) {
    throw new RangeError("invalid company profile");
  }
  return { isin, country, currency, sector, industry, marketCapMillions, retrievedAt };
}
