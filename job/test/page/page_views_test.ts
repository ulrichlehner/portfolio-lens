// Port of PageViewsTest: the chip column and the view list, on invented values.
import { assert, assertEquals } from "@std/assert";
import type { BenchmarkState } from "../../src/core/benchmark_source.ts";
import { Dec } from "../../src/core/decimal.ts";
import {
  anchor,
  type KindResult,
  LEFT_OUT_REASONS,
  type Measure,
  type Result,
  type Signal,
} from "../../src/core/review_signals.ts";
import { kindThreshold, SIGNAL_KINDS } from "../../src/core/signal_kind.ts";
import { type Chip, chipCell, countChip, ReviewSection } from "../../src/page/review_section.ts";

const chip = (label: string): Chip => ({
  label,
  anchor: "sig-" + label.toLowerCase().replaceAll(" ", "-"),
});

const occurrences = (text: string, part: string): number => text.split(part).length - 1;

Deno.test("PageViewsTest.testOneChipCountsTheSignalsOfARow", () => {
  const counted = countChip([chip("Behind benchmark"), chip("Small position"), chip("Lot at loss")]);
  // one chip, never cut: the count, a link to the first signal and the kinds in its title
  assertEquals(
    counted,
    '<a class="chip count" href="#sig-behind-benchmark" data-signal="sig-behind-benchmark"' +
      ' title="Behind benchmark, Small position, Lot at loss">3 signals</a>',
  );
  assert(countChip([chip("Lot at loss")]).endsWith(">1 signal</a>"));
  assertEquals(countChip([]), "");
  // the Funds table keeps its chip column with the count chip
  assertEquals(chipCell([]), '<td class="chips"></td>');
  assert(chipCell([chip("Overlap")]).includes(">1 signal</a></td>"));
});

function lot(uuid: string, name: string, date: string, shares: string, lotReturn: string, value: string): Signal {
  const measure: Measure = { metric: "LOT_RETURN", value: new Dec(lotReturn), period: null, window: null, label: null };
  return {
    kind: "LOT_AT_LOSS",
    subject: { type: "lot", instrumentUuid: uuid, instrumentName: name, start: date, shares: new Dec(shares) },
    measures: [measure],
    threshold: kindThreshold("LOT_AT_LOSS"),
    ordering: new Dec(value),
  };
}

const emptyLeftOut = () => new Map(LEFT_OUT_REASONS.map((reason) => [reason, 0] as const));

Deno.test("PageViewsTest.testMissingBenchmarkNamesItsCause", () => {
  const kinds: KindResult[] = SIGNAL_KINDS.map((kind) => ({
    kind,
    reason: kind === "BEHIND_BENCHMARK" || kind === "RETURN_FOR_RISK" ? "NO_BENCHMARK" : null,
    signals: [],
  }));
  const result: Result = { kinds, leftOut: emptyLeftOut() };
  const expected: [BenchmarkState, string][] = [
    ["NOT_CONFIGURED", "turned off with LENS_BENCHMARK=none"],
    ["NO_KEY", "needs an Eulerpool API key"],
    ["NOT_CONFIRMED", "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true"],
    ["UNKNOWN_CURRENCY", "does not state the currency"],
    ["UNAVAILABLE", "could not be loaded"],
  ];
  for (const [state, text] of expected) {
    const html = new ReviewSection(result, "EUR", state).html();
    // the performance card names both kinds as not evaluated, with the cause
    const card = html.substring(
      html.indexOf('id="review-group-behind-benchmark"'),
      html.indexOf('id="review-group-fund-duplication"'),
    );
    assert(
      card.includes("Not evaluated: Behind benchmark, Return for risk: ") && card.includes(text),
      state + " " + card,
    );
  }
});

Deno.test("PageViewsTest.testLotsAreGroupedPerInstrumentWithAscendingReturns", () => {
  const lots = [
    lot("a", "Synthetic Alpha", "2025-01-10", "5", "-0.15", "500"),
    lot("a", "Synthetic Alpha", "2025-03-10", "3", "-0.40", "300"),
    lot("b", "Synthetic Beta", "2025-02-01", "7", "-0.22", "2000"),
    lot("a", "Synthetic Alpha", "2025-05-10", "2", "-0.11", "200"),
  ];
  const kinds: KindResult[] = SIGNAL_KINDS.map((kind) => ({
    kind,
    reason: null,
    signals: kind === "LOT_AT_LOSS" ? lots : [],
  }));
  const html = new ReviewSection({ kinds, leftOut: emptyLeftOut() }, "EUR", "OK").html();

  // the tile counts the four lots and is not muted
  assert(html.includes('<a class="tile" href="#review-group-lot-at-loss"'), html);
  assert(html.includes('<span class="l">Lots</span><span class="f">4</span>'), html);
  const block = html.substring(
    html.indexOf('id="review-lot-at-loss"'),
    html.indexOf('id="review-group-costs-vs-result"'),
  );
  const chunks = block.split('<p class="group">');
  assertEquals(chunks.length, 3);
  // the instrument with the larger summed value comes first
  assert(chunks[1].startsWith("Synthetic Beta · 1 lot</p>"), chunks[1]);
  assert(chunks[2].startsWith("Synthetic Alpha · 3 lots</p>"), chunks[2]);
  assertEquals(occurrences(chunks[1], '<details class="signal"'), 1);
  assertEquals(occurrences(chunks[2], '<details class="signal"'), 3);
  // a lot row names its shares, the purchase date in its context line, and the lot return in bold
  const shown = chunks[2].matchAll(
    /<span class="n" title="[^"]*" data-sub="bought [0-9-]+">([0-9.]+) shares<\/span>([^<]*)<span class="sc"/g,
  );
  const returns = [...shown].map((m) => m[2]);
  assertEquals(returns.map((r) => r.replace(/[^−\d.%]/g, "")), ["−40.00%", "−15.00%", "−11.00%"]);
  // every signal has the anchor of its kind and subject
  assert(lots.every((l) => html.includes(`id="${anchor(l)}"`)));
});
