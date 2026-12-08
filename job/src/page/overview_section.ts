// Port of io.portfoliolens.page.OverviewSection: the Overview view, the entry point of the page. It answers first whether
// the portfolio is ahead of or behind the benchmark and why: a lead card, then what lifts and drags against the
// benchmark next to the returns per period, then the contributors, the first signals next to the largest exposures, and
// the data quality line (change page-clarity, design D3). It uses only what the page already has, and every part leads
// to its view. The parts that depend on a period are stacked variants of the periods of the Performance view and follow
// its selection.
import {
  type AfterTax,
  afterTax as afterTaxOf,
  afterTaxBenchmarkReturn,
  afterTaxDifference,
  afterTaxPortfolioReturn,
  type BeforeTax,
  benchmarkReturn as beforeTaxBenchmarkReturn,
  coverage as beforeTaxCoverage,
  difference as beforeTaxDifference,
  portfolioReturn as beforeTaxPortfolioReturn,
} from "../core/benchmark_comparison.ts";
import { Dec } from "../core/decimal.ts";
import { direction, isClear, type Reading } from "../core/excess_level.ts";
import { anchor, type Result as Signals, type Signal } from "../core/review_signals.ts";
import { type Exclusion, EXCLUSIONS } from "../core/trade_mirror.ts";
import type { PeriodKind } from "../core/performance_periods.ts";
import { compact, major } from "../data/page_data_writer.ts";
import type { Out } from "../job/gson.ts";
import * as Charts from "./charts.ts";
import { Domain, Layers } from "./charts.ts";
import { html as growthChart } from "./growth_chart.ts";
import { markTerms } from "./guide_marks.ts";
import { escape as e, hint, scriptJson } from "./html.ts";
import * as LevelWords from "./level_words.ts";
import type { CompanyRow, Model } from "./look_through_view_presenter.ts";
import { format } from "./message_format.ts";
import { amount, dir, figure, percent, points, signedFigure, signum, viewLink } from "./performance_format.ts";
import { benchmarkLabel, comparedUpTo, goldLabel } from "./performance_input.ts";
import {
  cell,
  col,
  ID as PERFORMANCE,
  noneCell,
  type Panel,
  type PerformanceSection,
  periodLabel,
  type Row,
  row,
  table,
  tableHtml,
  textCell,
  withBars,
} from "./performance_section.ts";
import { ID as REVIEW, label as signalLabel, subject as signalSubject } from "./review_section.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";
import { EXPOSURE, OVERVIEW_ID } from "./views.ts";

export const ID = OVERVIEW_ID;
const SIGNALS = 5;
const EXPOSURES = 5;

const link = (view: string, text: string): string => `<a href="#${view}" data-view="${view}">${e(text)}</a>`;

const d = (value: Dec): number => value.toNumber();

/** `String.replace("@@", by)`: literal, every occurrence. */
const withBy = (text: string, by: string): string => text.replaceAll("@@", () => by);

/** The tone of a sign: the class of a figure that means good or bad. */
const tone = (sign: number): string => sign > 0 ? "good up" : sign < 0 ? "bad down" : "even";

/**
 * The state class of the lead card: only a gap beyond the usual swings carries a state background; at the other levels
 * and without a level the card is plain (change add-excess-levels).
 */
const state = (reading: Reading | null): string =>
  reading != null && isClear(reading.level) ? (direction(reading.level) > 0 ? " pos" : " neg") : "";

/** The colour of the verdict: the direction of a gap within or beyond the usual swings, plain about level or without a level. */
function verdictTone(reading: Reading | null): string {
  if (reading == null) return "";
  const direct = direction(reading.level);
  return direct > 0 ? " up" : direct < 0 ? " down" : "";
}

/** A difference of two returns without its sign, as the verdict states it, with the unit's full name. */
const byPoints = (difference: Dec): string => figure(points(new Dec(difference.abs())).substring(1));

/** `BigDecimal.setScale(2, HALF_UP)`. */
const cents = (value: Dec): Dec => new Dec(value.toDecimalPlaces(2, Dec.ROUND_HALF_UP));

/** The percentage of a compared share without its decimals: `60%`. */
const wholePercent = (fraction: Dec): string => percent(fraction, false).replace(/\.\d+%/g, "%");

/**
 * The compared share below 100% and how many instruments were left out for each reason (change trade-mirror, design D5);
 * empty when every instrument is compared. The same from the compared share and the left-out counts, also for the bet
 * scoreboard (change add-bet-scoreboard).
 */
