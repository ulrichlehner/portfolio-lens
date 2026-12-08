// Port of io.portfoliolens.page.ReviewSection: the Review section (design D7): the statement that signals are
// measurements, every kind in its fixed order with rule and threshold, then its signals or the reason it was not
// evaluated, and the counts of what was left out. It is rendered on the server and needs no script. A signal states its
// subject, the measured values with their periods or windows, and the rule it meets; it recommends nothing.
import type { BenchmarkState } from "../core/benchmark_source.ts";
import { Dec } from "../core/decimal.ts";
import {
  anchor,
  type KindResult,
  LEFT_OUT_REASONS,
  type LeftOut,
  type Measure,
  type Metric,
  type NotEvaluated,
  type Result,
  type Signal,
} from "../core/review_signals.ts";
import { kindId, kindThreshold, kindUnit, ordinal, type SignalKind } from "../core/signal_kind.ts";
import { Domain, Layers } from "./charts.ts";
import * as Charts from "./charts.ts";
import { escape as e, hint } from "./html.ts";
import { formatFixed } from "./java_format.ts";
import { format } from "./message_format.ts";
import { amount, MINUS, percent, points, signum } from "./performance_format.ts";
import { LABELS } from "./performance_facts.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";

export const ID = "review";

/** A chip on a table row: the label of a signal kind and the anchor of the signal in this section. */
export interface Chip {
  readonly label: string;
  readonly anchor: string;
}

/** A literal replacement of every `token` (`String.replace(CharSequence, CharSequence)`). */
const fill = (template: string, token: string, value: string): string => template.replaceAll(token, () => value);

// ---- texts per kind

const LABEL: Readonly<Record<SignalKind, string>> = {
  BEHIND_BENCHMARK: Texts.ReviewLabelBehindBenchmark,
  BEHIND_PORTFOLIO: Texts.ReviewLabelBehindPortfolio,
  RETURN_FOR_RISK: Texts.ReviewLabelReturnForRisk,
  FUND_DUPLICATION: Texts.ReviewLabelFundDuplication,
  HELD_VIA_FUNDS: Texts.ReviewLabelHeldViaFunds,
  SMALL_POSITION: Texts.ReviewLabelSmallPosition,
  LOT_AT_LOSS: Texts.ReviewLabelLotAtLoss,
  COSTS_VS_RESULT: Texts.ReviewLabelCostsVsResult,
};

const RULE: Readonly<Record<SignalKind, string>> = {
  BEHIND_BENCHMARK: Texts.ReviewRuleBehindBenchmark,
  BEHIND_PORTFOLIO: Texts.ReviewRuleBehindPortfolio,
  RETURN_FOR_RISK: Texts.ReviewRuleReturnForRisk,
  FUND_DUPLICATION: Texts.ReviewRuleFundDuplication,
  HELD_VIA_FUNDS: Texts.ReviewRuleHeldViaFunds,
  SMALL_POSITION: Texts.ReviewRuleSmallPosition,
  LOT_AT_LOSS: Texts.ReviewRuleLotAtLoss,
  COSTS_VS_RESULT: Texts.ReviewRuleCostsVsResult,
};

const THRESHOLD: Readonly<Record<SignalKind, string>> = {
  BEHIND_BENCHMARK: Texts.ReviewThresholdBehindBenchmark,
  BEHIND_PORTFOLIO: Texts.ReviewThresholdBehindPortfolio,
  RETURN_FOR_RISK: Texts.ReviewThresholdReturnForRisk,
  FUND_DUPLICATION: Texts.ReviewThresholdFundDuplication,
  HELD_VIA_FUNDS: Texts.ReviewThresholdHeldViaFunds,
  SMALL_POSITION: Texts.ReviewThresholdSmallPosition,
  LOT_AT_LOSS: Texts.ReviewThresholdLotAtLoss,
  COSTS_VS_RESULT: Texts.ReviewThresholdCostsVsResult,
};

const WHY: Readonly<Record<SignalKind, string>> = {
  BEHIND_BENCHMARK: Texts.ReviewWhyBehindBenchmark,
  BEHIND_PORTFOLIO: Texts.ReviewWhyBehindPortfolio,
  RETURN_FOR_RISK: Texts.ReviewWhyReturnForRisk,
  FUND_DUPLICATION: Texts.ReviewWhyFundDuplication,
  HELD_VIA_FUNDS: Texts.ReviewWhyHeldViaFunds,
  SMALL_POSITION: Texts.ReviewWhySmallPosition,
  LOT_AT_LOSS: Texts.ReviewWhyLotAtLoss,
  COSTS_VS_RESULT: Texts.ReviewWhyCostsVsResult,
};

