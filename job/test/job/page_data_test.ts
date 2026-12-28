// Port of PageDataTest: the page data next to the page (change add-page-data-contract): written with the page, facts
// without markup, named comparison instruments, no secrets, its schema, golden files and parity with today's page.
//
// The classic page `lens-classic.html` (`PageWriter.classic`) that the Java tests read next to the data is read here too
// (phase 6c), with `PageFigures` (the figures of that page), the parity of those figures with the page data
// (`assertParity`, with its list of known gaps) and the golden files `<name>.figures.txt`. Golden data is compared byte for byte.
import { assert, assertEquals, assertFalse, assertLess, assertNotEquals } from "@std/assert";
import { join } from "node:path";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import { newPageTemplate } from "../../src/job/page_seam.ts";
import { assertGoldenData, assertGoldenText } from "../support/golden.ts";
import { classic } from "../../src/page/page_writer.ts";
import { assertParity, snapshot } from "../support/page_figures.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { RecordedHttp } from "../support/recorded_http.ts";
import { json } from "../support/recording_http.ts";
import { lensRun } from "../support/run_support.ts";
import { pageDataSchema, problems } from "../support/schema_check.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, APPLE, MICROSOFT, row, SyntheticProviders, WORLD_ETF } from "../support/synthetic_providers.ts";

const TOKEN = "synthetic-pp-token-7f3a";
const KEY = "synthetic-provider-key-91c2";
const BENCHMARK = ALL_WORLD_ETF;
const NOW = "2026-07-20T08:00:00Z";

// deno-lint-ignore no-explicit-any
type Json = any;

interface Run {
  /** The classic page `lens-classic.html`, or `index.html` where the run writes no new page. */
  readonly page: string;
  readonly data: string;
  readonly json: Json;
  readonly out: string;
}

async function run(
  temp: TempFolder,
  pp: FakePpServer,
  http: HttpGet,
  extra: Record<string, string> = {},
): Promise<Run> {
  const env = {
    LENS_PP_URL: pp.baseUrl(),
    LENS_PP_TOKEN: TOKEN,
    LENS_EULERPOOL_API_KEY: KEY,
    LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED: "true",
    LENS_CACHE_DIR: join(temp.root, "cache"),
    LENS_OUTPUT_DIR: join(temp.root, "out"),
    ...extra,
  };
  await lensRun(env, temp.root, http, NOW);
  const out = join(temp.root, "out");
  const data = Deno.readTextFileSync(join(out, PageDataWriter.FILE));
  return { page: Deno.readTextFileSync(classic(out)), data, json: JSON.parse(data), out };
}

/** The standard run; with a recording, its HTTP exchanges are compared with those the Java test recorded. */
async function standard(temp: TempFolder, recording: string | null = null): Promise<Run> {
  await using pp = new FakePpServer(TOKEN).serveStandard();
  return await recorded(temp, recording, pp, new SyntheticProviders().get, {});
}

async function withPerformance(temp: TempFolder, recording: string | null = null): Promise<Run> {
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 20);
  return await recorded(
    temp,
    recording,
    pp,
    Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK),
    { LENS_BENCHMARK: BENCHMARK },
  );
}

async function recorded(
  temp: TempFolder,
  recording: string | null,
  pp: FakePpServer,
  http: HttpGet,
  extra: Record<string, string>,
): Promise<Run> {
  if (recording == null) return await run(temp, pp, http, extra);
  const recorder = new RecordedHttp(http, [TOKEN, KEY]).pp(pp.baseUrl());
  const result = await run(temp, pp, recorder.get, extra);
  recorder.assertRecorded(recording);
  return result;
}

function period(data: Json, kind: string): Json {
  const found = data.periods.find((p: Json) => p.kind === kind);
  if (found == null) throw new Error("no period " + kind);
  return found;
}

