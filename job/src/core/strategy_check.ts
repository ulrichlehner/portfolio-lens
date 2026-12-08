// Port of io.portfoliolens.core.StrategyCheck: the strategy check (change strategy-check). What the chosen way of
// investing costs per year against holding the benchmark, whether its yearly excess can be told from luck, and the cost
// and break-even of a switch, a sale and the running costs of a position. Measurements and conditions only; no part
// ranks or recommends.
import {
  afterTax,
  type BeforeTax,
  saleTax,
  type TaxStep,
  taxStep as taxStepOf,
  taxStepExtra,
} from "./benchmark_comparison.ts";
import type { BenchmarkPrices } from "./benchmark_prices.ts";
import type { Scoreboard } from "./bet_scoreboard.ts";
import { dateOf, daysBetween, isAfter, monthOf, plusMonths, plusYears, yearOf, yearsBetween } from "./dates.ts";
import { Dec } from "./decimal.ts";
import { DECIMAL64, type MonthlyReturns, type Risk, risk as riskOf, type Year } from "./monthly_returns.ts";
import type { InstrumentResult, PeriodResult } from "./performance_analysis.ts";
import type { TaxRate } from "./tax_rate.ts";
import type { Trade } from "../source/pp_model.ts";

const ZERO = new Dec(0);
/** Java's BigDecimal.valueOf(double): the shortest text of the double. */
const ofDouble = (value: number) => new Dec(String(value));

/** Horizons of the break-even and the cost drag, in years. */
export const HORIZONS = [5, 10] as const;

/**
 * `history` the period since the first trade; `funds` the TER of each held fund by instrument uuid as a fraction,
 * null when the provider gave none; `benchmarkTer` as a fraction; `monthly` the portfolio's returns before taxes from
 * short intervals; `securitiesValue` today's value of the securities; `sinceFirst` the comparison before taxes in money
 * since the first trade (from the comparison start when there is one); `comparisonStart` the later opening of the
 * comparison since the first trade (change comparison-start, D2).
 */
export interface Input {
  readonly history: PeriodResult;
  readonly trades: readonly Trade[];
  readonly rate: TaxRate | null;
  readonly funds: ReadonlyMap<string, Dec | null>;
  readonly benchmarkTer: Dec | null;
  readonly monthly: MonthlyReturns | null;
  readonly prices: BenchmarkPrices | null;
  readonly securitiesValue: Dec;
  readonly sinceFirst: BeforeTax | null;
  readonly comparisonStart: string | null;
}

/**
 * The step from before to after taxes since the first trade, when a rate and the comparison are known. It needs the
 * taxes actually paid since the first trade, so it is null with a comparison start (D4).
 */
export function inputTaxStep(input: Input): TaxStep | null {
  if (input.comparisonStart != null || input.sinceFirst == null || input.rate == null) return null;
  return taxStepOf(input.sinceFirst, input.rate.rate);
}

/**
 * The portfolio's extra taxes against the benchmark per year, or zero without a rate or comparison. With a comparison
 * start they are estimated on the shorter-period basis over the compared window (D4): the rate times each side's
 * positive earnings in it.
 */
export function extraTaxesPerYear(input: Input, yearsSinceFirstTrade: number): Dec {
  if (input.comparisonStart == null) {
    const step = inputTaxStep(input);
    return step == null ? ZERO : new Dec(new DECIMAL64(taxStepExtra(step)).div(ofDouble(yearsSinceFirstTrade)));
  }
  const days = daysBetween(input.comparisonStart, input.history.period.closing);
  const years = Math.max(days / 365.25, 1.0 / 365.25);
  const b = input.sinceFirst;
  if (b == null || input.rate == null) return ZERO;
  const after = afterTax(b, input.rate.rate, false);
  const portfolioTax = b.beforeTax.minus(after.portfolio);
  const benchmarkTax = b.earned.minus(after.benchmark);
  return new Dec(new DECIMAL64(portfolioTax.minus(benchmarkTax)).div(ofDouble(years)));
}

/** The running cost of a held fund that Lens knows (change add-new-page-try-view, D4). */
export interface Ter {
  readonly uuid: string;
  readonly name: string;
  readonly ter: Dec;
}

/**
 * The fund fees a year at today's values (change add-new-page-approach-view, D4): the held funds with a known TER, and
 * the benchmark's TER on the same securities value. `unknown` the held funds whose TER is not known.
 */
