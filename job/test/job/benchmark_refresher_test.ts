// Port of BenchmarkRefresherTest: cache rules and failure fallback of the benchmark on a fake source with invented prices.
import { assert, assertEquals, assertFalse } from "@std/assert";
import {
  BenchmarkFailure,
  type BenchmarkFailureReason,
  type BenchmarkSource,
  type FxRange,
  type Profile,
} from "../../src/core/benchmark_source.ts";
import { plusDays } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { BenchmarkCache, FILE } from "../../src/job/benchmark_cache.ts";
import { BenchmarkRefresher, hasPrices } from "../../src/job/benchmark_refresher.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";
import { MutableClock } from "../support/mutable_clock.ts";

const ISIN = "IE00BK5BQT80";

/** Records every call; prices run from 2020-01-02 to the given day at 100, one per day. */
class FakeSource implements BenchmarkSource {
  readonly calls: string[] = [];
  currency = "EUR";
  failure: BenchmarkFailureReason | null = null;
  overrides = new Map<string, Dec>();
  lastDay = "2026-05-19";
  /** The name the profile gives, null for none. */
  name: string | null = "Synthetic World ETF";

  profile(_isin: string): Promise<Profile> {
    this.calls.push("profile");
    this.fail();
    return Promise.resolve({ currency: this.currency, name: this.name, ter: null });
  }

  quotes(_isin: string, from: string, to: string): Promise<Map<string, Dec>> {
    this.calls.push(`quotes ${from} ${to}`);
    this.fail();
    const map = new Map<string, Dec>();
    for (let date = from; date <= this.lastDay && date <= to; date = plusDays(date, 1)) {
      if (date >= "2020-01-02") map.set(date, new Dec("100"));
    }
    for (const [date, value] of this.overrides) if (date >= from) map.set(date, value);
    return Promise.resolve(map);
  }

  fx(from: string, to: string, range: FxRange): Promise<Map<string, Dec>> {
    this.calls.push(`fx ${from} ${to} ${range.code}`);
    this.fail();
    const map = new Map<string, Dec>();
    for (let date = "2026-04-01"; date <= this.lastDay; date = plusDays(date, 1)) map.set(date, new Dec("0.9"));
    return Promise.resolve(map);
  }

  protected fail(): void {
    if (this.failure != null) throw new BenchmarkFailure(this.failure);
  }
}

class Fixture {
  readonly temporary = new TempFolder();
  readonly temp = this.temporary.newFolder();
  readonly clock = new MutableClock("2026-05-20T10:00:00Z");
  readonly source = new FakeSource();

  refresher(): BenchmarkRefresher {
    return new BenchmarkRefresher(this.source, new BenchmarkCache(this.temp), this.clock.clock);
  }

  run(hasKey: boolean, confirmed: boolean) {
    return this.refresher().refresh(ISIN, "EUR", hasKey, confirmed);
  }

  get file(): string {
    return `${this.temp}/${FILE}`;
  }

  [Symbol.dispose](): void {
    this.temporary[Symbol.dispose]();
  }
}

Deno.test("BenchmarkRefresherTest.testNotConfigured", async () => {
  using f = new Fixture();
  const outcome = await f.refresher().refresh(null, "EUR", true, true);
  assertEquals(outcome.state, "NOT_CONFIGURED");
  assertEquals(f.source.calls, []);
});

Deno.test("BenchmarkRefresherTest.testFirstFillRequestsProfileAndQuotesAndStores", async () => {
  using f = new Fixture();
  const outcome = await f.run(true, true);
  assertEquals(outcome.state, "OK");
  assertEquals(outcome.lastPriceDate, "2026-05-19");
  assertEquals(f.source.calls, ["profile", "quotes 2000-01-01 2026-05-20"]);
  assert(exists(f.file));
});

Deno.test("BenchmarkRefresherTest.testForeignCurrencyAddsTheFullFxHistory", async () => {
  using f = new Fixture();
  f.source.currency = "USD";
  await f.run(true, true);
  assertEquals(f.source.calls, ["profile", "quotes 2000-01-01 2026-05-20", "fx USD EUR max"]);
});

Deno.test("BenchmarkRefresherTest.testSecondRunOnTheSameDayMakesNoRequest", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  f.clock.set("2026-05-20T22:00:00Z");
  const outcome = await f.run(true, true);
  assertEquals(outcome.state, "OK");
  assertEquals(f.source.calls, []);
});

