// Port of BetScoreboardRunTest: the scoreboard of the bets in whole runs (change add-bet-scoreboard). The Java test reads
// the card of the classic page (`<section id="strategy">`, `perf-bets`, rows and wording). The classic page follows in
// phase 6, so each assertion on its markup or wording is replaced here by the same fact in `strategy.bets` of
// `lens-data.json`, which the new page draws; what only the classic wording says moves to phase 6 (marked per test):
// `testCardTextHasNoRecommendationWords` (the words of the classic card) and the sentences of the notes.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { join } from "node:path";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { environment, settingsOf } from "../support/run_support.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import * as Performance from "../support/synthetic_performance.ts";
import {
  ALL_WORLD_ETF,
  json,
  row as holdingsRow,
  SyntheticProviders,
  WORLD_ETF,
} from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";
const BENCHMARK = ALL_WORLD_ETF;
void FILE_ID;

// deno-lint-ignore no-explicit-any
type Json = any;

class Scoreboard implements Disposable {
  readonly temp = new TempFolder();
  /** The holdings answer for the benchmark fund instead of the synthetic one; null for the synthetic answer. */
  benchmarkHoldings: string | null = null;
  /** Funds the provider has no holdings for. */
  readonly withoutHoldings = new Set<string>();
  readonly #providers: SyntheticProviders[] = [];

