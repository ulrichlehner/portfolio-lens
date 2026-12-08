// Port of LookThroughBannerTest. Optional<Boolean> is `boolean | null`; Optional<Kind> is `BannerKind | null`.
import { assertEquals } from "@std/assert";
import { BANNER_KINDS, type BannerKind, select as selectBanner } from "../../src/page/look_through_banner.ts";

const KEY = true;
const NO_KEY = false;
const UNKNOWN = null;

const select = (
  key: boolean | null,
  suspended: boolean,
  needsCompositions: boolean,
  empty: boolean,
): BannerKind | null =>
  selectBanner({ keyConfigured: key, accessSuspended: suspended, needsCompositions, empty, unconfirmed: false });

Deno.test("LookThroughBannerTest.testRefreshProgressIsNotABanner", () => {
  // The progress is shown in the summary row, so no banner kind exists for it and a running refresh cannot push the
  // view down.
  assertEquals(BANNER_KINDS, ["UNCONFIRMED", "SUSPENDED", "NO_KEY", "EMPTY"]);
  assertEquals(select(KEY, false, true, false), null);
});

Deno.test("LookThroughBannerTest.testSuspendedAccessWinsOverMissingKeyAndEmptyPortfolio", () => {
  assertEquals(select(KEY, true, true, false), "SUSPENDED");
  assertEquals(select(UNKNOWN, true, false, true), "SUSPENDED");
});

Deno.test("LookThroughBannerTest.testWithoutKeyARejectionIsReportedAsMissingKey", () => {
  assertEquals(select(NO_KEY, true, true, false), "NO_KEY");
});

Deno.test("LookThroughBannerTest.testMissingKeyIsOnlyReportedWhenFundsNeedAComposition", () => {
  assertEquals(select(NO_KEY, false, true, false), "NO_KEY");
  assertEquals(select(NO_KEY, false, false, false), null);
  assertEquals(select(UNKNOWN, false, true, false), null);
});

Deno.test("LookThroughBannerTest.testEmptyPortfolioIsTheLastBanner", () => {
  assertEquals(select(NO_KEY, false, false, true), "EMPTY");
  assertEquals(select(KEY, false, false, true), "EMPTY");
});

Deno.test("LookThroughBannerTest.testConfiguredKeyWithoutProblemsShowsNoBanner", () => {
  assertEquals(select(KEY, false, true, false), null);
});

Deno.test("LookThroughBannerTest.testUnconfirmedKeyWinsOverEveryOtherState", () => {
  const unconfirmed = {
    keyConfigured: true,
    accessSuspended: true,
    needsCompositions: true,
    empty: true,
    unconfirmed: true,
  };
  assertEquals(selectBanner(unconfirmed), "UNCONFIRMED");
  // without a key the confirmation is irrelevant
  const noKey = {
    keyConfigured: false,
    accessSuspended: false,
    needsCompositions: true,
    empty: false,
    unconfirmed: true,
  };
  assertEquals(selectBanner(noKey), "NO_KEY");
});