export function compared(coverage: Dec, leftOut: ReadonlyMap<Exclusion, number>): string {
  const parts: string[] = [];
  if (coverage.lt("0.995")) parts.push(format(Texts.OverviewCoverage, wholePercent(coverage)));
  const reasons: string[] = [];
  for (const reason of EXCLUSIONS) {
    const count = leftOut.get(reason) ?? 0;
    if (count > 0) {
      reasons.push(
        format(count === 1 ? Texts.OverviewLeftOutOne : Texts.OverviewLeftOutMany, count, Texts.leftOutReason(reason)),
      );
    }
  }
  if (reasons.length > 0) parts.push(format(Texts.OverviewLeftOut, reasons.join(", ")));
  return parts.join(" · ");
}

/** The compared share of a money comparison before taxes. */
export const comparedOf = (b: BeforeTax): string => compared(beforeTaxCoverage(b), b.leftOut);

/**
 * The portfolio against gold in one line below the table, after taxes when the table is (change lead-chart-and-gold, D3);
 * its state shows in its colour and mark, the card's state follows the benchmark.
 */
export function goldLine(
  out: string[],
  g: BeforeTax,
  after: AfterTax | null,
  currency: string,
  benchmarkCoverage: Dec,
): void {
  const diff = cents(after != null ? afterTaxDifference(after) : beforeTaxDifference(g));
  const gap = after != null
    ? afterTaxPortfolioReturn(after).minus(afterTaxBenchmarkReturn(after))
    : beforeTaxPortfolioReturn(g).minus(beforeTaxBenchmarkReturn(g));
  const sign = signum(diff);
  let template: string;
  if (after != null) {
    template = sign > 0
      ? Texts.OverviewGoldAheadAfterTax
      : sign < 0
      ? Texts.OverviewGoldBehindAfterTax
      : Texts.OverviewGoldEvenAfterTax;
  } else {
    template = sign > 0
      ? Texts.OverviewGoldAheadBeforeTax
      : sign < 0
      ? Texts.OverviewGoldBehindBeforeTax
      : Texts.OverviewGoldEvenBeforeTax;
  }
  const by = e(currency + " " + amount(new Dec(diff.abs()), false)) + " " + e(Texts.OverviewAnd) + " " + byPoints(gap);
  // the share of the capital gold compares, when it differs from the benchmark's named above (gold prices may start
  // later)
  const goldCoverage = beforeTaxCoverage(g);
  const coverage = goldCoverage.minus(benchmarkCoverage).abs().gte("0.005") && goldCoverage.lt("0.995")
    ? `<span class="lead-cov">${e(format(Texts.OverviewCoverage, wholePercent(goldCoverage)))}</span>`
    : "";
  out.push(
    `<div class="lead-gold"><span class="${tone(sign)}">${withBy(e(format(template, "@@")), by)}</span>${coverage}${
      hint(Texts.OverviewGoldHint)
    }</div>`,
  );
}

const compareHead = (out: string[]): void => {
  out.push(
    '<table class="lead-compare"><colgroup><col><col class="pct"><col class="pct"><col class="amt"><col class="pp"></colgroup><thead><tr><th></th><th>' +
      e(Texts.OverviewColPortfolio) + "</th><th>" + e(Texts.OverviewColBenchmark) + '</th><th colspan="2">' +
      e(Texts.OverviewColDifference) + "</th></tr></thead><tbody>",
  );
};

function source(out: string[], label: string, html: string): void {
  out.push(`<div><dt>${e(label)}</dt><dd>${html}</dd></div>`);
}

function list(
  out: string[],
  heading: string,
  items: readonly { name: string; amount: Dec }[],
  stateClass: string,
): void {
  out.push(`<div><p class="lead-h">${e(heading)}</p><ul>`);
  for (const item of items) {
    out.push(
      `<li><span>${e(item.name)}</span><span class="${stateClass}${dir(signum(item.amount))}">${
        figure(amount(item.amount, true))
      }</span></li>`,
    );
  }
  out.push("</ul></div>");
}

/** The Overview section for one run: the performance section, the signals, the look-through model and its companies. */
export class OverviewSection {
  readonly #performance: PerformanceSection;
  readonly #signals: Signals;
  readonly #company: Model;
  readonly #companies: readonly CompanyRow[];
  readonly #qualityLine: string;

