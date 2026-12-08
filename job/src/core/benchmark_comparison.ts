// Port of io.portfoliolens.core.BenchmarkComparison: compares the portfolio, its instruments and its open lots with
// the benchmark. Returns and excess returns are fractions (0.015 is 1.5 percentage points); money is in the reporting
// currency. Anything the benchmark cannot define for a window is null, never zero. Pure calculation, no I/O.
//
// A window that starts with a purchase opens at the end of the day before the purchase, like a period that opens at
// the end of the day before it starts. A window carried in from the period opens on the period's opening date.
import { earnings } from "./benchmark_account.ts";
import type { BenchmarkPrices } from "./benchmark_prices.ts";
import { daysBetween, isAfter, plusDays } from "./dates.ts";
import { Dec } from "./decimal.ts";
import { DECIMAL64, intervalBeforeTax, type MonthlyReturns } from "./monthly_returns.ts";
import { type InstrumentResult, lotIncluded, type PeriodResult, SHORT_HOLDING_DAYS } from "./performance_analysis.ts";
import type { Period } from "./performance_periods.ts";
import { type Dividend, type Exclusion, type Mirror, mirrorAccount, tradeMirror } from "./trade_mirror.ts";
import { isLong, type Performance, type Trade, type Trades } from "../source/pp_model.ts";

const ZERO = new Dec(0);
const positive = (value: Dec) => Dec.max(value, ZERO);

/**
 * One instrument against the benchmark. `benchmarkReturn` over its holding window; `excessReturn` its time-weighted
 * return (before taxes in PP) less that; `moneyExcess` the contribution with its taxes added back less what the
 * benchmark would have earned on the capital of each lot over its window, null when no lot has a benchmark return or
 * the instrument is incomplete (change fair-benchmark, D1); `partial` when some lot could not be compared. `earned` and
 * `capital` cover the compared lots; `taxes` paid in the period, `unrealized` gains a sale today would realize,
 * `taxBase` its realized gains and dividends, the income its taxes stand against.
 */
export interface InstrumentBenchmark {
  readonly uuid: string;
  readonly benchmarkReturn: Dec | null;
  readonly excessReturn: Dec | null;
  readonly moneyExcess: Dec | null;
  readonly partial: boolean;
  readonly beforeTax: Dec;
  readonly earned: Dec;
  readonly capital: Dec;
  readonly taxes: Dec;
  readonly unrealized: Dec;
  readonly taxBase: Dec;
}

/** Whether every lot of the instrument was compared, so it counts for the portfolio comparison. */
export const comparedInFull = (i: InstrumentBenchmark) => i.moneyExcess != null && !i.partial;

/** One instrument's part of the tax: taxes paid in the period, realized gains and dividends, unrealized gains. */
export interface TaxItem {
  readonly taxes: Dec;
  readonly base: Dec;
  readonly unrealized: Dec;
}

/**
 * The portfolio against the benchmark before taxes and after fees, in money, over the instruments compared in full
 * (change fair-benchmark, D1, D2). `beforeTax` what those instruments earned with their taxes added back; `earned` what
 * the same capital would have earned in the benchmark; `capital` the average capital of the mirroring account (change
 * trade-mirror, D3); `comparedWeight` and `totalWeight` for the coverage (D5); `taxesPaid` and `unrealized` of the
 * compared instruments; `leftOut` the number of instruments left out per reason.
 */
export interface BeforeTax {
  readonly beforeTax: Dec;
  readonly earned: Dec;
  readonly capital: Dec;
  readonly comparedWeight: Dec;
  readonly totalWeight: Dec;
  readonly taxesPaid: Dec;
  readonly unrealized: Dec;
  readonly items: readonly TaxItem[];
  readonly leftOut: ReadonlyMap<Exclusion, number>;
}

/** The portfolio and the benchmark after taxes on the liquidation basis, in money and on the same capital. */
export interface AfterTax {
  readonly portfolio: Dec;
  readonly benchmark: Dec;
  readonly capital: Dec;
}

export const afterTaxDifference = (a: AfterTax) => a.portfolio.minus(a.benchmark);
export const afterTaxPortfolioReturn = (a: AfterTax) => new Dec(new DECIMAL64(a.portfolio).div(a.capital));
export const afterTaxBenchmarkReturn = (a: AfterTax) => new Dec(new DECIMAL64(a.benchmark).div(a.capital));

