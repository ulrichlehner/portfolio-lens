// Port of io.portfoliolens.page.PerformanceInput: what the performance section shows, collected by one run (design D7,
// D8). The constructors of the Java record that leave out the newer members are not needed: a value lists every member.
import type { BenchmarkState } from "../core/benchmark_source.ts";
import type { OpenLotBenchmark, PeriodBenchmark } from "../core/benchmark_comparison.ts";
import type { Dec } from "../core/decimal.ts";
import type { GrowthPoint } from "../core/monthly_returns.ts";
import type { PeriodResult } from "../core/performance_analysis.ts";
import type { Period, PeriodKind } from "../core/performance_periods.ts";
import type { StretchKind } from "../core/stretches.ts";
import type { TaxRate } from "../core/tax_rate.ts";

/** The money comparison of one stretch of a period (change add-new-page-drove-view, D2). `difference` is the gap before taxes in the stretch: what the portfolio earned minus what the same money earned in the benchmark; `partial` whether the comparison misses money in this stretch, or the period misses a stretch Portfolio Performance could not answer. */
export interface Stretch {
  readonly kind: StretchKind;
  readonly opening: string;
  readonly closing: string;
  readonly difference: Dec;
  readonly partial: boolean;
}

/** The stretches of one period, oldest first. */
export interface PeriodStretches {
  readonly kind: PeriodKind;
  readonly stretches: readonly Stretch[];
}

/**
 * Gold as a second yardstick (change lead-chart-and-gold): its identifier and name, the state of its prices and the
 * comparison per period, on the same basis as the benchmark.
 */
export interface Gold {
  readonly id: string;
  readonly name: string | null;
  readonly state: BenchmarkState;
  readonly lastPriceDate: string | null;
  readonly comparisons: readonly PeriodBenchmark[];
}

/** The comparison of a period, when its prices cover it. */
export const goldOf = (gold: Gold, kind: PeriodKind): PeriodBenchmark | null =>
  gold.comparisons.find((c) => c.period.kind === kind) ?? null;

/** Gold as the page names it: its name, else its identifier. */
export const goldLabel = (gold: Gold): string => gold.name ?? gold.id;

/** The growth of 100 of one period for the lead card chart (change lead-chart-and-gold, D1). */
export interface Growth {
  readonly kind: PeriodKind;
  readonly points: readonly GrowthPoint[];
}

/** OK: at least one period was read; NO_TRADES: the file has no trade, so no period applies; FAILED: PP could not deliver the data, the rest of the page is still written. */
export type State = "OK" | "NO_TRADES" | "FAILED";

/** The states in the order of the Java enum. */
export const STATES: readonly State[] = ["OK", "NO_TRADES", "FAILED"];

/**
 * `failure` a short reason without names or amounts, present only for FAILED; `periods` all periods in display order,
 * empty without trades or when reading failed, the flag `available` tells which have a result; `results` one result per
 * available period, in the order of `periods`; `benchmarkLastPriceDate` the newest price day, present when prices are
 * used; `benchmarks` one comparison per result in the same order, empty without benchmark prices; `openLots` open lots
 * compared with the benchmark; `tradeWarnings` the number of instruments PP could not reconcile in the trades;
 * `benchmarkId` the identifier of the configured benchmark, null when it is turned off; `benchmarkName` the name the
 * provider gives it; `taxRate` the rate of the comparison after taxes, set or inferred; `valuationDate` the holdings
 * valuation date when the periods close earlier on the comparison date, the newest price day of the yardsticks
 * (change comparison-date); `comparisonStart` the day the comparisons since the first trade open on when it is after
 * the first trade, the first day with prices of every yardstick (change comparison-start); `trackingError` the annual
 * tracking error of the monthly returns since the comparison start, null under 36 monthly intervals (change
 * add-excess-levels).
 */
export interface PerformanceInput {
  readonly state: State;
  readonly failure: string | null;
  readonly reportingCurrency: string;
  readonly periods: readonly Period[];
  readonly results: readonly PeriodResult[];
  readonly benchmarkState: BenchmarkState;
  readonly benchmarkLastPriceDate: string | null;
  readonly benchmarks: readonly PeriodBenchmark[];
  readonly openLots: readonly OpenLotBenchmark[];
  readonly tradeWarnings: number;
  readonly benchmarkId: string | null;
  readonly benchmarkName: string | null;
  readonly taxRate: TaxRate | null;
  readonly gold: Gold | null;
  readonly growth: readonly Growth[];
  readonly valuationDate: string | null;
  readonly comparisonStart: string | null;
  readonly trackingError: number | null;
  readonly stretches: readonly PeriodStretches[];
}

/** The stretches of a period; null when it has none. */
export const stretchesOf = (input: PerformanceInput, kind: PeriodKind): readonly Stretch[] | null =>
  input.stretches.find((s) => s.kind === kind)?.stretches ?? null;

/**
 * The day the periods close on when it is earlier than the valuation date, the last day with prices for the
 * yardsticks; null when they close on the valuation date (change comparison-date, D4).
 */
export const comparedUpTo = (input: PerformanceInput): string | null =>
  input.valuationDate == null ? null : input.periods.map((p) => p.closing)[0] ?? null;

/** The growth of a period, empty when it has none. */
export const growthOf = (input: PerformanceInput, kind: PeriodKind): readonly GrowthPoint[] =>
  input.growth.find((g) => g.kind === kind)?.points ?? [];

/** The benchmark as the page names it: its name and identifier, or the identifier alone (change more-periods). */
export const benchmarkLabel = (input: PerformanceInput): string | null =>
  input.benchmarkId == null
    ? null
    : input.benchmarkName == null
    ? input.benchmarkId
    : `${input.benchmarkName} · ${input.benchmarkId}`;

/** A result without periods: no trades, or a failure with its reason. */
export function without(
  state: State,
  failure: string | null,
  reportingCurrency: string,
  benchmarkState: BenchmarkState,
  lastPriceDate: string | null,
  benchmarkId: string | null,
  benchmarkName: string | null,
): PerformanceInput {
  return {
    state,
    failure,
    reportingCurrency,
    periods: [],
    results: [],
    benchmarkState,
    benchmarkLastPriceDate: lastPriceDate,
    benchmarks: [],
    openLots: [],
    tradeWarnings: 0,
    benchmarkId,
    benchmarkName,
    taxRate: null,
    gold: null,
    growth: [],
    valuationDate: null,
    comparisonStart: null,
    trackingError: null,
    stretches: [],
  };
}

/** The most instruments of any period, for the log. */
export const instrumentCount = (input: PerformanceInput): number =>
  Math.max(0, ...input.results.map((r) => r.instruments.length));
