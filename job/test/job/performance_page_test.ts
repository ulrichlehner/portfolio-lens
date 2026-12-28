// Port of PerformancePageTest: the Performance section of the page, written by whole runs on invented data.
// Java regex and String idioms are mapped as follows: `replace(CharSequence, ...)` is `replaceAll`, `split(x)` drops
// trailing empty strings (`javaSplit`), BigDecimal is `Dec`, and a test's `@TempDir` is a `TempFolder`.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { join } from "node:path";
import { Dec } from "../../src/core/decimal.ts";
import { IoError } from "../../src/http/io_error.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { format } from "../../src/page/message_format.ts";
import { classic } from "../../src/page/page_writer.ts";
import * as Texts from "../../src/page/texts.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { between, expanded, occurrences } from "../support/page_run.ts";
import { lensRun } from "../support/run_support.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";
import { stripTags, withoutScripts, withoutStyles } from "../support/html_text.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";
const BENCHMARK = ALL_WORLD_ETF;
const FILE = "/v1/files/" + FILE_ID;
const ELEMENT = /<[a-zA-Z]/g;
const NOW = "2026-07-20T08:00:00Z";

interface RunOptions {
  readonly benchmark?: boolean;
  readonly extra?: Record<string, string>;
  readonly http?: HttpGet;
  readonly now?: string;
}

/** One run on `pp`; the text of the classic page. Without `http` the synthetic providers (and the benchmark) answer. */
async function run(temp: TempFolder, pp: FakePpServer, options: RunOptions = {}): Promise<string> {
  const benchmark = options.benchmark ?? true;
  const env: Record<string, string> = {
    [LensConfig.PP_URL]: pp.baseUrl(),
    [LensConfig.PP_TOKEN]: TOKEN,
    [LensConfig.EULERPOOL_API_KEY]: KEY,
    [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
    [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
    [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
    [LensConfig.BENCHMARK]: benchmark ? BENCHMARK : LensConfig.NO_BENCHMARK,
    ...options.extra,
  };
  const http = options.http ??
    (benchmark ? Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK) : new SyntheticProviders().get);
  await lensRun(env, temp.root, http, options.now ?? NOW);
  return Deno.readTextFileSync(classic(join(temp.root, "out")));
}

async function page(temp: TempFolder, instruments: number, benchmark: boolean): Promise<string> {
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, instruments);
  return await run(temp, pp, { benchmark });
}

const review = (page: string) => between(page, '<section id="review"', '<section id="exposure"');
const performance = (page: string) => between(expanded(page), '<section id="performance"', '<section id="strategy"');
const strategy = (page: string) => between(page, '<section id="strategy"', '<section id="review"');
const overview = (page: string) => between(expanded(page), '<section id="overview"', '<section id="performance"');

/** The periods of the synthetic portfolio that are available; 5 and 10 years start before its first trade. */
const PERIODS = ["YEAR_TO_DATE", "ONE_YEAR", "TWO_YEARS", "THREE_YEARS", "SINCE_FIRST_TRADE"];

const css = (page: string) => page.substring(page.indexOf("<style>") + 7, page.indexOf("</style>"));

/** `String.split(x)` of Java: trailing empty strings are dropped. */
function javaSplit(text: string, separator: string): string[] {
  const parts = text.split(separator);
  while (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  return parts;
}

const quote = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One period's variant of the stacked panel. */
function variant(section: string, kind: string): string {
  const start = new RegExp(`<div class="variant( current)?" data-period="${kind}">`).exec(section);
  assert(start !== null, kind);
  const next = section.indexOf('<div class="variant', start.index + start[0].length);
  return section.substring(start.index, next >= 0 ? next : section.length);
}

/** One variant of a sub-tab: the period given, or the open lots, which have none. */
function sub(section: string, name: string, kind: string): string {
  const start = new RegExp(
    `<div class="variant( current)?" data-sub="${name}"` + (name === "lots" ? ">" : ` data-period="${kind}">`),
  ).exec(section);
  assert(start !== null, name + " " + kind);
  const next = section.indexOf('<div class="variant', start.index + start[0].length);
  return section.substring(start.index, next >= 0 ? next : section.length);
}

/** A table of the 1 year variant, the default; the open lots do not depend on a period. */
function table(section: string, id: string): string {
  switch (id) {
    case "lots":
      return tableOf(section, id);
    case "bridge":
    case "kinds":
      return tableOf(sub(section, id, "ONE_YEAR"), id);
    default:
      return tableOf(variant(section, "ONE_YEAR"), id);
  }
}

const tableOf = (text: string, id: string) => between(text, `<table class="perf" data-id="${id}"`, "</table>");

/** The rows of the value bridge: class, label and amount. */
function bridgeRows(bridge: string): string[][] {
  const rows: string[][] = [];
  for (const tr of bridge.matchAll(/<tr( class="([a-z]+)")?>([\s\S]*?)<\/tr>/g)) {
    const cells = [tr[2] === undefined ? "" : tr[2]];
    for (const td of tr[3].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)) cells.push(stripTags(td[1]).trim());
    if (cells.length > 1) rows.push(cells);
  }
  return rows;
}

function rows(table: string): string[][] {
  const out: string[][] = [];
  for (const tr of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells: string[] = [];
    for (const td of tr[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)) cells.push(stripTags(td[1]).trim());
    if (cells.length > 0) out.push(cells);
  }
  return out;
}

/** The rows of a table without its opened detail rows and group headings. */
const dataRows = (table: string) => rows(table.replace(/<tr class="(detail|group)">[\s\S]*?<\/tr>/g, ""));

const number = (text: string) => new Dec(text.replaceAll("−", "-").replaceAll("+", "").replaceAll(",", ""));

/** The number of instrument requests for income only. */
const incomeRequests = (pp: FakePpServer) =>
  pp.requests().filter((r) => r.path.includes("/performance/instruments?") && r.path.endsWith("&metrics=income"))
    .length;

/** The opening and closing dates of the portfolio performance requests, without the instrument requests. */
function performanceWindows(pp: FakePpServer): (string | null)[][] {
  const out: (string | null)[][] = [];
  for (const r of pp.requests()) {
    const parts = javaSplit(r.path, "?");
    if (!parts[0].endsWith("/performance") || parts.length < 2) continue;
    let from: string | null = null;
    let to: string | null = null;
    for (const q of parts[1].split("&")) {
      if (q.startsWith("openingDate=")) from = q.substring(12);
      if (q.startsWith("closingDate=")) to = q.substring(12);
    }
    out.push([from, to]);
  }
  return out;
}

const days = (from: string, to: string) =>
  (Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86_400_000;

/** A run whose provider requests are counted in `requests` (change risk-budget). */
function counting(requests: string[]): HttpGet {
  const inner = Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK);
  return (url, headers) => {
    requests.push(url.pathname);
    return inner(url, headers);
  };
}

const holdingsOf = (requests: string[], isin: string) =>
  requests.filter((p) => p.endsWith("/etf/holdings/" + isin)).length;

Deno.test("PerformancePageTest.testIntervalsBeforeTaxesChainFromTheFirstTradeOnlyWithABenchmark", async () => {
  // change benchmark-best-practice, design D2: one request per interval, only with benchmark prices
  using temp = new TempFolder();
  let periods: number;
  {
    await using pp = new FakePpServer(TOKEN).serveStandard();
    Performance.serve(pp, 3);
    await run(temp, pp, { benchmark: false });
    periods = performanceWindows(pp).length;
    // change trade-mirror, design D4: no income request without a benchmark
    assertEquals(incomeRequests(pp), 0);
  }
  {
    await using pp = new FakePpServer(TOKEN).serveStandard();
    Performance.serve(pp, 3);
    await run(temp, pp, { benchmark: true });
    const windows = performanceWindows(pp);
    // the stretches of "What drove it?" are read too (change add-new-page-drove-view); an interval is a window
    // that also has its income request
    const income = new Set(
      pp.requests().filter((r) => r.path.endsWith("&metrics=income"))
        .map((r) => r.path.replace(/.*openingDate=([0-9-]+)&closingDate=([0-9-]+).*/, "$1 $2")),
    );
    const intervals = windows.slice(periods).filter((w) => income.has(w[0] + " " + w[1]))
      .sort((a, b) => a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : 0);
    assert(intervals.length > 12, String(intervals.length));
    for (let i = 1; i < intervals.length; i++) {
      assertEquals(intervals[i][0], intervals[i - 1][1], "the intervals chain");
    }
    assertEquals(intervals[intervals.length - 1][1], "2026-07-20");
    // change trade-mirror, design D4: one income request per interval
    assertEquals(incomeRequests(pp), intervals.length);
    for (const w of intervals) assert(days(w[0]!, w[1]!) <= 31, w[0] + " " + w[1]);
  }
});

Deno.test("PerformancePageTest.testComparisonEndsOnTheLastDayWithBenchmarkPrices", async () => {
  // change comparison-date: the valuation date is Monday 2026-07-20, the benchmark prices end on Friday
  using temp = new TempFolder();
  const friday = "2026-07-17";
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6, false, friday);
  const html = await run(temp, pp, {
    http: Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK, friday),
  });
  const windows = performanceWindows(pp);
  assert(windows.length > 12, String(windows.length));
  for (const w of windows) assertFalse(w[1]! > friday, w[0] + " " + w[1]);
  assert(windows.some((w) => w[1] === "2026-07-17"));

  const section = performance(html);
  assert(
    section.includes(
      "Valuation date 2026-07-20 · Compared up to 2026-07-17, the last day with benchmark prices · Cost basis",
    ),
    section,
  );
  const ov = overview(html);
  assert(ov.includes("<dt>Compared up to</dt><dd>2026-07-17, the last day with benchmark prices</dd>"), ov);
});

