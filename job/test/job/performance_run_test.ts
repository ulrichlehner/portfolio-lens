// Port of PerformanceRunTest: performance and benchmark in whole runs: read only on recalculation, isolated failures,
// status and log. Every test of the class is ported, and no assertion moves to phase 6 (the class reads no page).
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import * as ExitStatus from "../../src/job/exit_status.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { Failure } from "../../src/job/lens_run.ts";
import { run as mainRun } from "../../src/main.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { readFixture } from "../support/fixtures.ts";
import { environment, LogCapture, plusMinutes, settingsOf } from "../support/run_support.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";
const BENCHMARK_ISIN = ALL_WORLD_ETF;
const FILE = "/v1/files/" + FILE_ID;

/** What the run asks for the "Today" view alone (change add-today-view). */
const TODAY = /\/holdings\?date=|&taxesAndFees=included&|&metrics=valuation,gains,income,expenses$/;

const PERFORMANCE = `
{"openingDate":"2025-12-31","closingDate":"2026-07-20","reportingCurrency":"EUR",
 "costMethod":"fifo","ttwror":0.0537,"irr":null,
 "breakdown":{"openingValue":{"value":1000,"currency":"EUR"},
   "unrealizedCapitalGains":{"value":40,"currency":"EUR"},
   "realizedCapitalGains":{"value":10,"currency":"EUR"},
   "income":{"value":5,"currency":"EUR"},"fees":{"value":-2,"currency":"EUR"},
   "taxes":{"value":-3,"currency":"EUR"},"currencyGains":{"value":1,"currency":"EUR"},
   "netDeposits":{"value":100,"currency":"EUR"},
   "closingValue":{"value":1151.77,"currency":"EUR"}}}`;

const INSTRUMENTS = `
{"openingDate":"2025-12-31","closingDate":"2026-07-20","reportingCurrency":"EUR",
 "items":[
  {"uuid":"00000000-0000-4000-8000-000000000001","name":"Zebra Holding One","currencyCode":"EUR",
   "valuation":{"shares":2.5,"openingValue":{"value":100,"currency":"EUR"},
     "closingValue":{"value":120,"currency":"EUR"},"periodCostBasis":{"value":90,"currency":"EUR"}},
   "gains":{"realizedCapitalGains":{"value":1,"currency":"EUR"},
     "realizedCurrencyComponent":{"value":0.5,"currency":"EUR"},
     "unrealizedCapitalGains":{"value":30,"currency":"EUR"},
     "unrealizedCurrencyComponent":{"value":2,"currency":"EUR"}},
   "income":{"dividends":{"value":4,"currency":"EUR"},"dividendCount":2},
   "expenses":{"fees":{"value":1,"currency":"EUR"},"taxes":{"value":2,"currency":"EUR"}},
   "moneyWeighted":{"irr":null},
   "timeWeighted":{"ttwror":0.2,"ttwrorAnnualized":null},
   "risk":{"volatility":0.1,"semiVolatility":null,"maxDrawdown":0.05,"longestDrawdownDays":12}},
  {"uuid":"00000000-0000-4000-8000-000000000002","name":"Yak Holding Two","currencyCode":"EUR"}]}`;

const TRADES = `
{"reportingCurrency":"EUR","valuationDate":"2026-07-20","grouping":"per-lot","warnings":[
  {"instrument":{"uuid":"u-9","name":"Quokka Warned","currencyCode":null},"code":"c","message":"x"}],
 "items":[
  {"status":"open","direction":"long",
   "instrument":{"uuid":"00000000-0000-4000-8000-000000000001","name":"Zebra Holding One","currencyCode":"EUR"},
   "start":"2024-03-04T00:00:00","end":null,"shares":10,
   "entryValue":{"value":1000,"currency":"EUR"},"exitValue":{"value":1300,"currency":"EUR"},
   "profitLoss":{"value":300,"currency":"EUR"},"holdingPeriodDays":624,"irr":0.1,"return":0.3}]}`;

const NO_TRADES =
  `{"reportingCurrency":"EUR","valuationDate":"2026-07-20","grouping":"per-lot","warnings":[],"items":[]}`;

class Fixture implements AsyncDisposable {
  readonly temp = new TempFolder();
  readonly pp = new FakePpServer(TOKEN).serveStandard();
  readonly http = new SyntheticProviders();
  readonly log = new LogCapture(true);
  now = "2026-07-20T08:00:00Z";

