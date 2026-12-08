// Port of ComparisonStartTest (change comparison-start, design D2).
import { assertEquals } from "@std/assert";
import { comparisonStart } from "../../src/core/comparison_start.ts";

const CLOSING = "2026-12-02";

Deno.test("ComparisonStartTest.tradesBeforeTheHistoryStartOnTheFirstPriceDay", () => {
  // first trade 2018-01-05, so the period opens on 2018-01-04
  assertEquals(comparisonStart("2018-01-04", CLOSING, "2020-01-02", "2017-06-26"), "2020-01-02");
});

Deno.test("ComparisonStartTest.tradesWithinTheHistoryKeepTheirOpening", () => {
  assertEquals(comparisonStart("2021-02-28", CLOSING, "2020-01-02", "2020-01-02"), null);
});

Deno.test("ComparisonStartTest.aShorterGoldHistoryMovesTheStart", () => {
  assertEquals(comparisonStart("2018-01-04", CLOSING, "2020-01-02", "2021-06-01"), "2021-06-01");
});

Deno.test("ComparisonStartTest.aFirstPriceOneDayAfterTheOpeningStillMovesTheStart", () => {
  // a return needs a price on or before its opening, so even one day counts
  assertEquals(comparisonStart("2020-01-01", CLOSING, "2020-01-02", null), "2020-01-02");
});

Deno.test("ComparisonStartTest.noBenchmarkNoStart", () => {
  assertEquals(comparisonStart("2018-01-04", CLOSING, null, "2017-06-26"), null);
});

Deno.test("ComparisonStartTest.noDayLeftNoStart", () => {
  assertEquals(comparisonStart("2018-01-04", CLOSING, "2026-12-02", null), null);
});