export interface FundFees {
  readonly portfolio: Dec;
  readonly benchmark: Dec;
  readonly unknown: readonly string[];
}

/**
 * Fees and the portfolio's extra taxes against the benchmark per year since the first trade, and the yearly
 * running-cost difference (change benchmark-best-practice, D7). The extra taxes are zero without a tax rate.
 */
export interface Cost {
  readonly fees: Dec;
  readonly taxes: Dec;
  readonly running: Dec;
  readonly total: Dec;
  readonly share: Dec;
  readonly unknownTer: readonly string[];
  readonly years: number;
  readonly funds: FundFees | null;
  readonly ters: readonly Ter[];
}

/**
 * The excess before taxes per complete calendar year and the risk-adjusted figures from the monthly returns (change
 * benchmark-best-practice, D5, D7); no figures below MIN_MONTHS months.
 */
export interface Evidence {
  readonly years: readonly Year[];
  readonly months: number;
  readonly risk: Risk | null;
}

export const tooShort = (evidence: Evidence) => evidence.risk == null;

/**
 * The chain per year from the excess before costs to the excess after taxes, as fractions of the securities value
 * (design D7). It mixes time-weighted and money figures, so it is approximate.
 */
export interface Chain {
  readonly beforeCosts: number;
  readonly fees: number;
  readonly running: number;
  readonly beforeTax: number;
  readonly taxes: number;
  readonly afterTax: number;
}

/**
 * Keeping a fund against switching to the benchmark: the tax a sale today would cost, the yearly running-cost
 * difference, and per horizon the excess per year after the fund's costs above which keeping does better, both sides
 * sold at the end (change switch-break-even).
 */
export interface Switch {
  readonly uuid: string;
  readonly name: string;
  readonly value: Dec;
  readonly taxNow: Dec;
  readonly costDifference: Dec | null;
  readonly breakEven: ReadonlyMap<number, Dec>;
}

/** One open lot a sale would close: its start, shares, entry and current value. */
export interface Lot {
  readonly uuid: string;
  readonly name: string;
  readonly start: string;
  readonly shares: Dec;
  readonly entry: Dec;
  readonly current: Dec;
}

export const lotGain = (lot: Lot) => lot.current.minus(lot.entry);

/** Selling a position: its open lots in FIFO order, the gain, the tax, and lots at a loss elsewhere. */
export interface Sale {
  readonly uuid: string;
  readonly name: string;
  readonly lots: readonly Lot[];
  readonly gain: Dec;
  readonly tax: Dec;
  readonly offsets: readonly Lot[];
}

/** Low, middle and high annualized rolling return of the benchmark's history, with the years it covers. */
export interface Range {
  readonly low: number;
  readonly middle: number;
  readonly high: number;
  readonly historyYears: number;
  readonly window: number;
}

/** A position's yearly running cost and what it adds up to per horizon at the range's returns. */
export interface Drag {
  readonly uuid: string;
  readonly name: string;
  readonly yearly: Dec;
  readonly byHorizon: ReadonlyMap<number, readonly Dec[]>;
}

/**
 * `bets` is the scoreboard of the core and the bets against the benchmark (change add-bet-scoreboard); null without
 * benchmark prices or without a compared instrument.
 */
export interface StrategyResult {
  readonly cost: Cost;
  readonly evidence: Evidence;
  readonly chain: Chain | null;
  readonly taxStep: TaxStep | null;
  readonly range: Range | null;
  readonly switches: readonly Switch[];
  readonly sales: readonly Sale[];
  readonly drags: readonly Drag[];
  readonly bets: Scoreboard | null;
}

export function evaluate(input: Input): StrategyResult {
  const lots = openLots(input.trades);
  const range = input.prices == null ? null : rangeOf(input.prices);
  const cost = costOf(input);
  const evidence = evidenceOf(input);
  return {
    cost,
    evidence,
    chain: chainOf(cost, evidence, input.securitiesValue),
    taxStep: inputTaxStep(input),
    range,
    switches: switches(input, range),
    sales: sales(input, lots),
    drags: drags(input, range),
    bets: null,
  };
}

// ---- cost of activity (design D2)

const valueOf = (item: InstrumentResult) => item.performance.valuation?.closingValue ?? ZERO;

