// Port of io.portfoliolens.core.ReviewSignals: evaluates the review signals: fixed rules over results the run already
// holds (performance, benchmark, fund overlap, look-through, securities valuation, trades). Pure calculation, no I/O and
// no requests. A signal states measurements and the rule; it recommends nothing. Returns and shares are fractions (0.05
// is 5 %); money is in the reporting currency. The kinds and thresholds are in signal_kind.ts.
import { type BenchmarkPrices } from "./benchmark_prices.ts";
import { periodBeforeTax, type PeriodBenchmark, windowOpening } from "./benchmark_comparison.ts";
import { daysBetween, isAfter, isBefore, plusDays, plusYears } from "./dates.ts";
import { Dec } from "./decimal.ts";
import type { FundOverlap } from "./fund_overlap.ts";
import type { Identifier } from "./instrument_evidence.ts";
import { companyLabel, companyTotal, isDirect, type LookThroughResult } from "./look_through_result.ts";
import { FACTOR, moneyToDecimal } from "./money.ts";
import { DECIMAL64 } from "./monthly_returns.ts";
import type { InstrumentResult, PeriodResult } from "./performance_analysis.ts";
import { PERIOD_KINDS, type PeriodKind } from "./performance_periods.ts";
import type { SecuritiesValuation } from "./securities_valuation.ts";
import {
  FULL_PERIOD_TOLERANCE_DAYS,
  kindId,
  kindThreshold,
  MIN_HOLDING_DAYS,
  ordinal,
  SIGNAL_KINDS,
  type SignalKind,
} from "./signal_kind.ts";
import { isLong, isShort, type Trade, type Trades } from "../source/pp_model.ts";

const COMPARED_PERIODS: readonly PeriodKind[] = ["ONE_YEAR", "THREE_YEARS", "SINCE_FIRST_TRADE"];
const TOP_FUNDS = 3;

/** Dec division with MathContext.DECIMAL64. */
const div64 = (a: Dec, b: Dec) => new Dec(new DECIMAL64(a).div(b));

/** Why a signal kind was not evaluated. */
export type NotEvaluated =
  | "NO_BENCHMARK"
  | "FEWER_THAN_TWO_DECOMPOSED_FUNDS"
  | "NO_LOOK_THROUGH"
  | "NO_TRADES"
  /** The periods the kind needs are not available (the history is too short). */
  | "NO_PERIOD"
  /** The securities value is incomplete or zero, so no share can be calculated. */
  | "NO_SECURITIES_VALUE";

/** Why subjects were left out of the evaluation. Counts are distinct subjects. */
export type LeftOut =
  /** Instruments held fewer than 30 days in an evaluated period. */
  | "SHORT_HOLDING"
  /** Open lots held fewer than 30 days. */
  | "RECENT_LOT"
  /** Instruments first bought fewer than 30 days before the valuation date, for small-position. */
  | "RECENT_PURCHASE"
  /** Instruments with trade warnings from PP. */
  | "INCOMPLETE_LOT_DATA"
  /** Short positions, for lot-at-loss. */
  | "SHORT_POSITION";

export const LEFT_OUT_REASONS: readonly LeftOut[] = [
  "SHORT_HOLDING",
  "RECENT_LOT",
  "RECENT_PURCHASE",
  "INCOMPLETE_LOT_DATA",
  "SHORT_POSITION",
];

/** The measured quantity of a {@link Measure}. */
export type Metric =
  /** Instrument return less benchmark return over a window, per period. */
  | "EXCESS_RETURN"
  /** The instrument's time-weighted return over a period. */
  | "RETURN"
  /** The portfolio's time-weighted return over a period. */
  | "PORTFOLIO_RETURN"
  | "BENCHMARK_RETURN"
  /** Positive fraction. */
  | "MAX_DRAWDOWN"
  | "BENCHMARK_MAX_DRAWDOWN"
  /** Overlap of two funds, a fraction. */
  | "OVERLAP"
  | "SHARED_COMPANIES"
  /** Share of the look-through total held directly. */
  | "DIRECT_SHARE"
  /** Share of the look-through total held through funds. */
  | "FUND_SHARE"
  /** One contributing fund (label is its name), as a share of the look-through total. */
  | "FUND_CONTRIBUTION"
  /** Companies' share of the look-through total. */
  | "LOOK_THROUGH_COVERAGE"
  /** Share of the securities value. */
  | "VALUE_SHARE"
  /** Return of a lot since its purchase. */
  | "LOT_RETURN"
  | "ENTRY_VALUE"
  | "CURRENT_VALUE"
  /** Gross result before fees and taxes. */
  | "GROSS_RESULT"
  | "COSTS"
  | "COSTS_SHARE";