Deno.test("PerformancePageTest.testComparisonStartsOnTheFirstDayWithBenchmarkPrices", async () => {
  // change comparison-start: the first trade is on 2023-03-06, the benchmark prices start on 2024-01-02
  using temp = new TempFolder();
  const start = "2024-01-02";
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6);
  Performance.serveWindow(pp, 6, start);
  const html = await run(temp, pp, {
    extra: { [LensConfig.GOLD]: LensConfig.NO_BENCHMARK },
    http: Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK, Performance.VALUATION, start),
  });
  // exactly one read of the compared window, with its instruments
  assertEquals(
    pp.requests().filter((r) => r.path.includes(`/performance/instruments?openingDate=${start}&closingDate=2026-07-20`))
      .length,
    1,
  );

  const ov = overview(html);
  const named = "<dt>Compared from</dt><dd>2024-01-02, the first day with benchmark prices; positions held then" +
    " count at their value on that day</dd>";
  assert(ov.includes(named), ov);
  // the drivers compare with the benchmark like the verdict above them, not the total contributions
  assert(ov.includes(Texts.OverviewCostMost) || ov.includes(Texts.OverviewHelpedMost), ov);
  assertFalse(ov.includes(Texts.OverviewLargestLosses), ov);
  assertFalse(ov.includes(Texts.OverviewLargestGains), ov);
  // the ranking below the card is there in every period, also since the first trade
  assertEquals(ov.split(Texts.PerformanceExcessTitle).length, ov.split(Texts.PerformanceContributorsTitle).length);
  // the range opens on the comparison start and says why; the Performance view keeps the whole history
  assert(
    ov.includes(
      '<h3 class="perf-period">Since first trade<span class="perf-range">2024-01-02 to 2026-07-20</span></h3>' +
        '<p class="view-notice">The comparison starts on this day because no benchmark prices exist earlier.</p>',
    ),
    ov,
  );
  const performancePage = performance(html);
  assert(
    performancePage.includes('<h3 class="perf-period">Since first trade<span class="perf-range">2023-'),
    performancePage,
  );
  assert(performancePage.includes(Texts.PerformanceComparisonStartsLater), performancePage);
  const strategyView = strategy(html);
  assert(strategyView.includes(named), strategyView);
  // the Strategy view repeats the since-first-trade card: every lot held on the comparison start enters with
  // its value then; only the instrument with a trade warning is left out (change trade-mirror, D5)
  assert(strategyView.includes("Your purchases, sales and dividends mirrored in the benchmark"), strategyView);
  assert(strategyView.includes("left out: 1 instrument for incomplete trade data"), strategyView);
  assert(strategyView.includes("Extra taxes estimated from 2024-01-02, the comparison start"), strategyView);
  assertFalse(strategyView.includes(Texts.StrategyTaxTitle), strategyView);
});

Deno.test("PerformancePageTest.testComparisonStartIsNotNamedWhenThePricesCoverTheFirstTrade", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6);
  const html = await run(temp, pp, { benchmark: true });
  assertFalse(html.includes("Compared from"));
  assertFalse(html.includes(Texts.OverviewRangeFromBenchmark));
  assertFalse(html.includes(Texts.PerformanceComparisonStartsLater));
  assertFalse(html.includes("Extra taxes estimated from"));
  assertEquals(
    pp.requests().filter((r) => r.path.includes("openingDate=2020-01-01") || r.path.includes("openingDate=2020-01-02"))
      .length,
    0,
  );
});

Deno.test("PerformancePageTest.testComparisonOnTheValuationDateIsNotNamed", async () => {
  using temp = new TempFolder();
  assertFalse((await page(temp, 6, true)).includes("Compared up to"));
});

Deno.test("PerformancePageTest.testSectionOrderAndTopBar", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 12, true);
  const ov = html.indexOf('<section id="overview"');
  const perf = html.indexOf('<section id="performance" class="page-section"><h2>Performance</h2>');
  const rev = html.indexOf('<section id="review"');
  const exposure = html.indexOf('<section id="exposure"');
  const funds = html.indexOf('<section id="funds"');
  const quality = html.indexOf('<section id="quality"');
  assert(ov > 0 && ov < perf && perf < rev && rev < exposure && exposure < funds && funds < quality);
  const nav = between(html, '<nav class="sections"', "</nav>");
  const ids = [...nav.matchAll(/data-view="([a-z]+)"/g)].map((m) => m[1]);
  assertEquals(ids, ["overview", "performance", "strategy", "review", "exposure", "funds", "quality"]);
  assertEquals(occurrences(html, '<section id="performance"'), 1);
  // the period tabs are the toolbar of the Performance view, not of the bar
  const header = between(html, "<header", "</header>");
  assertFalse(header.includes("perf-tabs") || header.includes('role="tab"'));
  assert(performance(html).includes('</details>\n<div class="toolbar needs-js"><div class="tabs" id="perf-tabs"'));
  assertFalse(performance(html).includes('id="grouping"') || performance(html).includes('id="search"'));
});