export function costOf(input: Input): Cost {
  const period = input.history.period;
  const years = Math.max(daysBetween(period.opening, period.closing) / 365.25, 1.0 / 365.25);
  let fees = ZERO;
  for (const item of input.history.instruments) fees = fees.plus(item.performance.expenses?.fees ?? ZERO);
  const feesPerYear = new Dec(new DECIMAL64(fees).div(ofDouble(years)));
  const taxesPerYear = extraTaxesPerYear(input, years);
  let running = ZERO;
  let held = ZERO;
  const ters: Ter[] = [];
  const unknownTer: string[] = [];
  const unknown: string[] = [];
  for (const item of input.history.instruments) {
    const uuid = item.performance.uuid;
    if (!input.funds.has(uuid)) continue;
    const ter = input.funds.get(uuid) ?? null;
    const value = valueOf(item);
    if (ter != null) {
      held = held.plus(ter.mul(value));
      if (value.gt(0)) ters.push({ uuid, name: item.performance.name, ter });
    } else if (value.gt(0)) unknownTer.push(item.performance.name);
    if (ter == null || input.benchmarkTer == null) {
      if (value.gt(0)) unknown.push(item.performance.name);
      continue;
    }
    running = running.plus(ter.minus(input.benchmarkTer).mul(value));
  }
  const total = feesPerYear.plus(taxesPerYear).plus(running);
  const share = input.securitiesValue.gt(0) ? new Dec(new DECIMAL64(total).div(input.securitiesValue)) : ZERO;
  const funds = input.benchmarkTer == null
    ? null
    : { portfolio: held, benchmark: input.benchmarkTer.mul(input.securitiesValue), unknown: unknownTer };
  return { fees: feesPerYear, taxes: taxesPerYear, running, total, share, unknownTer: unknown, years, funds, ters };
}

// ---- evidence (design D3)

export function evidenceOf(input: Input): Evidence {
  if (input.monthly == null || input.prices == null) return { years: [], months: 0, risk: null };
  const months = input.monthly.months(input.prices);
  return { years: input.monthly.years(input.prices), months: months.length, risk: riskOf(months) };
}

/** The chain from the mean excess before taxes and the cost parts; null without the risk figures. */
export function chainOf(cost: Cost, evidence: Evidence, securities: Dec): Chain | null {
  if (evidence.risk == null || securities.lte(0)) return null;
  const m = evidence.risk.meanExcess;
  const v = securities.toNumber();
  const f = cost.fees.toNumber() / v;
  const c = cost.running.toNumber() / v;
  const x = cost.taxes.toNumber() / v;
  return { beforeCosts: m + f + c, fees: f, running: c, beforeTax: m, taxes: x, afterTax: m - x };
}

// ---- keep or switch (design D4; change switch-break-even)

/** The benchmark return a break-even assumes: the middle of the range, 0 without one (change switch-break-even, D3). */
export const assumedReturn = (range: Range | null) => range?.middle ?? 0.0;

export function switches(input: Input, range: Range | null): Switch[] {
  const rate = input.rate?.rate ?? ZERO;
  const r = assumedReturn(range);
  const out: Switch[] = [];
  for (const item of input.history.instruments) {
    const uuid = item.performance.uuid;
    if (!input.funds.has(uuid)) continue;
    const value = valueOf(item);
    if (value.lte(0)) continue;
    const p = item.performance;
    const unrealized = p.gains?.unrealizedCapitalGains ?? ZERO;
    const taxes = p.expenses?.taxes ?? ZERO;
    const base = (p.gains?.realizedCapitalGains ?? ZERO).plus(p.income?.dividends ?? ZERO);
    // the same basis as the liquidation tax of the benchmark comparison (D4)
    const tax = saleTax(rate, taxes, base, unrealized);
    const ter = input.funds.get(uuid) ?? null;
    const cost = ter != null && input.benchmarkTer != null ? ter.minus(input.benchmarkTer) : null;
    const breakEvens = new Map<number, Dec>();
    for (const h of HORIZONS) breakEvens.set(h, ofDouble(breakEven(value.toNumber(), tax.toNumber(), r, h)));
    out.push({ uuid, name: p.name, value, taxNow: tax, costDifference: cost, breakEven: breakEvens });
  }
  return out.sort((a, b) => b.value.cmp(a.value));
}

/**
 * The yearly excess after the fund's costs at which keeping a fund and switching to the benchmark end equal after
 * taxes, both sides selling at the end of the horizon (D1). Keeping grows `value` by K, switching grows `value - tax`
 * by the benchmark's G = (1 + r)^h; the growth of each side is taxed at the end and the keeper still owes `tax`. Equal
 * ends give K = G - (tax / value) (G - 1), independent of the rate. Zero in a flat market, negative in a rising one,
 * because keeping earns on the postponed tax.
 */