/**
 * The step from the money excess before taxes to the one after taxes since the first trade (design D6): `paid` the
 * taxes the portfolio paid, `sale` the tax a sale today would add, `benchmark` the tax the benchmark would owe then.
 */
export interface TaxStep {
  readonly before: Dec;
  readonly paid: Dec;
  readonly sale: Dec;
  readonly benchmark: Dec;
}

/** The portfolio's extra taxes against the benchmark; negative when it owes less. */
export const taxStepExtra = (s: TaxStep) => s.paid.plus(s.sale).minus(s.benchmark);
export const taxStepAfter = (s: TaxStep) => s.before.minus(taxStepExtra(s));

/**
 * The tax a sale today would cost for one instrument: the rate times its unrealized gains, less the taxes it paid
 * beyond what its realized gains and dividends explain, which were prepaid on that unrealized income (for example on
 * deemed income of an accumulating fund). Never below zero.
 */
export function saleTax(rate: Dec, taxes: Dec, base: Dec, unrealized: Dec): Dec {
  const prepaid = positive(taxes.minus(rate.mul(positive(base))));
  return positive(rate.mul(positive(unrealized)).minus(prepaid));
}

/** The tax a sale today would cost, summed per instrument. */
export function liquidationTax(b: BeforeTax, rate: Dec): Dec {
  return b.items.reduce((total, i) => total.plus(saleTax(rate, i.taxes, i.base, i.unrealized)), ZERO);
}

/**
 * Both sides as if sold on the valuation date (change after-tax-comparison, D1). Over the whole history the
 * portfolio's actual taxes and the tax on its unrealized gains count. In a shorter period, taxes paid in it partly
 * belong to earlier years, so the portfolio is taxed like the benchmark: the rate times its positive earnings of the
 * period, losses offsetting gains.
 */
export function afterTax(b: BeforeTax, rate: Dec, wholeHistory = true): AfterTax {
  const benchmark = b.earned.minus(rate.mul(positive(b.earned)));
  if (!wholeHistory) {
    const periodEarnings = b.items.reduce((sum, i) => sum.plus(i.base).plus(i.unrealized), ZERO);
    return { portfolio: b.beforeTax.minus(rate.mul(positive(periodEarnings))), benchmark, capital: b.capital };
  }
  return { portfolio: b.beforeTax.minus(b.taxesPaid).minus(liquidationTax(b, rate)), benchmark, capital: b.capital };
}

export const difference = (b: BeforeTax) => b.beforeTax.minus(b.earned);

/** The step from before to after taxes on the liquidation basis, over the whole history (design D6). */
export function taxStep(b: BeforeTax, rate: Dec): TaxStep {
  return {
    before: difference(b),
    paid: b.taxesPaid,
    sale: liquidationTax(b, rate),
    benchmark: rate.mul(positive(b.earned)),
  };
}

/** The portfolio's earnings as a return on the compared capital. */
export const portfolioReturn = (b: BeforeTax) => new Dec(new DECIMAL64(b.beforeTax).div(b.capital));
/** The benchmark's earnings as a return on the same capital. */
export const benchmarkReturn = (b: BeforeTax) => new Dec(new DECIMAL64(b.earned).div(b.capital));

/** The compared share of the instruments' weight, from 0 to 1. */
export function coverage(b: BeforeTax): Dec {
  if (b.totalWeight.isZero()) return new Dec(1);
  return new Dec(new DECIMAL64(Dec.min(b.comparedWeight, b.totalWeight)).div(b.totalWeight));
}

/**
 * One period against the benchmark. `portfolioReturn` is PP's time-weighted return after taxes and fees; `excess` the
 * portfolio's return before taxes less the benchmark return (change benchmark-best-practice, D1);
 * `portfolioBeforeTax` the time-weighted return before taxes and after fees (D3).
 */
export interface PeriodBenchmark {
  readonly period: Period;
  readonly portfolioReturn: Dec | null;
  readonly benchmarkReturn: Dec | null;
  readonly excess: Dec | null;
  readonly instruments: readonly InstrumentBenchmark[];
  readonly beforeTax: BeforeTax | null;
  readonly portfolioBeforeTax: Dec | null;
}