Deno.test("PerformancePageTest.testWithBenchmarkShowsTheOneYearViewWithoutScripts", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 12, true);
  const section = performance(html);

  // tabs: all four periods are available, 1 year is selected
  assert(
    section.includes(
      'id="perf-tab-ONE_YEAR" data-period="ONE_YEAR" aria-controls="perf-panel" aria-selected="true" tabindex="0"',
    ),
    section,
  );
  for (const kind of ["YEAR_TO_DATE", "TWO_YEARS", "THREE_YEARS", "SINCE_FIRST_TRADE"]) {
    assert(section.includes(`data-period="${kind}" aria-controls="perf-panel" aria-selected="false"`));
  }
  // 5 and 10 years would start before the first trade
  assertEquals(occurrences(between(section, 'id="perf-tabs"', "</div>"), " disabled"), 2);
  assert(section.includes('role="tablist"'));

  // the page without scripts: remove every script, the 1 year figures stay
  const noScript = withoutScripts(html);
  const visible = performance(noScript);
  assert(
    visible.includes('<h3 class="perf-period">1 year<span class="perf-range">2025-07-20 to 2026-07-20'),
    visible,
  );
  assert(
    variant(visible, "ONE_YEAR").includes(
      '<dt>Time-weighted return</dt><dd><span><span class="up">+5.37%</span></span>',
    ),
    visible,
  );
  // the 1 year variant is the visible default; the others are stacked below it in the same cell
  assert(visible.includes('<div class="variant current" data-period="ONE_YEAR">'));
  // without scripts the sub-tab contents follow each other: the 1 year bridge and kinds and the open lots
  assertEquals(occurrences(visible, 'class="variant current"'), 4);
  assert(visible.includes('<div id="perf-panel" class="stack" role="tabpanel"'));
  assert(
    variant(visible, "ONE_YEAR").includes(
      '<dt>Money-weighted return</dt><dd><span><span class="up">+6.10%</span></span>',
    ),
    visible,
  );
  assert(visible.includes("<dt>Performance-driven change</dt>"));
  assert(visible.includes("<dt>Benchmark return</dt>"));
  assert(visible.includes("<dt>Excess return</dt>"));
  // "pp" carries its full name, and the excess names the two returns it comes from
  assert(visible.includes(' <abbr title="percentage points">pp</abbr></span>'));
  assert(
    /<dt>Excess return<\/dt><dd><span><span class="(?:up|down)">[^<]+<abbr[^>]*>pp<\/abbr><\/span><\/span><details class="hint">[\s\S]*?<\/details><small>before taxes: [+−][0-9.]+% vs [+−][0-9.]+%<\/small>/
      .test(visible),
    visible,
  );
  assert(visible.includes('data-id="bridge"'));
  assert(visible.includes('data-id="instruments"'));
  // the rankings are in the Overview
  assertFalse(visible.includes('data-id="contributors"') || visible.includes('data-id="excess"'));
  assert(visible.includes('data-id="kinds"'));
  assert(visible.includes('data-id="lots"'));
  assert(visible.includes("Synthetic Holding 7"));

  // the price-only caveat is reachable by click and keyboard
  assert(
    /<details class="hint"><summary aria-label="Explanation">[^<]*<\/summary><p>The benchmark is measured by price only/
      .test(visible),
  );
  assert(
    visible.includes(
      "Valuation date 2026-07-20 · Cost basis: FIFO, taxes and fees are excluded from it" +
        " · Last benchmark price 2026-07-20 · Trade warnings: 1",
    ),
    visible,
  );
  assert(visible.includes("1 instrument has incomplete lot data; the rows concerned are marked."));
});

Deno.test("PerformancePageTest.testInstrumentTableIsSortedByContributionWithTotalsLast", async () => {
  using temp = new TempFolder();
  const section = performance(await page(temp, 40, true));
  const instruments = table(section, "instruments");
  // the guide marks some names as links to their concept (change add-page-guide)
  const heads = [...instruments.matchAll(/<th[^>]*>(.*?)<\/th>/g)].map((m) => stripTags(m[1]));
  // the figures a reader scans; the others are in the opened row (design D6)
  assertEquals(heads, ["Instrument", "Return", "vs benchmark", "Contribution", "Volatility", "Max drawdown"]);
  assert(
    instruments.includes(
      '<th class="num bara sig" title="Contribution" data-sort="3" tabindex="0" data-dir="desc" aria-sort="descending">Contribution</th>',
    ),
    instruments,
  );
  assert(instruments.startsWith('<table class="perf" data-id="instruments" style="min-width:calc('));
  const kinds = [...instruments.matchAll(/<th class="([^"]*)"/g)].map((m) => m[1]);
  assertEquals(kinds, ["name", "num pct", "num pp sig", "num bara sig", "num pct", "num pct"]);

  // held instruments, sorted by contribution; the sold ones in a group of their own, also sorted
  const main = between(instruments, "<tbody>", "</tbody>");
  const sold = between(instruments, '<tbody class="sold">', "</tbody>");
  assert(
    sold.startsWith('<tbody class="sold"><tr class="group"><td colspan="6">Sold in this period</td></tr>'),
    sold,
  );
  const held = dataRows(main);
  const gone = dataRows(sold);
  assertEquals(held.length + gone.length, 40);
  assertFalse(gone.length === 0);
  for (const list of [held, gone]) {
    for (let i = 1; i < list.length; i++) {
      assert(number(list[i - 1][3]).cmp(number(list[i][3])) >= 0, "descending at " + i);
    }
  }
  for (const row of gone) assert(/^.*sold( \d{4}-\d{2}-\d{2})?.*$/.test(row[0]), row[0]);
  assertFalse(main.includes('<span class="mark">sold'));

  const fixed = rows(between(instruments, '<tbody class="fixed">', "</tbody>"));
  assertEquals(fixed.map((r) => r[0]), ["Cash and other", "Total"]);
  // the total equals the performance-driven change of the bridge
  const bridge = rows(table(section, "bridge"));
  const change = bridge.find((r) => r[0] === "Performance-driven change")!;
  assert(change !== undefined);
  assertEquals(number(change[1]).toFixed(), number(fixed[1][3]).toFixed());
  // every instrument row opens in place to the other figures, one per line
  assertEquals(occurrences(main, '<tr class="detail"><td class="dtext" colspan="6">'), held.length);
  const detail = between(main, '<td class="dtext" colspan="6">', "</td>");
  for (
    const label of [
      "Currency part: ",
      "Dividends: ",
      "Costs: ",
      "Benchmark over the holding window: ",
      "Money excess before taxes: ",
    ]
  ) assert(detail.includes(label), label + detail);
  assertEquals(javaSplit(detail, "\n").length - 1, 4, detail);
  // markers: short holding, incomplete lot data; signals as one count chip in the name cell
  for (const mark of ["short holding", "incomplete lot data"]) {
    assert(instruments.includes(`<span class="mark">${mark}</span>`), mark);
  }
  assert(/<td class="name"[^>]*><a class="chip count" [^>]*>[0-9]+ signals?<\/a>/.test(instruments));
  assertFalse(instruments.includes('class="chips"'));
});

Deno.test("PerformancePageTest.testValueBridgeAddsUpInEveryPeriod", async () => {
  using temp = new TempFolder();
  const section = performance(await page(temp, 30, true));
  const line =
    /<p class="table-unit">EUR ([0-9,.]+) on (\d{4}-\d{2}-\d{2}) → EUR ([0-9,.]+) on (\d{4}-\d{2}-\d{2})<\/p>/;
  for (const kind of PERIODS) {
    const v = sub(section, "bridge", kind);
    // the heading line holds the opening and the closing value with their dates
    const m = line.exec(v);
    assert(m !== null, v);
    const opening = number(m[1]);
    const closing = number(m[3]);
    let deposits: Dec | null = null;
    let change: Dec | null = null;
    let valueChange: Dec | null = null;
    let parts = new Dec(0);
    for (const row of bridgeRows(tableOf(v, "bridge"))) {
      const value = number(row[2]);
      switch (row[0]) {
        case "split":
          deposits = value;
          break;
        case "sub":
          change = value;
          break;
        case "total":
          valueChange = value;
          break;
        default:
          parts = parts.plus(value);
      }
    }
    assertEquals(change!.cmp(parts), 0, kind + ": the parts add up to the performance-driven change");
    assertEquals(change!.plus(deposits!).cmp(valueChange!), 0, kind + ": change and deposits are the change in value");
    assertEquals(opening.plus(valueChange!).cmp(closing), 0, kind + ": opening plus the change in value is closing");
  }
});

