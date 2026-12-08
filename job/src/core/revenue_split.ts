// Port of io.portfoliolens.core.RevenueSplit: the latest reported revenue of a company by geography, normalized to
// countries, known regions and an "other or unspecified" remainder. Only percentages are kept. The shares add up to
// exactly 100; when the reported entries did not, they were scaled and the reported sum is kept.
import { countryOfName, isCountryCode } from "./company_attributes.ts";
import { Dec } from "./decimal.ts";

/** What a revenue share belongs to. */
export type Kind = "COUNTRY" | "REGION" | "OTHER";

const KINDS: readonly Kind[] = ["COUNTRY", "REGION", "OTHER"];

/** A country (ISO code), a region (key of PP's region template, or one of EMEA, APAC, LATAM) or the remainder. */
export interface Member {
  readonly kind: Kind;
  readonly code: string;
}

/** A member; a RangeError (IllegalArgumentException) where the code is blank or longer than 64. */
export function member(kind: Kind, code: string): Member {
  if (code.trim() === "" || code.length > 64) throw new RangeError("invalid member code");
  return { kind, code };
}

export const OTHER: Member = member("OTHER", "other");

/** Stable text form, for example `country:US`. */
export const memberKey = (m: Member) => m.kind.toLowerCase() + ":" + m.code;

export function parseMember(key: string | null): Member | null {
  if (key == null) return null;
  const index = key.indexOf(":");
  if (index <= 0) return null;
  const kind = key.substring(0, index).toUpperCase() as Kind;
  const code = key.substring(index + 1);
  if (!KINDS.includes(kind) || code.trim() === "" || code.length > 64) return null;
  return { kind, code };
}

const HUNDRED = new Dec(100);

/** One member with its percentage of the revenue (0 to 100). */
export interface Share {
  readonly member: Member;
  readonly percent: Dec;
}

/** A share; a RangeError (IllegalArgumentException) where the percentage is not in (0, 100]. */
export function share(m: Member, percent: Dec): Share {
  if (percent.lte(0) || percent.gt(HUNDRED)) throw new RangeError("invalid percentage");
  return { member: m, percent };
}

/** One reported entry as delivered: label and member as text, percentage as reported. */
export interface Entry {
  readonly label: string | null;
  readonly member: string | null;
  readonly percentage: Dec | null;
}

export const EMEA = "EMEA";
export const APAC = "APAC";
export const LATAM = "LATAM";
/**
 * China including Hong Kong and Taiwan as reported by some filers. It is no country and cannot be split over the three,
 * so it is a region of its own.
 */
export const GREATER_CHINA = "GREATER_CHINA";

/** `period` is an ISO date, `retrievedAt` an ISO instant. */
export interface RevenueSplit {
  readonly isin: string;
  readonly period: string;
  readonly shares: readonly Share[];
  readonly reportedSum: Dec;
  readonly retrievedAt: string;
}

const SCALE = 8;
/** Reported sums within this distance of 100 count as complete. */
const TOLERANCE = new Dec(1);
const COUNTRY_PREFIX = "country_";

const sum = (values: Iterable<Dec>) => {
  let total = new Dec(0);
  for (const value of values) total = total.plus(value);
  return total;
};

/** A split; a RangeError (IllegalArgumentException) where it is not valid. */
export function revenueSplit(
  isin: string,
  period: string,
  shares: readonly Share[],
  reportedSum: Dec,
  retrievedAt: string,
): RevenueSplit {
  if (
    isin.trim() === "" || shares.length === 0 || reportedSum.lte(0) || !sum(shares.map((s) => s.percent)).eq(HUNDRED) ||
    new Set(shares.map((s) => memberKey(s.member))).size !== shares.length
  ) {
    throw new RangeError("invalid revenue split");
  }
  return { isin, period, shares: [...shares], reportedSum, retrievedAt };
}

/** Normalized label or member (lower case, letters and digits only) to a region key. */
const REGIONS: ReadonlyMap<string, string> = new Map([
  ["europe", "R10"],
  ["europeanunion", "R10"],
  ["restofeurope", "R10"],
  ["americas", "R20"],
  ["america", "R20"],
  ["northamerica", "R2010"],
  ["southamerica", "R2040"],
  ["latinamerica", LATAM],
  ["asia", "R30"],
  ["restofasia", "R30"],
  ["africa", "R40"],
  ["oceania", "R50"],
  ["emea", EMEA],
  ["europemiddleeastandafrica", EMEA],
  ["europemiddleeastafrica", EMEA],
  ["asiapacific", APAC],
  ["apac", APAC],
  ["asiapacificregion", APAC],
  ["europeanmiddleeastandafrica", EMEA],
  ["europemiddleeastindiaandafrica", EMEA],
  ["emeia", EMEA],
  ["emearegion", EMEA],
  ["apacregion", APAC],
  ["asiapac", APAC],
  ["asiapacificandjapan", APAC],
  ["asiapacificincludingjapan", APAC],
  ["asiapacificexcludingjapan", APAC],
  ["asiapacificexjapan", APAC],
  ["otheramericas", "R20"],
  ["restofamericas", "R20"],
  ["americasexcludingus", "R20"],
  ["americasexcludingunitedstates", "R20"],
  ["americasexus", "R20"],
  ["americasexcludingtheus", "R20"],
  ["americasexcludingtheunitedstates", "R20"],
  ["greaterchina", GREATER_CHINA],
  ["greaterchinaregion", GREATER_CHINA],
  ["chinaincludinghongkongandtaiwan", GREATER_CHINA],
  ["chinahongkongandtaiwan", GREATER_CHINA],
  ["chinaincludinghongkong", GREATER_CHINA],
  ["chinaincludinghongkongtaiwan", GREATER_CHINA],
]);