/**
 * An open lot against the benchmark: `currentValue` the exit value PP reports, `lotReturn` current over entry less
 * one, `benchmarkReturn` from the purchase to the valuation date, `moneyDifference` current value less the entry grown
 * by the benchmark.
 */
export interface OpenLotBenchmark {
  readonly instrumentUuid: string;
  readonly instrumentName: string;
  readonly start: string;
  readonly shares: Dec;
  readonly entryValue: Dec;
  readonly currentValue: Dec;
  readonly lotReturn: Dec;
  readonly benchmarkReturn: Dec | null;
  readonly excessReturn: Dec | null;
  readonly moneyDifference: Dec | null;
  readonly shortHolding: boolean;
}

/** The date at which the benchmark window of a lot opens. */
export function windowOpening(start: string, startedInPeriod: boolean): string {
  return startedInPeriod ? plusDays(start, -1) : start;
}

/**
 * The period against the benchmark before taxes on both sides (change benchmark-best-practice, D1): the portfolio's
 * return linked from the monthly intervals when they cover the period, else the period's own return with its taxes
 * added back over its average capital. The instruments' dated dividends per uuid leave the benchmark account on their
 * dates (change trade-mirror, D4); the portfolio in money comes from the account that mirrors their cash flows.
 */
export function compare(
  result: PeriodResult,
  prices: BenchmarkPrices,
  monthly: MonthlyReturns | null = null,
  dividends: ReadonlyMap<string, readonly Dividend[]> = new Map(),
): PeriodBenchmark {
  const period = result.period;
  const benchmark = prices.returnBetween(period.opening, period.closing);
  const beforeTax = monthly?.beforeTax(period.opening, period.closing) ?? periodBeforeTax(result.performance);
  const excess = benchmark != null && beforeTax != null ? beforeTax.minus(benchmark) : null;
  return {
    period,
    portfolioReturn: result.performance.ttwror,
    benchmarkReturn: benchmark,
    excess,
    instruments: result.instruments.map((i) => instrumentBenchmark(i, prices)),
    beforeTax: beforeTaxOf(tradeMirror(result, dividends, prices)),
    portfolioBeforeTax: beforeTax,
  };
}

/**
 * The comparison since the first trade when it opens on a later comparison start (change comparison-start, D1, D3):
 * the period and its returns stay those of the whole history; the money comparison and the instruments come from the
 * compared window, in which every lot held on the comparison start counts with its value on that day.
 */
export function since(whole: PeriodBenchmark, compared: PeriodBenchmark): PeriodBenchmark {
  return { ...whole, instruments: compared.instruments, beforeTax: compared.beforeTax };
}

/** A period's return with its taxes added back over its average capital (design D3). */
export function periodBeforeTax(performance: Performance): Dec | null {
  const b = performance.breakdown;
  return intervalBeforeTax({
    opening: performance.openingDate,
    closing: performance.closingDate,
    ttwror: performance.ttwror,
    openingValue: b.openingValue,
    netDeposits: b.netDeposits,
    taxes: b.taxes,
  });
}

/**
 * The compared instruments against the account that mirrors their cash flows (change trade-mirror, D6): their earnings
 * with their taxes added back against the account's earnings, both on the account's average capital. Fees stay in.
 * Null when no instrument is compared or the average capital is not positive.
 */
export function beforeTaxOf(mirror: Mirror): BeforeTax | null {
  const account = mirrorAccount(mirror);
  if (mirror.compared.length === 0 || account.averageCapital.lte(0)) return null;
  let beforeTax = ZERO;
  let taxesPaid = ZERO;
  let unrealized = ZERO;
  const items: TaxItem[] = [];
  for (const { instrument: i } of mirror.compared) {
    items.push({ taxes: taxesOf(i), base: taxBaseOf(i), unrealized: unrealizedOf(i) });
    beforeTax = beforeTax.plus(i.contribution).plus(taxesOf(i));
    taxesPaid = taxesPaid.plus(taxesOf(i));
    unrealized = unrealized.plus(unrealizedOf(i));
  }
  return {
    beforeTax,
    earned: earnings(account),
    capital: account.averageCapital,
    comparedWeight: mirror.comparedWeight,
    totalWeight: mirror.totalWeight,
    taxesPaid,
    unrealized,
    items,
    leftOut: mirror.leftOut,
  };
}