Deno.test("PerformancePageTest.testEveryPeriodIsRenderedOnTheServer", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 30, true);
  const section = performance(html);
  // only the default period is markup; the others are placeholders the script fills from perf-data (D2)
  const raw = between(html, '<section id="performance"', '<section id="review"');
  assert(html.includes('id="perf-data"'));
  for (const kind of PERIODS) {
    assertEquals(raw.includes(`data-period="${kind}" data-lazy="perf"`), kind !== "ONE_YEAR", kind);
  }
  // key figures with instruments, bridge and kinds: one variant each per period, and the open lots once
  assertEquals(occurrences(section, '<div class="variant'), 5 + 5 + 5 + 1);
  const ids = [...raw.matchAll(/id="perf-([A-Z_]+)-instruments"/g)].map((m) => m[1]);
  assertEquals(ids, ["ONE_YEAR"]);
  for (const kind of PERIODS) {
    const v = variant(section, kind);
    assert(
      v.startsWith(`<div class="variant${kind === "ONE_YEAR" ? " current" : ""}" data-period="${kind}">`),
      kind,
    );
    // key figures, instrument rows and the sub-tab tables of the period are all in the static page
    assert(v.includes("<dt>Time-weighted return</dt>"), kind);
    if (kind === "ONE_YEAR") {
      assert(rows(between(tableOf(v, "instruments"), "<tbody>", "</tbody>")).length > 0, kind);
    }
    assert(sub(section, "bridge", kind).includes('data-id="bridge"'), kind);
    assert(sub(section, "kinds", kind).includes('data-id="kinds"'), kind);
    // the contributors and the differences are in the Overview, one variant per period
    const ov = variant(overview(html), kind);
    assert(ov.includes('data-id="contributors"') && ov.includes('data-id="excess"'), kind);
  }
  // the labels of the periods differ, so each variant carries its own heading
  assert(variant(section, "THREE_YEARS").includes('<h3 class="perf-period">3 years<span'));
  assertEquals(occurrences(section, 'id="perf-lots"'), 1);
  // the sub-tabs, the selection of which applies to every period
  assert(section.includes('<div class="tabs needs-js" id="perf-subtabs" role="tablist"'));
  assert(
    section.includes('id="perf-sub-bridge" data-sub="bridge" aria-controls="perf-subpanel" aria-selected="true"'),
  );
  for (const name of ["kinds", "lots"]) assert(section.includes(`id="perf-sub-${name}" data-sub="${name}"`), name);
  // the stack keeps the height of its tallest variant: one grid cell, inactive variants hidden
  const style = css(html);
  assert(style.includes(".stack>.variant{grid-area:1/1;min-width:0;visibility:hidden}"));
  assert(style.includes(".stack>.variant.current{visibility:visible}"));
});

Deno.test("PerformancePageTest.testOverviewShowsFiguresContributorsSignalsAndExposures", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 40, true);
  const ov = overview(html);
  const one = variant(ov, "ONE_YEAR");
  assert(one.includes('<h3 class="perf-period">1 year<span class="perf-range">'), one);
  // key figures: the securities value, the performance-driven change and the number of signals, each a link
  assert(one.includes('<dt><a href="#exposure" data-view="exposure">Securities value</a></dt>'), one);
  assert(one.includes('<dt><a href="#performance" data-view="performance">Performance-driven change</a></dt>'));
  const signals = occurrences(review(html), '<details class="signal"');
  assert(
    one.includes(`<dt><a href="#review" data-view="review">Signals</a></dt><dd><span>${signals}</span>`),
    one,
  );
  for (const kind of PERIODS) {
    const v = variant(ov, kind);
    // lift and drag against the benchmark comes before the contributors
    assert(
      v.indexOf('data-id="excess"') >= 0 && v.indexOf('data-id="excess"') < v.indexOf('data-id="contributors"'),
      kind,
    );
    const contributors = tableOf(v, "contributors");
    assert(rows(contributors).length >= 1 && rows(contributors).length <= 10, kind);
    // a heading is text; its view link is a control of its own
    assert(v.includes('<h3>Largest contributors<details class="hint">'), kind);
    assert(v.includes('<a class="to-view" href="#performance" data-view="performance">Performance</a></h3>'), kind);
    assert(v.includes('<h3>What lifts and drags against the benchmark<details class="hint">'), kind);
  }
  // the first five signals lead to their signals in the Review view
  const list = between(ov, '<ul class="signals">', "</ul>");
  const n = occurrences(list, "<li>");
  assert(n >= 1 && n <= 5, list);
  assertEquals(occurrences(list, 'data-signal="'), n);
  // names are content, not headings: no bold in the list (change lead-card-look, D6)
  assertFalse(list.includes("<b>"), list);
  assertEquals(occurrences(list, "</a><small>"), n);
  assert(ov.includes('<h3>Signals<a class="to-view" href="#review" data-view="review">Signals</a></h3>'));
  // the five largest exposures and the data quality line, each leading to its view
  const exposures = tableOf(ov, "exposures");
  assert(rows(exposures).length >= 1 && rows(exposures).length <= 5);
  assert(
    ov.includes('<h3>Largest companies<a class="to-view" href="#exposure" data-view="exposure">Breakdown</a></h3>'),
  );
  assert(ov.includes('<a class="chip quality-line') && ov.includes('data-view="quality"'));
  assert(exposures.startsWith('<table class="perf" data-id="exposures" style="min-width:calc('));
  assert(
    exposures.includes('<th class="name"') && exposures.includes('<th class="num bara"') &&
      exposures.includes('<th class="num pct"'),
  );
  // an amount is in euros, not cents: its share of the securities value is the share the row shows
  const securities = />Securities value<\/a><\/dt><dd><span>EUR ([\d,.]+)<\/span>/.exec(ov);
  assert(securities !== null, "securities value");
  const value = new Dec(securities[1].replaceAll(",", ""));
  const cells = /<td class="num bara bar"[^>]*>([\d,.]+)<\/td><td class="num pct">([\d.]+)%<\/td>/.exec(exposures);
  assert(cells !== null, exposures);
  const amount = new Dec(cells[1].replaceAll(",", ""));
  const share = amount.times(100).div(value).toDecimalPlaces(2, Dec.ROUND_HALF_UP);
  assertEquals(cells[2], share.toFixed(2), exposures);
});