  /** One run; the requests to PP and to the providers are recorded in `requests`. Returns the page data. */
  async run(pp: FakePpServer, extra: Record<string, string>, requests: string[]): Promise<Json> {
    const env: Record<string, string> = {
      [LensConfig.PP_URL]: pp.baseUrl(),
      [LensConfig.PP_TOKEN]: TOKEN,
      [LensConfig.EULERPOOL_API_KEY]: KEY,
      [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
      [LensConfig.CACHE_DIR]: join(this.temp.root, "cache"),
      [LensConfig.OUTPUT_DIR]: join(this.temp.root, "out"),
      [LensConfig.BENCHMARK]: BENCHMARK,
      ...extra,
    };
    const providers = new SyntheticProviders();
    this.#providers.push(providers);
    const inner = Performance.withBenchmark(
      providers.get,
      env[LensConfig.BENCHMARK] === LensConfig.NO_BENCHMARK ? BENCHMARK : env[LensConfig.BENCHMARK],
    );
    const http: HttpGet = (url, headers) => {
      requests.push(url.pathname + url.search);
      if ([...this.withoutHoldings].some((isin) => url.pathname.endsWith("/etf/holdings/" + isin))) {
        return Promise.resolve(json(404, ""));
      }
      if (this.benchmarkHoldings != null && url.pathname.endsWith("/etf/holdings/" + env[LensConfig.BENCHMARK])) {
        return Promise.resolve(json(200, this.benchmarkHoldings));
      }
      return inner(url, headers);
    };
    await new LensRun(settingsOf(env, this.temp.root), environment(http, "2026-07-20T08:00:00Z")).run();
    return JSON.parse(Deno.readTextFileSync(join(this.temp.root, "out", PageDataWriter.FILE)));
  }

  async standard(extra: Record<string, string>, requests: string[]): Promise<Json> {
    await using pp = new FakePpServer(TOKEN).serveStandard();
    Performance.serve(pp, 6);
    return await this.run(pp, extra, requests);
  }

  [Symbol.dispose](): void {
    this.temp[Symbol.dispose]();
  }

  async settled(): Promise<void> {
    for (const p of this.#providers) await p.settled();
  }
}

const holdingsOf = (requests: string[], isin: string) =>
  requests.filter((p) => p.endsWith("/etf/holdings/" + isin)).length;

const bets = (data: Json): Json => {
  const found = data.strategy.bets;
  assert(found != null, "no scoreboard of bets");
  return found;
};

const rowOf = (card: Json, name: string): Json => {
  const found = card.rows.find((r: Json) => r.label.includes(name));
  assert(found != null, "no row " + name);
  return found;
};

const memberNames = (card: Json): string[] => card.rows.flatMap((r: Json) => r.members.map((m: Json) => m.name));

Deno.test("BetScoreboardRunTest.testRowsHoldCoreBetsAndTotal", async () => {
  using s = new Scoreboard();
  const card = bets(await s.standard({}, []));
  const rows = card.rows;
  // the core row first, the fund with 70% of its weight in common inside it, then the bets by excess
  assertEquals(rows[0].core, true, "the core row is first");
  assertEquals(rows[0].key, "core");
  const world = rows[0].members.find((m: Json) => m.name === "Synthetic World Equity ETF");
  assertEquals(world.overlap, 0.7, "70% of its weight in common with the benchmark");
  assert(rows.some((r: Json) => r.label.includes("Synthetic German Share")));
  assert(rows.some((r: Json) => r.label.includes("Synthetic Holding 5")));
  const bet = rows.filter((r: Json) => !r.core && r.key !== "total");
  assertEquals(
    bet.map((r: Json) => r.moneyExcess),
    bet.map((r: Json) => r.moneyExcess).toSorted((a: number, b: number) => a - b),
  );
  assertEquals(card.total.key, "total");
  // the months a row was held throughout are too few for a verdict in the synthetic history
  assertEquals(rowOf(card, "Synthetic German Share").verdict.kind, "TOO_SHORT");
  await s.settled();
});

Deno.test("BetScoreboardRunTest.testSoldInstrumentIsMarked", async () => {
  using s = new Scoreboard();
  const card = bets(await s.standard({}, []));
  assertEquals(rowOf(card, "Synthetic Holding 6").sold, true);
  assertEquals(rowOf(card, "Synthetic German Share").sold, false);
});

Deno.test("BetScoreboardRunTest.testLeftOutInstrumentIsNamedInTheNote", async () => {
  using s = new Scoreboard();
  // moved to phase 6: the sentences of the note; the data holds the reason, the count and the share of the value
  const card = bets(await s.standard({}, []));
  assertEquals(card.leftOut, { INCOMPLETE_TRADES: 1 }, "left out: 1 instrument for incomplete trade data");
  assert(card.coverage > 0 && card.coverage < 1, "the share of the value in your instruments that is compared");
});

Deno.test("BetScoreboardRunTest.testTotalEqualsTheLeadCard", async () => {
  using s = new Scoreboard();
  const data = await s.standard({}, []);
  const card = bets(data);
  // the lead card says "Behind the benchmark by EUR x": the money difference before taxes since the first trade
  const lead = data.periods.find((p: Json) => p.kind === "SINCE_FIRST_TRADE").compare.beforeTax.difference;
  assert(lead < 0);
  assertEquals(card.total.moneyExcess, lead);
});

Deno.test("BetScoreboardRunTest.testBenchmarkCompositionIsRequestedOnceAndKept", async () => {
  using s = new Scoreboard();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6);
  const first: string[] = [];
  await s.run(pp, {}, first);
  assertEquals(holdingsOf(first, BENCHMARK), 1);
  // another run on the same cache: the composition comes from the store
  const second: string[] = [];
  const data = await s.run(pp, { [LensConfig.LIMIT_COMPANY]: "30" }, second);
  assertEquals(holdingsOf(second, BENCHMARK), 0);
  assertEquals(bets(data).rows[0].members.find((m: Json) => m.overlap != null).overlap, 0.7);
  await s.settled();
});

Deno.test("BetScoreboardRunTest.testCoreSettingReplacesTheOverlapMeasure", async () => {
  using s = new Scoreboard();
  const card = bets(await s.standard({ [LensConfig.CORE]: "XX0000000002" }, []));
  assertFalse(memberNames(card).length === 0);
  assertEquals(card.coreNamed, true);
  assertFalse(
    card.rows.flatMap((r: Json) => r.members).some((m: Json) => m.overlap != null),
    "in common with the benchmark",
  );
  // moved to phase 6: the word "Core" of the note that explains a named core; the data says the core is named
});

Deno.test("BetScoreboardRunTest.testMissingBenchmarkCompositionIsNamed", async () => {
  using s = new Scoreboard();
  // the benchmark ISIN has no holdings at the provider: every fund counts as a bet and the card says so
  const card = bets(await s.standard({ [LensConfig.BENCHMARK]: "XX0000000010" }, []));
  assertEquals(card.benchmarkMissing, true, "holdings were not available");
  // moved to phase 6: the sentence that names LENS_CORE
});

Deno.test("BetScoreboardRunTest.testOneInstrumentReadPerIntervalAndGetOnly", async () => {
  using s = new Scoreboard();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6);
  const requests: string[] = [];
  await s.run(pp, {}, requests);
  const reads = requests.filter((p) =>
    p.includes("/performance/instruments") && p.includes("metrics=valuation,timeWeighted")
  );
  assert(reads.length > 0);
  // one GET per interval: no interval is read twice
  assertEquals(reads.length, new Set(reads).size);
  assert(pp.requests().every((r) => r.method === "GET"));
});

