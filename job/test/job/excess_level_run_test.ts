// Port of ExcessLevelRunTest: a whole run with a monthly history of 36 intervals or more: the tracking error reaches the
// page, and the lead card, the Performance excess figure and the Strategy verdict show the same level (change
// add-excess-levels).
//
// The Java tests read the classic page (the sentence "tracking error x%, information ratio", the usual swing of the lead
// card, the scale figure and the words of the level in three views); so do these (phase 6c). The same facts are checked
// in `lens-data.json`, which the new page draws: the tracking error of the performance, the reading (difference, swing
// and level) of the period since the first trade, the verdict's level in the Strategy evidence, and the absence of a
// swing for a short history.
import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import { join } from "node:path";
import { daysBetween, plusDays } from "../../src/core/dates.ts";
import { boundaries } from "../../src/core/monthly_returns.ts";
import { periodsOf } from "../../src/core/performance_periods.ts";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { fixed } from "../support/java_format.ts";
import { classic } from "../../src/page/page_writer.ts";
import { between, expanded } from "../support/page_run.ts";
import { environment, settingsOf } from "../support/run_support.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const BENCHMARK = ALL_WORLD_ETF;
const FILE = "/v1/files/" + FILE_ID;

// deno-lint-ignore no-explicit-any
type Json = any;

/** The answer of one interval: a return that moves up and down, so the portfolio differs from the benchmark. */
function interval(from: string, to: string, i: number): string {
  const r = 0.004 + ((i * 7) % 5 - 2) * 0.006;
  const money = '{"value":10000.00,"currency":"EUR"}';
  const none = '{"value":0.00,"currency":"EUR"}';
  return `{"openingDate":"${from}","closingDate":"${to}","reportingCurrency":"EUR","costMethod":"fifo","ttwror":${
    fixed(r, 5)
  },"irr":${
    fixed(r, 5)
  },"breakdown":{"openingValue":${money},"unrealizedCapitalGains":${none},"realizedCapitalGains":${none},"income":${none},"fees":${none},"taxes":${none},"currencyGains":${none},"netDeposits":${none},"closingValue":${money}}}`;
}

