// Port of ExcessLevelPageTest: the lead card, the excess figure and the scale by level (change add-excess-levels), on
// invented figures. The period lasts 1,461 days, exactly four years, so the usual swing is twice the tracking error.
import { assert, assertAlmostEquals, assertFalse } from "@std/assert";
import { type BeforeTax, benchmarkReturn, portfolioReturn } from "../../src/core/benchmark_comparison.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { PeriodResult } from "../../src/core/performance_analysis.ts";
import type { Period } from "../../src/core/performance_periods.ts";
import type { Model } from "../../src/page/look_through_view_presenter.ts";
import { OverviewSection } from "../../src/page/overview_section.ts";
import { PerformanceSection } from "../../src/page/performance_section.ts";
import { type PerformanceInput, without } from "../../src/page/performance_input.ts";
import * as Texts from "../../src/page/texts.ts";
import { stripTags } from "../support/html_text.ts";

const OPENING = "2022-01-01";
const CLOSING = "2026-01-01";
const NO_SIGNALS = { kinds: [], leftOut: new Map() };

const d = (value: string) => new Dec(value);

/** The tracking error that gives a usual swing of the given percentage points over the four years. */
const swing = (points: string): number => Number.parseFloat(points) / 100 / 2;

const period: Period = { kind: "SINCE_FIRST_TRADE", opening: OPENING, closing: CLOSING, available: true };

function resultOf(capital: string): PeriodResult {
  const zero = d("0");
  return {
    period,
    performance: {
      openingDate: OPENING,
      closingDate: CLOSING,
      reportingCurrency: "EUR",
      ttwror: d("0.08"),
      irr: d("0.07"),
      breakdown: {
        openingValue: d(capital),
        unrealizedCapitalGains: zero,
        realizedCapitalGains: zero,
        income: zero,
        fees: zero,
        taxes: zero,
        currencyGains: zero,
        netDeposits: zero,
        closingValue: d(capital),
      },
    },
    instruments: [],
    performanceChange: zero,
    cashAndOther: zero,
    kinds: [],
  };
}

function beforeTax(earned: string, benchmarkEarned: string, capital: string): BeforeTax {
  return {
    beforeTax: d(earned),
    earned: d(benchmarkEarned),
    capital: d(capital),
    comparedWeight: d(capital),
    totalWeight: d(capital),
    taxesPaid: d("0"),
    unrealized: d("0"),
    items: [],
    leftOut: new Map(),
  };
}

function section(
  portfolioEarned: string,
  benchmarkEarned: string,
  capital: string,
  trackingError: number | null,
): PerformanceSection {
  const before = beforeTax(portfolioEarned, benchmarkEarned, capital);
  const portfolio = portfolioReturn(before);
  const input: PerformanceInput = {
    ...without("OK", null, "EUR", "OK", CLOSING, "IE00SYNTH0001", null),
    periods: [period],
    results: [resultOf(capital)],
    benchmarks: [{
      period,
      portfolioReturn: portfolio,
      benchmarkReturn: benchmarkReturn(before),
      excess: portfolio.minus(benchmarkReturn(before)),
      instruments: [],
      beforeTax: before,
      portfolioBeforeTax: portfolio,
    }],
    trackingError,
  };
  return new PerformanceSection(input, NO_SIGNALS);
}

const lead = (performance: PerformanceSection): string =>
  new OverviewSection(performance, NO_SIGNALS, null as unknown as Model, [], "").sinceFirstTradeLead();

/** 8% against 9% on 50,000: behind by EUR 500 and 1.00 pp. */
const behind = (trackingError: number | null): string => lead(section("4000", "4500", "50000", trackingError));

const text = (html: string): string => stripTags(html);

Deno.test("ExcessLevelPageTest.testClearlyBehindInTheVerdict", () => {
  const html = behind(swing("0.40"));
  assert(
    html.includes(
      '<div class="verdict down">Clearly behind the benchmark by EUR 500.00 and 1.00 ' +
        '<abbr title="percentage points">pp</abbr> before taxes<details',
    ),
    html,
  );
});

