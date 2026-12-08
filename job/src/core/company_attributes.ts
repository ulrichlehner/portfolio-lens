// Port of io.portfoliolens.core.CompanyAttributes: descriptive attributes of one company of a look-through result.
// Every attribute carries its source and retrieval date; a missing attribute is unknown and never guessed. Countries are
// ISO 3166 alpha-2 codes. The market capitalization is in millions of the profile currency, as the provider reports it.
import { COUNTRIES as COUNTRY_LIST } from "./countries.ts";
import type { CompanyProfile } from "./company_profile.ts";
import type { Dec } from "./decimal.ts";
import { type Identifier, ISIN } from "./instrument_evidence.ts";
import type { RegisterRecord } from "./register_record.ts";

export type Source =
  /** The public legal entity register (headquarters country). */
  | "REGISTER"
  /** The provider's company profile. */
  | "PROVIDER"
  /** Derived from the country prefix of the ISIN. */
  | "ISIN_PREFIX";

/** `retrievedAt` is an ISO instant. */
export interface Attribute<T> {
  readonly value: T;
  readonly source: Source;
  readonly retrievedAt: string;
}

export interface CompanyAttributes {
  readonly identity: Identifier;
  readonly country: Attribute<string> | null;
  readonly currency: Attribute<string> | null;
  readonly sector: Attribute<string> | null;
  readonly industry: Attribute<string> | null;
  readonly marketCapMillions: Attribute<Dec> | null;
}

const COUNTRIES: ReadonlySet<string> = new Set(COUNTRY_LIST.map(([code]) => code));

/** Java's `\s`: ASCII white space only. */
const SPACES = /[ \t\n\v\f\r]+/g;

function normalize(name: string): string {
  return name.trim().replace(SPACES, " ").toLowerCase();
}

/** Lower case letters and digits only. */
function simplify(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

/** The normalized names and their codes: the JDK English display names, then common names that differ from them. */
function countryNames(): Map<string, string> {
  const names = new Map<string, string>();
  for (const [code, name] of COUNTRY_LIST) {
    if (name.trim() !== "" && name !== code) names.set(normalize(name), code);
  }
  // common names that differ from the JDK display names
  names.set("hong kong", "HK");
  names.set("macau", "MO");
  names.set("macao", "MO");
  names.set("south korea", "KR");
  names.set("korea", "KR");
  names.set("korea, republic of", "KR");
  names.set("taiwan, province of china", "TW");
  names.set("usa", "US");
  names.set("united states of america", "US");
  names.set("uk", "GB");
  names.set("great britain", "GB");
  names.set("russian federation", "RU");
  names.set("czech republic", "CZ");
  names.set("the netherlands", "NL");
  names.set("viet nam", "VN");
  names.set("turkiye", "TR");
  names.set("republic of korea", "KR");
  names.set("mainland china", "CN");
  names.set("people's republic of china", "CN");
  names.set("us", "US");
  names.set("united kingdom of great britain and northern ireland", "GB");
  return names;
}

const COUNTRY_NAMES: ReadonlyMap<string, string> = countryNames();

// parity: Java fills this map while iterating a HashMap, so where two names simplify to the same key the winner there
// depends on the hash order. Here the first name in the insertion order of COUNTRY_NAMES (JDK order, then the extra
// names) wins, which is deterministic. Only "vietnam" and "viet nam" collide, and both map to VN, so the choice changes
// no result.
/** The same names with letters and digits only, so that punctuation does not matter. */
const COUNTRY_NAMES_SIMPLE: ReadonlyMap<string, string> = (() => {
  const names = new Map<string, string>();
  for (const [name, code] of COUNTRY_NAMES) {
    const key = simplify(name);
    if (!names.has(key)) names.set(key, code);
  }
  return names;
})();

/**
 * Maps an English country name, as used by the provider profile, to its ISO 3166 alpha-2 code through the JDK's
 * English display names. Unmapped names are unknown rather than guessed.
 */
export function countryOfName(name: string | null): string | null {
  if (name == null || name.trim() === "") return null;
  const code = COUNTRY_NAMES.get(normalize(name));
  if (code != null) return code;
  const simple = simplify(name);
  return simple === "" ? null : COUNTRY_NAMES_SIMPLE.get(simple) ?? null;
}

/** Whether the value is an assigned ISO 3166 alpha-2 country code. */
export function isCountryCode(code: string | null): boolean {
  return code != null && code.length === 2 && COUNTRIES.has(code);
}

/**
 * The country of an ISIN's prefix. Prefixes that are no country code (for example XS for international securities) give
 * no country.
 */
export function countryOfIsin(isin: string | null): string | null {
  if (isin == null || isin.length < 2) return null;
  const prefix = isin.substring(0, 2);
  return isCountryCode(prefix) ? prefix : null;
}

/**
 * Resolves the attributes of one company. The country comes from the register's headquarters country, otherwise from the
 * provider profile, otherwise from the ISIN prefix. All other attributes come from the profile only. A country derived
 * from the ISIN carries the given resolution instant as its date.
 */
export function resolve(
  identity: Identifier,
  profile: CompanyProfile | null,
  register: RegisterRecord | null,
  derivedAt: string,
): CompanyAttributes {
  const fromProfile = <T>(value: T | null): Attribute<T> | null =>
    profile == null || value == null ? null : { value, source: "PROVIDER", retrievedAt: profile.retrievedAt };
  let country: Attribute<string> | null = register?.headquartersCountry == null
    ? null
    : { value: register.headquartersCountry, source: "REGISTER", retrievedAt: register.retrievedAt };
  country ??= fromProfile(profile?.country ?? null);
  if (country == null && identity.namespace === ISIN) {
    const code = countryOfIsin(identity.value);
    if (code != null) country = { value: code, source: "ISIN_PREFIX", retrievedAt: derivedAt };
  }
  return {
    identity,
    country,
    currency: fromProfile(profile?.currency ?? null),
    sector: fromProfile(profile?.sector ?? null),
    industry: fromProfile(profile?.industry ?? null),
    marketCapMillions: fromProfile(profile?.marketCapMillions ?? null),
  };
}