const LEFT_OUT_LABEL: Readonly<Record<LeftOut, string>> = {
  SHORT_HOLDING: Texts.ReviewLeftOutShortHolding,
  RECENT_LOT: Texts.ReviewLeftOutRecentLot,
  RECENT_PURCHASE: Texts.ReviewLeftOutRecentPurchase,
  INCOMPLETE_LOT_DATA: Texts.ReviewLeftOutIncompleteLotData,
  SHORT_POSITION: Texts.ReviewLeftOutShortPosition,
};

export const label = (kind: SignalKind): string => LABEL[kind];

// ---- formats

/** The threshold as a plain number: a count, years, or a percentage without trailing zeros. */
function number(kind: SignalKind): string {
  const value = kindThreshold(kind);
  return kindUnit(kind) === "FRACTION" ? plain(new Dec(value.mul(100))) + "%" : plain(value);
}

/** `value.stripTrailingZeros().toPlainString()`. */
const plain = (value: Dec): string => value.isZero() ? "0" : value.toFixed();

/** `new DecimalFormat("#,##0").format(value)`: half-even, grouped. */
function groupedInteger(value: number | Dec): string {
  const rounded = new Dec(value).toDecimalPlaces(0, Dec.ROUND_HALF_EVEN);
  const text = rounded.abs().toFixed(0).replace(/\B(?=(\d{3})+$)/g, ",");
  return rounded.isNegative() ? "-" + text : text;
}

export function thresholdText(kind: SignalKind): string {
  return fill(THRESHOLD[kind], "{0}", number(kind));
}

function window(measure: Measure): string {
  const period = measure.period == null ? "" : LABELS[measure.period];
  const range = measure.window == null
    ? ""
    : Values.Date.format(measure.window.start) + " to " + Values.Date.format(measure.window.end);
  if (period === "") return range;
  return range === "" ? period : period + ", " + range;
}

const first = (signal: Signal, metric: Metric): Measure | null =>
  signal.measures.find((m) => m.metric === metric) ?? null;

const all = (signal: Signal, metric: Metric): Measure[] => signal.measures.filter((m) => m.metric === metric);

const share = (signal: Signal, metric: Metric): string => {
  const m = first(signal, metric);
  return m == null ? Texts.PerformanceNotAvailable : percent(m.value, false);
};

const percentOf = (m: Measure | null): string => m == null ? Texts.PerformanceNotAvailable : percent(m.value, true);

export function subject(signal: Signal): string {
  const s = signal.subject;
  switch (s.type) {
    case "instrument":
      return s.name;
    case "fundPair":
      return s.firstName + " and " + s.secondName;
    case "company":
      return s.label;
    case "lot":
      return s.instrumentName + ", lot of " + plain(s.shares) + " bought " + Values.Date.format(s.start);
  }
}

// ---- chips

/** One chip per signal kind among the given signals, in the order of the kinds. */
export function chips(signals: readonly Signal[]): Chip[] {
  const byKind = new Map<SignalKind, Chip>();
  for (const signal of signals) {
    if (!byKind.has(signal.kind)) byKind.set(signal.kind, { label: label(signal.kind), anchor: anchor(signal) });
  }
  // an EnumMap iterates in the order of the kinds
  return [...byKind].sort(([a], [b]) => ordinal(a) - ordinal(b)).map(([, chip]) => chip);
}

/**
 * One chip with the number of signals of a row: it leads to the first signal and names the kinds in its title, so no
 * label is cut and the row keeps its height (design D8). Empty without signals.
 */
export function countChip(chips: readonly Chip[]): string {
  if (chips.length === 0) return "";
  const first = chips[0].anchor;
  const names = chips.map((c) => c.label).join(", ");
  return `<a class="chip count" href="#${e(first)}" data-signal="${e(first)}" title="${e(names)}">${
    format(Texts.ChipSignals, chips.length)
  }</a>`;
}

/** The chip column of a Funds table row: the count chip of its signals. */
export const chipCell = (chips: readonly Chip[]): string => `<td class="chips">${countChip(chips)}</td>`;

/** A chip that links to its signal in the Review view. */
export const chipHtml = (chip: Chip): string =>
  `<a class="chip" href="#${e(chip.anchor)}" data-signal="${e(chip.anchor)}" title="${e(chip.label)}">${
    e(chip.label)
  }</a>`;

// ---- groups and charts

/** The signal groups of the tiles, each with its kinds in the order of the fixed thresholds. */
export interface Group {
  readonly label: string;
  readonly kinds: readonly SignalKind[];
}

export const GROUPS: readonly Group[] = [
  { label: Texts.ReviewGroupPerformance, kinds: ["BEHIND_BENCHMARK", "BEHIND_PORTFOLIO", "RETURN_FOR_RISK"] },
  { label: Texts.ReviewGroupStructure, kinds: ["FUND_DUPLICATION", "HELD_VIA_FUNDS", "SMALL_POSITION"] },
  { label: Texts.ReviewGroupLots, kinds: ["LOT_AT_LOSS"] },
  { label: Texts.ReviewGroupCosts, kinds: ["COSTS_VS_RESULT"] },
];

