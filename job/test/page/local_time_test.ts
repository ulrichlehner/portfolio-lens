// The local times of the page. The short formats are those of JDK 21 for the English (US) locale.
import { assertEquals } from "@std/assert";
import { localDateOf, localDateTimeOf, shortDateTime, shortTime } from "../../src/page/local_time.ts";

Deno.test("LocalTime: the local date and time of an instant in a zone", () => {
  assertEquals(localDateTimeOf("2026-03-01T16:00:00Z", "UTC"), "2026-03-01T16:00:00");
  assertEquals(localDateTimeOf("2026-03-01T23:30:15Z", "Europe/Berlin"), "2026-03-02T00:30:15");
  assertEquals(localDateTimeOf("2026-03-01T00:00:00Z", "America/New_York"), "2026-02-28T19:00:00");
  assertEquals(localDateOf("2026-07-01T22:30:00Z", "Europe/Berlin"), "2026-07-02");
});

Deno.test("LocalTime: short time and date-time with a narrow no-break space before AM and PM", () => {
  assertEquals(shortTime("2026-03-01T00:05:00"), "12:05 AM");
  assertEquals(shortTime("2026-03-01T12:00:00"), "12:00 PM");
  assertEquals(shortTime("2026-03-01T16:05:00"), "4:05 PM");
  assertEquals(shortDateTime("2026-03-01T16:05:00"), "3/1/26, 4:05 PM");
  assertEquals(shortDateTime("2026-12-25T09:30:00"), "12/25/26, 9:30 AM");
});