Deno.test("PerformancePageTest.testOverviewLeadsWithThePortfolioAgainstTheBenchmark", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 40, true);
  const ov = overview(html);
  for (const kind of PERIODS) {
    const v = variant(ov, kind);
    // the lead card comes first and compares in money with the cash flows mirrored in the benchmark: before
    // taxes, with the figure after taxes as the second row of its table when a rate is known (trade-mirror D7)
    const lead = between(v, '<div class="lead', '<div class="summary');
    assert(v.indexOf('<div class="lead') < v.indexOf('<div class="summary'), kind);
    // the verdict names the money and the points at the same weight (change lead-card-layout, D1.1)
    // the synthetic history has no 36 monthly intervals, so there is no usual swing and no level: the card stays plain
    // and says why (change add-excess-levels, spec "No level without a usual swing")
    assert(
      /^<div class="lead" data-guide="lead"><div class="verdict">(Ahead of|Behind) the benchmark by EUR [0-9,.]+ and [0-9.]+ (<a class="term"[^>]*>)?<abbr title="percentage points">pp<\/abbr>(<\/a>)? before taxes<details class="hint">/
        .test(lead),
      lead,
    );
    assert(
      lead.includes(
        '<p class="vs level-note">The history is too short to judge the size of the gap: at least 36 months are needed.</p>',
      ),
      lead,
    );
    assertFalse(lead.includes('<figure class="scale"'), lead);
    // the parts in reading order: scope, table, lists, sources
    const scope = lead.indexOf('<p class="vs">Your purchases, sales and dividends mirrored in the benchmark');
    const tableAt = lead.indexOf('<table class="lead-compare">');
    const sources = lead.indexOf('<dl class="lead-sources">');
    assert(scope > 0 && tableAt > scope && sources > tableAt, lead);
    const why = lead.indexOf('<div class="lead-why">');
    if (why >= 0) assert(why > tableAt && why < sources, lead);
    const compare = between(lead, '<table class="lead-compare">', "</table>");
    // the guide marks the benchmark as a concept on the first card (change add-page-guide)
    assert(
      compare.replace(/<a class="term"[^>]*>(Benchmark)<\/a>/g, "$1")
        .includes('<th>Your portfolio</th><th>Benchmark</th><th colspan="2">Difference</th>'),
      compare,
    );
    // fixed columns from the width tokens: money and points each have their own
    assert(
      compare.includes(
        '<table class="lead-compare"><colgroup><col><col class="pct"><col class="pct"><col class="amt"><col class="pp"></colgroup>',
      ),
      compare,
    );
    const row =
      '<td>[+−][0-9.]+%</td><td>[+−][0-9.]+%</td><td class="money"><span class="(good up|bad down|even)">EUR [+−]?[0-9,.]+</span>' +
      '</td><td class="pp"><span class="(good up|bad down|even)">[+−][0-9.]+ <abbr';
    assert(new RegExp('<tr><th scope="row">Before taxes</th>' + row).test(compare), compare);
    if (!lead.includes("No tax rate could be taken")) {
      assert(
        new RegExp(
          '<tr class="alt"><th scope="row">After taxes <span class="rate">[0-9.]+%</span><details class="hint">[\\s\\S]*?</details></th>' +
            row,
        ).test(compare),
        compare,
      );
      assert(compare.indexOf("Before taxes") < compare.indexOf("After taxes"), compare);
      assert(
        /<dt>Tax rate<\/dt><dd>[0-9.]+%, ([A-Za-z0-9% ]+, matched from your bookings|from your bookings|set with LENS_TAX_RATE)/
          .test(lead),
        lead,
      );
    } else {
      assertFalse(compare.includes("After taxes"), compare);
      assert(lead.includes('<p class="vs alt">Before taxes. No tax rate could be taken from your bookings'), lead);
    }
    // the sources: the benchmark by name and identifier, the figures as Portfolio Performance shows them
    assert(
      new RegExp(`<dt>Benchmark</dt><dd><span class="bench">([^<·]+ · )?${BENCHMARK}</span>, price return</dd>`)
        .test(lead),
      lead,
    );
    assert(
      /<dt>In Portfolio Performance<\/dt><dd>TTWROR [+−][0-9.]+%( · IRR [+−][0-9.]+%)? · after taxes and fees<\/dd>/
        .test(lead),
      lead,
    );
    // the drags and lifts are the values of the ranking below, up to three each, in the state colours
    if (why >= 0) {
      const lists = between(lead, '<div class="lead-why">', '</div><p class="table-unit">');
      const ranking = tableOf(v, "excess");
      for (const part of lists.split('<p class="lead-h">')) {
        if (!part.includes("<li>")) continue;
        const cost = part.startsWith("Cost the most against the benchmark");
        assert(cost || part.startsWith("Helped the most against the benchmark"), part);
        let count = 0;
        for (
          const m of part.matchAll(/<li><span>([^<]+)<\/span><span class="(good|bad) (?:up|down)">([+−])/g)
        ) {
          count++;
          assert(ranking.includes(m[1]), m[1]);
          assertEquals(m[2], cost ? "bad" : "good", part);
          assertEquals(m[3], cost ? "−" : "+", part);
        }
        assert(count >= 1 && count <= 3, part);
      }
      assert(lead.includes('<p class="table-unit">Money excess in EUR, before taxes</p>'), lead);
    }
  }
  assert(ov.includes('<div class="lead-why">'), "no period names drags or lifts");
  // the Performance figures name their basis
  const perf = variant(performance(html), "ONE_YEAR");
  assert(perf.includes("<small>after taxes and fees</small>"), perf);
  assert(perf.includes(BENCHMARK + ", price, before taxes</small>"), perf);
});

Deno.test("PerformancePageTest.testOverviewShowsTheReturnsOfEveryPeriod", async () => {
  using temp = new TempFolder();
  const ov = overview(await page(temp, 40, true));
  const one = variant(ov, "ONE_YEAR");
  const block = between(one, '<div class="perf-block periods">', "</div></div>");
  // one row per period in the order of the tabs; the selected one is marked
  assert(block.includes('<h3>Returns per period<details class="hint">'), block);
  // every period of the tabs, the ones not available as muted rows
  assertEquals(occurrences(block, '<div class="pr'), 7, block);
  assertEquals(occurrences(block, '<div class="pr cur"><span class="pl">1 year</span>'), 1, block);
  // each bar is one element with a text equivalent, and the values stand beside it
  assert(
    /<span class="pb" role="img" aria-label="1 year: portfolio [+−][0-9.]+%, benchmark [+−][0-9.]+%" style="background-image:/
      .test(block),
    block,
  );
  assert(block.includes('<span style="--lc:var(--c-bench)">Benchmark</span>'), block);
});

Deno.test("PerformancePageTest.testOverviewWithoutBenchmarkStatesHowToSetOne", async () => {
  using temp = new TempFolder();
  const ov = overview(await page(temp, 12, false));
  const one = variant(ov, "ONE_YEAR");
  assertFalse(one.includes("Excess return") || one.includes('data-id="excess"'), one);
  // the lead card shows the return and how to set a benchmark
  assert(one.includes('<p class="verdict">Time-weighted return '), one);
  assert(one.includes('<p class="vs">The benchmark is turned off with LENS_BENCHMARK=none.'), one);
  assert(one.includes('data-id="contributors"') && ov.includes('data-id="exposures"'));
});

Deno.test("PerformancePageTest.testSubTabsAreNotInTheAddressWithoutScriptsAndOnlyOnePeriodShows", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 12, false);
  const section = performance(html);
  // no benchmark: no open lots sub-tab and no lots variant
  assertFalse(section.includes('data-sub="lots"'));
  assert(section.includes('data-sub="bridge"') && section.includes('data-sub="kinds"'));
  // the contributor lists are gone from the Performance view
  assertFalse(section.includes('data-id="contributors"'));
  assert(css(html).includes("html:not(.js) .stack>.variant:not(.current){display:none}"));
});

Deno.test("PerformancePageTest.testEveryIdOfThePageIsUnique", async () => {
  // benchmark, every period, built ones included, and signals: the variants of a period must not repeat ids
  using temp = new TempFolder();
  const html = withoutStyles(withoutScripts(expanded(await page(temp, 40, true))));
  const seen = new Set<string>();
  const duplicates: string[] = [];
  let count = 0;
  for (const m of html.matchAll(/\sid="([^"]*)"/g)) {
    count++;
    if (!seen.add(m[1])) duplicates.push(m[1]);
  }
  assert(count > 100, "ids " + count);
  assertEquals(duplicates, []);
  // the ids that the links and the script target exist exactly once
  for (const kind of PERIODS) {
    for (
      const id of [
        `perf-${kind}-bridge`,
        `perf-${kind}-kinds`,
        `perf-ov-${kind}-contributors`,
        `perf-ov-${kind}-excess`,
      ]
    ) {
      assert(seen.has(id), id);
    }
  }
});

