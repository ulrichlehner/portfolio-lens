// Port of LookThroughCompanyDataTextTest. The Java test builds the expected time with `DateTimeFormatter.ofLocalizedTime`;
// here the literal en_US texts of JDK 21 (with the narrow no-break space before AM/PM) are asserted as well.
import { assertEquals } from "@std/assert";
import type { Progress, State } from "../../src/core/company_enrichment_service.ts";
import { companyText } from "../../src/page/look_through_data_status.ts";
import { format } from "../../src/page/message_format.ts";
import * as Texts from "../../src/page/texts.ts";

const NOW = "2026-01-01T12:00:00Z";

const progress = (loaded: number, total: number, state: State, retryAt: string | null = null): Progress => ({
  loaded,
  total,
  state,
  retryAt,
});
const text = (p: Progress): string => companyText(p, NOW, "UTC")!;
const plus = (seconds: number) => new Date(Date.parse(NOW) + seconds * 1000).toISOString().replace(".000Z", "Z");

Deno.test("LookThroughCompanyDataTextTest.testNoLineWithoutCompanies", () => {
  assertEquals(companyText(progress(0, 0, "COMPLETE"), NOW, "UTC"), null);
});

Deno.test("LookThroughCompanyDataTextTest.testLoadingAndComplete", () => {
  assertEquals(text(progress(1234, 3975, "LOADING")), format(Texts.LookThroughCompanyDataLoading, 1234, 3975, ""));
  assertEquals(text(progress(3975, 3975, "COMPLETE")), format(Texts.LookThroughCompanyDataComplete, 3975, 3975, ""));
});

Deno.test("LookThroughCompanyDataTextTest.testUnavailableNamesTheRetryTimeToday", () => {
  const time = "12:40 PM";
  assertEquals(
    text(progress(12, 40, "UNAVAILABLE", plus(40 * 60))),
    format(Texts.LookThroughCompanyDataUnavailable, 12, 40, time),
  );
});

Deno.test("LookThroughCompanyDataTextTest.testPauseUntilTomorrowNamesTheDate", () => {
  const date = "1/2/26, 12:00 PM";
  assertEquals(
    text(progress(12, 40, "PAUSED", plus(24 * 3600))),
    format(Texts.LookThroughCompanyDataPaused, 12, 40, date),
  );
  assertEquals(text(progress(12, 40, "PAUSED")), format(Texts.LookThroughCompanyDataPausedOpen, 12, 40, ""));
});

Deno.test("LookThroughCompanyDataTextTest.testNoKeyAndNoAccess", () => {
  assertEquals(text(progress(0, 40, "NO_KEY")), format(Texts.LookThroughCompanyDataNoKey, 0, 40, ""));
  assertEquals(text(progress(5, 40, "NO_ACCESS")), format(Texts.LookThroughCompanyDataNoAccess, 5, 40, ""));
});