Deno.test("BetScoreboardRunTest.testNoBenchmarkNoCardAndNoReads", async () => {
  using s = new Scoreboard();
  const requests: string[] = [];
  const data = await s.standard({ [LensConfig.BENCHMARK]: LensConfig.NO_BENCHMARK }, requests);
  assertEquals(data.strategy.bets, null, "no card");
  assert(requests.every((p) => !p.includes("metrics=valuation,timeWeighted")));
});

Deno.test("BetScoreboardRunTest.testCardTextHasNoRecommendationWords", async () => {
  using s = new Scoreboard();
  // moved to phase 6: the words of the classic card. The page data holds facts and no words: its labels are names.
  const card = bets(await s.standard({}, []));
  const text = JSON.stringify(card.rows.map((r: Json) => [r.label, r.verdict])).toLowerCase();
  for (
    const word of [
      "buy",
      "sell",
      "reduce",
      "increase",
      "rebalance",
      "should",
      "consider",
      "avoid",
      "recommend",
      "advice",
      "switch",
      "invest",
      "good",
      "bad",
      "poor",
      "best",
      "worst",
      "weak",
      "strong",
    ]
  ) {
    assertFalse(new RegExp(`\\b${word}\\b`).test(text), word);
  }
  assertFalse(text.includes("—"));
});

Deno.test("BetScoreboardRunTest.testCompaniesOnlyTheBenchmarkHoldsCauseNoRequests", async () => {
  using s = new Scoreboard();
  // the benchmark fund holds a company the portfolio holds and two that only it holds
  const fund = "XX0000000010";
  s.benchmarkHoldings = "[" + holdingsRow(fund, "US0378331005", "Apple", "40") + "," +
    holdingsRow(fund, "XX0000000028", "Onlybenchmarka", "30") + "," +
    holdingsRow(fund, "XX0000000036", "Onlybenchmarkb", "30") + "]";
  const requests: string[] = [];
  const card = bets(await s.standard({ [LensConfig.BENCHMARK]: fund }, requests));
  // the one request of the scoreboard: the benchmark's composition
  assertEquals(holdingsOf(requests, fund), 1);
  assert(card.rows[0].members.some((m: Json) => m.overlap != null), "in common with the benchmark");
  // no profile, classification, revenue or register request names a company only the benchmark holds
  for (const request of requests) {
    assertFalse(
      request.includes("XX0000000028") || request.includes("XX0000000036") ||
        request.toLowerCase().includes("onlybenchmark"),
      request,
    );
  }
  await s.settled();
});

Deno.test("BetScoreboardRunTest.testFundWithoutCompositionIsNotComparedAndShowsNoOverlap", async () => {
  using s = new Scoreboard();
  s.withoutHoldings.add(WORLD_ETF);
  const card = bets(await s.standard({}, []));
  // "One fund could not be compared with the benchmark's holdings" (moved to phase 6: the sentence); the data names it
  assertEquals(card.uncompared, ["Synthetic World Equity ETF"]);
  assertFalse(
    card.rows.flatMap((r: Json) => r.members).some((m: Json) =>
      m.overlap != null && m.overlap > 0.0 && m.name.includes("World Equity")
    ),
  );
  // it counts as a bet, not as core
  assertFalse(card.rows[0].members.some((m: Json) => m.name.includes("World Equity")), JSON.stringify(card.rows[0]));
  assert(card.rows.some((r: Json) => r.label.includes("Synthetic World Equity ETF")));
});
