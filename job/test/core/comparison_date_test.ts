// Port of ComparisonDateTest (change comparison-date, design D2).
import { assertEquals } from "@std/assert";
import { comparisonDate } from "../../src/core/comparison_date.ts";

const VALUATION = "2026-12-03";

Deno.test("ComparisonDateTest.runDuringTheDayEndsOnTheNewestPriceDay", () => {
  assertEquals(comparisonDate(VALUATION, "2026-12-02", "2026-12-02"), "2026-12-02");
});

Deno.test("ComparisonDateTest.pricesOfTheRunDayKeepTheValuationDate", () => {
  assertEquals(comparisonDate(VALUATION, "2026-12-03", "2026-12-03"), VALUATION);
});

Deno.test("ComparisonDateTest.weekendRunEndsOnFriday", () => {
  assertEquals(comparisonDate("2026-12-06", "2026-12-04", null), "2026-12-04");
});

Deno.test("ComparisonDateTest.olderGoldHoldsTheDateBack", () => {
  assertEquals(comparisonDate(VALUATION, "2026-12-02", "2026-12-01"), "2026-12-01");
});

Deno.test("ComparisonDateTest.staleGoldDoesNotCount", () => {
  assertEquals(comparisonDate(VALUATION, "2026-12-02", "2026-11-23"), "2026-12-02");
});

Deno.test("ComparisonDateTest.staleBenchmarkDoesNotCount", () => {
  assertEquals(comparisonDate(VALUATION, "2026-11-20", null), VALUATION);
});

Deno.test("ComparisonDateTest.withoutBenchmarkPricesTheValuationDate", () => {
  assertEquals(comparisonDate(VALUATION, null, "2026-12-02"), VALUATION);
});

Deno.test("ComparisonDateTest.priceAfterTheValuationDateDoesNotMoveIt", () => {
  assertEquals(comparisonDate(VALUATION, "2026-12-04", null), VALUATION);
});