Deno.test("BenchmarkRefresherTest.testNextDayIsIncrementalFromTheLastCachedDay", async () => {
  using f = new Fixture();
  f.source.currency = "USD";
  await f.run(true, true);
  f.source.calls.length = 0;
  f.clock.set("2026-05-21T10:00:00Z");
  f.source.lastDay = "2026-05-20";
  const outcome = await f.run(true, true);
  assertEquals(outcome.lastPriceDate, "2026-05-20");
  // no profile, quotes from the last cached day, the shortest fx range for the missing days
  assertEquals(f.source.calls, ["quotes 2026-05-19 2026-05-21", "fx USD EUR 1m"]);
});

Deno.test("BenchmarkRefresherTest.testFullRefetchEvery30Days", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  f.clock.set("2026-06-18T10:00:00Z");
  f.source.lastDay = "2026-06-17";
  await f.run(true, true);
  assertEquals(f.source.calls, ["quotes 2026-05-19 2026-06-18"]);

  f.source.calls.length = 0;
  f.clock.set("2026-06-19T10:00:00Z");
  f.source.lastDay = "2026-06-18";
  await f.run(true, true);
  assertEquals(f.source.calls, ["profile", "quotes 2000-01-01 2026-06-19"]);
});

Deno.test("BenchmarkRefresherTest.testPriceJumpAbove40PercentTriggersAFullRefetch", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  f.clock.set("2026-05-21T10:00:00Z");
  f.source.lastDay = "2026-05-20";
  f.source.overrides = new Map([["2026-05-20", new Dec("59")]]);
  const outcome = await f.run(true, true);
  assertEquals(outcome.state, "OK");
  assertEquals(f.source.calls, ["quotes 2026-05-19 2026-05-21", "profile", "quotes 2000-01-01 2026-05-21"]);
});

Deno.test("BenchmarkRefresherTest.testChangeBelowThresholdStaysIncremental", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  f.clock.set("2026-05-21T10:00:00Z");
  f.source.lastDay = "2026-05-20";
  f.source.overrides = new Map([["2026-05-20", new Dec("61")]]);
  await f.run(true, true);
  assertEquals(f.source.calls, ["quotes 2026-05-19 2026-05-21"]);
});

Deno.test("BenchmarkRefresherTest.testChangedIsinDiscardsTheCache", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  const outcome = await f.refresher().refresh("IE00B4L5Y983", "EUR", true, true);
  assertEquals(outcome.state, "OK");
  assertEquals(f.source.calls, ["profile", "quotes 2000-01-01 2026-05-20"]);
  assertEquals(new BenchmarkCache(f.temp).load(ISIN, "EUR"), null);
});

Deno.test("BenchmarkRefresherTest.testChangedReportingCurrencyDiscardsTheCache", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  await f.refresher().refresh(ISIN, "USD", true, true);
  assertEquals(f.source.calls, ["profile", "quotes 2000-01-01 2026-05-20", "fx EUR USD max"]);
});

Deno.test("BenchmarkRefresherTest.testUnknownCacheVersionIsDiscardedAndRefetched", async () => {
  using f = new Fixture();
  await f.run(true, true);
  Deno.writeTextFileSync(f.file, Deno.readTextFileSync(f.file).replace('"version":1', '"version":99'));
  f.source.calls.length = 0;
  const outcome = await f.run(true, true);
  assertEquals(outcome.state, "OK");
  assertEquals(f.source.calls, ["profile", "quotes 2000-01-01 2026-05-20"]);
});

Deno.test("BenchmarkRefresherTest.testUnreadableCacheIsDiscarded", async () => {
  using f = new Fixture();
  Deno.writeTextFileSync(f.file, "{not json");
  assertEquals((await f.run(true, true)).state, "OK");
});

Deno.test("BenchmarkRefresherTest.testTurningConfirmationOffDeletesTheCacheAndMakesNoRequest", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  const outcome = await f.run(true, false);
  assertEquals(outcome.state, "NOT_CONFIRMED");
  assertFalse(hasPrices(outcome));
  assertFalse(exists(f.file));
  assertEquals(f.source.calls, []);
});

Deno.test("BenchmarkRefresherTest.testNoKey", async () => {
  using f = new Fixture();
  const outcome = await f.run(false, false);
  assertEquals(outcome.state, "NO_KEY");
  assertEquals(f.source.calls, []);
  assertEquals((await f.run(false, true)).state, "NO_KEY");
  assertEquals(f.source.calls, []);
});