  constructor() {
    this.servePerformance(TRADES);
  }

  servePerformance(trades: string): void {
    this.pp.answerPath(FILE + "/trades", 200, trades).answerPath(FILE + "/performance", 200, PERFORMANCE)
      .answerPath(FILE + "/performance/instruments", 200, INSTRUMENTS);
  }

  /** Without an ISIN the benchmark is turned off, so these runs make no benchmark request. */
  env(benchmark: string | null): Record<string, string> {
    return {
      [LensConfig.PP_URL]: this.pp.baseUrl(),
      [LensConfig.PP_TOKEN]: TOKEN,
      [LensConfig.CACHE_DIR]: join(this.temp.root, "cache"),
      [LensConfig.OUTPUT_DIR]: join(this.temp.root, "out"),
      [LensConfig.EULERPOOL_API_KEY]: KEY,
      [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
      [LensConfig.BENCHMARK]: benchmark ?? LensConfig.NO_BENCHMARK,
    };
  }

  run(env: Record<string, string>) {
    return new LensRun(settingsOf(env, this.temp.root), environment(this.http.get, this.now)).run();
  }

  statusText(): string {
    return Deno.readTextFileSync(join(this.temp.root, "out/status.json"));
  }

  // deno-lint-ignore no-explicit-any
  status(): any {
    return JSON.parse(this.statusText());
  }

  /** The requests of the "Today" view (change add-today-view) are counted on their own. */
  todayRequests(suffix: string): number {
    return this.#requests(suffix).filter((r) => TODAY.test(r.path)).length;
  }

  ppRequests(suffix: string): number {
    return this.#requests(suffix).filter((r) => !TODAY.test(r.path)).length;
  }

  #requests(suffix: string) {
    return this.pp.requests().filter((r) => r.path.split("?")[0].endsWith(suffix));
  }

  async check(env: Record<string, string>): Promise<{ status: number; text: string }> {
    let text = "";
    const status = await mainRun(
      ["check"],
      new Map(Object.entries(env)),
      this.temp.root,
      { print: (t) => text += t },
      environment(this.http.get, this.now),
    );
    return { status, text };
  }

  async [Symbol.asyncDispose](): Promise<void> {
    this.log[Symbol.dispose]();
    await this.pp[Symbol.asyncDispose]();
    await this.http.settled();
    this.temp[Symbol.dispose]();
  }
}

Deno.test("PerformanceRunTest.testRecalculatingRunReadsEachPeriodOnceAndReportsInStatusAndLog", async () => {
  await using f = new Fixture();
  assertEquals(await f.run(f.env(BENCHMARK_ISIN)), "WRITTEN");

  // the first trade is in 2024: year to date, 1 year, 2 years and since first trade, but not 3, 5 or 10 years
  assertEquals(f.ppRequests("/trades"), 1);
  // the benchmark is unavailable, so no yearly requests for the Strategy view
  assertEquals(f.ppRequests("/performance"), 4);
  // and the dividends of the ten quarters since the first trade, for the yearly return of "Today"
  assertEquals(f.ppRequests("/performance/instruments"), 4 + 10);
  assert(Deno.statSync(join(f.temp.root, "cache/benchmark")).isDirectory);

  const status = f.status();
  assertEquals(status.performance.state, "ok");
  assertEquals(JSON.stringify(status.performance.periods), '["ytd","1y","2y","max"]');
  assertEquals(status.performance.tradeWarnings, 1);
  assertEquals(status.benchmark.state, "unavailable");
  assert("reason" in status.benchmark);
  // gold has no prices either and does not stop the run (change lead-chart-and-gold)
  assertEquals(status.gold.state, "unavailable");
  assert(Deno.statSync(join(f.temp.root, "cache/gold")).isDirectory);
  assertEquals(status.result, "written");

  const lines = f.log.lines().filter((l) => l.includes("performance:"));
  assertEquals(lines, [
    "INFO performance: 4 periods evaluated, 2 instruments, 1 trade warnings, benchmark unavailable",
  ]);
});

Deno.test("PerformanceRunTest.testStatusAndLogHoldNoAmountsReturnsNamesOrIsin", async () => {
  await using f = new Fixture();
  await f.run(f.env(BENCHMARK_ISIN));
  const text = f.statusText() + f.log.lines().join("\n");
  for (const secret of [BENCHMARK_ISIN, "Zebra", "Yak", "Quokka", "1151", "0.0537", "0.2", "1000", "KEY", KEY, TOKEN]) {
    if (secret !== "KEY") assertFalse(text.includes(secret), secret);
  }
});