/** The row of a period in the charts with one row per period. */
function track(measure: Measure, index: number): number {
  switch (measure.period) {
    case "ONE_YEAR":
      return 0;
    case "THREE_YEARS":
      return 1;
    case "SINCE_FIRST_TRADE":
      return 2;
    // the signals compare only 1 year, 3 years and since the first trade
    default:
      return Math.min(index, Charts.TRACKS - 1);
  }
}

const d = (value: Dec): number => value.toNumber();

const v = (signal: Signal, metric: Metric): number => {
  const m = first(signal, metric);
  return m == null ? 0 : d(m.value);
};

const has = (signal: Signal, metric: Metric): boolean => first(signal, metric) != null;

/** The values a kind's chart shows, so every row of a kind has the same scale (design D4). */
function extent(signal: Signal): number[] {
  const values: number[] = [];
  const threshold = d(kindThreshold(signal.kind));
  switch (signal.kind) {
    case "BEHIND_BENCHMARK":
      all(signal, "EXCESS_RETURN").forEach((m) => values.push(d(m.value)));
      break;
    case "BEHIND_PORTFOLIO":
      all(signal, "RETURN").forEach((m) => values.push(d(m.value)));
      all(signal, "PORTFOLIO_RETURN").forEach((m) => values.push(d(m.value)));
      break;
    case "RETURN_FOR_RISK":
      values.push(v(signal, "RETURN"));
      values.push(v(signal, "BENCHMARK_RETURN"));
      values.push(-Math.abs(v(signal, "MAX_DRAWDOWN")));
      values.push(-Math.abs(v(signal, "BENCHMARK_MAX_DRAWDOWN")));
      break;
    case "FUND_DUPLICATION":
      values.push(1);
      break;
    case "HELD_VIA_FUNDS":
      values.push(v(signal, "FUND_SHARE") + v(signal, "DIRECT_SHARE"));
      values.push(threshold * 2);
      break;
    case "SMALL_POSITION":
      values.push(v(signal, "VALUE_SHARE"));
      values.push(threshold * 2);
      break;
    case "LOT_AT_LOSS":
      values.push(v(signal, "LOT_RETURN"));
      values.push(v(signal, "BENCHMARK_RETURN"));
      values.push(-threshold * 1.5);
      break;
    case "COSTS_VS_RESULT":
      values.push(v(signal, "GROSS_RESULT"));
      values.push(Math.abs(v(signal, "COSTS")));
      break;
  }
  return values;
}

/** The background layers of a signal's chart (design D2). */
export function chart(signal: Signal, domain: Domain): string {
  const layers = new Layers(domain);
  const threshold = d(kindThreshold(signal.kind));
  switch (signal.kind) {
    case "BEHIND_BENCHMARK": {
      layers.zero();
      const gaps = all(signal, "EXCESS_RETURN");
      gaps.forEach((gap, i) => layers.bar(track(gap, i), d(gap.value)));
      break;
    }
    case "BEHIND_PORTFOLIO": {
      layers.zero();
      const returns = all(signal, "RETURN");
      const portfolio = all(signal, "PORTFOLIO_RETURN");
      returns.forEach((r, i) => layers.bar(track(r, i), d(r.value)));
      portfolio.forEach((p, i) => layers.dot(track(p, i), d(p.value), Charts.PORTFOLIO));
      break;
    }
    case "RETURN_FOR_RISK":
      layers.zero().bar(0, v(signal, "RETURN")).bar(1, -Math.abs(v(signal, "MAX_DRAWDOWN")));
      if (has(signal, "BENCHMARK_RETURN")) layers.dot(0, v(signal, "BENCHMARK_RETURN"), Charts.BENCH);
      if (has(signal, "BENCHMARK_MAX_DRAWDOWN")) {
        layers.dot(1, -Math.abs(v(signal, "BENCHMARK_MAX_DRAWDOWN")), Charts.BENCH);
      }
      break;
    case "FUND_DUPLICATION":
      layers.threshold(threshold).bar(1, 0, v(signal, "OVERLAP"), Charts.SHARE);
      break;
    case "HELD_VIA_FUNDS": {
      const funds = v(signal, "FUND_SHARE");
      layers.threshold(threshold).bar(1, 0, funds, Charts.SHARE).bar(
        1,
        funds,
        funds + v(signal, "DIRECT_SHARE"),
        Charts.SHARE_2,
      );
      break;
    }
    case "SMALL_POSITION":
      layers.threshold(threshold).bar(1, 0, v(signal, "VALUE_SHARE"), Charts.SHARE);
      break;
    case "LOT_AT_LOSS":
      layers.zero().threshold(-threshold).bar(1, v(signal, "LOT_RETURN"));
      if (has(signal, "BENCHMARK_RETURN")) layers.dot(1, v(signal, "BENCHMARK_RETURN"), Charts.BENCH);
      break;
    case "COSTS_VS_RESULT": {
      const gross = v(signal, "GROSS_RESULT");
      layers.threshold(gross * threshold).bar(0, 0, gross, Charts.colourOf(gross)).bar(
        1,
        0,
        Math.abs(v(signal, "COSTS")),
        Charts.COST,
      );
      break;
    }
  }
  return layers.style();
}