Deno.test("PerformancePageTest.testNamesTruncateWithTheFullNameInTheTitle", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 40, true);
  const section = performance(html);
  const instruments = table(section, "instruments");
  const main = between(instruments, "<tbody>", "</tbody>");
  assert(
    /<td class="name" data-v="([^"]+)" title="\1"><details><summary>\1<\/summary><\/details><\/td>/.test(main),
    main,
  );
  // a name with markers keeps them outside the truncated part
  assert(
    /<td class="name" data-v="([^"]+)" title="\1">(<span class="mark">[^<]+<\/span>)+<details><summary>\1<\/summary><\/details><\/td>/
      .test(main),
  );
  const style = css(html);
  assert(style.includes("table.perf td.name .mark,table.perf td.name .chip.count{float:right;"));
  assert(
    style.includes("table.perf td.name>details>summary{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"),
  );
  assert(style.includes("table.perf td{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"));
});

Deno.test("PerformancePageTest.testLargestContributorsDoNotRankShortHoldings", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 40, true);
  const section = overview(html);
  const instruments = dataRows(between(table(performance(html), "instruments"), "<tbody>", "</tbody>"));
  const shortHoldings = instruments.filter((r) => r[0].includes("short holding"))
    .map((r) => r[0].replaceAll("short holding", "").replaceAll("sold", "").trim());
  assertFalse(shortHoldings.length === 0);
  const contributors = table(section, "contributors");
  const list = rows(contributors);
  assert(list.length >= 1 && list.length <= 10);
  for (const name of shortHoldings) {
    assertFalse(contributors.includes(">" + name + "<"), name);
    assertFalse(table(section, "excess").includes(">" + name + "<"), name);
  }
  // the list runs from the largest gain to the largest loss, each with a bar coloured by its sign
  const amounts = list.map((r) => number(r[1]));
  for (let i = 1; i < amounts.length; i++) assert(amounts[i - 1].cmp(amounts[i]) >= 0);
  // the figure in the colour of its sign (guide "Meaning markers")
  let barred = 0;
  for (
    const m of contributors.matchAll(
      /<td class="num bara sig bar" style="--z:[0-9.]+%;--a:[0-9.]+%;--b:[0-9.]+%;--bc:var\(--c-(pos|neg)\)">(?:<span class="(?:up|down)">)?([^<]+)(?:<\/span>)?<\/td>/g,
    )
  ) {
    assertEquals(m[2].startsWith("−"), m[1] === "neg", m[2]);
    barred++;
  }
  assertEquals(barred, list.length);
});

Deno.test("PerformancePageTest.testKindsAddUpToTheTotal", async () => {
  using temp = new TempFolder();
  const section = performance(await page(temp, 40, true));
  const kinds = rows(table(section, "kinds"));
  let sum = new Dec(0);
  let total: Dec | null = null;
  const labels: string[] = [];
  for (const row of kinds) {
    labels.push(row[0]);
    if (row[0] === "Total") total = number(row[2]);
    else sum = sum.plus(number(row[2]));
  }
  assert(labels.includes("Funds") && labels.includes("Other instruments"), labels.toString());
  assert(labels.includes("Shares"), labels.toString());
  assert(labels.indexOf("Cash and other") < labels.indexOf("Total") && labels.indexOf("Total") === labels.length - 1);
  assertEquals(sum.cmp(total!), 0, "kinds plus cash and other equal the total");
});

Deno.test("PerformancePageTest.testOpenLotsAreSortedByTheDifferenceAscending", async () => {
  using temp = new TempFolder();
  const section = performance(await page(temp, 30, true));
  const lots = table(section, "lots");
  assert(lots.includes('data-dir="asc"'));
  const differences: Dec[] = [];
  for (const row of rows(lots)) if (row[6] !== "not available") differences.push(number(row[6]));
  assert(differences.length > 5);
  for (let i = 1; i < differences.length; i++) assert(differences[i - 1].cmp(differences[i]) <= 0, "ascending at " + i);
  assert(lots.includes('<span class="mark">short holding</span>'));
});

Deno.test("PerformancePageTest.testWithoutBenchmarkNamesTheSettingAndHasNoBenchmarkColumns", async () => {
  using temp = new TempFolder();
  const section = performance(await page(temp, 12, false));
  assertFalse(section.includes("Benchmark return"));
  assertFalse(section.includes("Excess return"));
  assertFalse(section.includes('data-id="lots"'));
  assertFalse(section.includes('data-id="excess"'));
  assert(table(section, "instruments").includes('<th class="num pct" title="Max drawdown"'));
  assert(
    section.includes(
      '<p class="view-notice">The benchmark is turned off with LENS_BENCHMARK=none. Set LENS_BENCHMARK to the ISIN of an ETF',
    ),
    section,
  );
  assertFalse(section.includes('data-sort="8"'));
  assertFalse(section.includes("measured by price only"));
  assert(section.includes('data-id="instruments"'));
});

Deno.test("PerformancePageTest.testNoTradesStateLeavesTheOtherSectionsAsBefore", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  pp.answerPath(
    FILE + "/trades",
    200,
    '{"reportingCurrency":"EUR","valuationDate":"2026-07-20","grouping":"per-lot","warnings":[],"items":[]}',
  );
  const html = await run(temp, pp, { benchmark: false });
  const section = performance(html);
  assert(section.includes('<p class="empty">There is no performance to show yet: the file contains no trade.</p>'));
  assertFalse(section.includes('role="tablist"'));
  // the Overview states it, and still shows the value, the largest exposures and the data quality line
  const ov = overview(html);
  assert(ov.includes('<p class="empty">There is no performance to show yet: the file contains no trade.</p>'));
  assertFalse(ov.includes('class="stack"'));
  assert(ov.includes("Securities value") && ov.includes('data-id="exposures"') && ov.includes("quality-line"));
  assertFalse(html.includes('id="perf-data"'));
  // the Review section lists the performance and lot kinds as not evaluated
  const rev = between(html, '<section id="review"', '<section id="exposure"');
  for (const group of ["behind-benchmark", "lot-at-loss", "costs-vs-result"]) {
    const card = between(rev, `id="review-group-${group}"`, "</section>");
    assert(
      card.includes('<p class="empty-kinds">') && card.includes(": the file contains no trades."),
      group + " " + card,
    );
  }
  for (const label of ["Behind benchmark", "Behind portfolio", "Return for risk", "Lot at loss", "Costs vs result"]) {
    assert(rev.includes(label), label);
  }
  assert(
    html.includes('<section id="exposure"') && html.includes('<section id="funds"') &&
      html.includes('<section id="quality"'),
  );
});

Deno.test("PerformancePageTest.testFailedStateStatesTheReason", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const html = await run(temp, pp, { benchmark: false });
  const section = performance(html);
  assert(section.includes('<p class="status-warning" role="alert">Performance could not be shown.'), section);
  assertFalse(html.includes('id="perf-data"'));
});

Deno.test("PerformancePageTest.testAnUnavailablePeriodIsDisabledWithItsReason", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 8);
  // the file starts later: the first trade is after the 3 year opening, so 3 years is not available
  pp.answerPath(FILE + "/trades", 200, Performance.trades(8).replaceAll('"start":"2023-', '"start":"2024-'));
  const section = performance(await run(temp, pp, { benchmark: false }));
  assert(
    section.includes(
      'data-period="THREE_YEARS" aria-controls="perf-panel" aria-selected="false" tabindex="-1" disabled title="3 years: not available, the period would start before the first trade."',
    ),
    section,
  );
  assert(
    /<p class="view-notice">[^<]*3 years: not available, the period would start before the first trade\.[^<]*<\/p>/
      .test(section),
    section,
  );
});

