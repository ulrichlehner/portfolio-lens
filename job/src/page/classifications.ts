// Port of io.portfoliolens.page.Classifications: classification tables written for Portfolio Lens: seven regions by ISO
// 3166 alpha-2 country code, the names of the larger regions that revenue reports use, and the 11 GICS sectors. Country
// names are the English display names of the JDK (core/countries.ts). These tables are facts, compiled for this
// project; they are not copied from Portfolio Performance.
import { COUNTRIES } from "../core/countries.ts";

export interface Region {
  readonly code: string;
  readonly name: string;
}

export interface Sector {
  readonly code: string;
  readonly name: string;
}

export const AFRICA: Region = { code: "africa", name: "Africa" };
export const ASIA: Region = { code: "asia", name: "Asia" };
export const EUROPE: Region = { code: "europe", name: "Europe" };
export const LATIN_AMERICA: Region = { code: "latin-america", name: "Latin America and Caribbean" };
export const MIDDLE_EAST: Region = { code: "middle-east", name: "Middle East" };
export const NORTH_AMERICA: Region = { code: "north-america", name: "North America" };
export const OCEANIA: Region = { code: "oceania", name: "Oceania" };

const REGIONS = new Map<string, Region>();

function add(region: Region, codes: string): void {
  for (const code of codes.trim().split(/\s+/)) {
    if (REGIONS.has(code)) throw new Error("country listed twice: " + code);
    REGIONS.set(code, region);
  }
}

add(
  AFRICA,
  "DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU YT MA MZ NA NE NG RE RW SH ST SN SC SL SO ZA SS SD TZ TG TN UG EH ZM ZW",
);
add(ASIA, "AF BD BT BN KH CN HK IN ID JP KZ KG LA MO MY MV MN MM NP KP PK PH SG KR LK TW TJ TH TL TM UZ VN");
add(
  EUROPE,
  "AX AL AD AM AT AZ BY BE BA BG HR CY CZ DK EE FO FI FR GE DE GI GR GG HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH TR UA GB VA",
);
add(MIDDLE_EAST, "AE BH IL IQ IR JO KW LB OM PS QA SA SY YE");
add(NORTH_AMERICA, "US CA BM GL PM");
add(
  LATIN_AMERICA,
  "AI AG AR AW BS BB BZ BO BQ BR VG KY CL CO CR CU CW DM DO EC SV FK GF GD GP GT GY HT HN JM MQ MX MS NI PA PY PE PR BL KN LC MF VC SX SR TT TC UY VE VI",
);
add(OCEANIA, "AS AU CK FJ PF GU KI MH FM NR NC NZ NU NF MP PW PG PN WS SB TK TO TV UM VU WF");

/** Names of the region codes that revenue reports map to (see `RevenueSplit`); the codes are opaque keys of the calculation. */
const REVENUE_REGIONS: ReadonlyMap<string, string> = new Map([
  ["R10", "Europe"],
  ["R20", "Americas"],
  ["R2010", "North America"],
  ["R2040", "South America"],
  ["R30", "Asia"],
  ["R40", "Africa"],
  ["R50", "Oceania"],
]);

/** The 11 GICS sectors, by code. */
export const SECTORS: readonly Sector[] = [
  { code: "10", name: "Energy" },
  { code: "15", name: "Materials" },
  { code: "20", name: "Industrials" },
  { code: "25", name: "Consumer Discretionary" },
  { code: "30", name: "Consumer Staples" },
  { code: "35", name: "Health Care" },
  { code: "40", name: "Financials" },
  { code: "45", name: "Information Technology" },
  { code: "50", name: "Communication Services" },
  { code: "55", name: "Utilities" },
  { code: "60", name: "Real Estate" },
];

/** The region of a country, or null when the code is not in the table. */
export function region(countryCode: string): Region | null {
  return REGIONS.get(countryCode.toUpperCase()) ?? null;
}

const ISO_COUNTRIES = new Map(COUNTRIES);

/** The English name of a country, or the code when it is not an ISO 3166 country the JDK names. */
export function countryName(countryCode: string): string {
  const code = countryCode.toUpperCase();
  const name = code === "XK" ? "Kosovo" : ISO_COUNTRIES.get(code);
  return name == null || name.trim() === "" || name.toUpperCase() === code ? countryCode : name;
}

/** The name of a revenue region code, if known. */
export const revenueRegionName = (code: string): string | null => REVENUE_REGIONS.get(code) ?? null;

/** Sectors by lower-case English name. */
export function sectorsByName(): Map<string, Sector> {
  return new Map(SECTORS.map((sector) => [sector.name.toLowerCase(), sector]));
}