/** Scenario "Run writes the page" and "Files after a run". */
Deno.test("PageDataTest.testRunWritesPageDataNextToPage", async () => {
  using temp = new TempFolder();
  const run = await standard(temp);
  assert(exists(join(run.out, "status.json")));
  assertEquals(run.json.generatedAt, "2026-07-20T08:00:00Z");
  assert(run.page.includes('"generatedAt":"2026-07-20T08:00:00Z"'));
  // the new page holds the page data too
  if (newPageTemplate() != null) {
    assert(Deno.readTextFileSync(join(run.out, "index.html")).includes('"generatedAt":"2026-07-20T08:00:00Z"'));
  }
  assertEquals(run.json.schemaVersion, PageDataWriter.SCHEMA_VERSION);
  if (Deno.build.os !== "windows") {
    assertEquals(
      Deno.statSync(classic(run.out)).mode! & 0o777,
      Deno.statSync(join(run.out, PageDataWriter.FILE)).mode! & 0o777,
    );
    // the new page is written the same way
    if (newPageTemplate() != null) {
      assertEquals(
        Deno.statSync(join(run.out, "index.html")).mode! & 0o777,
        Deno.statSync(join(run.out, PageDataWriter.FILE)).mode! & 0o777,
      );
    }
  }
  assertFalse([...Deno.readDirSync(run.out)].some((f) => f.name.endsWith(".tmp")));
});

/** Scenario "Benchmark composition stored": each held company's weight in the benchmark, zero when it holds none. */
Deno.test("PageDataTest.testBenchmarkWeights", async () => {
  using temp = new TempFolder();
  const data = (await withPerformance(temp)).json;
  const weights = new Map<string, number>();
  for (const r of data.lookThrough.COMPANY.rows) if (!("category" in r)) weights.set(r.label, r.benchmarkShare);
  // the synthetic benchmark holds Apple 40 %, Microsoft 35 % and SAP 25 %, and no NVIDIA
  assertEquals(weights.get("Apple"), 0.40);
  assertEquals(weights.get("Microsoft"), 0.35);
  assertEquals(weights.get("NVIDIA"), 0.0);
  const mix = data.benchmarkMix;
  assertEquals(mix.known, 1.0);
  assertEquals(mix.COUNTRY[0].label, "United States");
});

/** Scenario "No benchmark composition": with LENS_CORE the composition is not read, so there are no weights. */
Deno.test("PageDataTest.testNoBenchmarkWeightsWithCore", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 20);
  const data = (await run(temp, pp, Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK), {
    LENS_BENCHMARK: BENCHMARK,
    LENS_CORE: WORLD_ETF,
  })).json;
  assertEquals(data.benchmarkMix, null);
  for (const r of data.lookThrough.COMPANY.rows) if (!("category" in r)) assertEquals(r.benchmarkShare, null);
});

/** Scenario "Only held companies": a benchmark constituent the person does not hold never reaches the page data. */
Deno.test("PageDataTest.testOnlyHeldCompanies", async () => {
  using temp = new TempFolder();
  const benchmark = "IE0000000095";
  const onlyInBenchmark = "US0000000085";
  const providers = new SyntheticProviders();
  const http: HttpGet = (url, headers) =>
    url.pathname === "/api/1/etf/holdings/" + benchmark
      ? Promise.resolve(json(
        200,
        "[" + row(benchmark, APPLE, "Apple", "60") + "," +
          row(benchmark, onlyInBenchmark, "Synthetic Benchmark Only", "40") + "]",
      ))
      : providers.get(url, headers);
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 20);
  const result = await run(temp, pp, Performance.withBenchmark(http, benchmark), { LENS_BENCHMARK: benchmark });
  assertNotEquals(result.json.benchmarkMix, null, "the benchmark composition was not used");
  assertFalse(result.data.includes(onlyInBenchmark));
  assertFalse(result.data.includes("Synthetic Benchmark Only"));
});

/** Requirement "Search identifiers" (change add-company-search): from the fund data and from PP, empty where unknown. */
Deno.test("page data: companies and positions carry the ISINs, symbols and WKNs that are known", async () => {
  using temp = new TempFolder();
  const data = (await standard(temp)).json;
  const company = (label: string) => data.lookThrough.COMPANY.rows.find((r: Json) => r.label === label);
  // held directly (PP: AAPL, 865985) and inside two funds (fund data: APPLE)
  assertEquals(company("Apple").isins, [APPLE]);
  assertEquals(company("Apple").symbols, ["AAPL", "APPLE"]);
  assertEquals(company("Apple").wkns, ["865985"]);
  // only inside funds
  assertEquals(company("Microsoft").symbols, ["MICROSOFT"]);
  assertEquals(company("Microsoft").wkns, []);
  for (const r of data.lookThrough.COMPANY.rows) assertEquals("isins" in r, !("category" in r));
  const position = (name: string) => data.positions.find((p: Json) => p.name === name);
  assertEquals(position("Synthetic World Equity ETF").symbol, "EUNL.DE");
  assertEquals(position("Synthetic US Share").wkn, "865985");
  assertEquals(position("Synthetic Unlisted Note").symbol, null);
});

