// Port of RevenueSplitTest. Identifiers and values are invented.
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import {
  APAC,
  EMEA,
  type Entry,
  GREATER_CHINA,
  incomplete,
  type Member,
  member,
  memberKey,
  memberOf,
  OTHER,
  parseMember,
  percentOf,
  revenueSplit,
  revenueSplitOf,
  share,
} from "../../src/core/revenue_split.ts";
import { assertDec } from "../support/decimal.ts";

const PERIOD = "2025-06-30";
const NOW = "2026-01-01T12:00:00Z";

const entry = (label: string, member: string, percentage: string | null): Entry => ({
  label,
  member,
  percentage: percentage == null ? null : new Dec(percentage),
});

function split(...entries: Entry[]) {
  return revenueSplitOf("XX0000000017", PERIOD, entries, NOW)!;
}

const US = member("COUNTRY", "US");
const EUROPE = member("REGION", "R10");

Deno.test("RevenueSplitTest.testCountryRegionAndRestOfWorldMembers", () => {
  const s = split(
    entry("United States", "country_US", "60"),
    entry("Europe", "srt_EuropeMember", "25"),
    entry("Rest of World", "", "15"),
  );
  assertEquals(s.shares.length, 3);
  assertDec(percentOf(s, US), "60");
  assertDec(percentOf(s, EUROPE), "25");
  assertDec(percentOf(s, OTHER), "15");
  assertFalse(incomplete(s));
  assertEquals(s.period, PERIOD);
  assertDec(s.reportedSum, "100");
});

Deno.test("RevenueSplitTest.testRegionTableAndCountryNamesWithoutMember", () => {
  const s = split(
    entry("Americas", "srt_AmericasMember", "20"),
    entry("Asia Pacific", "", "20"),
    entry("EMEA", "", "20"),
    entry("Germany", "", "20"),
    entry("Invented Land", "x_Foo", "20"),
  );
  assertDec(percentOf(s, member("REGION", "R20")), "20");
  assertDec(percentOf(s, member("REGION", APAC)), "20");
  assertDec(percentOf(s, member("REGION", EMEA)), "20");
  assertDec(percentOf(s, member("COUNTRY", "DE")), "20");
  assertDec(percentOf(s, OTHER), "20");
});

const memberOfLabel = (label: string) => memberOf("", label);

Deno.test("RevenueSplitTest.testGreaterChinaVariantsFormARegionOfTheirOwn", () => {
  const greaterChina = member("REGION", GREATER_CHINA);
  for (
    const label of [
      "Greater China",
      "GREATER CHINA",
      "  greater china ",
      "Greater China Region",
      "China including Hong Kong and Taiwan",
      "China, Hong Kong and Taiwan",
      "China (including Hong Kong)",
    ]
  ) assertEquals(memberOfLabel(label), greaterChina, label);
  // the plain country stays a country
  assertEquals(memberOfLabel("China"), member("COUNTRY", "CN"));
  assertEquals(memberOfLabel("Mainland China"), member("COUNTRY", "CN"));
});

Deno.test("RevenueSplitTest.testRemainderLabelsStayOtherOrUnspecified", () => {
  for (
    const label of [
      "International",
      "Foreign",
      "Non-US",
      "Non-U.S.",
      "Outside United States",
      "Outside the U.S.",
      "Rest of World",
      "Rest-of-the-World",
      "All other countries",
      "Other countries",
      "Other",
    ]
  ) assertEquals(memberOfLabel(label), OTHER, label);
});

Deno.test("RevenueSplitTest.testAmericasVariants", () => {
  const americas = member("REGION", "R20");
  for (
    const label of [
      "Americas",
      "Other Americas",
      "Americas excluding US",
      "Americas, excluding United States",
      "Americas ex-US",
      "Rest of Americas",
    ]
  ) assertEquals(memberOfLabel(label), americas, label);
});

Deno.test("RevenueSplitTest.testEmeaVariants", () => {
  const emea = member("REGION", EMEA);
  for (
    const label of [
      "EMEA",
      "Europe, Middle East and Africa",
      "Europe, Middle East, and Africa",
      "Europe Middle East Africa",
      "European, Middle East and Africa",
      "EMEIA",
      "EMEA Region",
    ]
  ) assertEquals(memberOfLabel(label), emea, label);
});

Deno.test("RevenueSplitTest.testAsiaPacificVariants", () => {
  const apac = member("REGION", APAC);
  for (
    const label of [
      "APAC",
      "Asia-Pacific",
      "Asia Pacific",
      "Asia Pacific and Japan",
      "Asia Pacific excluding Japan",
      "Asia/Pacific",
      "APAC Region",
      "AsiaPac",
    ]
  ) assertEquals(memberOfLabel(label), apac, label);
});

Deno.test("RevenueSplitTest.testCountryNamesAreMatchedTolerantly", () => {
  assertEquals(memberOfLabel("Japan"), member("COUNTRY", "JP"));
  assertEquals(memberOfLabel("South Korea"), member("COUNTRY", "KR"));
  assertEquals(memberOfLabel("Korea, Republic of"), member("COUNTRY", "KR"));
  assertEquals(memberOfLabel("Republic of Korea"), member("COUNTRY", "KR"));
  assertEquals(memberOfLabel("Taiwan"), member("COUNTRY", "TW"));
  assertEquals(memberOfLabel("INDIA"), member("COUNTRY", "IN"));
  assertEquals(memberOfLabel("  germany "), member("COUNTRY", "DE"));
  assertEquals(memberOfLabel("United Kingdom"), member("COUNTRY", "GB"));
  assertEquals(memberOfLabel("U.K."), member("COUNTRY", "GB"));
  assertEquals(memberOfLabel("U.S."), member("COUNTRY", "US"));
  assertEquals(memberOfLabel("United States"), member("COUNTRY", "US"));
  assertEquals(memberOfLabel("United-States"), member("COUNTRY", "US"));
  assertEquals(memberOfLabel("Hong Kong"), member("COUNTRY", "HK"));
  assertEquals(memberOfLabel("Invented Land"), OTHER);
});