/** A date range (ISO dates) a measure refers to. */
export interface Window {
  readonly start: string;
  readonly end: string;
}

/** `period` the period the measure belongs to, `window` the window it was measured over, `label` a name (the funds). */
export interface Measure {
  readonly metric: Metric;
  readonly value: Dec;
  readonly period: PeriodKind | null;
  readonly window: Window | null;
  readonly label: string | null;
}

const measure = (
  metric: Metric,
  value: Dec,
  period: PeriodKind | null = null,
  window: Window | null = null,
): Measure => ({
  metric,
  value,
  period,
  window,
  label: null,
});

/** What a signal is about, with the identifiers the page already uses. */
export type Subject = InstrumentSubject | FundPairSubject | CompanySubject | LotSubject;

export interface InstrumentSubject {
  readonly type: "instrument";
  readonly uuid: string;
  readonly name: string;
}

/** The funds are ordered as in the fund overlap. */
export interface FundPairSubject {
  readonly type: "fundPair";
  readonly firstUuid: string;
  readonly firstName: string;
  readonly secondUuid: string;
  readonly secondName: string;
}

export interface CompanySubject {
  readonly type: "company";
  readonly identity: Identifier;
  readonly label: string;
}

/** An open lot of an instrument, identified by its purchase date and share count. */
export interface LotSubject {
  readonly type: "lot";
  readonly instrumentUuid: string;
  readonly instrumentName: string;
  readonly start: string;
  readonly shares: Dec;
}

export const involves = (pair: FundPairSubject, uuid: string) => pair.firstUuid === uuid || pair.secondUuid === uuid;

/** A stable, readable key, unique within a kind. */
export function subjectKey(subject: Subject): string {
  switch (subject.type) {
    case "instrument":
      return subject.uuid;
    case "fundPair":
      return subject.firstUuid + "+" + subject.secondUuid;
    case "company":
      return subject.identity.namespace + ":" + subject.identity.value;
    case "lot":
      return subject.instrumentUuid + "@" + subject.start + "@" + subject.shares.toFixed();
  }
}

/**
 * `threshold` the threshold of the kind, as in signal_kind.ts; `ordering` the subject's value on the valuation date (for
 * a fund pair the larger of the two): signals of a kind are listed by it, descending.
 */
export interface Signal {
  readonly kind: SignalKind;
  readonly subject: Subject;
  readonly measures: readonly Measure[];
  readonly threshold: Dec;
  readonly ordering: Dec;
}

/** An id for the page: letters, digits and hyphens only, unique among the signals of a result. */
export const anchor = (signal: Signal) =>
  (kindId(signal.kind) + "-" + subjectKey(signal.subject)).replace(/[^A-Za-z0-9_-]/g, "-");

/** The result of one kind: evaluated with its signals, or not evaluated with the reason. */
export interface KindResult {
  readonly kind: SignalKind;
  readonly reason: NotEvaluated | null;
  readonly signals: readonly Signal[];
}

export const evaluated = (result: KindResult) => result.reason == null;

/** The number of signals that fired. */
export const count = (result: KindResult) => result.signals.length;

/** The benchmark prices and the comparison per period. */
export interface BenchmarkInput {
  readonly prices: BenchmarkPrices;
  readonly periods: readonly PeriodBenchmark[];
}

/**
 * `periods` the available periods: the instrument and portfolio results of each; `benchmark` null without a benchmark;
 * `securities` null without a valuation; `lookThrough` null without a look-through; `overlap` null without decomposed
 * funds.
 */
export interface Input {
  readonly periods: readonly PeriodResult[];
  readonly benchmark: BenchmarkInput | null;
  readonly trades: Trades;
  readonly securities: SecuritiesValuation | null;
  readonly lookThrough: LookThroughResult | null;
  readonly overlap: FundOverlap | null;
}

