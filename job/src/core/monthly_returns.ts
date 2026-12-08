// Port of io.portfoliolens.core.MonthlyReturns: the portfolio's returns before investor taxes, linked from short
// intervals (change benchmark-best-practice, design D2, D3). The intervals end on the valuation date's day of month, on
// every 31 December and on every period's opening, so each period, each calendar year and each month consists of whole
// intervals.
import type { BenchmarkPrices } from "./benchmark_prices.ts";
import { dateOf, isAfter, isBefore, plusMonths, yearOf } from "./dates.ts";
import { Dec } from "./decimal.ts";

/** MathContext.DECIMAL64: 16 significant digits, half-even. */
export const DECIMAL64 = Dec.clone({ precision: 16, rounding: Dec.ROUND_HALF_EVEN });

/** Months of excess needed for the risk-adjusted figures (design D5). */
export const MIN_MONTHS = 36;

/**
 * One interval as PP reports it. `ttwror` is PP's time-weighted return after taxes and fees; `taxes` are signed as in
 * PP's breakdown: negative when paid.
 */
export interface Interval {
  readonly opening: string;
  readonly closing: string;
  readonly ttwror: Dec | null;
  readonly openingValue: Dec;
  readonly netDeposits: Dec;
  readonly taxes: Dec;
}

/** The return with the taxes added back over the average capital; null without a return or capital. */
export function intervalBeforeTax(interval: Interval): Dec | null {
  const capital = interval.openingValue.plus(new DECIMAL64(interval.netDeposits).div(2));
  if (interval.ttwror == null) return null;
  if (interval.taxes.isZero()) return interval.ttwror;
  if (capital.lte(0)) return null;
  return interval.ttwror.minus(new DECIMAL64(interval.taxes).div(capital));
}

/**
 * The dates that bound the intervals from first to valuation: the valuation date stepped back by whole months, every
 * 31 December in between and the given period openings, each from first on.
 */
export function boundaries(first: string, valuation: string, openings: Iterable<string>): string[] {
  const out = new Set<string>([first, valuation]);
  for (let k = 1;; k++) {
    const d = plusMonths(valuation, -k);
    if (!isAfter(d, first)) break;
    out.add(d);
  }
  for (let y = yearOf(first); y < yearOf(valuation); y++) {
    const d = dateOf(y, 12, 31);
    if (isAfter(d, first)) out.add(d);
  }
  for (const d of openings) if (isAfter(d, first) && isBefore(d, valuation)) out.add(d);
  return [...out].sort();
}

/** The month ends of the grid, oldest first: the valuation date stepped back by whole months, from first on. */
export function grid(first: string, valuation: string): string[] {
  const out: string[] = [];
  for (let k = 0;; k++) {
    const d = plusMonths(valuation, -k);
    if (isBefore(d, first)) break;
    out.unshift(d);
  }
  return out;
}

/** A point of the growth of 100: the portfolio before taxes, the benchmark and gold at a boundary. */
export interface GrowthPoint {
  readonly date: string;
  readonly portfolio: number;
  readonly benchmark: number;
  readonly gold: number | null;
}

/** One month of the grid with the portfolio before taxes and the benchmark over the same dates. */
export interface Month {
  readonly opening: string;
  readonly closing: string;
  readonly portfolio: number;
  readonly benchmark: number;
}

/** One complete calendar year before taxes against the benchmark. */
export interface Year {
  readonly year: number;
  readonly portfolio: Dec;
  readonly benchmark: Dec;
}

export const yearExcess = (year: Year) => year.portfolio.minus(year.benchmark);

export class MonthlyReturns {
  readonly #byOpening = new Map<string, Interval>();

  constructor(readonly first: string, readonly valuation: string, intervals: readonly Interval[]) {
    for (const i of intervals) this.#byOpening.set(i.opening, i);
  }

  /** The linked return before taxes from one boundary to another; null when an interval or its return is missing. */
  beforeTax(from: string, to: string): Dec | null {
    if (!isBefore(from, to)) return null;
    let growth = new Dec(1);
    let at = from;
    while (isBefore(at, to)) {
      const interval = this.#byOpening.get(at);
      if (interval == null || isAfter(interval.closing, to)) return null;
      const r = intervalBeforeTax(interval);
      if (r == null) return null;
      growth = new DECIMAL64(growth).mul(r.plus(1));
      at = interval.closing;
    }
    return new Dec(growth).minus(1);
  }

  /**
   * Growth of 100 from opening to closing along the intervals (change lead-chart-and-gold, D1): the portfolio's linked
   * returns before taxes, the benchmark's and gold's price returns from the opening. Empty with fewer than two
   * intervals or when a portfolio or benchmark value is missing; gold is left out of every point when one of its values
   * is missing. A period that opens before the first benchmark price starts at the first boundary that has one.
   */
  growth(opening: string, closing: string, benchmark: BenchmarkPrices, gold: BenchmarkPrices | null): GrowthPoint[] {
    while (benchmark.priceOn(opening) == null && isBefore(opening, closing)) {
      const first = this.#byOpening.get(opening);
      if (first == null) return [];
      opening = first.closing;
    }
    const dates: string[] = [opening];
    const portfolio: number[] = [100];
    let at = opening;
    let value = 100.0;
    while (isBefore(at, closing)) {
      const interval = this.#byOpening.get(at);
      if (interval == null || isAfter(interval.closing, closing)) return [];
      const r = intervalBeforeTax(interval);
      if (r == null) return [];
      value *= 1 + r.toNumber();
      at = interval.closing;
      dates.push(at);
      portfolio.push(value);
    }
    if (dates.length < 3) return [];
    let withGold = gold != null;
    const goldValues = new Array<number>(dates.length).fill(0);
    for (let i = 0; i < dates.length; i++) {
      if (withGold) {
        const g = i === 0 ? new Dec(0) : gold!.returnBetween(opening, dates[i]);
        if (g == null) withGold = false;
        else goldValues[i] = 100 * (1 + g.toNumber());
      }
    }
    const out: GrowthPoint[] = [];
    for (let i = 0; i < dates.length; i++) {
      const b = i === 0 ? new Dec(0) : benchmark.returnBetween(opening, dates[i]);
      if (b == null) return [];
      out.push({
        date: dates[i],
        portfolio: portfolio[i],
        benchmark: 100 * (1 + b.toNumber()),
        gold: withGold ? goldValues[i] : null,
      });
    }
    return out;
  }