Deno.test("ExcessLevelPageTest.testAboutLevelInTheVerdict", () => {
  const html = behind(swing("3.00"));
  assert(
    html.includes(
      '<div class="verdict">About level with the benchmark: EUR 500.00 and 1.00 ' +
        '<abbr title="percentage points">pp</abbr> behind before taxes<details',
    ),
    html,
  );
});

Deno.test("ExcessLevelPageTest.testWithinTheUsualSwingsInTheVerdict", () => {
  const html = behind(swing("0.80"));
  assert(
    html.includes(
      '<div class="verdict down">Behind the benchmark, within the usual swings, by EUR 500.00' +
        ' and 1.00 <abbr title="percentage points">pp</abbr> before taxes<details',
    ),
    html,
  );
  assert(
    lead(section("4500", "4000", "50000", swing("0.80"))).includes(
      '<div class="verdict up">Ahead of the benchmark, within the usual swings, by EUR 500.00',
    ),
    "ahead",
  );
});

Deno.test("ExcessLevelPageTest.testHistoryTooShortInTheVerdict", () => {
  const html = behind(null);
  assert(
    html.includes(
      '<div class="verdict">Behind the benchmark by EUR 500.00 and 1.00 ' +
        '<abbr title="percentage points">pp</abbr> before taxes<details',
    ),
    html,
  );
  assert(
    html.includes(
      '<p class="vs level-note">The history is too short to judge the size of the gap: at least' +
        " 36 months are needed.</p>",
    ),
    html,
  );
  assertFalse(html.includes('<figure class="scale"'), html);
  assertFalse(html.includes("usual swing of this period"), html);
});

Deno.test("ExcessLevelPageTest.testExplanationNamesTheUsualSwing", () => {
  const html = text(lead(section("8000", "10240", "100000", swing("5.00"))));
  assert(
    html.includes(
      "The usual swing of this period is 5.00 pp. A portfolio like this one ends within 5.00 pp of" +
        " the benchmark in about two of three such periods by chance alone.",
    ),
    html,
  );
});

Deno.test("ExcessLevelPageTest.testLeadCardCarriesAStateOnlyWhenClear", () => {
  assert(behind(swing("0.40")).startsWith('<div class="lead neg" data-guide="lead">'));
  assert(lead(section("4500", "4000", "50000", swing("0.40"))).startsWith('<div class="lead pos" data-guide="lead">'));
  // inside the usual swings, about level and without a level the card has no state background
  assert(behind(swing("0.80")).startsWith('<div class="lead" data-guide="lead">'));
  assert(behind(swing("3.00")).startsWith('<div class="lead" data-guide="lead">'));
  assert(behind(null).startsWith('<div class="lead" data-guide="lead">'));
});

Deno.test("ExcessLevelPageTest.testDifferenceAboutLevelStaysPlain", () => {
  const html = lead(section("8000", "10240", "100000", swing("5.00")));
  assert(
    html.includes('<td class="pp"><span class="even">−2.24 <abbr title="percentage points">pp</abbr></span>'),
    html,
  );
  assert(html.includes('<td class="money"><span class="even">EUR −2,240.00</span>'), html);
  // beyond the usual swings the difference keeps its colour
  const clear = lead(section("8000", "10240", "100000", swing("1.00")));
  assert(clear.includes('<td class="pp"><span class="bad down">−2.24 '), clear);
});

function markerX(html: string): number {
  const m = /<line class="marker" x1="([0-9.]+)"/.exec(html);
  assert(m != null, html);
  return Number.parseFloat(m[1]);
}