/** The text fields of Texts whose names start with `prefix`, without the names in `except`. */
function textsOf(prefix: string, except: string): [string, string][] {
  return Object.entries(Texts).filter(([name, value]) =>
    typeof value === "string" && name.startsWith(prefix) && name !== except
  ) as [string, string][];
}

Deno.test("PerformancePageTest.testNoRecommendationWords", async () => {
  using temp = new TempFolder();
  const words =
    /\b(buy|sell|hold|reduce|increase|rebalance|should|consider|avoid|recommend\w*|advice|advise|switch|invest)\b/i;
  const fields = textsOf("Performance", "PerformanceBenchmarkCaveat");
  assert(fields.length > 0);
  for (const [name, text] of fields) {
    assertFalse(words.test(text), name + ": " + text);
    assertFalse(text.includes("—"), name + " has an em dash");
  }
  // the one sentence that names the benchmark kind, as the spec "Total return caveat" requires
  const caveat = Texts.PerformanceBenchmarkCaveat;
  assert(caveat.includes("price only") && caveat.includes("accumulating ETF"));

  const section = performance(await page(temp, 40, true)).replaceAll(caveat, "");
  const text = stripTags(section, " ").replace(/Synthetic [A-Za-z0-9 -]*/g, " ");
  assertEquals(words.exec(text)?.[0] ?? null, null);
});

Deno.test("PerformancePageTest.testReplaceTableNamesTheAssumedReturn", async () => {
  // change switch-break-even: the table names the benchmark return it assumes; the synthetic funds are at a loss,
  // so a switch costs no tax and the break-even is 0.00% without a sign (spec "No gain to tax"). The negative
  // break-even of a fund with a gain is covered by StrategyCheckTest.
  using temp = new TempFolder();
  const section = strategy(await page(temp, 40, true));
  assert(section.includes("break-even at a benchmark return of"), section);
  const replace = tableOf(section, "replace");
  const list = dataRows(replace);
  assertFalse(list.length === 0, replace);
  for (const row of list) assertEquals([row[2], row[4], row[5]], ["0.00", "0.00%", "0.00%"], row.toString());
});

Deno.test("PerformancePageTest.testRiskBudgetCardAndBenchmarkComposition", async () => {
  // change risk-budget: the card after the evidence table, the benchmark's largest constituent read once and kept
  using temp = new TempFolder();
  const leader = join(temp.root, "cache", "benchmark-leader.json");
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 40);
  const requests: string[] = [];
  const html = await run(temp, pp, { extra: { [LensConfig.LIMIT_COMPANY]: "1" }, http: counting(requests) });
  const view = strategy(html);
  const card = between(view, "Risk budget", "</table>");
  assert(view.indexOf(Texts.StrategyEvidenceTitle) < view.indexOf("Risk budget"), view);
  for (const label of ["Largest drop", "Distance from the benchmark (tracking error)", "Largest single company"]) {
    assert(card.includes(label), label + " " + card);
  }
  // spec "Above the limit": the largest company is above a limit of 1%, the other limits are not set
  assert(/<tr class="over">[\s\S]*?<span class="mark">above your limit<\/span>/.test(card), card);
  assert(card.includes('<span class="mark">approximate</span>'), card);
  assertEquals(occurrences(card, ">not set<"), 2, card);
  assert(card.includes(">1.00%<"), card);
  // the benchmark's largest constituent from its own composition (spec "First read")
  assert(view.includes("largest company: Apple."), view);
  assert(card.includes('<td class="num pct">40.00%</td>'), card);
  assert(Deno.readTextFileSync(leader).includes('"name":"Apple"'));
  // spec "Kept answer": a recalculation with another limit asks no composition of the benchmark again
  const again: string[] = [];
  await run(temp, pp, { extra: { [LensConfig.LIMIT_COMPANY]: "2" }, http: counting(again) });
  assertEquals(holdingsOf(again, BENCHMARK), 0, again.toString());
  // spec "No confirmation": nothing is requested and the kept answer is deleted
  const unconfirmed: string[] = [];
  await run(temp, pp, { extra: { [LensConfig.LOCAL_STORAGE_CONFIRMED]: "false" }, http: counting(unconfirmed) });
  assertEquals(holdingsOf(unconfirmed, BENCHMARK), 0, unconfirmed.toString());
  assertFalse(exists(leader));
});

function exists(path: string): boolean {
  try {
    Deno.statSync(path);
    return true;
  } catch {
    return false;
  }
}

Deno.test("PerformancePageTest.testNoRiskBudgetWithoutBenchmark", async () => {
  // spec "No benchmark"
  using temp = new TempFolder();
  assertFalse(strategy(await page(temp, 6, false)).includes("Risk budget"));
});

Deno.test("PerformancePageTest.testStrategyHasNoRecommendationWords", async () => {
  // spec "Measurements and conditions only": the stricter list of the Signals view, the notice names it once
  using temp = new TempFolder();
  const words =
    /\b(buy|sell|hold|reduce|increase|rebalance|should|consider|avoid|recommend\w*|advice|advise|switch|invest|good|bad|poor|best|worst|weak|strong)\b/i;
  const fields = textsOf("Strategy", "StrategyNotice");
  assert(fields.length > 0);
  for (const [name, text] of fields) {
    assertFalse(words.test(text), name + ": " + text);
    assertFalse(text.includes("—"), name + " has an em dash");
  }
  assert(Texts.StrategyNotice.includes("not recommendations"));

  const section = strategy(await page(temp, 40, true));
  assert(section.includes(Texts.StrategyCostTitle), section);
  const text = stripTags(section.replaceAll(Texts.StrategyNotice, ""), " ")
    .replace(/Synthetic [A-Za-z0-9 -]*/g, " ");
  assertEquals(words.exec(text)?.[0] ?? null, null);
});

Deno.test("PerformancePageTest.testEveryPeriodShowsTheSameKeyFigures", async () => {
  // spec "Same key figures in every period": the same tiles in the same places, a missing figure muted
  using temp = new TempFolder();
  const section = performance(await page(temp, 40, true));
  let first: string[] | null = null;
  for (const kind of PERIODS) {
    const labels = [...between(variant(section, kind), '<div class="summary', "</dl>").matchAll(/<dt>([^<]+)<\/dt>/g)]
      .map((m) => m[1]);
    if (first === null) first = labels;
    assertEquals(labels, first, kind);
  }
  assertEquals(first!.length, 5, first!.toString());
  assertFalse(section.includes('<p class="view-notice">No benchmark is shown for this period'));
});

Deno.test("PerformancePageTest.testStatusLineKeepsItsHintInline", async () => {
  // a details element closes an open p, so the hint would drop onto a line of its own; the line is a div
  using temp = new TempFolder();
  const section = performance(await page(temp, 6, true));
  assert(/<div class="status perf-status"><div class="status-line">[^<]*<details class="hint">/.test(section));
  assertFalse(section.includes('<p class="status-line">'));
});

Deno.test("PerformancePageTest.testStaleBenchmarkNamesTheLastPriceDate", async () => {
  // a first run stores the prices; the second run cannot reach the provider and uses them
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6);
  await run(temp, pp, { benchmark: true });
  const offline = new SyntheticProviders();
  const failing: HttpGet = (url, headers) => {
    if (url.hostname === "api.eulerpool.com") return Promise.reject(new IoError("offline"));
    return offline.get(url, headers);
  };
  const section = performance(await run(temp, pp, { http: failing, now: "2026-07-21T08:00:00Z" }));
  const last = Performance.VALUATION;
  assert(
    section.includes(format(Texts.PerformanceStatusLastPrice, last)) ||
      section.includes(format(Texts.PerformanceBenchmarkPrices, last)) ||
      section.includes(format(Texts.PerformanceBenchmarkStale, last)),
    section,
  );
});

