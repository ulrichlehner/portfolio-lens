// Port of StretchesTest.
import { assertEquals } from "@std/assert";
import { stretchesOf, type StretchKind, type Window } from "../../src/core/stretches.ts";

const w = (kind: StretchKind, opening: string, closing: string): Window => ({ kind, opening, closing });

Deno.test("StretchesTest.testOneYearIsCutToQuarters", () => {
  assertEquals(stretchesOf("2025-11-14", "2026-11-14"), [
    w("QUARTER", "2025-11-14", "2025-12-31"),
    w("QUARTER", "2025-12-31", "2026-03-31"),
    w("QUARTER", "2026-03-31", "2026-06-30"),
    w("QUARTER", "2026-06-30", "2026-09-30"),
    w("QUARTER", "2026-09-30", "2026-11-14"),
  ]);
});

Deno.test("StretchesTest.testYearToDateFromYearEnd", () => {
  assertEquals(stretchesOf("2025-12-31", "2026-04-02"), [
    w("QUARTER", "2025-12-31", "2026-03-31"),
    w("QUARTER", "2026-03-31", "2026-04-02"),
  ]);
});

Deno.test("StretchesTest.testLongerPeriodsInCalendarYears", () => {
  assertEquals(stretchesOf("2023-11-14", "2026-11-14"), [
    w("YEAR", "2023-11-14", "2023-12-31"),
    w("YEAR", "2023-12-31", "2024-12-31"),
    w("YEAR", "2024-12-31", "2025-12-31"),
    w("YEAR", "2025-12-31", "2026-11-14"),
  ]);
});

Deno.test("StretchesTest.testEmptyPeriod", () => {
  assertEquals(stretchesOf("2026-01-01", "2026-01-01"), []);
});
