// Port of CompanyAttributesTest. Identifiers and values are invented.
import { assert, assertEquals, assertThrows } from "@std/assert";
import { countryOfIsin, countryOfName, isCountryCode, resolve } from "../../src/core/company_attributes.ts";
import { type CompanyProfile, companyProfile } from "../../src/core/company_profile.ts";
import { COUNTRIES } from "../../src/core/countries.ts";
import { Dec } from "../../src/core/decimal.ts";
import { identifier, ISIN } from "../../src/core/instrument_evidence.ts";
import { type RegisterRecord, registerRecord } from "../../src/core/register_record.ts";
import { assertDec } from "../support/decimal.ts";

const PROFILE_DATE = "2026-01-01T00:00:00Z";
const REGISTER_DATE = "2026-01-02T00:00:00Z";
const NOW = "2026-01-03T00:00:00Z";
const COMPANY = identifier(ISIN, "KY0000000001");

function profile(country: string | null): CompanyProfile {
  return companyProfile(
    COMPANY.value,
    country,
    "HKD",
    "Invented sector",
    "Invented industry",
    new Dec("250.5"),
    PROFILE_DATE,
  );
}

function register(headquarters: string | null): RegisterRecord {
  return registerRecord(COMPANY.value, "SYNTHETICLEI00000001", headquarters, "KY", REGISTER_DATE);
}

Deno.test("CompanyAttributesTest.testCountryNamesMapToIsoCodesAndUnmappedNamesAreUnknown", () => {
  assertEquals(countryOfName("United States"), "US");
  assertEquals(countryOfName(" germany "), "DE");
  assertEquals(countryOfName("Switzerland"), "CH");
  assertEquals(countryOfName("Hong Kong"), "HK");
  assertEquals(countryOfName("South Korea"), "KR");
  assertEquals(countryOfName("Invented Land"), null);
  assertEquals(countryOfName(""), null);
  assertEquals(countryOfName(null), null);
});

Deno.test("CompanyAttributesTest.testIsinPrefixGivesCountryOnlyForAssignedCodes", () => {
  assertEquals(countryOfIsin("KY0000000001"), "KY");
  assertEquals(countryOfIsin("XS0000000001"), null);
  assertEquals(countryOfIsin("X"), null);
});

Deno.test("CompanyAttributesTest.testRegisterCountryWinsOverProfileAndIsin", () => {
  const attributes = resolve(COMPANY, profile("US"), register("HK"), NOW);
  const country = attributes.country!;
  assertEquals(country.value, "HK");
  assertEquals(country.source, "REGISTER");
  assertEquals(country.retrievedAt, REGISTER_DATE);
  // All other attributes come from the profile with its date.
  assertEquals(attributes.sector, { value: "Invented sector", source: "PROVIDER", retrievedAt: PROFILE_DATE });
  assertEquals(attributes.industry!.value, "Invented industry");
  assertEquals(attributes.currency!.value, "HKD");
  assertDec(attributes.marketCapMillions!.value, "250.5");
});

Deno.test("CompanyAttributesTest.testProfileCountryIsUsedWithoutRegisterHeadquarters", () => {
  const attributes = resolve(COMPANY, profile("US"), register(null), NOW);
  assertEquals(attributes.country, { value: "US", source: "PROVIDER", retrievedAt: PROFILE_DATE });
});

Deno.test("CompanyAttributesTest.testIsinPrefixIsTheLastResortAndOtherAttributesStayUnknown", () => {
  const attributes = resolve(COMPANY, profile(null), null, NOW);
  assertEquals(attributes.country, { value: "KY", source: "ISIN_PREFIX", retrievedAt: NOW });

  const unknown = resolve(COMPANY, null, null, NOW);
  assertEquals(unknown.country!.source, "ISIN_PREFIX");
  assertEquals(unknown.currency, null);
  assertEquals(unknown.sector, null);
  assertEquals(unknown.industry, null);
  assertEquals(unknown.marketCapMillions, null);

  const other = resolve(identifier("synthetic:id", "KY-like"), null, null, NOW);
  assertEquals(other.country, null);
});

Deno.test("CompanyAttributesTest.testInvalidCodesAreRejected", () => {
  assertThrows(() => companyProfile("KY0000000001", "XX", null, null, null, null, NOW), RangeError);
  assertThrows(() => companyProfile("KY0000000001", null, "usd", null, null, null, NOW), RangeError);
  assertThrows(() => registerRecord("KY0000000001", "short", null, null, NOW), RangeError);
});

Deno.test("every country name maps back to its code and punctuation does not matter", () => {
  for (const [code, name] of COUNTRIES) {
    assert(isCountryCode(code));
    if (name.trim() === "" || name === code) continue;
    assertEquals(countryOfName(name), code, name);
    assertEquals(countryOfName(name.toUpperCase().replaceAll(/[^\p{L}\p{N}]/gu, " - ")), code, name);
  }
  assert(!isCountryCode("XX"));
  assert(!isCountryCode("USA"));
  assert(!isCountryCode(null));
  assertEquals(countryOfName("!!!"), null);
  assertEquals(countryOfIsin(null), null);
});

Deno.test("the profile and the register record reject blank and out-of-range values", () => {
  assertThrows(() => companyProfile(" ", null, null, null, null, null, NOW), RangeError);
  assertThrows(() => companyProfile("KY0000000001", null, null, " ", null, null, NOW), RangeError);
  assertThrows(() => companyProfile("KY0000000001", null, null, null, " ", null, NOW), RangeError);
  assertThrows(() => companyProfile("KY0000000001", null, null, null, null, new Dec("-1"), NOW), RangeError);
  assertThrows(() => registerRecord(" ", "SYNTHETICLEI00000001", null, null, NOW), RangeError);
  assertThrows(() => registerRecord("KY0000000001", "SYNTHETICLEI00000001", "XX", null, NOW), RangeError);
  assertThrows(() => registerRecord("KY0000000001", "SYNTHETICLEI00000001", null, "XX", NOW), RangeError);
  assertDec(companyProfile("KY0000000001", null, null, null, null, new Dec(0), NOW).marketCapMillions, 0);
});
