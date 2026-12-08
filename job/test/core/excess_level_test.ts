// Port of ExcessLevelTest: the scenarios of "Usual swing" and "Level of a gap", in percentage points.
import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { direction, isClear, type Level, levelOf, read, usualSwing, years } from "../../src/core/excess_level.ts";
import { type Month, risk } from "../../src/core/monthly_returns.ts";
import { plusMonths } from "../../src/core/dates.ts";

const pp = (points: string) => new Dec(points).div(100);

function swingPoints(trackingError: number | null, years: number): string {
  const swing = usualSwing(trackingError, years);
  return swing == null ? "none" : swing.mul(100).toFixed(2);
}

const level = (difference: string, swing: string): Level => levelOf(pp(difference), pp(swing));

Deno.test("ExcessLevelTest.testOneYear", () => {
  assertEquals(swingPoints(0.02, 1), "2.00");
});

Deno.test("ExcessLevelTest.testFourYears", () => {
  assertEquals(swingPoints(0.02, 4), "4.00");
});

Deno.test("ExcessLevelTest.testShortHistoryHasNoUsualSwing", () => {
  const months: Month[] = [];
  for (let i = 0; i < 20; i++) {
    months.push({
      opening: plusMonths("2024-01-31", i),
      closing: plusMonths("2024-01-31", i + 1),
      portfolio: 0.01 + (i % 3) * 0.004,
      benchmark: 0.008,
    });
  }
  const result = risk(months);
  assertEquals(result, null);
  assertEquals(swingPoints(null, 2), "none");
});

Deno.test("ExcessLevelTest.testAboutLevel", () => {
  assertEquals(level("-2.24", "5.00"), "ABOUT_LEVEL");
});

Deno.test("ExcessLevelTest.testWithinTheUsualSwings", () => {
  assertEquals(level("-3.30", "1.90"), "BEHIND_WITHIN");
  assertEquals(level("3.30", "1.90"), "AHEAD_WITHIN");
});

Deno.test("ExcessLevelTest.testClearlyAhead", () => {
  assertEquals(level("4.50", "2.00"), "CLEARLY_AHEAD");
  assertEquals(level("-4.50", "2.00"), "CLEARLY_BEHIND");
  assert(isClear("CLEARLY_AHEAD") && !isClear("AHEAD_WITHIN"));
});

Deno.test("ExcessLevelTest.testOnTheBoundary", () => {
  assertEquals(level("-2.00", "2.00"), "ABOUT_LEVEL");
  assertEquals(level("-3.92", "2.00"), "BEHIND_WITHIN");
  assertEquals(level("-3.93", "2.00"), "CLEARLY_BEHIND");
});

Deno.test("ExcessLevelTest.testNoGapIsAboutLevelAndNoTrackingErrorGivesNoSwing", () => {
  assertEquals(level("0.00", "2.00"), "ABOUT_LEVEL");
  assertEquals(swingPoints(0.0, 1), "none");
  assertEquals(swingPoints(null, 1), "none");
});

Deno.test("ExcessLevelTest.testTheReadingCarriesTheSizeInUsualSwings", () => {
  const reading = read(pp("-3.00"), 0.02, 1)!;
  assertEquals(reading.level, "BEHIND_WITHIN");
  assertAlmostEquals(reading.difference.toNumber() / reading.swing.toNumber(), -1.5, 1e-9);
  assertEquals(read(pp("-3.00"), null, 1), null);
});

Deno.test("excess level: the direction of a level and the years of a window", () => {
  assertEquals(direction("ABOUT_LEVEL"), 0);
  assertEquals(direction("AHEAD_WITHIN"), 1);
  assertEquals(direction("CLEARLY_AHEAD"), 1);
  assertEquals(direction("CLEARLY_BEHIND"), -1);
  assertAlmostEquals(years("2025-01-01", "2026-01-01"), 365 / 365.25, 1e-12);
  // never zero
  assert(years("2026-01-01", "2026-01-01") > 0);
});