  constructor(
    performance: PerformanceSection,
    signals: Signals,
    company: Model,
    companies: readonly CompanyRow[],
    qualityLine: string,
  ) {
    this.#performance = performance;
    this.#signals = signals;
    this.#company = company;
    this.#companies = companies;
    this.#qualityLine = qualityLine;
  }

  html(): string {
    const out: string[] = [];
    out.push(`<section id="${ID}" class="page-section"><h2>${e(Texts.OverviewHeading)}</h2>\n`);
    // the period tabs, one selection with the Performance view (change more-periods, design D4)
    if (this.#performance.panels().length > 0) this.#performance.periodTabs(out, "ov", "overview-periods");
    out.push('<div id="overview-body">');
    this.#figuresAndContributors(out);
    out.push('<div class="ov-pair">');
    this.#signalsHtml(out);
    this.#exposures(out);
    out.push("</div>", this.#qualityLine, "</div>\n</section>\n");
    return out.join("");
  }

  /** The lead card of the period since the first trade, or empty when that period is not there (change strategy-check). */
  sinceFirstTradeLead(): string {
    const out: string[] = [];
    const panel = this.#performance.panels().find((p) => p.kind === "SINCE_FIRST_TRADE");
    if (panel != null) this.#lead(out, panel);
    return out.join("");
  }

  /** One variant per period: heading with the period, the key figure row and the rankings. */
  #figuresAndContributors(out: string[]): void {
    const performance = this.#performance;
    const panels = performance.panels();
    if (panels.length === 0) {
      this.#row(out, null);
      const input = performance.input();
      const text = input.state === "NO_TRADES"
        ? Texts.PerformanceNoTrades
        : input.state === "FAILED"
        ? format(Texts.PerformanceFailed, input.failure ?? "")
        : Texts.PerformanceNoPeriod;
      out.push(`<p class="empty">${e(text)}</p>`);
      return;
    }
    // only the default period is markup; the others are data the script builds from (design D2)
    out.push('<div class="stack" id="overview-periods">');
    const data = new Map<string, Out>();
    for (const panel of panels) {
      const kind = panel.kind;
      const isDefault = panel.kind === performance.defaultPeriod();
      out.push(
        `<div class="variant${isDefault ? " current" : ""}" data-period="${kind}"${
          isDefault ? ">" : ' data-lazy="ov">'
        }`,
      );
      const inner: string[] = [];
      this.#variant(inner, panel);
      if (isDefault) out.push(inner.join(""));
      else data.set(kind, markTerms(inner.join("")));
      out.push("</div>");
    }
    out.push(`</div><script type="application/json" id="ov-data">${scriptJson(compact(data))}</script>`);
  }

  /** One period of the Overview: heading, lead card, key figures, rankings and the returns per period. */
  #variant(out: string[], panel: Panel): void {
    const kind = panel.kind;
    out.push(
      `<h3 class="perf-period">${e(panel.label)}<span class="perf-range">${
        e(panel.compareRange ?? panel.range)
      }</span></h3>`,
    );
    if (panel.compareRange != null) {
      out.push(
        `<p class="view-notice">${
          e(panel.compare.gold != null ? Texts.OverviewRangeFromGold : Texts.OverviewRangeFromBenchmark)
        }</p>`,
      );
    }
    this.#lead(out, panel);
    this.#row(out, panel);
    // the first ranking (lift and drag with a benchmark, else the contributors) next to the returns per period
    const rankings = panel.rankings;
    out.push('<div class="ov-pair">');
    if (rankings.length > 0) tableHtml(out, rankings[0], `ov-${kind}-`, PERFORMANCE);
    this.#periods(out, panel.kind);
    out.push("</div>");
    for (const ranking of rankings.slice(Math.min(1, rankings.length))) {
      tableHtml(out, ranking, `ov-${kind}-`, PERFORMANCE);
    }
  }