export const taxesOf = (i: InstrumentResult) => i.performance.expenses?.taxes ?? ZERO;
const unrealizedOf = (i: InstrumentResult) => i.performance.gains?.unrealizedCapitalGains ?? ZERO;
/** The instrument's realized gains and dividends, the income its taxes stand against. */
const taxBaseOf = (i: InstrumentResult) =>
  (i.performance.gains?.realizedCapitalGains ?? ZERO).plus(i.performance.income?.dividends ?? ZERO);

export function instrumentBenchmark(instrument: InstrumentResult, prices: BenchmarkPrices): InstrumentBenchmark {
  const uuid = instrument.performance.uuid;
  const included = instrument.lots.filter(lotIncluded);
  if (instrument.incomplete || instrument.holdingWindow == null) {
    return {
      uuid,
      benchmarkReturn: null,
      excessReturn: null,
      moneyExcess: null,
      partial: false,
      beforeTax: ZERO,
      earned: ZERO,
      capital: ZERO,
      taxes: ZERO,
      unrealized: ZERO,
      taxBase: ZERO,
    };
  }
  // like Java's orElseThrow: a holding window comes with at least one included lot
  if (included.length === 0) throw new Error("no included lot");
  const opening = included.map((l) => windowOpening(l.start, l.startedInPeriod)).reduce((a, b) => (a < b ? a : b));
  const benchmark = prices.returnBetween(opening, instrument.holdingWindow.end);
  const own = instrument.performance.timeWeighted?.ttwror ?? null;

  let earned = ZERO;
  let capital = ZERO;
  let any = false;
  let partial = instrument.lots.some((l) => !lotIncluded(l));
  for (const lot of included) {
    const lotReturn = prices.returnBetween(windowOpening(lot.start, lot.startedInPeriod), lot.end);
    if (lotReturn == null) {
      partial = true;
      continue;
    }
    any = true;
    earned = earned.plus(lot.capital!.mul(lotReturn));
    capital = capital.plus(lot.capital!);
  }
  // before taxes: the instrument's taxes are added back, fees stay in (change fair-benchmark, D1)
  const taxes = taxesOf(instrument);
  const beforeTax = instrument.contribution.plus(taxes);
  // PP calculates an instrument's time-weighted return without its taxes, so it is already before taxes and after
  // fees, the basis of the comparison (change instrument-return-basis)
  const excessReturn = benchmark != null && own != null ? own.minus(benchmark) : null;
  return {
    uuid,
    benchmarkReturn: benchmark,
    excessReturn,
    moneyExcess: any ? beforeTax.minus(earned) : null,
    partial: any && partial,
    beforeTax,
    earned,
    capital,
    taxes,
    unrealized: unrealizedOf(instrument),
    taxBase: taxBaseOf(instrument),
  };
}

/**
 * The open lots that have an entry and a current value, compared with the same entry amount in the benchmark from the
 * purchase to the valuation date. Short and closed trades are left out.
 */
export function openLots(trades: Trades, prices: BenchmarkPrices, valuationDate: string): OpenLotBenchmark[] {
  const out: OpenLotBenchmark[] = [];
  for (const trade of trades.items) {
    const lot = openLot(trade, prices, valuationDate);
    if (lot != null) out.push(lot);
  }
  return out;
}

function openLot(trade: Trade, prices: BenchmarkPrices, valuationDate: string): OpenLotBenchmark | null {
  if (
    !isLong(trade) || trade.end != null || trade.entryValue == null || trade.exitValue == null ||
    trade.entryValue.lte(0)
  ) return null;
  const start = trade.start.substring(0, 10);
  if (isAfter(start, valuationDate)) return null;
  const entry = trade.entryValue;
  const current = trade.exitValue;
  const lotReturn = new Dec(new DECIMAL64(current).div(entry)).minus(1);
  const benchmark = prices.returnBetween(windowOpening(start, true), valuationDate);
  return {
    instrumentUuid: trade.instrumentUuid,
    instrumentName: trade.instrumentName,
    start,
    shares: trade.shares,
    entryValue: entry,
    currentValue: current,
    lotReturn,
    benchmarkReturn: benchmark,
    excessReturn: benchmark == null ? null : lotReturn.minus(benchmark),
    moneyDifference: benchmark == null ? null : current.minus(entry.mul(benchmark.plus(1))),
    shortHolding: daysBetween(start, valuationDate) < SHORT_HOLDING_DAYS,
  };
}