Deno.test("ExcessLevelPageTest.testScaleMarkerInsideTheInnerRange", () => {
  const html = lead(section("8000", "10240", "100000", swing("5.00")));
  // the centre is 500; one usual swing reaches 160 to each side, so 2.24 of 5.00 pp behind is left of the centre and
  // inside the inner range
  const x = markerX(html);
  assert(x < 500 && x > 340, "marker at " + x);
  assert(html.includes('<rect class="inner" x="340.0"'), html);
  assert(html.includes('<rect class="outer" x="186.4"'), html);
  // the scale stands under the verdict and has a text alternative
  assert(
    html.indexOf('<figure class="scale"') > html.indexOf('class="verdict') &&
      html.indexOf('<figure class="scale"') < html.indexOf('<table class="lead-compare">'),
    html,
  );
  assert(
    html.includes(
      'role="img" aria-label="Scale of the gap to the benchmark. Gap: 2.24 pp behind. ' +
        'Usual swing: 5.00 pp. Level: About level with the benchmark."',
    ),
    html,
  );
  assert(html.includes('<svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true"'), html);
});

Deno.test("ExcessLevelPageTest.testScaleMarkerFarOutsideSitsAtTheEnd", () => {
  // 9.00 pp ahead with a usual swing of 2.00 pp is 4.5 usual swings: the marker stops at the right end
  const html = lead(section("19000", "10000", "100000", swing("2.00")));
  assertAlmostEquals(markerX(html), 980.0, 0.01);
  assert(html.includes("Gap: 9.00 pp ahead. Usual swing: 2.00 pp. Level: Clearly ahead of the benchmark."), html);
  const left = lead(section("1000", "10000", "100000", swing("2.00")));
  assertAlmostEquals(markerX(left), 20.0, 0.01);
});

Deno.test("ExcessLevelPageTest.testNoScaleWithoutAUsualSwing", () => {
  assertFalse(behind(null).includes('<figure class="scale"'));
  assertFalse(behind(null).includes("<svg"));
});

Deno.test("ExcessLevelPageTest.testPerformanceExcessFigureUsesTheSameLevel", () => {
  const excessItem = (performance: PerformanceSection) =>
    performance.panels()[0].items.find((i) => i.label === Texts.PerformanceExcessReturn)!;
  const about = section("8000", "10240", "100000", swing("5.00"));
  const item = excessItem(about);
  assert(item.note.endsWith("About level with the benchmark"), item.note);
  assertFalse(item.signed, "an about-level excess stays plain");
  assert(item.hint.includes("The usual swing of this period is 5.00 pp."), item.hint);
  assert(text(lead(about)).includes(item.note.substring(item.note.lastIndexOf(" · ") + 3)), item.note);
  const clearItem = excessItem(section("8000", "10240", "100000", swing("1.00")));
  assert(clearItem.note.endsWith("Clearly behind the benchmark"), clearItem.note);
  assert(clearItem.signed);
  // no level without a usual swing: the figure and its note stay as before
  const noneItem = excessItem(section("8000", "10240", "100000", null));
  assertFalse(noneItem.note.includes("benchmark,") || noneItem.note.includes("level"), noneItem.note);
  assert(noneItem.signed);
});

Deno.test("ExcessLevelPageTest.testPeriodSinceTheFirstTradeWithPricesStartingLaterHasALevel", () => {
  // the benchmark has no return for the whole period, the money comparison from the comparison start exists
  const before = beforeTax("6500", "10000", "100000");
  const input: PerformanceInput = {
    ...without("OK", null, "EUR", "OK", CLOSING, "IE00SYNTH0001", null),
    periods: [period],
    results: [resultOf("100000")],
    benchmarks: [{
      period,
      portfolioReturn: null,
      benchmarkReturn: null,
      excess: null,
      instruments: [],
      beforeTax: before,
      portfolioBeforeTax: null,
    }],
    comparisonStart: "2024-01-01",
    trackingError: 0.02,
  };
  const html = lead(new PerformanceSection(input, NO_SIGNALS));
  // 3.50 pp behind; the usual swing over the 731 days from the comparison start is 2.83 pp (over the four years from the
  // first trade it would be 4.00 pp, and the gap about level)
  assert(
    html.includes('<div class="verdict down">Behind the benchmark, within the usual swings, by EUR 3,500.00'),
    html,
  );
  assert(text(html).includes("The usual swing of this period is 2.83 pp."), html);
  assert(html.includes('<figure class="scale"'), html);
  assert(html.startsWith('<div class="lead" data-guide="lead">'), html);
});