/** `kinds` one result per kind, in the order of the signal kinds; `leftOut` the number of subjects left out per reason. */
export interface Result {
  readonly kinds: readonly KindResult[];
  readonly leftOut: ReadonlyMap<LeftOut, number>;
}

export const kindResult = (result: Result, kind: SignalKind): KindResult => result.kinds[ordinal(kind)];

/** All signals, grouped by kind in the order of the kinds. */
export const signalsOf = (result: Result): Signal[] => result.kinds.flatMap((k) => k.signals);

/** The signals about an instrument (not about its lots), for the instrument table. */
export const signalsOfInstrument = (result: Result, uuid: string): Signal[] =>
  signalsOf(result).filter((s) => s.subject.type === "instrument" && s.subject.uuid === uuid);

/** The fund-duplication signals that name the fund, for the Funds table. */
export const signalsOfFund = (result: Result, uuid: string): Signal[] =>
  signalsOf(result).filter((s) => s.subject.type === "fundPair" && involves(s.subject, uuid));

/** The signals about one open lot, for the open lot table. */
export const signalsOfLot = (result: Result, instrumentUuid: string, start: string, shares: Dec): Signal[] =>
  signalsOf(result).filter((s) =>
    s.subject.type === "lot" && s.subject.instrumentUuid === instrumentUuid && s.subject.start === start &&
    s.subject.shares.eq(shares)
  );

/** The number of signals per kind, for the status file. */
export const countOf = (result: Result, kind: SignalKind) => count(kindResult(result, kind));

export function evaluate(input: Input): Result {
  const ctx = new Context(input);
  return { kinds: SIGNAL_KINDS.map((kind) => ctx.run(kind)), leftOut: ctx.leftOut() };
}

const day = (dateTime: string) => dateTime.substring(0, 10);

// ------------------------------------------------------------------------------------------------

class Context {
  readonly #input: Input;
  readonly #valuationDate: string;
  /** The first available result of each period kind; read in the order of the kinds, like a Java EnumMap. */
  readonly #periods = new Map<PeriodKind, PeriodResult>();
  readonly #values = new Map<string, Dec>();
  readonly #shortHoldings = new Set<string>();
  readonly #incomplete = new Set<string>();
  readonly #recentLots = new Set<string>();
  readonly #shortPositions = new Set<string>();
  readonly #recentPurchases = new Set<string>();