/** Scenarios "Two share classes" and "No symbol known". */
Deno.test("page data: a company of two listings has both, one without a symbol has none", async () => {
  using temp = new TempFolder();
  const providers = new SyntheticProviders();
  const http: HttpGet = async (url, headers) => {
    if (url.hostname === "api.gleif.org") {
      const asked = decodeURIComponent(url.search);
      // the register names one legal entity for both listings
      return asked.includes(APPLE) || asked.includes(MICROSOFT)
        ? json(
          200,
          '{"meta":{"pagination":{"total":1}},"data":[{"type":"lei-records","id":"SYNTHETICLEI00000001","attributes":' +
            '{"lei":"SYNTHETICLEI00000001","entity":{"legalName":{"name":"Invented"},"legalAddress":{"country":"US"},' +
            '"headquartersAddress":{"country":"US"}}}}]}',
        )
        : json(200, '{"meta":{"pagination":{"total":0}},"data":[]}');
    }
    const answer = await providers.get(url, headers);
    return url.pathname.startsWith("/api/1/etf/holdings/")
      ? { ...answer, body: answer.body.replaceAll('"symbol":"NVIDIA"', '"symbol":null') }
      : answer;
  };
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const data = (await run(temp, pp, http)).json;
  const rows = data.lookThrough.COMPANY.rows.filter((r: Json) => !("category" in r));
  const both = rows.find((r: Json) => r.isins.length === 2);
  assertEquals(both.isins, [APPLE, MICROSOFT]);
  assertEquals(both.symbols, ["AAPL", "APPLE", "MICROSOFT"]);
  assertEquals(rows.find((r: Json) => r.label === "NVIDIA").symbols, []);
});

/**
 * Scenarios "One year", "Requests" (change add-new-page-drove-view): quarters for a year, calendar years for three
 * years, each stretch read once with GET, cut to its period.
 */
Deno.test("PageDataTest.testGapPerStretch", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 20);
  const result = await run(temp, pp, Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK), {
    LENS_BENCHMARK: BENCHMARK,
  });
  const requests = pp.requests();
  assert(requests.every((r) => r.method === "GET"));
  const queries = requests.filter((r) => r.path.split("?")[0].endsWith("/performance")).map((r) =>
    r.path.split("?")[1]
  );
  assertEquals(new Set(queries).size, queries.length, "a performance window was read twice");

  const year = period(result.json, "ONE_YEAR").compare.stretches;
  assertEquals(year.length, 5);
  assertEquals(year[0].opening, "2025-07-20");
  assertEquals(year[0].closing, "2025-09-30");
  assertEquals(year[4].closing, "2026-07-20");
  const three = period(result.json, "THREE_YEARS").compare.stretches;
  assertEquals(three.length, 4);
  for (const periodKind of ["ONE_YEAR", "THREE_YEARS"]) {
    for (const s of period(result.json, periodKind).compare.stretches) {
      assertEquals(s.kind, periodKind === "ONE_YEAR" ? "QUARTER" : "YEAR");
      const query = `openingDate=${s.opening}&closingDate=${s.closing}`;
      assert(queries.some((q) => q.startsWith(query)), "not read: " + query);
    }
  }
});

/** Scenario "Stretch not answered": the run succeeds, the stretch is missing, the others are marked partial. */
Deno.test("PageDataTest.testStretchNotAnswered", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 20);
  pp.answer(
    `/v1/files/${FILE_ID}/performance?openingDate=2025-09-30&closingDate=2025-12-31&reportingCurrency=EUR&costMethod=fifo`,
    500,
    "{}",
  );
  const result = await run(temp, pp, Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK), {
    LENS_BENCHMARK: BENCHMARK,
  });
  const year = period(result.json, "ONE_YEAR").compare.stretches;
  assertEquals(year.length, 4);
  for (const e of year) {
    assertNotEquals(e.opening, "2025-09-30");
    assert(e.partial);
  }
  assertEquals(period(result.json, "YEAR_TO_DATE").compare.stretches.length, 3);
});