Deno.test("PerformanceRunTest.testSignalsAddNoRequestsToPpOrProvider", async () => {
  await using f = new Fixture();
  assertEquals(await f.run(f.env(null)), "WRITTEN");

  // the requests that performance and look-through need; the signal evaluation adds none
  const known = [
    "/v1/version",
    "/v1/files",
    "/holdings",
    "/instruments",
    "/trades",
    "/performance",
    "/performance/instruments",
  ];
  const ppPaths = f.pp.requests().map((r) => r.path.split("?")[0]);
  assert(ppPaths.every((path) => known.some((k) => path.endsWith(k))), String(ppPaths));
  assertEquals(f.ppRequests("/trades"), 1);
  // no benchmark, so no yearly requests for the Strategy view
  assertEquals(f.ppRequests("/performance"), 4);
  // and the dividends of the ten quarters since the first trade, for the yearly return of "Today"
  assertEquals(f.ppRequests("/performance/instruments"), 4 + 10);
  // "Today" reads the trades once more, with taxes and fees, and the gains once per period
  assertEquals(f.todayRequests("/trades"), 1);
  assertEquals(f.todayRequests("/performance/instruments"), 6);
  assert(f.pp.requests().every((r) => r.method === "GET"));
  assert(f.http.requests().map((r) => r.url.hostname).every((h) => h === "api.eulerpool.com" || h === "api.gleif.org"));
  // no benchmark is configured, so no price request at all
  assert(
    f.http.requests().every((r) => !r.url.pathname.includes("price")),
    String(f.http.requests().map((r) => r.url)),
  );
});

Deno.test("PerformanceRunTest.testStatusHasSignalsPerKindAndSkippedRunKeepsThem", async () => {
  await using f = new Fixture();
  await f.run(f.env(null));

  const signals = f.status().signals;
  assertEquals(signals.state, "ok");
  const kinds = signals.kinds;
  assertEquals(Object.keys(kinds).length, 8);
  const benchmark = kinds["behind-benchmark"];
  assertEquals(benchmark.evaluated, false);
  assertEquals(benchmark.reason, "no-benchmark");
  assertEquals(benchmark.count, 0);
  const small = kinds["small-position"];
  assertEquals(small.evaluated, true);
  assertFalse("reason" in small);
  assert("count" in small);
  const before = JSON.stringify(signals);

  const text = f.statusText() + f.log.lines().join("\n");
  for (const secret of ["Zebra", "Yak", "Quokka", "00000000-0000", "1151", "0.0537", "1000"]) {
    assertFalse(text.includes(secret), secret);
  }
  const lines = f.log.lines().filter((l) => l.includes("signals:"));
  assertEquals(lines.length, 1, String(lines));
  assert(lines[0].startsWith("INFO signals: behind-benchmark 0 "), lines[0]);
  assert(lines[0].endsWith(" kinds not evaluated"), lines[0]);

  f.now = plusMinutes(f.now, 5);
  assertEquals(await f.run(f.env(null)), "SKIPPED");
  assertEquals(JSON.stringify(f.status().signals), before);
});

Deno.test("PerformanceRunTest.testFailedPerformanceStillListsAllKindsAsNotEvaluated", async () => {
  await using f = new Fixture();
  f.pp.answerPath(FILE + "/performance", 500, "{}");

  await f.run(f.env(null));

  const kinds = f.status().signals.kinds;
  assertEquals(Object.keys(kinds).length, 8);
  assertEquals(kinds["lot-at-loss"].reason, "no-trades");
});

Deno.test("PerformanceRunTest.testSkippedRunSendsNoPerformanceOrTradeRequest", async () => {
  await using f = new Fixture();
  await f.run(f.env(null));
  const performance = f.ppRequests("/performance");
  const instruments = f.ppRequests("/performance/instruments");
  const trades = f.ppRequests("/trades");
  assert(performance > 0 && trades > 0);
  f.now = plusMinutes(f.now, 5);

  assertEquals(await f.run(f.env(null)), "SKIPPED");
  assertEquals(f.ppRequests("/performance"), performance);
  assertEquals(f.ppRequests("/performance/instruments"), instruments);
  assertEquals(f.ppRequests("/trades"), trades);
});