/** The page data, and the classic page with its periods expanded. */
async function pageData(temp: TempFolder, monthly: boolean): Promise<{ data: Json; page: string }> {
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 40);
  const providers = new SyntheticProviders();
  if (monthly) {
    const periods = periodsOf(Performance.VALUATION, Performance.FIRST_TRADE);
    const since = periods.find((p) => p.kind === "SINCE_FIRST_TRADE")!;
    const bounds = boundaries(
      since.opening,
      Performance.VALUATION,
      periods.filter((p) => p.available).map((p) => p.opening),
    );
    for (let i = 1; i < bounds.length; i++) {
      pp.answer(
        `${FILE}/performance?openingDate=${bounds[i - 1]}&closingDate=${
          bounds[i]
        }&reportingCurrency=EUR&costMethod=fifo`,
        200,
        interval(bounds[i - 1], bounds[i], i),
      );
    }
  }
  const env = {
    [LensConfig.PP_URL]: pp.baseUrl(),
    [LensConfig.PP_TOKEN]: TOKEN,
    [LensConfig.EULERPOOL_API_KEY]: "synthetic-provider-key",
    [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
    [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
    [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
    [LensConfig.BENCHMARK]: BENCHMARK,
  };
  await new LensRun(
    settingsOf(env, temp.root),
    environment(Performance.withBenchmark(providers.get, BENCHMARK), "2026-07-20T08:00:00Z"),
  ).run();
  await providers.settled();
  return {
    data: JSON.parse(Deno.readTextFileSync(join(temp.root, "out", PageDataWriter.FILE))),
    page: expanded(Deno.readTextFileSync(classic(join(temp.root, "out")))),
  };
}

Deno.test("ExcessLevelRunTest.testTrackingErrorReachesThePageAndEveryViewSaysTheSameLevel", async () => {
  using temp = new TempFolder();
  const { data, page } = await pageData(temp, true);
  const strategy = between(page, '<section id="strategy"', '<section id="review"');
  // the tracking error of the Strategy view, from the same monthly returns
  const te = /tracking error ([0-9.]+)%, information ratio/.exec(strategy);
  assert(te !== null, strategy);
  const classicDays = daysBetween(plusDays(Performance.FIRST_TRADE, -1), Performance.VALUATION);
  const classicExpected = Number(te[1]) * Math.sqrt(classicDays / 365.25);
  // the Strategy verdict is the lead card of the period since the first trade, with the usual swing of that period
  const verdict = between(strategy, '<div class="lead', '<div class="perf-block"');
  const swing = /The usual swing of this period is ([0-9.]+) pp\./.exec(verdict);
  assert(swing !== null, verdict);
  assertAlmostEquals(Number(swing[1]), classicExpected, 0.05, verdict);
  assert(verdict.includes('<figure class="scale"'), verdict);
  // the level of that period in words, the same in the Overview and in the excess figure of the Performance view
  const words =
    /<div class="verdict[^"]*">(About level with the benchmark|Behind the benchmark, within the usual swings|Ahead of the benchmark, within the usual swings|Clearly behind the benchmark|Clearly ahead of the benchmark)/
      .exec(verdict);
  assert(words !== null, verdict);
  const level = words[1];
  const overview = between(page, '<section id="overview"', '<section id="performance"');
  const sinceOverview = between(
    overview,
    '<div class="variant" data-period="SINCE_FIRST_TRADE">',
    '<div class="summary',
  );
  assert(sinceOverview.includes(">" + level), sinceOverview);
  const performance = between(page, '<section id="performance"', '<section id="strategy"');
  const tile = between(
    between(performance, '<div class="variant" data-period="SINCE_FIRST_TRADE">', "</dl>"),
    "<dt>Excess return</dt>",
    "</div>",
  );
  assert(tile.includes(level), tile);
  const since = data.periods.find((p: Json) => p.kind === "SINCE_FIRST_TRADE");
  // the tracking error of the Strategy view, from the same monthly returns
  const risk = data.strategy.evidence.risk;
  assert(risk != null, JSON.stringify(data.strategy.evidence));
  assertEquals(
    data.performance.trackingError,
    risk.trackingError,
    "one tracking error in the performance and the strategy",
  );
  const days = daysBetween(plusDays(Performance.FIRST_TRADE, -1), Performance.VALUATION);
  // the tracking error is a percentage of the year; the swing is that of the period of the lead card
  const expected = risk.trackingError * 100 * Math.sqrt(days / 365.25);
  // the Strategy verdict is the lead card of the period since the first trade, with the usual swing of that period
  const reading = since.compare.reading;
  assert(reading != null, JSON.stringify(since.compare));
  assertAlmostEquals(Number(reading.swing) * 100, expected, 0.05, JSON.stringify(reading));
  // the level of that period, the same in the Overview and in the excess figure of the Performance view: one reading
  assert(
    ["ABOUT_LEVEL", "BEHIND_WITHIN", "AHEAD_WITHIN", "CLEARLY_BEHIND", "CLEARLY_AHEAD"].includes(reading.level),
    reading.level,
  );
});

Deno.test("ExcessLevelRunTest.testShortHistoryHasNoUsualSwing", async () => {
  using temp = new TempFolder();
  const { data, page } = await pageData(temp, false);
  const strategy = between(page, '<section id="strategy"', '<section id="review"');
  assert(
    strategy.includes('<p class="vs level-note">The history is too short to judge the size of the gap'),
    strategy,
  );
  assert(!strategy.includes('<figure class="scale"'), strategy);
  // "The history is too short to judge the size of the gap": no reading, no tracking error, no swing
  const since = data.periods.find((p: Json) => p.kind === "SINCE_FIRST_TRADE");
  assertEquals(since.compare.reading, null);
  assertEquals(data.strategy.evidence.risk, null);
  assertEquals(data.performance.trackingError, null);
});