export function breakEven(value: number, tax: number, r: number, h: number): number {
  const g = Math.pow(1 + r, h);
  const k = g - tax / value * (g - 1);
  if (k <= 0) return -(1 + r);
  return Math.pow(k, 1.0 / h) - (1 + r);
}

// ---- sell a position (design D5)

export function openLots(trades: readonly Trade[]): Lot[] {
  const out: Lot[] = [];
  for (const t of trades) {
    if (t.status === "open" && t.direction === "long" && t.entryValue != null && t.exitValue != null) {
      out.push({
        uuid: t.instrumentUuid,
        name: t.instrumentName,
        start: t.start.substring(0, 10),
        shares: t.shares,
        entry: t.entryValue,
        current: t.exitValue,
      });
    }
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

export function sales(input: Input, lots: readonly Lot[]): Sale[] {
  const rate = input.rate?.rate ?? ZERO;
  const byInstrument = new Map<string, Lot[]>();
  for (const lot of lots) {
    const list = byInstrument.get(lot.uuid);
    if (list == null) byInstrument.set(lot.uuid, [lot]);
    else list.push(lot);
  }
  const out: Sale[] = [];
  for (const [uuid, own] of byInstrument) {
    const gain = own.reduce((sum, l) => sum.plus(lotGain(l)), ZERO);
    const tax = rate.mul(Dec.max(gain, ZERO));
    const offsets = lots.filter((l) => l.uuid !== uuid && lotGain(l).lt(0))
      .sort((a, b) => lotGain(a).cmp(lotGain(b))).slice(0, 5);
    out.push({ uuid, name: own[0].name, lots: own, gain, tax, offsets: gain.gt(0) ? offsets : [] });
  }
  return out;
}

// ---- cost drag (design D6)

/** Rolling annualized 5-year returns of the benchmark, one per month start, and their 10th, 50th and 90th percentile. */
export function rangeOf(prices: BenchmarkPrices): Range | null {
  const first = prices.firstPriceDate();
  const last = prices.lastPriceDate();
  if (first == null || last == null) return null;
  const historyYears = yearsBetween(first, last);
  const window = Math.min(5, historyYears - 1);
  if (window < 1) return null;
  const values: number[] = [];
  for (
    let start = plusMonths(dateOf(yearOf(first), monthOf(first), 1), 1);
    !isAfter(plusYears(start, window), last);
    start = plusMonths(start, 1)
  ) {
    const r = prices.returnBetween(start, plusYears(start, window));
    if (r != null) values.push(Math.pow(1 + r.toNumber(), 1.0 / window) - 1);
  }
  if (values.length < 3) return null;
  values.sort((a, b) => a - b);
  return {
    low: percentile(values, 0.1),
    middle: percentile(values, 0.5),
    high: percentile(values, 0.9),
    historyYears,
    window,
  };
}

function percentile(sorted: readonly number[], p: number): number {
  const at = p * (sorted.length - 1);
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

export function drags(input: Input, range: Range | null): Drag[] {
  const out: Drag[] = [];
  if (range == null) return out;
  for (const item of input.history.instruments) {
    const ter = input.funds.get(item.performance.uuid) ?? null;
    const value = valueOf(item);
    if (ter == null || value.lte(0)) continue;
    const byHorizon = new Map<number, Dec[]>();
    for (const h of HORIZONS) {
      const list: Dec[] = [];
      for (const g of [range.low, range.middle, range.high]) {
        // what the running cost takes over h years at a yearly return g: the value grown without the cost less the
        // value grown with it
        const v = value.toNumber();
        const t = ter.toNumber();
        list.push(ofDouble(v * Math.pow(1 + g, h) - v * Math.pow(1 + g - t, h)).toDecimalPlaces(2, Dec.ROUND_HALF_UP));
      }
      byHorizon.set(h, list);
    }
    out.push({ uuid: item.performance.uuid, name: item.performance.name, yearly: ter.mul(value), byHorizon });
  }
  return out.sort((a, b) => b.yearly.cmp(a.yearly));
}

/** The result with the scoreboard of the core and the bets. */
export const withBets = (result: StrategyResult, bets: Scoreboard | null): StrategyResult => ({ ...result, bets });
