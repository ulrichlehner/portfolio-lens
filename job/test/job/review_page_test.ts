// Port of ReviewPageTest: the Review section and the signal chips, written by whole runs on invented data.
import { assert, assertEquals, assertFalse } from "@std/assert";
import type { HttpGet } from "../../src/http/http_get.ts";
import * as Texts from "../../src/page/texts.ts";
import { runPage } from "../support/page_run.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";
import { stripTags } from "../support/html_text.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";
const BENCHMARK = ALL_WORLD_ETF;

function page(temp: TempFolder, instruments: number, benchmark: boolean): Promise<string> {
  const http: HttpGet = benchmark
    ? Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK)
    : new SyntheticProviders().get;
  return runPage(temp, {
    token: TOKEN,
    key: KEY,
    extra: { LENS_BENCHMARK: benchmark ? BENCHMARK : "none" },
    http,
    setup: (pp) => Performance.serve(pp, instruments),
  });
}

function between(text: string, from: string, to: string): string {
  const start = text.indexOf(from);
  assert(start >= 0, from);
  const end = text.indexOf(to, start + from.length);
  return text.substring(start, end < 0 ? text.length : end);
}

const review = (html: string): string => between(html, '<section id="review"', '<section id="exposure"');

/** The group card whose first kind is `first`. */
const card = (reviewText: string, first: string): string =>
  between(reviewText, `id="review-group-${first}"`, "</section>");

/** The row pattern: subject with its context line, key value, chart with its text equivalent, reason. */
const ROW = new RegExp(
  '<details class="signal" id="([^"]+)"><summary>' +
    '<span class="n" title="[^"]*"(?: data-sub="([^"]*)")?>([^<]*)</span>([^<]*)' +
    '<span class="sc" role="img" aria-label="([^"]*)"(?: data-tracks="[^"]*")? style="([^"]*)">' +
    "</span></summary>([^<]*)</details>",
  "g",
);

const GROUP_KINDS: readonly (readonly string[])[] = [
  ["behind-benchmark", "behind-portfolio", "return-for-risk"],
  ["fund-duplication", "held-via-funds", "small-position"],
  ["lot-at-loss"],
  ["costs-vs-result"],
];
const GROUP_LABELS = ["Performance", "Structure", "Lots", "Costs"];

/** One kind block of the Review view, up to the next kind or card; empty when the kind has no block. */
function block(reviewText: string, id: string): string {
  const start = reviewText.indexOf(`id="review-${id}"`);
  if (start < 0) return "";
  const next = reviewText.indexOf('id="review-', start + 10);
  return reviewText.substring(start, next < 0 ? reviewText.length : next);
}

const signals = (text: string): number => (text.match(/<details class="signal"/g) ?? []).length;

interface Tile {
  readonly classes: string;
  readonly target: string;
  readonly label: string;
  readonly count: number;
  readonly lines: Map<string, string>;
}