/** The key value of a row, shown in bold next to the subject. */
function keyValue(signal: Signal): string {
  switch (signal.kind) {
    case "BEHIND_BENCHMARK": {
      const values = all(signal, "EXCESS_RETURN").map((m) => m.value);
      if (values.length === 0) return Texts.PerformanceNotAvailable;
      return points(values.reduce((a, b) => b.lt(a) ? b : a));
    }
    case "BEHIND_PORTFOLIO":
      return format(Texts.ReviewKeyPeriods, all(signal, "RETURN").length);
    case "RETURN_FOR_RISK":
      return percentOf(first(signal, "RETURN"));
    case "FUND_DUPLICATION":
      return share(signal, "OVERLAP");
    case "HELD_VIA_FUNDS":
      return share(signal, "FUND_SHARE");
    case "SMALL_POSITION":
      return share(signal, "VALUE_SHARE");
    case "LOT_AT_LOSS":
      return percentOf(first(signal, "LOT_RETURN"));
    case "COSTS_VS_RESULT":
      return share(signal, "COSTS_SHARE");
  }
}

/** The names of the tracks of a chart with more than one track, one per line. */
function tracks(kind: SignalKind): string | null {
  switch (kind) {
    case "BEHIND_BENCHMARK":
    case "BEHIND_PORTFOLIO":
      return Texts.ReviewTracksPeriods;
    case "RETURN_FOR_RISK":
      return Texts.ReviewTracksRisk;
    case "COSTS_VS_RESULT":
      return Texts.ReviewTracksCosts;
    default:
      return null;
  }
}

/** The threshold of a kind as a position on its axis, where it is a value rather than a count. */
function axisThreshold(kind: SignalKind): number | null {
  const t = d(kindThreshold(kind));
  switch (kind) {
    case "FUND_DUPLICATION":
    case "HELD_VIA_FUNDS":
    case "SMALL_POSITION":
      return t;
    case "LOT_AT_LOSS":
      return -t;
    default:
      return null;
  }
}