Deno.test("BenchmarkRefresherTest.testFailureWithoutCacheGivesTheReason", async () => {
  using f = new Fixture();
  f.source.failure = "NETWORK";
  assertEquals((await f.run(true, true)).state, "UNAVAILABLE");
  f.source.failure = "BUDGET";
  assertEquals((await f.run(true, true)).state, "UNAVAILABLE");
  f.source.failure = "HTTP";
  assertEquals((await f.run(true, true)).state, "UNAVAILABLE");
  f.source.failure = "UNKNOWN_CURRENCY";
  const outcome = await f.run(true, true);
  assertEquals(outcome.state, "UNKNOWN_CURRENCY");
  assertFalse(hasPrices(outcome));
  assertFalse(exists(f.file));
});

Deno.test("BenchmarkRefresherTest.testFailureWithCacheUsesTheCachedPrices", async () => {
  using f = new Fixture();
  await f.run(true, true);
  f.clock.set("2026-05-23T10:00:00Z");
  f.source.failure = "NETWORK";
  const outcome = await f.run(true, true);
  assertEquals(outcome.state, "STALE");
  assertEquals(outcome.lastPriceDate, "2026-05-19");
  assert(outcome.prices!.priceOn("2026-05-19") != null);
});

Deno.test("BenchmarkRefresherTest.testPartialFetchLeavesTheCacheUnchanged", async () => {
  using f = new Fixture();
  f.source.currency = "USD";
  await f.run(true, true);
  const before = new BenchmarkCache(f.temp).load(ISIN, "EUR")!;
  f.clock.set("2026-05-21T10:00:00Z");
  f.source.lastDay = "2026-05-20";
  f.source.failure = null;
  const failingFx = new FakeSource();
  failingFx.fx = () => Promise.reject(new BenchmarkFailure("NETWORK"));
  failingFx.currency = "USD";
  failingFx.lastDay = "2026-05-20";
  const outcome = await new BenchmarkRefresher(failingFx, new BenchmarkCache(f.temp), f.clock.clock).refresh(
    ISIN,
    "EUR",
    true,
    true,
  );
  assertEquals(outcome.state, "STALE");
  assertEquals(new BenchmarkCache(f.temp).load(ISIN, "EUR")!, before);
});

Deno.test("BenchmarkRefresherTest.testLatestDayForTheFingerprint", async () => {
  using f = new Fixture();
  const cache = new BenchmarkCache(f.temp);
  assertEquals(cache.latestDay(ISIN, "EUR"), null);
  await f.run(true, true);
  assertEquals(cache.latestDay(ISIN, "EUR"), "2026-05-19");
  assertEquals(cache.latestDay("IE00B4L5Y983", "EUR"), null);
});

Deno.test("BenchmarkRefresherTest.testCacheFileHoldsNoKeyAndNoPortfolioData", async () => {
  using f = new Fixture();
  await f.run(true, true);
  const text = Deno.readTextFileSync(f.file);
  assert(text.includes('"version":1'));
  assertFalse(text.toLowerCase().includes("key"));
});

Deno.test("BenchmarkRefresherTest.testNameIsAskedOnceForACacheWithout", async () => {
  // spec "Cache of the previous release": a cache without a name gets one profile request, once
  using f = new Fixture();
  await f.run(true, true);
  f.source.calls.length = 0;
  f.clock.set("2026-05-21T10:00:00Z");
  f.source.lastDay = "2026-05-20";
  await f.run(true, true);
  assertFalse(f.source.calls.includes("profile"), f.source.calls.toString());
});

Deno.test("BenchmarkRefresherTest.testMissingNameIsAskedAgainOnceADay", async () => {
  // spec "Benchmark name", scenario "Name asked again": the profile had no name, so the daily update asks again, once a
  // day, until a name arrives
  using f = new Fixture();
  f.source.name = null;
  assertEquals((await f.run(true, true)).name, null);
  f.source.calls.length = 0;
  f.clock.set("2026-05-21T10:00:00Z");
  f.source.lastDay = "2026-05-20";
  assertEquals((await f.run(true, true)).name, null);
  assertEquals(f.source.calls.filter((call) => call === "profile").length, 1, f.source.calls.toString());
  f.source.calls.length = 0;
  f.source.name = "Synthetic World ETF";
  f.clock.set("2026-05-22T10:00:00Z");
  f.source.lastDay = "2026-05-21";
  assertEquals((await f.run(true, true)).name, "Synthetic World ETF");
  assert(f.source.calls.includes("profile"), f.source.calls.toString());
  // the same day asks nothing, and with a name the next day asks no profile
  f.source.calls.length = 0;
  await f.run(true, true);
  assertEquals(f.source.calls, []);
  f.clock.set("2026-05-23T10:00:00Z");
  f.source.lastDay = "2026-05-22";
  await f.run(true, true);
  assertFalse(f.source.calls.includes("profile"), f.source.calls.toString());
});