/**
 * Labels that name the remainder explicitly. They stay in "other or unspecified"; the set exists so that none of them is
 * mistaken for a country or region.
 */
const REMAINDER: ReadonlySet<string> = new Set([
  "international",
  "foreign",
  "nonus",
  "outsideus",
  "outsideunitedstates",
  "outsidetheus",
  "outsidetheunitedstates",
  "restofworld",
  "restoftheworld",
  "allothercountries",
  "othercountries",
  "allother",
  "other",
  "others",
  "nonusa",
  "nonunitedstates",
  "foreigncountries",
  "internationalmarkets",
]);

/** Whether the reported entries did not add up to 100 percent. */
export const incomplete = (split: RevenueSplit) => split.reportedSum.minus(HUNDRED).abs().gt(TOLERANCE);

/** The share of a member in percent, zero when it is not part of the split. */
export function percentOf(split: RevenueSplit, m: Member): Dec {
  const key = memberKey(m);
  return split.shares.find((s) => memberKey(s.member) === key)?.percent ?? new Dec(0);
}

/** String.compareTo: by UTF-16 code unit. */
const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Normalizes the entries of one period and axis. Entries without a positive percentage are ignored. Returns null when
 * nothing remains.
 */
export function revenueSplitOf(
  isin: string,
  period: string,
  entries: readonly Entry[],
  retrievedAt: string,
): RevenueSplit | null {
  // insertion order of the first entry of each member, like the Java LinkedHashMap
  const merged = new Map<string, { member: Member; value: Dec }>();
  for (const entry of entries) {
    if (entry.percentage == null || entry.percentage.lte(0)) continue;
    const m = memberOf(entry.member, entry.label);
    const key = memberKey(m);
    const known = merged.get(key);
    if (known == null) merged.set(key, { member: m, value: entry.percentage });
    else known.value = known.value.plus(entry.percentage);
  }
  let total = sum([...merged.values()].map((e) => e.value));
  if (total.lte(0)) return null;

  // A split delivered as fractions (adding up to about 1) is scaled to percent.
  if (total.lte("1.5") && [...merged.values()].every((e) => e.value.lte(1))) {
    for (const e of merged.values()) e.value = e.value.mul(HUNDRED);
    total = total.mul(HUNDRED);
  }

  const scaled = new Map<string, { member: Member; value: Dec }>();
  for (const [key, e] of merged) {
    scaled.set(key, {
      member: e.member,
      value: e.value.mul(HUNDRED).div(total).toDecimalPlaces(SCALE, Dec.ROUND_HALF_EVEN),
    });
  }
  // The rounding remainder goes to the largest share (the first of equals), so the shares add up to exactly 100.
  const remainder = HUNDRED.minus(sum([...scaled.values()].map((e) => e.value)));
  let largest: { member: Member; value: Dec } | null = null;
  for (const e of scaled.values()) if (largest == null || e.value.gt(largest.value)) largest = e;
  largest!.value = largest!.value.plus(remainder);

  const shares = [...scaled.values()].map((e) => share(e.member, e.value));
  shares.sort((a, b) => b.percent.cmp(a.percent) || compareText(memberKey(a.member), memberKey(b.member)));
  return revenueSplit(isin, period, shares, total, retrievedAt);
}

/**
 * Country members map to their ISO code, known region members and labels to a region key, country names to their code
 * (case, spacing and punctuation do not matter); everything else, including the explicit rest of the world, is the
 * remainder.
 */
export function memberOf(memberText: string | null, label: string | null): Member {
  if (memberText != null && memberText.startsWith(COUNTRY_PREFIX)) {
    const code = memberText.substring(COUNTRY_PREFIX.length).toUpperCase();
    if (isCountryCode(code)) return member("COUNTRY", code);
  }
  for (const text of [memberText, label]) {
    const key = simplify(text);
    if (key === "") continue;
    if (REMAINDER.has(key)) return OTHER;
    const region = REGIONS.get(key);
    if (region != null) return member("REGION", region);
  }
  if (label != null) {
    const country = countryOfName(label);
    if (country != null) return member("COUNTRY", country);
  }
  return OTHER;
}

/** Lower case letters and digits of a label or member name, without a taxonomy prefix and the suffix "member". */
function simplify(text: string | null): string {
  if (text == null) return "";
  let value = text.normalize("NFKD").toLowerCase();
  const colon = value.indexOf("_");
  if (colon > 0 && value.indexOf(" ") < 0) value = value.substring(colon + 1);
  value = value.replace(/[^a-z0-9]/g, "");
  if (value.endsWith("member") && value.length > "member".length) {
    value = value.substring(0, value.length - "member".length);
  }
  return value;
}