/** `Math.rint`: the nearest integer, ties to even. */
function rint(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

interface AxisLabel {
  readonly value: number;
  readonly role: string;
}

/** The legend of a group card: one entry for each colour and mark its charts use (design D5). */
function legend(out: string[], kinds: readonly SignalKind[]): void {
  let entries = new Map<string, string>();
  for (const kind of kinds) {
    switch (kind) {
      case "BEHIND_BENCHMARK":
      case "BEHIND_PORTFOLIO":
      case "RETURN_FOR_RISK":
      case "COSTS_VS_RESULT":
        entries.set(Texts.ReviewLegendPositive, "|" + Charts.POS);
        entries.set(Texts.ReviewLegendNegative, "|" + Charts.NEG);
        break;
      // a lot at a loss is always below zero
      case "LOT_AT_LOSS":
        entries.set(Texts.ReviewLegendNegative, "|" + Charts.NEG);
        break;
      default:
        break;
    }
  }
  for (const kind of kinds) {
    switch (kind) {
      case "BEHIND_PORTFOLIO":
        entries.set(Texts.ReviewLegendPortfolio, "dot|" + Charts.PORTFOLIO);
        break;
      case "RETURN_FOR_RISK":
      case "LOT_AT_LOSS":
        entries.set(Texts.ReviewLegendBenchmark, "dot|" + Charts.BENCH);
        break;
      case "FUND_DUPLICATION":
      case "SMALL_POSITION":
        if (!entries.has(Texts.ReviewLegendShare)) entries.set(Texts.ReviewLegendShare, "|" + Charts.SHARE);
        break;
      case "HELD_VIA_FUNDS":
        entries.set(Texts.ReviewLegendDirect, "|" + Charts.SHARE_2);
        break;
      case "COSTS_VS_RESULT":
        entries.set(Texts.ReviewLegendCosts, "|" + Charts.COST);
        break;
      default:
        break;
    }
  }
  if (kinds.includes("HELD_VIA_FUNDS")) {
    const text = entries.has(Texts.ReviewLegendShare)
      ? Texts.ReviewLegendShareThroughFunds
      : Texts.ReviewLegendThroughFunds;
    entries.delete(Texts.ReviewLegendShare);
    const rest = new Map(entries);
    entries = new Map([[text, "|" + Charts.SHARE], ...rest]);
  }
  if (kinds.some((k) => k !== "BEHIND_BENCHMARK" && k !== "BEHIND_PORTFOLIO" && k !== "RETURN_FOR_RISK")) {
    entries.set(Texts.ReviewLegendThreshold, "dash|");
  }
  out.push('<p class="legend">');
  for (const [text, spec] of entries) {
    const cls = spec.substring(0, spec.indexOf("|"));
    const colour = spec.substring(spec.indexOf("|") + 1);
    out.push(
      `<span${cls === "" ? "" : ` class="${cls}"`}${colour === "" ? "" : ` style="--lc:var(${colour})"`}>${
        e(text)
      }</span>`,
    );
  }
  out.push("</p>");
}

export function groupId(group: Group): string {
  return "review-group-" + kindId(group.kinds[0]);
}

/**
 * The Review section. `currency` the reporting currency, `benchmark` the state of the benchmark prices (it words why no
 * benchmark signal was evaluated), `sold` the sale day of each sold instrument, for the context line of its rows.
 */
export class ReviewSection {
  readonly #signals: Result;
  readonly #currency: string;
  readonly #benchmark: BenchmarkState;
  readonly #sold: ReadonlyMap<string, string>;

  constructor(
    signals: Result,
    currency: string,
    benchmark: BenchmarkState,
    sold: ReadonlyMap<string, string> = new Map(),
  ) {
    this.#sold = new Map(sold);
    this.#signals = signals;
    this.#currency = currency;
    this.#benchmark = benchmark;
  }

  #reason(reason: NotEvaluated): string {
    switch (reason) {
      case "NO_BENCHMARK":
        return this.#benchmarkReason();
      case "FEWER_THAN_TWO_DECOMPOSED_FUNDS":
        return Texts.ReviewNotEvaluatedFewFunds;
      case "NO_LOOK_THROUGH":
        return Texts.ReviewNotEvaluatedNoLookThrough;
      case "NO_TRADES":
        return Texts.ReviewNotEvaluatedNoTrades;
      case "NO_PERIOD":
        return Texts.ReviewNotEvaluatedNoPeriod;
      case "NO_SECURITIES_VALUE":
        return Texts.ReviewNotEvaluatedNoSecuritiesValue;
    }
  }

  /** Why there are no benchmark prices, as the Performance view states it. */
  #benchmarkReason(): string {
    switch (this.#benchmark) {
      case "NOT_CONFIGURED":
        return Texts.ReviewNotEvaluatedBenchmarkNotConfigured;
      case "NO_KEY":
        return Texts.ReviewNotEvaluatedBenchmarkNoKey;
      case "NOT_CONFIRMED":
        return Texts.ReviewNotEvaluatedBenchmarkNotConfirmed;
      case "UNKNOWN_CURRENCY":
        return Texts.ReviewNotEvaluatedBenchmarkUnknownCurrency;
      case "UNAVAILABLE":
        return Texts.ReviewNotEvaluatedBenchmarkUnavailable;
      case "STALE":
      case "OK":
        return Texts.ReviewNotEvaluatedNoBenchmark;
    }
  }

  /** The measured values of a signal, each with its period or window. */
  #measured(signal: Signal): string {
    const parts: string[] = [];
    const currency = this.#currency;
    switch (signal.kind) {
      case "BEHIND_BENCHMARK":
        all(signal, "EXCESS_RETURN").forEach((m) => parts.push(window(m) + ": " + points(m.value)));
        break;
      case "BEHIND_PORTFOLIO": {
        const returns = all(signal, "RETURN");
        const portfolio = all(signal, "PORTFOLIO_RETURN");
        returns.forEach((r, i) =>
          parts.push(
            window(r) + ": instrument " + percent(r.value, true) + ", portfolio " +
              (i < portfolio.length ? percent(portfolio[i].value, true) : Texts.PerformanceNotAvailable),
          )
        );
        break;
      }
      case "RETURN_FOR_RISK": {
        const own = first(signal, "RETURN");
        if (own != null) {
          parts.push(
            window(own) + ": return " + percent(own.value, true) + " against benchmark " +
              percentOf(first(signal, "BENCHMARK_RETURN")) + ", maximum drawdown " +
              share(signal, "MAX_DRAWDOWN") + " against benchmark " + share(signal, "BENCHMARK_MAX_DRAWDOWN"),
          );
        }
        break;
      }
      case "FUND_DUPLICATION": {
        parts.push("overlap " + share(signal, "OVERLAP"));
        const shared = first(signal, "SHARED_COMPANIES");
        if (shared != null) parts.push(groupedInteger(shared.value) + " shared companies");
        break;
      }
      case "HELD_VIA_FUNDS": {
        parts.push("held directly " + share(signal, "DIRECT_SHARE") + " of the portfolio");
        parts.push("through funds " + share(signal, "FUND_SHARE"));
        const funds = all(signal, "FUND_CONTRIBUTION").map((m) => (m.label ?? "") + " " + percent(m.value, false));
        if (funds.length > 0) parts.push("largest funds " + funds.join(", "));
        parts.push("look-through covers " + share(signal, "LOOK_THROUGH_COVERAGE") + " of the portfolio");
        break;
      }
      case "SMALL_POSITION":
        parts.push("value " + share(signal, "VALUE_SHARE") + " of the securities value");
        break;
      case "LOT_AT_LOSS": {
        const lotReturn = first(signal, "LOT_RETURN");
        if (lotReturn != null) parts.push(window(lotReturn) + ": return " + percent(lotReturn.value, true));
        const entry = first(signal, "ENTRY_VALUE");
        if (entry != null) parts.push("entry " + currency + " " + amount(entry.value, false));
        const current = first(signal, "CURRENT_VALUE");
        if (current != null) parts.push("current value " + currency + " " + amount(current.value, false));
        const benchmark = first(signal, "BENCHMARK_RETURN");
        if (benchmark != null) parts.push("benchmark " + percent(benchmark.value, true) + " over the same window");
        break;
      }
      case "COSTS_VS_RESULT": {
        const gross = first(signal, "GROSS_RESULT");
        if (gross != null) parts.push(window(gross) + ": gross result " + currency + " " + amount(gross.value, true));
        const costs = first(signal, "COSTS");
        if (costs != null) parts.push("fees and taxes " + currency + " " + amount(costs.value, false));
        parts.push(share(signal, "COSTS_SHARE") + " of the gross result");
        break;
      }
    }
    return parts.join("\n");
  }

  #why(signal: Signal): string {
    const kind = signal.kind;
    const template = WHY[kind];
    const threshold = number(kind);
    const two = (a: string) => fill(fill(template, "{0}", a), "{1}", threshold);
    switch (kind) {
      case "BEHIND_BENCHMARK":
        return two(String(all(signal, "EXCESS_RETURN").length));
      case "BEHIND_PORTFOLIO":
        return two(String(all(signal, "RETURN").length));
      case "RETURN_FOR_RISK":
        return fill(template, "{0}", threshold);
      case "FUND_DUPLICATION":
        return two(share(signal, "OVERLAP"));
      case "HELD_VIA_FUNDS":
        return two(share(signal, "FUND_SHARE"));
      case "SMALL_POSITION":
        return two(share(signal, "VALUE_SHARE"));
      case "LOT_AT_LOSS":
        return two(percentOf(first(signal, "LOT_RETURN")));
      case "COSTS_VS_RESULT":
        return two(share(signal, "COSTS_SHARE"));
    }
  }

  /** The second line of the subject: what the key value means, or the purchase of a lot, and a sale. */
  #sub(signal: Signal): string {
    const line = this.#context(signal);
    const soldOn = signal.subject.type === "instrument" ? this.#sold.get(signal.subject.uuid) ?? null : null;
    if (soldOn == null) return line;
    const s = format(Texts.PerformanceMarkSoldOn, Values.Date.format(soldOn));
    return line === "" ? s : s + " · " + line;
  }

  #context(signal: Signal): string {
    switch (signal.kind) {
      case "BEHIND_BENCHMARK":
        return format(
          Texts.ReviewSubWindows,
          all(signal, "EXCESS_RETURN").filter((m) => signum(m.value) < 0).length,
        );
      case "BEHIND_PORTFOLIO":
        return Texts.ReviewSubPeriods;
      case "RETURN_FOR_RISK":
        return format(
          Texts.ReviewSubRisk,
          share(signal, "MAX_DRAWDOWN"),
          percentOf(first(signal, "BENCHMARK_RETURN")),
          share(signal, "BENCHMARK_MAX_DRAWDOWN"),
        );
      case "FUND_DUPLICATION": {
        const shared = first(signal, "SHARED_COMPANIES");
        return shared == null ? "" : format(Texts.ReviewSubShared, groupedInteger(shared.value));
      }
      case "HELD_VIA_FUNDS":
        return format(Texts.ReviewSubThroughFunds, share(signal, "DIRECT_SHARE"));
      case "SMALL_POSITION":
        return Texts.ReviewSubSmall;
      case "LOT_AT_LOSS":
        return signal.subject.type === "lot"
          ? format(Texts.ReviewSubBought, Values.Date.format(signal.subject.start))
          : "";
      case "COSTS_VS_RESULT": {
        const gross = first(signal, "GROSS_RESULT");
        return gross == null ? "" : format(Texts.ReviewSubOfResult, this.#currency + " " + amount(gross.value, true));
      }
    }
  }

  /** A value of a kind's scale as an axis label. */
  #axisLabel(kind: SignalKind, value: number): string {
    if (kind === "COSTS_VS_RESULT") {
      return this.#currency + " " + groupedInteger(Math.round(value)).replace("-", MINUS);
    }
    const scaled = value * 100;
    const digits = Math.abs(scaled) >= 10 || Math.abs(scaled - rint(scaled)) < 1e-9 ? 0 : 1;
    let text = formatFixed(scaled, digits).replaceAll("-", "−");
    if (text === "−0" || text === "−0.0") text = "0";
    return text + (kind === "BEHIND_BENCHMARK" ? " pp" : "%");
  }

  /**
   * The axis of a kind (design D4): its scale once above the rows, with both ends, zero and the threshold where it is a
   * value. A label too close to one already placed is left out, the threshold and zero first.
   */
  #axis(out: string[], kind: SignalKind, domain: Domain): void {
    // zero is always labelled; the threshold may sit closer to it than the ends may (spec "Review chart axis and
    // legend")
    const wanted: AxisLabel[] = [];
    if (domain.holdsZero()) wanted.push({ value: 0, role: "" });
    const t = axisThreshold(kind);
    if (t != null) wanted.push({ value: t, role: "t" });
    wanted.push({ value: domain.min, role: "lo" });
    wanted.push({ value: domain.max, role: "hi" });
    const placed: AxisLabel[] = [];
    for (const label of wanted) {
      const at = domain.at(label.value);
      const gap = label.role === "t" ? 9 : 14;
      if (placed.every((p) => !(Math.abs(domain.at(p.value) - at) < gap))) placed.push(label);
    }
    out.push('<div class="axis" aria-hidden="true"><b>');
    for (const label of placed) {
      // a label at an end of the scale is aligned to that end, so it stays inside the chart
      const at = domain.at(label.value);
      const cls = at < 1 ? "lo" : at > 99 ? "hi" : "";
      out.push(
        `<span${cls === "" ? "" : ` class="${cls}"`} style="--x:${formatFixed(domain.at(label.value) / 100, 4)}">${
          e(this.#axisLabel(kind, label.value))
        }</span>`,
      );
    }
    out.push("</b></div>");
  }

  html(): string {
    const out: string[] = [];
    out.push(`<section id="${ID}" class="page-section"><h2>${e(Texts.ReviewHeading)}</h2>\n`);
    out.push(`<p class="view-notice">${e(Texts.ReviewStatement)}</p>\n`);
    this.#tiles(out);
    if (this.#signals.kinds.flatMap((k) => k.signals).length === 0) {
      out.push(`<p class="empty">${e(Texts.ReviewNoSignalAtAll)}</p>\n`);
    }
    for (const group of GROUPS) this.#groupCard(out, group);
    this.#leftOut(out);
    out.push("</section>\n");
    return out.join("");
  }

  #result(kind: SignalKind): KindResult | null {
    return this.#signals.kinds.find((r) => r.kind === kind) ?? null;
  }

  /**
   * One card per group (design D1): the kinds with signals, each with its heading, rule hint, axis and rows, and one
   * muted line for the kinds without a signal and those not evaluated.
   */
  #groupCard(out: string[], group: Group): void {
    const withSignals: KindResult[] = [];
    const none: string[] = [];
    const notEvaluated = new Map<string, string[]>();
    for (const kind of group.kinds) {
      const result = this.#result(kind);
      if (result == null) continue;
      if (result.reason != null) {
        const reason = this.#reason(result.reason);
        if (!notEvaluated.has(reason)) notEvaluated.set(reason, []);
        notEvaluated.get(reason)!.push(label(kind));
      } else if (result.signals.length === 0) none.push(label(kind) + " (" + thresholdText(kind) + ")");
      else withSignals.push(result);
    }
    out.push(`<section class="review-group" id="${groupId(group)}"><h3>${e(group.label)}</h3>`);
    if (withSignals.length > 0) legend(out, withSignals.map((r) => r.kind));
    for (const result of withSignals) {
      const kind = result.kind;
      out.push(
        `<div class="review-kind" id="review-${kindId(kind)}"><h4>${e(label(kind))}<span class="perf-range">${
          e(fill(Texts.ReviewThreshold, "{0}", thresholdText(kind)))
        }</span>${hint(RULE[kind])}</h4>`,
      );
      this.#signalList(out, kind, result.signals);
      out.push("</div>");
    }
    if (none.length > 0 || notEvaluated.size > 0) {
      out.push('<p class="empty-kinds">');
      const lines: string[] = [];
      if (none.length > 0) lines.push(format(Texts.ReviewEmptyNoSignal, none.join(", ")));
      for (const [reason, kinds] of notEvaluated) {
        lines.push(fill(fill(Texts.ReviewEmptyNotEvaluated, "{0}", kinds.join(", ")), "{1}", reason));
      }
      out.push(e(lines.join(" ")), "</p>");
    }
    out.push("</section>\n");
  }

  /** One tile per group with the number of its signals and one line per kind (design D2); it leads to its card. */
  #tiles(out: string[]): void {
    out.push('<div class="tiles" id="review-tiles">');
    for (const group of GROUPS) {
      let count = 0;
      let lines = "";
      for (const kind of group.kinds) {
        const result = this.#result(kind);
        if (result == null) continue;
        const evaluated = result.reason == null;
        const n = result.signals.length;
        count += n;
        lines += `<span class="k${evaluated ? "" : " off"}" data-n="${
          evaluated ? String(n) : e(Texts.ReviewTileNotEvaluated)
        }">${e(label(kind))}</span>`;
      }
      const target = groupId(group);
      out.push(
        `<a class="tile${
          count === 0 ? " muted" : ""
        }" href="#${target}" data-view="${ID}" data-target="${target}"><span class="l">${
          e(group.label)
        }</span><span class="f">${count}</span>${lines}</a>`,
      );
    }
    out.push("</div>\n");
  }

  /** The signals of a kind as chart rows on one scale with one axis; lots grouped per instrument. */
  #signalList(out: string[], kind: SignalKind, list: readonly Signal[]): void {
    const values: number[] = [];
    list.forEach((signal) => values.push(...extent(signal)));
    // a margin keeps a dot at the end of the range whole; charts without dots end at their values
    const dots = kind === "BEHIND_PORTFOLIO" || kind === "RETURN_FOR_RISK" || kind === "LOT_AT_LOSS";
    const domain = dots ? Domain.of(values).padded(0.03) : Domain.of(values);
    out.push('<div class="sigs">');
    this.#axis(out, kind, domain);
    if (kind === "LOT_AT_LOSS") this.#lots(out, list, domain);
    else {
      for (const signal of [...list].sort((a, b) => b.ordering.cmp(a.ordering))) {
        this.#rowHtml(out, signal, subject(signal), domain);
      }
    }
    out.push("</div>");
  }

  /**
   * Lot signals per instrument (spec "Review lot rows"): the instruments by the summed value of their listed lots,
   * descending, each with its number of lots, and its lots by return, ascending.
   */
  #lots(out: string[], list: readonly Signal[], domain: Domain): void {
    const groups = new Map<string, Signal[]>();
    for (const signal of list) {
      if (signal.subject.type === "lot") {
        const key = signal.subject.instrumentUuid;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(signal);
      }
    }
    const sum = (g: readonly Signal[]) => g.reduce((total, s) => total.plus(s.ordering), new Dec(0));
    const ordered = [...groups.values()].sort((a, b) => sum(b).cmp(sum(a)));
    for (const group of ordered) {
      const name = (group[0].subject as { instrumentName: string }).instrumentName;
      out.push(`<p class="group">${e(name + " · " + format(Texts.ReviewLotCount, group.length))}</p>`);
      for (const signal of [...group].sort((a, b) => v(a, "LOT_RETURN") - v(b, "LOT_RETURN"))) {
        const lot = signal.subject as { shares: Dec };
        this.#rowHtml(out, signal, format(Texts.ReviewLotLabel, plain(lot.shares)), domain);
      }
    }
  }

  /**
   * A signal row (design D3): a disclosure whose summary is the subject with its context line, the key value in bold,
   * the chart and the chevron, and which opens the measured values and the reason below it. It costs four elements; the
   * context line and track names are pseudo-elements.
   */
  #rowHtml(out: string[], signal: Signal, name: string, domain: Domain): void {
    const measured = this.#measured(signal);
    const sub = this.#sub(signal);
    out.push(
      `<details class="signal" id="${e(anchor(signal))}"><summary><span class="n" title="${e(subject(signal))}"`,
    );
    if (sub !== "") out.push(` data-sub="${e(sub)}"`);
    out.push(
      `>${e(name)}</span>${e(keyValue(signal))}<span class="sc" role="img" aria-label="${
        e(measured.replaceAll("\n", "; "))
      }"`,
    );
    const names = tracks(signal.kind);
    if (names != null) out.push(` data-tracks="${e(names)}"`);
    // one line per measured value and the reason on its own line, as text, so the row costs no element more
    out.push(
      ` style="${chart(signal, domain)}"></span></summary>${e(measured)}\n${
        e(fill(Texts.ReviewWhy, "{0}", this.#why(signal)))
      }</details>`,
    );
  }

  #leftOut(out: string[]): void {
    const counts = this.#signals.leftOut;
    out.push(`<div class="perf-block review-left-out" id="review-left-out"><h3>${e(Texts.ReviewLeftOutTitle)}</h3>`);
    const shown = LEFT_OUT_REASONS.filter((r) => (counts.get(r) ?? 0) > 0);
    if (shown.length === 0) out.push(`<p class="empty">${e(Texts.ReviewNothingLeftOut)}</p>`);
    else {
      out.push('<ul class="signals">');
      for (const reason of shown) out.push(`<li>${e(LEFT_OUT_LABEL[reason])}: ${counts.get(reason)}</li>`);
      out.push("</ul>");
    }
    out.push("</div>\n");
  }
}