  /** The complete months of the grid that have both returns, oldest first. */
  months(prices: BenchmarkPrices): Month[] {
    const out: Month[] = [];
    const g = grid(this.first, this.valuation);
    for (let i = 1; i < g.length; i++) {
      const p = this.beforeTax(g[i - 1], g[i]);
      const b = prices.returnBetween(g[i - 1], g[i]);
      if (p != null && b != null) {
        out.push({ opening: g[i - 1], closing: g[i], portfolio: p.toNumber(), benchmark: b.toNumber() });
      }
    }
    return out;
  }

  /** The complete calendar years since the first trade with both returns, oldest first. */
  years(prices: BenchmarkPrices): Year[] {
    const out: Year[] = [];
    for (let y = yearOf(this.first) + 1; !isAfter(dateOf(y, 12, 31), this.valuation); y++) {
      const from = dateOf(y - 1, 12, 31);
      if (isBefore(from, this.first)) continue;
      const to = dateOf(y, 12, 31);
      const p = this.beforeTax(from, to);
      const b = prices.returnBetween(from, to);
      if (p != null && b != null) out.push({ year: y, portfolio: p, benchmark: b });
    }
    return out;
  }
}

/**
 * The risk-adjusted comparison (design D5), annualized; the risk-free rate is zero. `exposure` is the part of the mean
 * excess explained by a beta other than 1; `residualRisk` the annualized spread the benchmark does not explain at this
 * beta (change alpha-luck-test, D1); `alphaYearsNeeded` the years needed to tell alpha from zero at 95 %.
 */
export interface Risk {
  readonly months: number;
  readonly meanExcess: number;
  readonly trackingError: number;
  readonly informationRatio: number | null;
  readonly beta: number;
  readonly alpha: number;
  readonly exposure: number;
  readonly yearsNeeded: number | null;
  readonly residualRisk: number;
  readonly alphaYearsNeeded: number | null;
}

/** Whether the measured history exceeds the years needed to tell the mean excess from zero at 95 %. */
export const distinguishable = (risk: Risk) => risk.yearsNeeded != null && risk.yearsNeeded <= risk.months / 12.0;

/** Alpha divided by the residual risk, or null without residual risk. */
export const appraisalRatio = (risk: Risk) => (risk.residualRisk === 0 ? null : risk.alpha / risk.residualRisk);

/** Whether the measured history exceeds the years needed to tell alpha from zero at 95 %. */
export const alphaDistinguishable = (risk: Risk) =>
  risk.alphaYearsNeeded != null && risk.alphaYearsNeeded <= risk.months / 12.0;

/** The risk-adjusted figures from at least MIN_MONTHS months, else null. */
export function risk(months: readonly Month[]): Risk | null {
  const n = months.length;
  if (n < MIN_MONTHS) return null;
  let mp = 0;
  let mb = 0;
  for (const m of months) {
    mp += m.portfolio;
    mb += m.benchmark;
  }
  mp /= n;
  mb /= n;
  const me = mp - mb;
  let se = 0;
  let cov = 0;
  let vb = 0;
  for (const m of months) {
    const e = m.portfolio - m.benchmark - me;
    se += e * e;
    cov += (m.portfolio - mp) * (m.benchmark - mb);
    vb += (m.benchmark - mb) * (m.benchmark - mb);
  }
  const te = Math.sqrt(se / (n - 1)) * Math.sqrt(12);
  const beta = vb === 0 ? 1.0 : cov / vb;
  const alpha = 12 * (mp - beta * mb);
  let sr = 0;
  for (const m of months) {
    const r = m.portfolio - mp - beta * (m.benchmark - mb);
    sr += r * r;
  }
  // rounding leaves a tiny spread where the portfolio is an exact mix of the benchmark and cash (design D2)
  let residual = Math.sqrt(sr / (n - 2)) * Math.sqrt(12);
  if (residual < 1e-9) residual = 0;
  const appraisal = residual === 0 ? null : alpha / residual;
  const alphaNeeded = appraisal == null ? null : appraisal === 0 ? Infinity : Math.pow(1.96 / appraisal, 2);
  const mean = 12 * me;
  const ir = te === 0 ? null : mean / te;
  const needed = ir == null ? null : ir === 0 ? Infinity : Math.pow(1.96 / ir, 2);
  return {
    months: n,
    meanExcess: mean,
    trackingError: te,
    informationRatio: ir,
    beta,
    alpha,
    exposure: 12 * (beta - 1) * mb,
    yearsNeeded: needed,
    residualRisk: residual,
    alphaYearsNeeded: alphaNeeded,
  };
}