Deno.test("PerformanceRunTest.testFailingPerformanceEndpointStillWritesThePage", async () => {
  await using f = new Fixture();
  f.pp.answerPath(FILE + "/performance", 500, "{}");

  assertEquals(await f.run(f.env(null)), "WRITTEN");

  assert(exists(join(f.temp.root, "out/index.html")));
  const status = f.status();
  assertEquals(status.result, "written");
  assertEquals(status.performance.state, "failed");
  assert(status.performance.reason.includes("http-error"));
  assertEquals(status.performance.periods.length, 0);
  assertEquals(status.benchmark.state, "not-configured");
  // without a benchmark no gold prices are requested
  assertEquals(status.gold.state, "not-configured");
});

Deno.test("PerformanceRunTest.testUnauthorizedPerformanceKeepsTheExitStatus", async () => {
  await using f = new Fixture();
  f.pp.answerPath(FILE + "/performance", 401, readFixture("pp/problem-401.json"));

  let failure: unknown = null;
  try {
    await f.run(f.env(null));
  } catch (e) {
    failure = e;
  }
  assert(failure instanceof Failure);
  assertEquals(failure.exitStatus, ExitStatus.UNAVAILABLE);
  assertEquals(f.status().result, "failed");
});

Deno.test("PerformanceRunTest.testFileWithoutTradesHasNoPeriods", async () => {
  await using f = new Fixture();
  f.servePerformance(NO_TRADES);

  assertEquals(await f.run(f.env(null)), "WRITTEN");

  assertEquals(f.ppRequests("/performance"), 0);
  const performance = f.status().performance;
  assertEquals(performance.state, "no-trades");
  assertEquals(performance.periods.length, 0);
});

Deno.test("PerformanceRunTest.testCheckWithBenchmarkButWithoutKeyNamesBothNeeds", async () => {
  await using f = new Fixture();
  const env = f.env("IE00B4L5Y983");
  delete env[LensConfig.EULERPOOL_API_KEY];
  delete env[LensConfig.LOCAL_STORAGE_CONFIRMED];

  const { status, text } = await f.check(env);

  assertEquals(status, ExitStatus.OK);
  assertStringIncludes(text, "Benchmark: configured, ISIN well-formed");
  assertStringIncludes(text, "needs a provider key and " + LensConfig.LOCAL_STORAGE_CONFIRMED);
  assertFalse(text.includes("IE00B4L5Y983"), text);
  assertEquals(f.http.requests().length, 0, "check makes no provider request");
});

Deno.test("PerformanceRunTest.testCheckReportsNoBenchmark", async () => {
  await using f = new Fixture();
  const env = f.env(null);
  env[LensConfig.LIMIT_TRACKING_ERROR] = "5";
  const { status, text } = await f.check(env);
  assertEquals(status, ExitStatus.OK);
  assertStringIncludes(text, "Benchmark: turned off with LENS_BENCHMARK=none");
  assertStringIncludes(
    text,
    "Risk limits: drawdown not set (LENS_LIMIT_DRAWDOWN), tracking error 5%, company not set (LENS_LIMIT_COMPANY)",
  );
});

Deno.test("PerformanceRunTest.testCheckReportsTheDefaultBenchmark", async () => {
  await using f = new Fixture();
  const env = f.env(null);
  delete env[LensConfig.BENCHMARK];
  const { status, text } = await f.check(env);
  assertEquals(status, ExitStatus.OK);
  assertStringIncludes(text, "Benchmark: default " + LensConfig.DEFAULT_BENCHMARK);
  // the tax rate's source, without values (spec "Tax rate setting")
  assertStringIncludes(text, "Tax rate: inferred from the bookings");
  // change risk-budget, spec "Check command": the limits that are set and those that are not
  assertStringIncludes(
    text,
    "Risk limits: drawdown not set (LENS_LIMIT_DRAWDOWN), tracking error not set (LENS_LIMIT_TRACKING_ERROR), " +
      "company not set (LENS_LIMIT_COMPANY)",
  );
  assertEquals(f.http.requests().length, 0, "check makes no provider request");
});

Deno.test("PerformanceRunTest.testCheckRejectsMalformedIsinByName", async () => {
  await using f = new Fixture();
  const { status } = await f.check(f.env("IE00BK5BQT8" + "1"));
  assertEquals(status, ExitStatus.CONFIG);
  assert(f.log.lines().some((l) => l.includes(LensConfig.BENCHMARK) && l.includes("ISIN")), String(f.log.lines()));
  assertEquals(f.http.requests().length, 0);
});
