// The date operations on ISO text.
import { assert, assertEquals, assertThrows } from "@std/assert";
import * as D from "../../src/core/dates.ts";

Deno.test("dates: months clamp the day like java.time", () => {
  assertEquals(D.plusMonths("2026-01-31", 1), "2026-02-28");
  assertEquals(D.plusMonths("2024-03-31", -1), "2024-02-29");
  assertEquals(D.minusYears("2024-02-29", 1), "2023-02-28");
  assertEquals(D.plusYears("2026-05-20", 2), "2028-05-20");
  assertEquals(D.endOfMonth("2026-02-10"), "2026-02-28");
  assertEquals(D.lengthOfMonth(2024, 2), 29);
});

Deno.test("dates: days, parts and order", () => {
  assertEquals(D.plusDays("2026-12-31", 1), "2027-01-01");
  assertEquals(D.daysBetween("2026-01-01", "2027-01-01"), 365);
  assertEquals([D.yearOf("2026-03-04"), D.monthOf("2026-03-04"), D.dayOf("2026-03-04")], [2026, 3, 4]);
  assertEquals(D.dateOf(26, 1, 2), "0026-01-02");
  assert(D.isBefore("2026-01-01", "2026-01-02") && D.isAfter("2026-01-02", "2026-01-01"));
  assertEquals(D.minDate("2026-01-02", "2026-01-01"), "2026-01-01");
  assertEquals(D.maxDate("2026-01-02", "2026-01-01"), "2026-01-02");
  assertThrows(() => D.yearOf("2026-1-1"), RangeError);
});