function tiles(reviewText: string): Tile[] {
  const out: Tile[] = [];
  const area = between(reviewText, '<div class="tiles" id="review-tiles">', "</div>");
  const pattern = new RegExp(
    '<a class="(tile[^"]*)" href="#([^"]+)" data-view="review" data-target="\\2">' +
      '<span class="l">([^<]*)</span><span class="f">(\\d+)</span>((?:<span class="k[^"]*" ' +
      'data-n="[^"]*">[^<]*</span>)+)</a>',
    "g",
  );
  for (const m of area.matchAll(pattern)) {
    const lines = new Map<string, string>();
    for (const line of m[5].matchAll(/<span class="k[^"]*" data-n="([^"]*)">([^<]*)<\/span>/g)) {
      lines.set(line[2], line[1]);
    }
    out.push({ classes: m[1], target: m[2], label: m[3], count: Number(m[4]), lines });
  }
  return out;
}

Deno.test("ReviewPageTest.testSectionListsEveryKindWithRuleAndThresholdWithoutScripts", async () => {
  using temp = new TempFolder();
  const html = (await page(temp, 40, true)).replace(/<script[\s\S]*?<\/script>/g, "");
  const text = review(html);
  assert(text.includes("<h2>Signals</h2>"));
  assert(text.includes(Texts.ReviewStatement));
  // one card per group, in the order of the tiles, before the left-out counts
  let at = -1;
  for (const kinds of GROUP_KINDS) {
    const next = text.indexOf(`<section class="review-group" id="review-group-${kinds[0]}">`);
    assert(next > at, kinds[0]);
    at = next;
    const group = card(text, kinds[0]);
    // a kind with signals has its heading with the threshold and the rule in the info hint;
    // a kind without is named with its threshold in the muted line of the card
    let kindAt = -1;
    for (const id of kinds) {
      const start = group.indexOf(`id="review-${id}"`);
      if (start >= 0) {
        assert(start > kindAt, id);
        kindAt = start;
        const kind = block(text, id);
        assert(kind.includes('<span class="perf-range">Threshold: '), id);
        assert(kind.includes('<details class="hint"><summary aria-label="Explanation">'), id);
        assertFalse(kind.includes('class="rule"'), id);
      } else assert(group.includes('<p class="empty-kinds">'), id);
    }
  }
  assert(text.indexOf('id="review-left-out"') > at);
  for (
    const threshold of ["2 windows below the benchmark", "50% overlap", "0.5% of the securities value", "a loss of 10%"]
  ) assert(text.includes(threshold), threshold);
  for (
    const reason of [
      Texts.ReviewLeftOutShortHolding,
      Texts.ReviewLeftOutRecentLot,
      Texts.ReviewLeftOutIncompleteLotData,
    ]
  ) {
    assert(text.includes(reason + ": "), reason);
  }
});

Deno.test("ReviewPageTest.testSignalsHaveAnchorsAndChipsLinkToThem", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 40, true);
  const text = review(html);
  const anchors = new Set<string>();
  for (const row of text.matchAll(ROW)) {
    anchors.add(row[1]);
    assert(row[7].includes("Why it fires: "), row[7]);
    assertFalse(row[5].trim() === "", row[1]);
    assert(row[6].startsWith("background-image:"), row[6]);
    assertFalse(row[4].trim() === "", "key value " + row[1]);
  }
  assertEquals(anchors.size, signals(text), "every row matches the row pattern");
  assertFalse(anchors.size === 0, "the synthetic portfolio fires signals");
  // every chip of the page links to an existing signal, in the tables of every period
  let count = 0;
  for (
    const chip of html.matchAll(/<a class="chip count" href="#([^"]+)" data-signal="\1" title="[^"]*">([^<]+)<\/a>/g)
  ) {
    count++;
    assert(anchors.has(chip[1]), chip[1]);
  }
  assert(count > 0, "rows carry chips");
  // the default period's table carries the chips as markup, the other periods as data for the script (D2)
  const performance = between(html, '<section id="performance"', '<section id="review"');
  const start = performance.indexOf('data-period="ONE_YEAR">');
  const end = performance.indexOf('<div class="variant', start);
  const variant = performance.substring(start, end < 0 ? performance.length : end);
  let n = 0;
  for (const m of variant.matchAll(/<td class="name"[^>]*><a class="chip count" href="#([^"]+)"/g)) {
    n++;
    assert(anchors.has(m[1]), m[1]);
  }
  assert(n > 0, "chips in the default period");
  const data = between(html, '<script type="application/json" id="perf-data">', "</script>");
  const parsed = JSON.parse(data.substring(data.indexOf(">") + 1));
  for (const kind of ["YEAR_TO_DATE", "SINCE_FIRST_TRADE"]) {
    assert(JSON.stringify(parsed[kind]).includes("chip count"), kind);
  }
});

Deno.test("ReviewPageTest.testWithoutBenchmarkNamesTheReason", async () => {
  using temp = new TempFolder();
  const text = review(await page(temp, 12, false));
  const performance = card(text, "behind-benchmark");
  assert(
    performance.includes(
      "Not evaluated: Behind benchmark, Return for risk: the benchmark is turned off with LENS_BENCHMARK=none.",
    ),
    performance,
  );
  assertFalse(performance.includes('id="review-behind-benchmark"'));
  assertFalse(card(text, "fund-duplication").includes("Not evaluated"));
});

Deno.test("ReviewPageTest.testNoRecommendationWords", async () => {
  using temp = new TempFolder();
  const words = new RegExp(
    "\\b(buy|sell|hold|reduce|increase|rebalance|should|consider|avoid|recommend\\w*|" +
      "advice|advise|switch|invest|good|bad|poor|best|worst|weak|strong)\\b",
    "i",
  );
  for (const [name, value] of Object.entries(Texts)) {
    if (typeof value !== "string" || !name.startsWith("Review") || name === "ReviewStatement") continue;
    assertFalse(words.test(value), name + ": " + value);
    assertFalse(value.includes("—"), name + " has an em dash");
  }
  // the statement names the word once, to deny it
  assert(Texts.ReviewStatement.includes("not recommendations"));
  assertFalse(Texts.ReviewStatement.includes("—"));

  const text = stripTags(review(await page(temp, 40, true)).replaceAll(Texts.ReviewStatement, ""), " ")
    .replace(/Synthetic [A-Za-z0-9 -]*/g, " ");
  const found = words.exec(text);
  assertEquals(found == null ? null : found[0], null);
});

Deno.test("ReviewPageTest.testSamplePageForTheBrowser", async () => {
  using temp = new TempFolder();
  const html = await page(temp, 24, true);
  // scratch/ is private and ignored by Git; the sample is for a look in a browser
  try {
    if (Deno.statSync("../scratch").isDirectory) Deno.writeTextFileSync("../scratch/review-sample.html", html);
  } catch (e) {
    if (!(e instanceof Deno.errors.NotFound)) throw e;
  }
  assert(review(html).includes('class="signal"'));
});