  /**
   * The lead card in four parts (change lead-card-layout, D1): the verdict with the difference in money and points and
   * what it compares, a table of both returns after and before taxes, the largest drags and lifts, and the sources.
   * Without a money comparison the time-weighted returns; without a benchmark the return alone.
   */
  #lead(out: string[], panel: Panel): void {
    const c = panel.compare;
    if (c.beforeTax != null) {
      this.#moneyLead(out, panel, c.beforeTax);
      return;
    }
    const excess = c.excess;
    const sign = excess == null ? 0 : signum(excess);
    const reading = c.reading;
    out.push(`<div class="lead${state(reading)}" data-guide="lead"><p class="verdict${verdictTone(reading)}">`);
    if (excess != null && c.portfolio != null && c.benchmark != null) {
      if (reading != null) out.push(LevelWords.verdict(reading, byPoints(excess), ""));
      else {
        const text = format(
          sign > 0 ? Texts.OverviewAhead : sign < 0 ? Texts.OverviewBehind : Texts.OverviewEven,
          "@@",
        );
        out.push(withBy(e(text), byPoints(excess)));
      }
      out.push("</p>");
      if (reading != null) out.push(LevelWords.scale(reading));
      this.#levelNote(out, reading);
      out.push(`<p class="vs">${e(Texts.OverviewAfterTaxBasis)}${e(this.#performance.cashNote())}</p>`);
      compareHead(out);
      this.#compareRow(out, "", e(Texts.OverviewRowTimeWeighted), c.portfolio, c.benchmark, null, excess, reading);
      out.push("</tbody></table>");
      this.#why(out, c.drivers);
      this.#sources(out, panel, null, false);
    } else {
      out.push(
        e(format(
          Texts.OverviewReturnOnly,
          c.portfolio == null ? Texts.PerformanceNotAvailable : percent(c.portfolio, true),
        )),
        "</p>",
      );
      if (panel.notice !== "") out.push(`<p class="vs">${e(panel.notice)}</p>`);
      this.#why(out, c.drivers);
      this.#sources(out, panel, null, false);
    }
    out.push("</div>");
  }

  /**
   * The fair comparison in money: the instruments' cash flows mirrored in the benchmark, led by the figure before taxes,
   * with the figure after taxes on the liquidation basis in the second row when a tax rate is known (change trade-mirror,
   * design D7).
   */
  #moneyLead(out: string[], panel: Panel, b: BeforeTax): void {
    const c = panel.compare;
    const input = this.#performance.input();
    const currency = input.reportingCurrency;
    const rate = input.taxRate;
    // actual taxes over the whole history; the period's own earnings taxed in a shorter period, also since the first trade
    // when the comparison opens on a later comparison start (change comparison-start, D4)
    const since = panel.kind === "SINCE_FIRST_TRADE";
    const whole = since && input.comparisonStart == null;
    const after = rate == null ? null : afterTaxOf(b, rate.rate, whole);
    const diff = cents(beforeTaxDifference(b));
    const gap = beforeTaxPortfolioReturn(b).minus(beforeTaxBenchmarkReturn(b));
    const sign = signum(diff);
    // money and points at the same weight in the verdict (change lead-card-layout, D1.1)
    const by = e(currency + " " + amount(new Dec(diff.abs()), false)) + " " + e(Texts.OverviewAnd) + " " +
      byPoints(gap);
    const reading = c.reading;
    const template = sign > 0
      ? Texts.OverviewAheadBeforeTax
      : sign < 0
      ? Texts.OverviewBehindBeforeTax
      : Texts.OverviewEvenBeforeTax;
    // the verdict is worded by the level of the gap; the card carries a state only at the clear level (change
    // add-excess-levels)
    const verdict = reading != null
      ? LevelWords.verdict(reading, by, Texts.LevelBasisBeforeTax)
      : withBy(e(format(template, "@@")), by);
    out.push(
      `<div class="lead${state(reading)}" data-guide="lead"><div class="verdict${verdictTone(reading)}">${verdict}${
        hint(Texts.OverviewBeforeTaxHint)
      }</div>`,
    );
    if (reading != null) out.push(LevelWords.scale(reading));
    this.#levelNote(out, reading);
    out.push(`<p class="vs">${e(Texts.OverviewScope)}`);
    const comparedText = comparedOf(b);
    if (comparedText !== "") out.push(" · ", e(comparedText));
    out.push(e(this.#performance.cashNote()), "</p>");
    // the chart next to the table on wide screens, below it on narrow ones (change lead-chart-and-gold, D4)
    const gold = input.gold;
    const chart = growthChart(c.growth, gold == null ? Texts.OverviewSourceGold : goldLabel(gold));
    out.push(`<div class="lead-body${chart === "" ? "" : " with-chart"}"><div class="lead-main">`);
    compareHead(out);
    this.#compareRow(
      out,
      "",
      e(Texts.OverviewRowBeforeTax),
      beforeTaxPortfolioReturn(b),
      beforeTaxBenchmarkReturn(b),
      beforeTaxDifference(b),
      gap,
      reading,
    );
    if (after != null) {
      this.#compareRow(
        out,
        "alt",
        e(Texts.OverviewRowAfterTax) + ' <span class="rate">' + e(percent(rate!.rate, false)) + "</span>" +
          hint(Texts.OverviewAfterTaxHint),
        afterTaxPortfolioReturn(after),
        afterTaxBenchmarkReturn(after),
        afterTaxDifference(after),
        afterTaxPortfolioReturn(after).minus(afterTaxBenchmarkReturn(after)),
        reading,
      );
    }
    out.push("</tbody></table>");
    // gold before taxes like the verdict (change trade-mirror, design D7)
    if (c.gold != null) goldLine(out, c.gold, null, currency, beforeTaxCoverage(b));
    if (after == null) out.push(`<p class="vs alt">${e(Texts.OverviewNoTaxRate)}</p>`);
    this.#why(out, c.drivers);
    this.#sources(out, panel, after != null ? whole : null, since);
    out.push("</div>", chart, "</div></div>");
  }

  /**
   * What stands under the verdict: the scale was drawn by the caller; here the explanation of the usual swing, or with a
   * history under 36 months the line that it is too short to judge the size of the gap.
   */
  #levelNote(out: string[], reading: Reading | null): void {
    if (reading != null) out.push(`<p class="vs level-note">${e(LevelWords.explanation(reading))}</p>`);
    else if (this.#performance.input().trackingError == null) {
      out.push(`<p class="vs level-note">${e(LevelWords.shortHistory())}</p>`);
    }
  }

  /**
   * One row of the comparison table; the differences in the colour of their own sign, money and percentage points in
   * columns of their own so both align across the rows.
   */
  #compareRow(
    out: string[],
    cls: string,
    label: string,
    portfolio: Dec,
    benchmark: Dec,
    money: Dec | null,
    gap: Dec,
    reading: Reading | null,
  ): void {
    // a gap about level keeps its sign and stays plain (guide "Meaning markers")
    const plain = reading != null && reading.level === "ABOUT_LEVEL";
    out.push(
      `<tr${cls === "" ? "" : ` class="${cls}"`}><th scope="row">${label}</th><td>${
        e(percent(portfolio, true))
      }</td><td>${e(percent(benchmark, true))}</td><td class="money">`,
    );
    if (money != null) {
      const v = cents(money);
      out.push(
        `<span class="${plain ? "even" : tone(signum(v))}">${
          e(this.#performance.input().reportingCurrency + " " + amount(v, true))
        }</span>`,
      );
    }
    out.push(
      `</td><td class="pp"><span class="${plain ? "even" : tone(signum(gap))}">${figure(points(gap))}</span></td></tr>`,
    );
  }

  /**
   * The largest drags and lifts as two lists side by side (change lead-card-layout, D1.4); a side without entries is
   * left out and the other takes the width.
   */
  #why(
    out: string[],
    drivers: {
      againstBenchmark: boolean;
      drags: readonly { name: string; amount: Dec }[];
      lifts: readonly { name: string; amount: Dec }[];
    },
  ): void {
    if (drivers.drags.length === 0 && drivers.lifts.length === 0) return;
    const bench = drivers.againstBenchmark;
    out.push('<div class="lead-why">');
    if (drivers.drags.length > 0) {
      list(out, bench ? Texts.OverviewCostMost : Texts.OverviewLargestLosses, drivers.drags, "bad");
    }
    if (drivers.lifts.length > 0) {
      list(out, bench ? Texts.OverviewHelpedMost : Texts.OverviewLargestGains, drivers.lifts, "good");
    }
    out.push(
      `</div><p class="table-unit">${
        e(format(
          bench ? Texts.OverviewWhyUnitExcess : Texts.OverviewWhyUnitContribution,
          this.#performance.input().reportingCurrency,
        ))
      }</p>`,
    );
  }

  /**
   * The sources (change lead-card-layout, D1.5): the benchmark by name, the figures as Portfolio Performance shows them,
   * and the tax rate with its source; `whole` is set with a tax rate and says whether the period is the whole history.
   */
  #sources(out: string[], panel: Panel, whole: boolean | null, since: boolean): void {
    const c = panel.compare;
    const input = this.#performance.input();
    const rows: string[] = [];
    if (input.benchmarkId != null) {
      source(
        rows,
        Texts.OverviewSourceBenchmark,
        `<span class="bench">${e(benchmarkLabel(input) ?? input.benchmarkId)}</span>${e(Texts.OverviewBenchmarkKind)}`,
      );
    }
    // gold named like the benchmark, when it is compared (change lead-chart-and-gold)
    if (c.gold != null && input.gold != null) {
      const g = input.gold;
      source(
        rows,
        Texts.OverviewSourceGold,
        `<span class="bench">${e(g.name == null ? g.id : g.name + " · " + g.id)}</span>${
          e(Texts.OverviewBenchmarkKind)
        }`,
      );
    }
    if (c.ttwror != null) {
      const t = c.ttwror;
      source(
        rows,
        Texts.OverviewSourcePp,
        e(
          c.irr != null
            ? format(Texts.OverviewPpValue, percent(t, true), percent(c.irr, true))
            : format(Texts.OverviewPpValueNoIrr, percent(t, true)),
        ),
      );
    }
    if (whole != null) {
      const r = input.taxRate!;
      let text = percent(r.rate, false) + ", " +
        (r.set
          ? Texts.OverviewRateSet
          : r.name != null
          ? format(Texts.OverviewRateMatched, r.name)
          : Texts.OverviewRateInferred);
      if (!whole) text += " · " + (since ? Texts.OverviewComparedFromTax : Texts.OverviewPeriodTax);
      source(rows, Texts.OverviewSourceTax, e(text));
    }
    // since the first trade the comparison opens on the first common price day of the yardsticks when it is later
    // (change comparison-start, D3)
    if (since && input.comparisonStart != null) {
      source(
        rows,
        Texts.OverviewSourceComparedFrom,
        e(
          format(
            c.gold != null ? Texts.OverviewComparedFromValueGold : Texts.OverviewComparedFromValue,
            Values.Date.format(input.comparisonStart),
          ),
        ),
      );
    }
    // the comparison ends before the holdings date on the newest price day of the yardsticks (change comparison-date)
    const upTo = comparedUpTo(input);
    if (upTo != null) {
      source(rows, Texts.OverviewSourceCompared, e(format(Texts.OverviewComparedValue, Values.Date.format(upTo))));
    }
    if (rows.length > 0) out.push(`<dl class="lead-sources">${rows.join("")}</dl>`);
  }

  /**
   * The portfolio and the benchmark return of every period on one scale, each period one row whose bars are background
   * layers of one element (design D4); a period that is not available is a muted row.
   */
  #periods(out: string[], current: PeriodKind): void {
    const performance = this.#performance;
    const values: number[] = [];
    for (const p of performance.panels()) {
      if (p.compare.portfolio != null) values.push(d(p.compare.portfolio));
      if (p.compare.benchmark != null) values.push(d(p.compare.benchmark));
    }
    const domain = Domain.of(values);
    const withBenchmark = performance.panels().some((p) => p.compare.benchmark != null);
    out.push(
      `<div class="perf-block periods"><h3>${e(Texts.OverviewPeriodsTitle)}${
        hint(Texts.OverviewPeriodsHint)
      }</h3><p class="legend"><span style="--lc:var(${Charts.POS})">${
        e(Texts.OverviewLegendGain)
      }</span><span style="--lc:var(${Charts.NEG})">${e(Texts.OverviewLegendLoss)}</span>`,
    );
    if (withBenchmark) out.push(`<span style="--lc:var(${Charts.BENCH})">${e(Texts.OverviewLegendBenchmark)}</span>`);
    out.push("</p>");
    for (const period of performance.input().periods) {
      const label = periodLabel(period.kind);
      const panel = performance.panels().find((p) => p.kind === period.kind) ?? null;
      const cur = period.kind === current ? " cur" : "";
      if (panel == null || panel.compare.portfolio == null) {
        out.push(
          `<div class="pr off${cur}" title="${e(format(Texts.PerformancePeriodUnavailable, label))}"><span class="pl">${
            e(label)
          }</span><span class="pv">${e(Texts.OverviewNotAvailable)}</span></div>`,
        );
        continue;
      }
      const c = panel.compare;
      const layers = new Layers(domain).zero().bar(0, d(c.portfolio!));
      if (c.benchmark != null) layers.bar(1, 0, d(c.benchmark), Charts.BENCH);
      const portfolio = percent(c.portfolio!, true);
      const text = c.benchmark != null ? format(Texts.PerformanceVs, portfolio, percent(c.benchmark, true)) : portfolio;
      const aria = c.benchmark != null
        ? format(Texts.OverviewPeriodAria, label, portfolio, percent(c.benchmark, true))
        : label + ": " + portfolio;
      out.push(
        `<div class="pr${cur}"><span class="pl">${e(label)}</span><span class="pb" role="img" aria-label="${
          e(aria)
        }" style="${layers.style()}"></span><span class="pv">${e(text)}</span></div>`,
      );
    }
    out.push("</div>");
  }

  /** Securities value, the performance-driven change of the period and the number of signals. */
  #row(out: string[], panel: Panel | null): void {
    out.push('<div class="summary perf-summary"><dl>');
    figureOf(out, EXPOSURE, Texts.LookThroughSummaryValue, this.#company.summary.valueText, false);
    if (panel != null) {
      for (const i of panel.items) {
        if (i.label === Texts.PerformanceChange) figureOf(out, PERFORMANCE, i.label, i.value, true);
      }
    }
    figureOf(
      out,
      REVIEW,
      Texts.OverviewSignalsTitle,
      String(this.#signals.kinds.reduce((n, k) => n + k.signals.length, 0)),
      false,
    );
    out.push("</dl></div>");
  }

  /**
   * The first signals in the order of the Signals view, each leading to its signal: the name in regular weight, its kind
   * as a label on the right (change lead-card-look, D6).
   */
  #signalsHtml(out: string[]): void {
    const all: Signal[] = [];
    for (const kind of this.#signals.kinds) all.push(...[...kind.signals].sort((a, b) => b.ordering.cmp(a.ordering)));
    out.push(
      `<div class="perf-block" id="overview-signals"><h3>${e(Texts.OverviewSignalsTitle)}${viewLink(REVIEW)}</h3>`,
    );
    if (all.length === 0) out.push(`<p class="empty">${e(Texts.ReviewNoSignalAtAll)}</p>`);
    else {
      const shown = all.slice(0, Math.min(SIGNALS, all.length));
      out.push('<ul class="signals">');
      for (const signal of shown) {
        const id = anchor(signal);
        out.push(
          `<li><a href="#${e(id)}" data-signal="${e(id)}">${e(signalSubject(signal))}</a><small>${
            e(signalLabel(signal.kind))
          }</small></li>`,
        );
      }
      out.push(`</ul><p class="table-unit">${e(format(Texts.OverviewSignalsShown, shown.length, all.length))}</p>`);
    }
    out.push("</div>");
  }

  /** The largest companies of the look-through, from the rows of the Company table. */
  #exposures(out: string[]): void {
    const rows: Row[] = [];
    for (const r of this.#companies) {
      if (rows.length === EXPOSURES) break;
      // the look-through counts in minor units of the currency, the table shows major units
      const text = major({ unscaled: BigInt(r.total.toFixed(0)), scale: 0 }, this.#company.currencyCode).text;
      const total = new Dec(text);
      if (signum(total) > 0) {
        rows.push(
          row("", [
            textCell(r.label),
            cell(amount(total, false), text),
            r.shareText == null ? noneCell() : textCell(r.shareText),
          ]),
        );
      }
    }
    const t = table(
      "exposures",
      Texts.OverviewExposuresTitle,
      "",
      format(Texts.PerformanceAmountsIn, this.#company.currencyCode),
      Texts.LookThroughLabelEmptyPortfolio,
      [
        col(Texts.OverviewCompanyColumn, "NAME", false),
        col(Texts.PerformanceColAmount, "BAR_AMOUNT", false),
        col(Texts.OverviewShareColumn, "PERCENT", false),
      ],
      withBars(rows, 1, "--tm-bg"),
      [],
      -1,
      "",
      false,
    );
    tableHtml(out, t, "ov-", EXPOSURE);
  }
}

/** A key figure; `signed` shows it in the colour of its sign (guide "Meaning markers"). */
function figureOf(out: string[], view: string, label: string, value: string, signed: boolean): void {
  out.push(
    `<div><dt>${link(view, label)}</dt><dd><span>${signed ? signedFigure(value) : figure(value)}</span></dd></div>`,
  );
}
