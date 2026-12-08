// Port of io.portfoliolens.core.RegisterRecord: the legal entity register record of an ISIN's issuer: its LEI and the ISO
// 3166 alpha-2 countries of headquarters and legal address. Nothing else of the record is kept.
import { isCountryCode } from "./company_attributes.ts";

/** `retrievedAt` is an ISO instant. */
export interface RegisterRecord {
  readonly isin: string;
  readonly lei: string;
  readonly headquartersCountry: string | null;
  readonly legalCountry: string | null;
  readonly retrievedAt: string;
}

/** A record; a RangeError (IllegalArgumentException) where a field is invalid. */
export function registerRecord(
  isin: string,
  lei: string,
  headquartersCountry: string | null,
  legalCountry: string | null,
  retrievedAt: string,
): RegisterRecord {
  if (
    isin.trim() === "" || !/^[A-Z0-9]{20}$/.test(lei) ||
    (headquartersCountry != null && !isCountryCode(headquartersCountry)) ||
    (legalCountry != null && !isCountryCode(legalCountry))
  ) {
    throw new RangeError("invalid register record");
  }
  return { isin, lei, headquartersCountry, legalCountry, retrievedAt };
}
