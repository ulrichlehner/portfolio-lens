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

Deno.test("dates: instants are written and read like java.time.Instant", () => {
  assertEquals(D.instantText(new Date("2026-01-03T12:00:00Z")), "2026-01-03T12:00:00Z");
  assertEquals(D.instantText(new Date("2026-01-03T12:00:00.120Z")), "2026-01-03T12:00:00.120Z");
  assertEquals(D.parseInstant("2026-01-02T01:00:00Z"), "2026-01-02T01:00:00Z");
  assertEquals(D.parseInstant("2026-01-02T01:00:00.500000000Z"), "2026-01-02T01:00:00.500Z");
  assertEquals(D.parseInstant("2026-01-02T01:00:00.123456Z"), "2026-01-02T01:00:00.123456Z");
  for (const bad of ["not a date", "2026-01-02T01:00:00", "2026-02-30T01:00:00Z", "2026-01-02T24:00:00Z", ""]) {
    assertEquals(D.parseInstant(bad), null, bad);
  }
  assertEquals(D.parseDate("2024-02-29"), "2024-02-29");
  assertEquals(D.parseDate("2026-02-29"), null);
  assertEquals(D.parseDate("soon"), null);
  assertEquals(D.parseDate("2026-13-01"), null);
  assertEquals(D.plusSeconds(new Date("2026-01-03T12:00:00Z"), 75)?.toISOString(), "2026-01-03T12:01:15.000Z");
  assertEquals(D.plusSeconds(new Date("2026-01-03T12:00:00Z"), 1e15), null);
});

Deno.test("dates: HTTP dates follow RFC 1123", () => {
  const at = (text: string) => D.parseHttpDate(text)?.toISOString() ?? null;
  assertEquals(at("Sat, 3 Jan 2026 12:02:00 GMT"), "2026-01-03T12:02:00.000Z");
  assertEquals(at("3 Jan 2026 12:02 GMT"), "2026-01-03T12:02:00.000Z");
  assertEquals(at("Sat, 3 Jan 2026 14:02:00 +0200"), "2026-01-03T12:02:00.000Z");
  assertEquals(at("Sat, 3 Jan 2026 10:02:00 -0200"), "2026-01-03T12:02:00.000Z");
  for (
    const bad of [
      "Sun, 3 Jan 2026 12:02:00 GMT",
      "31 Feb 2026 12:00:00 GMT",
      "soon",
      "3 Jan 2026 25:00:00 GMT",
      "0 Jan 2026 12:00 GMT",
    ]
  ) {
    assertEquals(at(bad), null, bad);
  }
});