const total = (shares: readonly { percent: Dec }[]) => shares.reduce((sum, s) => sum.plus(s.percent), new Dec(0));

Deno.test("RevenueSplitTest.testIncompleteSplitIsScaledAndKeepsReportedSum", () => {
  const s = split(entry("United States", "country_US", "54"), entry("Europe", "srt_EuropeMember", "36"));
  assert(incomplete(s));
  assertDec(s.reportedSum, "90");
  assertDec(percentOf(s, US), "60");
  assertDec(percentOf(s, EUROPE), "40");
  assertDec(total(s.shares), "100");
});

Deno.test("RevenueSplitTest.testScaledSharesAddUpToExactlyOneHundred", () => {
  const s = split(entry("a", "country_US", "1"), entry("b", "country_DE", "1"), entry("c", "country_FR", "1"));
  assertDec(total(s.shares), "100");
  assert(incomplete(s));
});

Deno.test("RevenueSplitTest.testDuplicatesMergeAndNonPositiveEntriesAreIgnored", () => {
  const s = split(
    entry("Other", "", "10"),
    entry("Unallocated", "", "5"),
    entry("United States", "country_US", "85"),
    entry("Eliminations", "", "-20"),
    entry("No value", "", null),
  );
  assertEquals(s.shares.length, 2);
  assertDec(percentOf(s, OTHER), "15");
  assertFalse(incomplete(s));
  assertEquals(s.shares[0].member, US);
});

Deno.test("RevenueSplitTest.testFractionsAreTreatedAsPercentages", () => {
  const s = split(entry("United States", "country_US", "0.7"), entry("Europe", "srt_EuropeMember", "0.3"));
  assertDec(percentOf(s, US), "70");
  assertFalse(incomplete(s));
});

Deno.test("RevenueSplitTest.testNothingUsableIsNoSplit", () => {
  assertEquals(revenueSplitOf("XX0000000017", PERIOD, [entry("x", "", "0"), entry("y", "", "-5")], NOW), null);
  assertEquals(revenueSplitOf("XX0000000017", PERIOD, [], NOW), null);
});

Deno.test("RevenueSplitTest.testMemberKeyRoundTrip", () => {
  for (const m of [US, EUROPE, OTHER] as Member[]) assertEquals(parseMember(memberKey(m)), m);
  assertEquals(parseMember("planet:Mars"), null);
  assertEquals(parseMember("nonsense"), null);
});

Deno.test("members, shares and splits reject invalid values", () => {
  assertEquals(memberKey(US), "country:US");
  assertEquals(parseMember(null), null);
  assertEquals(parseMember("country:"), null);
  assertThrows(() => member("COUNTRY", " "), RangeError);
  assertThrows(() => member("COUNTRY", "x".repeat(65)), RangeError);
  assertThrows(() => share(US, new Dec(0)), RangeError);
  assertThrows(() => share(US, new Dec("100.1")), RangeError);
  const full = [share(US, new Dec(60)), share(EUROPE, new Dec(40))];
  const sum = new Dec(100);
  assertThrows(() => revenueSplit(" ", PERIOD, full, sum, NOW), RangeError);
  assertThrows(() => revenueSplit("XX0000000017", PERIOD, [], sum, NOW), RangeError);
  assertThrows(() => revenueSplit("XX0000000017", PERIOD, full, new Dec(0), NOW), RangeError);
  assertThrows(() => revenueSplit("XX0000000017", PERIOD, [share(US, new Dec(60))], sum, NOW), RangeError);
  assertThrows(
    () => revenueSplit("XX0000000017", PERIOD, [share(US, new Dec(50)), share(US, new Dec(50))], sum, NOW),
    RangeError,
  );
  assertDec(percentOf(revenueSplit("XX0000000017", PERIOD, full, sum, NOW), OTHER), 0);
});

Deno.test("shares of equal percentage are ordered by member key and the remainder goes to the first largest", () => {
  const s = split(entry("b", "country_DE", "1"), entry("a", "country_US", "1"), entry("c", "country_FR", "1"));
  assertEquals(s.shares.map((x) => memberKey(x.member)), ["country:DE", "country:FR", "country:US"]);
  // 33.33333333 twice and 33.33333334 for the first of the equal largest shares
  assertDec(s.shares[0].percent, "33.33333334");
});

Deno.test("member and label texts are matched without taxonomy prefix, accents or the suffix member", () => {
  assertEquals(memberOf("country_xx", null), OTHER);
  assertEquals(memberOf("srt_EuropeMember", null), EUROPE);
  assertEquals(memberOf("srt_Member", null), OTHER);
  // combining marks are neither letters nor digits, so the country name still matches
  assertEquals(memberOf(null, "Ca\u0301na\u0301da"), member("COUNTRY", "CA"));
  assertEquals(memberOf("country_de", "Anything"), member("COUNTRY", "DE"));
});
