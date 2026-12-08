// Port of PerformancePeriodsTest.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { type Period, type PeriodKind, periodsOf } from "../../src/core/performance_periods.ts";

const VALUATION = "2026-05-20";
const period = (all: Period[], kind: PeriodKind) => all.find((p) => p.kind === kind)!;

Deno.test("PerformancePeriodsTest.testOldPortfolioHasAllPeriods", () => {
  const all = periodsOf(VALUATION, "2020-02-03");
  assertEquals(all.length, 7);
  const ytd = period(all, "YEAR_TO_DATE");
  assertEquals(ytd.opening, "2025-12-31");
  assertEquals(ytd.closing, VALUATION);
  assertEquals(period(all, "ONE_YEAR").opening, "2025-05-20");
  assertEquals(period(all, "TWO_YEARS").opening, "2024-05-20");
  assertEquals(period(all, "THREE_YEARS").opening, "2023-05-20");
  assertEquals(period(all, "FIVE_YEARS").opening, "2021-05-20");
  assertEquals(period(all, "SINCE_FIRST_TRADE").opening, "2020-02-02");
  // spec "Five years": 10 years would start before the first trade
  assertFalse(period(all, "TEN_YEARS").available);
  assert(all.filter((p) => p.kind !== "TEN_YEARS").every((p) => p.available));
});

Deno.test("PerformancePeriodsTest.testPortfolioYoungerThanThreeYears", () => {
  const all = periodsOf(VALUATION, "2024-09-02");
  assertFalse(period(all, "THREE_YEARS").available);
  assert(period(all, "ONE_YEAR").available);
  const since = period(all, "SINCE_FIRST_TRADE");
  assert(since.available);
  assertEquals(since.opening, "2024-09-01");
});

Deno.test("PerformancePeriodsTest.testPeriodOpeningTheDayBeforeTheFirstTradeIsAvailable", () => {
  // the 1-year period opens on 2025-05-20; a first trade on 2025-05-21 starts exactly there
  assert(period(periodsOf(VALUATION, "2025-05-21"), "ONE_YEAR").available);
  assertFalse(period(periodsOf(VALUATION, "2025-05-22"), "ONE_YEAR").available);
});

Deno.test("PerformancePeriodsTest.testFirstTradeThisYearMakesYearToDateStartLate", () => {
  const all = periodsOf(VALUATION, "2026-02-10");
  assertFalse(period(all, "YEAR_TO_DATE").available);
  assert(period(all, "SINCE_FIRST_TRADE").available);
});

Deno.test("PerformancePeriodsTest.testFileWithoutTradesHasNoPeriods", () => {
  assertEquals(periodsOf(VALUATION, null), []);
});

Deno.test("PerformancePeriodsTest.testLeapDayValuationDate", () => {
  const all = periodsOf("2028-02-29", "2010-01-01");
  assertEquals(period(all, "ONE_YEAR").opening, "2027-02-28");
  assertEquals(period(all, "THREE_YEARS").opening, "2025-02-28");
});