  constructor(input: Input) {
    this.#input = input;
    this.#valuationDate = input.trades.valuationDate;
    for (const result of input.periods) {
      if (!result.period.available) continue;
      if (!this.#periods.has(result.period.kind)) this.#periods.set(result.period.kind, result);
      for (const instrument of result.instruments) {
        const valuation = instrument.performance.valuation;
        if (valuation != null && !this.#values.has(instrument.performance.uuid)) {
          this.#values.set(instrument.performance.uuid, valuation.closingValue);
        }
        if (instrument.incomplete) this.#incomplete.add(instrument.performance.uuid);
      }
    }
    for (const warning of input.trades.warnings) this.#incomplete.add(warning.instrumentUuid);
  }

  leftOut(): Map<LeftOut, number> {
    return new Map<LeftOut, number>([
      ["SHORT_HOLDING", this.#shortHoldings.size],
      ["RECENT_LOT", this.#recentLots.size],
      ["RECENT_PURCHASE", this.#recentPurchases.size],
      ["INCOMPLETE_LOT_DATA", this.#incomplete.size],
      ["SHORT_POSITION", this.#shortPositions.size],
    ]);
  }

  run(kind: SignalKind): KindResult {
    const missing = this.#missingInput(kind);
    if (missing != null) return { kind, reason: missing, signals: [] };
    let signals: Signal[];
    switch (kind) {
      case "BEHIND_BENCHMARK":
        signals = this.#behindBenchmark();
        break;
      case "BEHIND_PORTFOLIO":
        signals = this.#behindPortfolio();
        break;
      case "RETURN_FOR_RISK":
        signals = this.#returnForRisk();
        break;
      case "FUND_DUPLICATION":
        signals = this.#fundDuplication();
        break;
      case "HELD_VIA_FUNDS":
        signals = this.#heldViaFunds();
        break;
      case "SMALL_POSITION":
        signals = this.#smallPosition();
        break;
      case "LOT_AT_LOSS":
        signals = this.#lotAtLoss();
        break;
      case "COSTS_VS_RESULT":
        signals = this.#costsVsResult();
        break;
    }
    // stable, like the Java sort: equal values keep the order in which the signals were found
    signals.sort((a, b) => b.ordering.cmp(a.ordering));
    return { kind, reason: null, signals };
  }

  #missingInput(kind: SignalKind): NotEvaluated | null {
    const noTrades = this.#input.trades.items.length === 0;
    switch (kind) {
      case "BEHIND_BENCHMARK":
      case "RETURN_FOR_RISK":
        if (noTrades) return "NO_TRADES";
        if (this.#input.benchmark == null) return "NO_BENCHMARK";
        if (kind === "RETURN_FOR_RISK" && this.#longPeriods().length === 0) return "NO_PERIOD";
        return this.#periods.size === 0 ? "NO_PERIOD" : null;
      case "BEHIND_PORTFOLIO":
        if (noTrades) return "NO_TRADES";
        return this.#periods.size === 0 ? "NO_PERIOD" : null;
      case "COSTS_VS_RESULT":
        if (noTrades) return "NO_TRADES";
        return this.#periods.has("ONE_YEAR") ? null : "NO_PERIOD";
      case "LOT_AT_LOSS":
        return noTrades ? "NO_TRADES" : null;
      case "FUND_DUPLICATION":
        return this.#input.overlap != null && this.#input.overlap.funds.length >= 2
          ? null
          : "FEWER_THAN_TWO_DECOMPOSED_FUNDS";
      case "HELD_VIA_FUNDS":
        return this.#input.lookThrough != null && this.#input.lookThrough.total().gt(0) ? null : "NO_LOOK_THROUGH";
      case "SMALL_POSITION":
        return this.#input.securities?.denominator() != null ? null : "NO_SECURITIES_VALUE";
    }
  }

  #valueOf(uuid: string): Dec {
    return this.#values.get(uuid) ?? new Dec(0);
  }

  /** The available periods in the order of the period kinds. */
  #periodsInOrder(): PeriodResult[] {
    return PERIOD_KINDS.flatMap((kind) => this.#periods.get(kind) ?? []);
  }

  /** The compared periods that are available, in the order 1 year, 3 years, since the first trade. */
  #comparedPeriods(): PeriodResult[] {
    return COMPARED_PERIODS.flatMap((kind) => this.#periods.get(kind) ?? []);
  }

  /** Periods of at least one year, the longest first. */
  #longPeriods(): PeriodResult[] {
    return this.#comparedPeriods()
      .filter((p) => !isBefore(p.period.closing, plusYears(p.period.opening, 1)))
      .sort((a, b) => (a.period.opening < b.period.opening ? -1 : a.period.opening > b.period.opening ? 1 : 0));
  }

  /** Whether the instrument counts for a performance kind in a period; records the exclusion otherwise. */
  #eligible(instrument: InstrumentResult): boolean {
    if (instrument.incomplete) return false;
    if (instrument.shortHolding) {
      this.#shortHoldings.add(instrument.performance.uuid);
      return false;
    }
    return true;
  }

  /** The uuids of the instruments of the available periods, in the order of first occurrence. */
  #instrumentOrder(): string[] {
    const order = new Set<string>();
    for (const result of this.#periodsInOrder()) {
      for (const instrument of result.instruments) order.add(instrument.performance.uuid);
    }
    return [...order];
  }

  // --- behind-benchmark ---

  #behindBenchmark(): Signal[] {
    const comparison = new Map<PeriodKind, PeriodBenchmark>();
    for (const p of this.#input.benchmark!.periods) comparison.set(p.period.kind, p);
    const signals: Signal[] = [];
    for (const uuid of this.#instrumentOrder()) {
      const seen = new Set<string>();
      const behind: Measure[] = [];
      let any: InstrumentResult | null = null;
      for (const period of this.#comparedPeriods()) {
        const instrument = find(period, uuid);
        if (instrument == null || !this.#eligible(instrument)) continue;
        any = instrument;
        const window = instrument.holdingWindow == null
          ? null
          : { start: instrument.holdingWindow.start, end: instrument.holdingWindow.end };
        const excess = comparison.get(period.period.kind)?.instruments.find((i) => i.uuid === uuid)?.excessReturn ??
          null;
        if (window == null || excess == null) continue;
        const key = window.start + "|" + window.end;
        if (seen.has(key)) continue;
        seen.add(key);
        if (excess.lt(0)) behind.push(measure("EXCESS_RETURN", excess, period.period.kind, window));
      }
      if (any != null && behind.length >= kindThreshold("BEHIND_BENCHMARK").toNumber()) {
        signals.push({
          kind: "BEHIND_BENCHMARK",
          subject: subject(any),
          measures: behind,
          threshold: kindThreshold("BEHIND_BENCHMARK"),
          ordering: this.#valueOf(uuid),
        });
      }
    }
    return signals;
  }

  // --- behind-portfolio ---

  #behindPortfolio(): Signal[] {
    // both sides before taxes (change instrument-return-basis): PP's instrument return is without taxes, the
    // portfolio's return gets its taxes added back, from the monthly intervals when there is a benchmark
    const comparison = new Map<PeriodKind, PeriodBenchmark>();
    for (const p of this.#input.benchmark?.periods ?? []) comparison.set(p.period.kind, p);
    const signals: Signal[] = [];
    for (const uuid of this.#instrumentOrder()) {
      const measures: Measure[] = [];
      let any: InstrumentResult | null = null;
      for (const period of this.#comparedPeriods()) {
        const instrument = find(period, uuid);
        if (instrument == null || !this.#eligible(instrument)) continue;
        if (!fullPeriod(instrument, period)) continue;
        any = instrument;
        const own = ttwror(instrument);
        const portfolio = comparison.get(period.period.kind)?.portfolioBeforeTax ?? periodBeforeTax(period.performance);
        if (own == null || portfolio == null || own.gte(portfolio)) continue;
        const window = { start: period.period.opening, end: period.period.closing };
        const kind = period.period.kind;
        measures.push(measure("RETURN", own, kind, window));
        measures.push(measure("PORTFOLIO_RETURN", portfolio, kind, window));
      }
      if (any != null && Math.floor(measures.length / 2) >= kindThreshold("BEHIND_PORTFOLIO").toNumber()) {
        signals.push({
          kind: "BEHIND_PORTFOLIO",
          subject: subject(any),
          measures,
          threshold: kindThreshold("BEHIND_PORTFOLIO"),
          ordering: this.#valueOf(uuid),
        });
      }
    }
    return signals;
  }

  // --- return-for-risk ---

  #returnForRisk(): Signal[] {
    const prices = this.#input.benchmark!.prices;
    const signals: Signal[] = [];
    for (const uuid of this.#instrumentOrder()) {
      for (const period of this.#longPeriods()) {
        const instrument = find(period, uuid);
        if (instrument == null || !this.#eligible(instrument) || !fullPeriod(instrument, period)) continue;
        // the longest period with a full holding decides
        const open = period.period.opening;
        const close = period.period.closing;
        const own = ttwror(instrument);
        const drawdown = instrument.performance.risk?.maxDrawdown ?? null;
        const benchReturn = prices.returnBetween(open, close);
        const benchDrawdown = prices.maxDrawdown(open, close);
        if (
          own != null && drawdown != null && benchReturn != null && benchDrawdown != null && own.lt(benchReturn) &&
          drawdown.gt(benchDrawdown)
        ) {
          const kind = period.period.kind;
          const window = { start: open, end: close };
          signals.push({
            kind: "RETURN_FOR_RISK",
            subject: subject(instrument),
            measures: [
              measure("RETURN", own, kind, window),
              measure("MAX_DRAWDOWN", drawdown, kind, window),
              measure("BENCHMARK_RETURN", benchReturn, kind, window),
              measure("BENCHMARK_MAX_DRAWDOWN", benchDrawdown, kind, window),
            ],
            threshold: kindThreshold("RETURN_FOR_RISK"),
            ordering: this.#valueOf(uuid),
          });
        }
        break;
      }
    }
    return signals;
  }

  // --- fund-duplication ---

  #fundDuplication(): Signal[] {
    const overlap = this.#input.overlap!;
    const signals: Signal[] = [];
    const funds = overlap.funds;
    for (let ii = 0; ii < funds.length; ii++) {
      for (let jj = ii + 1; jj < funds.length; jj++) {
        const pair = overlap.pair(ii, jj);
        if (pair.overlap.lt(kindThreshold("FUND_DUPLICATION"))) continue;
        const first = pair.first;
        const second = pair.second;
        signals.push({
          kind: "FUND_DUPLICATION",
          subject: {
            type: "fundPair",
            firstUuid: first.security.uuid,
            firstName: first.name,
            secondUuid: second.security.uuid,
            secondName: second.name,
          },
          measures: [measure("OVERLAP", pair.overlap), measure("SHARED_COMPANIES", new Dec(pair.shared.length))],
          threshold: kindThreshold("FUND_DUPLICATION"),
          ordering: div64(Dec.max(first.value, second.value), new Dec(FACTOR)),
        });
      }
    }
    return signals;
  }

  // --- held-via-funds ---

  #heldViaFunds(): Signal[] {
    const result = this.#input.lookThrough!;
    const total = result.total();
    const coverage = div64(result.value("COMPANY"), total);
    const signals: Signal[] = [];
    for (const company of result.companies) {
      if (company.direct.lte(0)) continue;
      const viaFunds = div64(company.indirect, total);
      if (viaFunds.lt(kindThreshold("HELD_VIA_FUNDS"))) continue;
      const byFund = new Map<string, Dec>();
      const label = companyLabel(company);
      for (const row of company.contributions) {
        if (!isDirect(row)) {
          const name = row.origin.security.name;
          byFund.set(name, (byFund.get(name) ?? new Dec(0)).plus(row.value));
        }
      }
      const measures: Measure[] = [];
      measures.push(measure("DIRECT_SHARE", div64(company.direct, total)));
      measures.push(measure("FUND_SHARE", viaFunds));
      [...byFund.entries()].sort((a, b) => b[1].cmp(a[1])).slice(0, TOP_FUNDS).forEach(([name, value]) =>
        measures.push({
          metric: "FUND_CONTRIBUTION",
          value: div64(value, total),
          period: null,
          window: null,
          label: name,
        })
      );
      measures.push(measure("LOOK_THROUGH_COVERAGE", coverage));
      signals.push({
        kind: "HELD_VIA_FUNDS",
        subject: { type: "company", identity: company.identity, label },
        measures,
        threshold: kindThreshold("HELD_VIA_FUNDS"),
        ordering: div64(companyTotal(company), new Dec(FACTOR)),
      });
    }
    return signals;
  }

  // --- small-position ---

  #smallPosition(): Signal[] {
    const securities = this.#input.securities!;
    const denominator = moneyToDecimal(securities.denominator()!);
    const firstBought = new Map<string, string>();
    for (const trade of this.#input.trades.items) {
      const start = day(trade.start);
      const known = firstBought.get(trade.instrumentUuid);
      if (known == null || start < known) firstBought.set(trade.instrumentUuid, start);
    }
    const held = new Map<string, Dec>();
    const names = new Map<string, string>();
    for (const position of securities.positions) {
      const uuid = position.security.uuid;
      held.set(uuid, (held.get(uuid) ?? new Dec(0)).plus(moneyToDecimal(position.value)));
      if (!names.has(uuid)) names.set(uuid, position.security.name);
    }
    const signals: Signal[] = [];
    for (const [uuid, value] of held) {
      const share = div64(value, denominator);
      if (value.lte(0) || share.gte(kindThreshold("SMALL_POSITION"))) continue;
      const first = firstBought.get(uuid);
      if (first != null && daysBetween(first, this.#valuationDate) < MIN_HOLDING_DAYS) {
        this.#recentPurchases.add(uuid);
        continue;
      }
      signals.push({
        kind: "SMALL_POSITION",
        subject: { type: "instrument", uuid, name: names.get(uuid)! },
        measures: [measure("VALUE_SHARE", share)],
        threshold: kindThreshold("SMALL_POSITION"),
        ordering: value,
      });
    }
    return signals;
  }

  // --- lot-at-loss ---

  #lotAtLoss(): Signal[] {
    const prices = this.#input.benchmark?.prices ?? null;
    const signals: Signal[] = [];
    for (const trade of this.#input.trades.items) {
      if (trade.end != null) continue;
      if (this.#incomplete.has(trade.instrumentUuid)) continue;
      if (isShort(trade)) {
        this.#shortPositions.add(lotKey(trade));
        continue;
      }
      if (!isLong(trade) || trade.entryValue == null || trade.exitValue == null || trade.entryValue.lte(0)) continue;
      const start = day(trade.start);
      if (daysBetween(start, this.#valuationDate) < MIN_HOLDING_DAYS) {
        this.#recentLots.add(lotKey(trade));
        continue;
      }
      const entry = trade.entryValue;
      const current = trade.exitValue;
      const lotReturn = div64(current, entry).minus(1);
      if (lotReturn.gt(kindThreshold("LOT_AT_LOSS").neg())) continue;
      const window = { start, end: this.#valuationDate };
      const measures: Measure[] = [];
      measures.push(measure("LOT_RETURN", lotReturn, null, window));
      measures.push(measure("ENTRY_VALUE", entry));
      measures.push(measure("CURRENT_VALUE", current));
      const benchmark = prices?.returnBetween(windowOpening(start, true), this.#valuationDate) ?? null;
      if (benchmark != null) measures.push(measure("BENCHMARK_RETURN", benchmark, null, window));
      signals.push({
        kind: "LOT_AT_LOSS",
        subject: {
          type: "lot",
          instrumentUuid: trade.instrumentUuid,
          instrumentName: trade.instrumentName,
          start,
          shares: trade.shares,
        },
        measures,
        threshold: kindThreshold("LOT_AT_LOSS"),
        ordering: current,
      });
    }
    return signals;
  }

  // --- costs-vs-result ---

  #costsVsResult(): Signal[] {
    const period = this.#periods.get("ONE_YEAR")!;
    const signals: Signal[] = [];
    for (const instrument of period.instruments) {
      if (!this.#eligible(instrument)) continue;
      const expenses = instrument.performance.expenses;
      if (expenses == null) continue;
      const costs = expenses.fees.plus(expenses.taxes);
      const gross = instrument.contribution.plus(costs);
      if (gross.lte(0) || costs.lte(0)) continue;
      const share = div64(costs, gross);
      if (share.lt(kindThreshold("COSTS_VS_RESULT"))) continue;
      const kind = period.period.kind;
      const window = { start: period.period.opening, end: period.period.closing };
      signals.push({
        kind: "COSTS_VS_RESULT",
        subject: subject(instrument),
        measures: [
          measure("GROSS_RESULT", gross, kind, window),
          measure("COSTS", costs, kind, window),
          measure("COSTS_SHARE", share, kind, window),
        ],
        threshold: kindThreshold("COSTS_VS_RESULT"),
        ordering: this.#valueOf(instrument.performance.uuid),
      });
    }
    return signals;
  }
}

const find = (period: PeriodResult, uuid: string): InstrumentResult | null =>
  period.instruments.find((i) => i.performance.uuid === uuid) ?? null;

function fullPeriod(instrument: InstrumentResult, period: PeriodResult): boolean {
  const w = instrument.holdingWindow;
  return w != null && !isAfter(w.start, plusDays(period.period.opening, FULL_PERIOD_TOLERANCE_DAYS)) &&
    !isBefore(w.end, period.period.closing);
}

const ttwror = (instrument: InstrumentResult): Dec | null => instrument.performance.timeWeighted?.ttwror ?? null;

const subject = (instrument: InstrumentResult): InstrumentSubject => ({
  type: "instrument",
  uuid: instrument.performance.uuid,
  name: instrument.performance.name,
});

// parity: Java keys the lot by the LocalDateTime text and the BigDecimal text, so 10 and 10.0 shares count as two lots
// there; a decimal has no scale here and counts them as one. The key only feeds a count of distinct lots.
const lotKey = (trade: Trade) => trade.instrumentUuid + "@" + trade.start + "@" + trade.shares.toString();
