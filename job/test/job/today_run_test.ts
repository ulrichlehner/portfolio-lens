// Whole runs with the figures of "Today" (change add-today-view): the page data without a benchmark, with old benchmark
// prices, and when Portfolio Performance cannot deliver. Everything is synthetic.
import { assert, assertEquals } from "@std/assert";
import { join } from "node:path";
import { plusDays } from "../../src/core/dates.ts";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { readFixture } from "../support/fixtures.ts";
import { lensRun } from "../support/run_support.ts";
import { pageDataSchema, problems } from "../support/schema_check.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const NOW = "2026-07-20T08:00:00Z";
const DATE = "2026-07-20";
const FILE = "/v1/files/" + FILE_ID;
const ONE = "00000000-0000-4000-8000-000000000001";
const WORTH = 22840; // the instruments of pp/holdings.json, without its cash

// deno-lint-ignore no-explicit-any
type Json = any;

const eur = (value: number) => ({ value, currency: "EUR" });

/** One instrument carries every figure; the others of the file show up in the holdings alone. */
function gains(opening: string, open: number, held: number): string {
  return JSON.stringify({
    openingDate: opening,
    closingDate: DATE,
    reportingCurrency: "EUR",
    items: [{
      uuid: ONE,
      name: "Synthetic World Equity ETF",
      currencyCode: "EUR",
      valuation: { shares: 120, openingValue: eur(open), closingValue: eur(WORTH), periodCostBasis: eur(20000) },
      gains: {
        realizedCapitalGains: eur(0),
        realizedCurrencyComponent: eur(0),
        unrealizedCapitalGains: eur(held),
        unrealizedCurrencyComponent: eur(0),
      },
      income: { dividends: eur(0), dividendCount: 0 },
      expenses: { fees: eur(0), taxes: eur(0) },
    }],
  });
}

function serveToday(pp: FakePpServer): void {
  const trades = {
    reportingCurrency: "EUR",
    valuationDate: DATE,
    warnings: [],
    items: [{
      status: "open",
      direction: "long",
      instrument: { uuid: ONE, name: "Synthetic World Equity ETF", currencyCode: "EUR" },
      start: "2023-03-06T00:00:00",
      end: null,
      shares: 120,
      entryValue: eur(20000),
      exitValue: eur(WORTH),
      profitLoss: eur(2840),
      holdingPeriodDays: 1232,
      irr: 0.04,
      return: 0.142,
    }],
  };
  pp.answerPath(FILE + "/trades", 200, JSON.stringify(trades));
  pp.answerPath(FILE + "/holdings", 200, readFixture("pp/holdings.json"));
  // the newest price of the file is from Friday the 17th
  for (const [opening, open] of [["2026-07-16", 22740], ["2026-07-13", 22900], ["2026-06-20", 22000]] as const) {
    serveGains(pp, opening, open, WORTH - open);
  }
  serveGains(pp, "2025-12-31", 21000, 1840);
  serveGains(pp, "2025-07-20", 20500, 2340);
  serveGains(pp, "2023-03-05", 0, 2840);
}

function serveGains(pp: FakePpServer, opening: string, open: number, held: number): void {
  pp.answer(
    `${FILE}/performance/instruments?openingDate=${opening}&closingDate=${DATE}&reportingCurrency=EUR&costMethod=fifo` +
      "&taxesAndFees=excluded&metrics=valuation,gains,income,expenses",
    200,
    gains(opening, open, held),
  );
}

async function run(temp: TempFolder, pp: FakePpServer, benchmark: string | null = null, last = DATE): Promise<Json> {
  const providers = new SyntheticProviders();
  const env: Record<string, string> = {
    [LensConfig.PP_URL]: pp.baseUrl(),
    [LensConfig.PP_TOKEN]: TOKEN,
    [LensConfig.EULERPOOL_API_KEY]: "synthetic-key",
    [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
    [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
    [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
  };
  if (benchmark != null) env[LensConfig.BENCHMARK] = benchmark;
  const http = benchmark == null ? providers.get : Performance.withBenchmark(providers.get, benchmark, last);
  await lensRun(env, temp.root, http, NOW);
  await providers.settled();
  const data = JSON.parse(Deno.readTextFileSync(join(temp.root, "out", PageDataWriter.FILE)));
  assertEquals(problems(pageDataSchema(), data), []);
  return data;
}

function assertFigures(today: Json): void {
  assertEquals([today.date, today.value, today.lastPriceDay, today.firstTrade], [
    DATE,
    WORTH,
    "2026-07-17",
    "2023-03-06",
  ]);
  assertEquals(today.periods.map((p: Json) => [p.kind, p.opening, p.gain]), [
    ["DAY", "2026-07-16", 100],
    ["WEEK", "2026-07-13", -60],
    ["MONTH", "2026-06-20", 840],
    ["YEAR_TO_DATE", "2025-12-31", 1840],
    ["ONE_YEAR", "2025-07-20", 2340],
    ["ALL", "2023-03-05", 2840],
  ]);
  assertEquals(today.periods.at(-1).added, 20000);
  assertEquals(today.parts, { held: 2840, sold: 0, dividends: 0, costs: 0 });
  assertEquals(today.yearly.missing, null);
  assert(today.yearly.rate > 0.03 && today.yearly.rate < 0.05);
  assert(today.series.length > 90);
  assertEquals(today.series.at(-1), { date: DATE, value: WORTH, putIn: 20000 });
  const one = today.holdings.find((h: Json) => h.uuid === ONE);
  assertEquals([one.change, one.changeBase, one.gain, one.cost], [100, 22740, 2840, 20000]);
  // the note's own price is from the 1st
  assertEquals(today.holdings.find((h: Json) => h.uuid.endsWith("0005")).change, null);
}

Deno.test("today run: without a benchmark the page data has every figure", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  serveToday(pp);
  assertFigures((await run(temp, pp)).today);
  assert(pp.requests().every((r) => r.method === "GET"));
});

Deno.test("today run: with old benchmark prices the figures still run to the valuation date", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const last = plusDays(DATE, -14);
  Performance.serve(pp, 4, false, last);
  serveToday(pp);
  const data = await run(temp, pp, ALL_WORLD_ETF, last);
  assertEquals(data.performance.periods[0].closing, last);
  assertFigures(data.today);
});

Deno.test("today run: without performance data the value and the prices stay", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const data = await run(temp, pp);
  assertEquals(data.performance.state, "FAILED");
  assertEquals(data.today.value, WORTH);
  assertEquals(data.today.periods, []);
  assertEquals(data.today.yearly, { rate: null, missing: "NO_DATA" });
  assertEquals(data.today.holdings.length, 5);
  assertEquals(data.positions.length, 5);
});

Deno.test("today run: earlier days that PP cannot answer are not all asked", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  serveToday(pp);
  pp.answerPath(FILE + "/holdings", 404, '{"type":"about:blank","title":"x","status":404}');
  const { today } = await run(temp, pp);
  assertEquals(today.series.map((p: Json) => p.date), [DATE]);
  assertEquals(pp.requests().filter((r) => r.path.includes("/holdings?date=")).length, 3);
  assertEquals(today.periods.length, 6);
});