Deno.test("ReviewPageTest.testTilesFollowTheGroupsAndCountTheirSignals", async () => {
  using temp = new TempFolder();
  const text = review(await page(temp, 40, true));
  const found = tiles(text);
  assertEquals(found.map((t) => t.label), GROUP_LABELS);
  let total = 0;
  for (let i = 0; i < found.length; i++) {
    const tile = found[i];
    assertEquals(tile.target, "review-group-" + GROUP_KINDS[i][0]);
    assertEquals(tile.lines.size, GROUP_KINDS[i].length, tile.label);
    let rows = 0;
    const counts = [...tile.lines.values()];
    for (let k = 0; k < GROUP_KINDS[i].length; k++) {
      const n = signals(block(text, GROUP_KINDS[i][k]));
      assertEquals(counts[k], String(n), tile.label + " " + GROUP_KINDS[i][k]);
      rows += n;
    }
    assertEquals(tile.count, rows, tile.label);
    assertEquals(tile.classes === "tile muted", rows === 0, tile.label + " " + tile.classes);
    total += rows;
  }
  assert(total > 0, "the synthetic portfolio fires signals");
});

Deno.test("ReviewPageTest.testTileLineNamesNotEvaluatedKinds", async () => {
  using temp = new TempFolder();
  const found = tiles(review(await page(temp, 12, false)));
  const performance = found[0];
  assertEquals(performance.label, "Performance");
  assertEquals(performance.lines.get("Behind benchmark"), "not evaluated", [...performance.lines].toString());
  assertEquals(performance.lines.get("Return for risk"), "not evaluated", [...performance.lines].toString());
  assert(/^\d+$/.test(performance.lines.get("Behind portfolio")!), [...performance.lines].toString());
  // the other groups do not depend on a benchmark
  assertFalse([...found[1].lines.values()].includes("not evaluated"), [...found[1].lines].toString());
});

Deno.test("ReviewPageTest.testEverySignalRowHasAChartAndEveryKindWithSignalsHasAnAxisAndALegend", async () => {
  using temp = new TempFolder();
  const text = review(await page(temp, 40, true));
  let rows = 0;
  for (const kinds of GROUP_KINDS) {
    const group = card(text, kinds[0]);
    let inCard = 0;
    for (const id of kinds) {
      const kind = block(text, id);
      const n = signals(kind);
      let matched = 0;
      for (const m of kind.matchAll(ROW)) {
        matched++;
        assert(m[6].startsWith("background-image:"), id + " " + m[6]);
      }
      assertEquals(matched, n, id);
      if (n > 0) {
        // one axis per kind, with at least both ends labelled
        const axis = between(kind, '<div class="axis" aria-hidden="true"><b>', "</b></div>");
        // the far end is labelled; a label close to another (an end next to the threshold) is left out
        assert(axis.includes('<span class="hi" style="--x:1.0000">'), id + " " + axis);
        assert(axis.split("<span").length - 1 >= 2, id + " " + axis);
        // zero is always labelled where the scale holds it; amounts carry the currency
        if (
          axis.includes('style="--x:') && id !== "fund-duplication" && id !== "held-via-funds" &&
          id !== "small-position"
        ) assert(/>(0|0 pp|0%|EUR 0)<\/span>/.test(axis), id + " " + axis);
        if (id === "costs-vs-result") assert(axis.includes(">EUR "), axis);
        assertFalse(kind.includes('class="chart-key"'), id);
      }
      inCard += n;
    }
    assertEquals(group.includes('<p class="legend">'), inCard > 0, kinds[0]);
    rows += inCard;
  }
  assert(rows > 0);
  // charts with one track per period name the tracks
  const periods = block(text, "behind-benchmark");
  if (signals(periods) > 0) assert(periods.includes('data-tracks="1Y\n3Y\nMax"'), periods);
});

Deno.test("ReviewPageTest.testOpenedRowsShowOneValuePerLineAndTheLeftOutListHasNoZeros", async () => {
  using temp = new TempFolder();
  const text = review(await page(temp, 40, true));
  // the measured values one per line and the reason on its own line, as text
  let checked = 0;
  for (const m of text.matchAll(/<\/summary>([^<]*)<\/details>/g)) {
    const lines = m[1].split("\n");
    assert(lines.length >= 2, m[1]);
    assert(lines[lines.length - 1].startsWith("Why it fires: "), m[1]);
    checked++;
  }
  assert(checked > 0);
  // only reasons that left something out are listed
  const leftOut = between(text, 'id="review-left-out"', "</div>");
  assertFalse(leftOut.includes(": 0</li>"), leftOut);
  assert(leftOut.includes("<li>") || leftOut.includes("Nothing was left out of the evaluation."), leftOut);
});