Deno.test("PerformancePageTest.testPageSizeWithFourPeriodsOfTwoHundredInstruments", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 200, true);
  const bytes = new TextEncoder().encode(html).length;
  const elements = [...html.matchAll(ELEMENT)].length;
  console.log("PERFORMANCE PAGE: bytes=" + bytes + " elements=" + elements);
  assertEquals(occurrences(performance(html), '<div class="variant'), 5 + 5 + 5 + 1);
  assertEquals(occurrences(overview(html), '<div class="variant'), 5);
  assert(bytes < 3_000_000, "page size " + bytes);
  assert(elements < 30_000, "elements " + elements);
  const instruments = table(performance(html), "instruments");
  assertEquals(
    dataRows(between(instruments, "<tbody>", "</tbody>")).length +
      (instruments.includes('<tbody class="sold">')
        ? dataRows(between(instruments, '<tbody class="sold">', "</tbody>")).length
        : 0),
    200,
  );
});

Deno.test("PerformancePageTest.testSamplePageForTheBrowser", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 24, true);
  // scratch/ is private and ignored by Git; the sample is for a look in a browser
  if (exists("scratch") && Deno.statSync("scratch").isDirectory) {
    Deno.writeTextFileSync(join("scratch", "perf-sample.html"), html);
  }
  assert(html.includes('class="stack"'));
});

/** A table cell with its attributes and its text. */
class Td {
  constructor(readonly attrs: string, readonly text: string) {}

  bar(): boolean {
    return /^class="[^"]* bar".*$/.test(this.attrs);
  }

  style(): string {
    const m = /style="([^"]*)"/.exec(this.attrs);
    return m ? m[1] : "";
  }

  property(name: string): number | null {
    const m = new RegExp("--" + quote(name) + ":([0-9.]+)%").exec(this.style());
    return m ? Number(m[1]) : null;
  }

  /** The first number of the text, or null. */
  value(): number | null {
    const m = /[−+-]?\d[\d,]*(?:\.\d+)?/.exec(this.text);
    return m ? Number(m[0].replaceAll("−", "-").replaceAll(",", "").replaceAll("+", "")) : null;
  }
}

interface Tr {
  readonly cls: string;
  readonly cells: Td[];
}

function trs(table: string): Tr[] {
  const out: Tr[] = [];
  for (const tr of table.matchAll(/<tr( class="([a-z]+)")?>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[3].matchAll(/<td ([^>]*)>([\s\S]*?)<\/td>/g)]
      .map((td) => new Td(td[1], stripTags(td[2]).trim()));
    if (cells.length > 0) out.push({ cls: tr[2] === undefined ? "" : tr[2], cells });
  }
  return out;
}

/** Checks that a step bar starts at `from` and returns where it ends. Bars at the minimum width are lenient. */
function step(cell: Td, from: number, what: string): number {
  assert(cell.bar(), what);
  const a = cell.property("a")!;
  const b = cell.property("b")!;
  const up = cell.style().includes("--bc:var(--c-neg)") ? false : cell.value() === null || cell.value()! >= 0;
  if (b - a <= 0.55) return up ? a : b;
  assert(Math.abs(from - (up ? a : b)) <= 0.2, what + " " + cell.style());
  return up ? b : a;
}

const near = (expected: number, actual: number, delta: number, message: string) =>
  assert(Math.abs(expected - actual) <= delta, `${message}: expected ${expected} but was ${actual}`);

Deno.test("PerformancePageTest.testBridgeIsAWaterfallInEveryPeriod", async () => {
  using temp = new TempFolder();
  const section = performance(await page(temp, 40, true));
  for (const kind of PERIODS) {
    const list = trs(tableOf(sub(section, "bridge", kind), "bridge"));
    assert(list.length >= 4, kind);
    // the last row is the change in value from zero; opening and closing are not drawn
    const last = list[list.length - 1];
    assertEquals(last.cls, "total", kind);
    assertEquals(last.cells[0].text, "Change in value", kind);
    let changeAt = -1;
    for (let i = 0; i < list.length; i++) if (list[i].cls === "sub") changeAt = i;
    assert(changeAt >= 1, kind);
    assertEquals(list[changeAt + 1].cls, "split", kind);
    assert(list[changeAt + 1].cells[1].style().includes("--bc:var(--muted)"), kind);
    // every bar starts where the previous one ended, from the zero line
    const zero = list[0].cells[1].property("z");
    assert(zero !== null, kind);
    let end = zero;
    for (let i = 0; i < changeAt; i++) {
      end = step(list[i].cells[1], end, kind + " part " + list[i].cells[0].text);
    }
    const afterChange = step(list[changeAt].cells[1], zero, kind + " change");
    near(end, afterChange, 0.7, kind + " parts end where the change ends");
    const afterDeposits = step(list[changeAt + 1].cells[1], afterChange, kind + " deposits");
    const valueChange = step(last.cells[1], zero, kind + " change in value");
    near(afterDeposits, valueChange, 0.7, kind + " deposits end where the change in value ends");
  }
});

Deno.test("PerformancePageTest.testInstrumentRowsHaveBarsColouredBySign", async () => {
  using temp = new TempFolder();
  for (const benchmark of [true, false]) {
    const instruments = table(performance(await page(temp, 40, benchmark)), "instruments");
    const main = trs(between(instruments, "<tbody>", "</tbody>").replace(/<tr class="detail">[\s\S]*?<\/tr>/g, ""));
    assertFalse(main.length === 0);
    let barred = 0;
    for (const row of main) {
      for (const column of benchmark ? [3] : [2]) {
        const cell = row.cells[column];
        if (cell.value() === null) {
          assertFalse(cell.bar(), cell.text);
          continue;
        }
        assert(cell.bar(), row.cells[0].text + " column " + column + ": " + cell.attrs);
        barred++;
        const expected = cell.text.startsWith("−") || cell.text.startsWith("-") ? "--c-neg" : "--c-pos";
        if (cell.value() !== 0) {
          assert(cell.style().endsWith(`--bc:var(${expected})`), cell.text + " " + cell.style());
        }
      }
      assertFalse(row.cells[1].bar());
    }
    assert(barred > 0);
    const fixed = trs(between(instruments, '<tbody class="fixed">', "</tbody>"));
    assertEquals(fixed.length, 2);
    assertEquals(fixed[0].cells[0].text, "Cash and other");
    for (const row of fixed) {
      for (const cell of row.cells) {
        assertFalse(cell.bar(), row.cells[0].text + " " + cell.attrs);
        assertFalse(cell.attrs.includes("--a:"), cell.attrs);
      }
    }
  }
});

Deno.test("PerformancePageTest.testKindsTableBarsTheContribution", async () => {
  using temp = new TempFolder();
  const list = trs(table(performance(await page(temp, 24, true)), "kinds"));
  assertFalse(list.length === 0);
  assert(list.filter((r) => r.cells.length > 2 && r.cells[2].bar()).length > 0);
});

Deno.test("PerformancePageTest.testFundsAndQualityTilesAndCoverageBar", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 40, true);
  const funds = between(html, '<div class="summary" id="funds-figures">', "</div>\n");
  assert(funds.includes("<dt>Funds held</dt>") && funds.includes("<dt>Value in funds</dt>"), funds);
  const quality = between(html, '<div class="summary" id="quality-figures">', "</div>\n");
  assert(quality.includes("<dt>Looked through</dt>") && quality.includes("<dt>Data status</dt>"), quality);
  const line = between(html, '<a class="chip quality-line', "</a>");
  assert(line.includes('<span class="cov" role="img" aria-label="'), line);
  assert(line.includes("linear-gradient("), line);
});