/**
 * Scenarios "Classic page beside it" and "No web build" (change switch-to-new-page): the new page as index.html and
 * today's page as lens-classic.html exactly when the build has the new page, and never a lens-next.html.
 */
Deno.test("PageDataTest.testNewPageAndClassicPage", async () => {
  using temp = new TempFolder();
  const out = join(temp.root, "out");
  Deno.mkdirSync(out, { recursive: true });
  Deno.writeTextFileSync(join(out, PageDataWriter.PREVIEW_PAGE), "left over");
  const run = await standard(temp);
  const built = newPageTemplate() != null;
  const index = Deno.readTextFileSync(join(out, "index.html"));
  assertFalse(exists(join(out, PageDataWriter.PREVIEW_PAGE)));
  assertEquals(exists(join(out, "lens-classic.html")), built);
  // the classic page links to the new page only when it is beside it
  assertEquals(run.page.includes('href="index.html"'), built);
  if (built) {
    assert(index.includes('id="lens-data"'));
    assert(index.includes('"generatedAt":"2026-07-20T08:00:00Z"'));
    assertFalse(index.includes(TOKEN));
    assert(run.page.includes("2026-07-20T08:00:00Z"));
  } else {
    assertEquals(index, run.page);
  }
  assert(exists(join(out, PageDataWriter.FILE)));
});

Deno.test("PageDataTest.testNoSecrets", async () => {
  using temp = new TempFolder();
  const run = await withPerformance(temp);
  assertFalse(run.data.includes(TOKEN));
  assertFalse(run.data.includes(KEY));
  assertFalse(run.data.includes(temp.root));
});

/** Scenario "A return": facts, not markup or wording. */
Deno.test("PageDataTest.testFactsNotMarkup", async () => {
  using temp = new TempFolder();
  const run = await withPerformance(temp);
  const formatted = /^[+−-]?[\d,]+(\.\d+)?\s?(%|pp)$|^(EUR|USD) [\d,]/;
  const strings = (element: Json) => {
    if (typeof element === "string") {
      assertFalse(element.includes("<"), "markup in the page data: " + element);
      assertFalse(formatted.test(element), "formatted figure in the page data: " + element);
    } else if (Array.isArray(element)) element.forEach(strings);
    else if (element !== null && typeof element === "object") Object.values(element).forEach(strings);
  };
  strings(run.json);
  // a return is a fraction: the page shows the YTD return as a percentage of this number
  const ytd = run.json.performance.results[0].performance.ttwror;
  assertLess(Math.abs(ytd), 1);
});

/** Scenario "Benchmark". */
Deno.test("PageDataTest.testNamedComparisons", async () => {
  using temp = new TempFolder();
  const comparisons = (await withPerformance(temp)).json.comparisons;
  const benchmark = comparisons[0];
  assertEquals(benchmark.role, "benchmark");
  assertEquals(benchmark.isin, BENCHMARK);
  assertNotEquals(benchmark.name, null, "the benchmark has its fund's name");
});

/** Scenario "Output passes the schema", golden files and parity for the standard synthetic portfolio. */
Deno.test("PageDataTest.testStandardPortfolio", async () => {
  using temp = new TempFolder();
  const run = await standard(temp, "standard");
  assertEquals(problems(pageDataSchema(), run.json), []);
  assertGoldenData("standard", run.data);
  assertGoldenText("standard.figures.txt", snapshot(run.page));
  assertParity(run.page, run.data);
});

/** The same for a synthetic portfolio with performance, benchmark and strategy. */
Deno.test("PageDataTest.testPortfolioWithPerformance", async () => {
  using temp = new TempFolder();
  const run = await withPerformance(temp, "performance");
  assertEquals(problems(pageDataSchema(), run.json), []);
  assertGoldenData("performance", run.data);
  assertGoldenText("performance.figures.txt", snapshot(run.page));
  assertParity(run.page, run.data);
});
