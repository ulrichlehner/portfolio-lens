// The pure part of io.portfoliolens.page.PerformanceSection that the page facts read: the labels of the periods, the
// comparison of a period (`Compare`) with the largest drivers and the level of the gap, the money excess per kind of
// instrument and the change in value of the value bridge. The rest of the section, the tables and the page text, is
// phase 6. `panel` builds the whole panel in Java; here `compareOf` is the part of it that makes the comparison.
import type { BeforeTax, InstrumentBenchmark, PeriodBenchmark } from "../core/benchmark_comparison.ts";
import {
  benchmarkReturn as beforeTaxBenchmarkReturn,
  portfolioReturn as beforeTaxPortfolioReturn,
} from "../core/benchmark_comparison.ts";
import { Dec } from "../core/decimal.ts";
import { read, type Reading, years } from "../core/excess_level.ts";
import type { InstrumentKind } from "../core/instrument_kind.ts";
import type { GrowthPoint } from "../core/monthly_returns.ts";
import type { InstrumentResult, PeriodResult } from "../core/performance_analysis.ts";
import type { PeriodKind } from "../core/performance_periods.ts";
import { goldOf, growthOf, type PerformanceInput, type Stretch, stretchesOf } from "./performance_input.ts";

/** Drags and lifts on each side of the lead card. */
const DRIVERS = 3;

/** Tab labels in period order. */
export const LABELS: Readonly<Record<PeriodKind, string>> = {
  YEAR_TO_DATE: "YTD",
  ONE_YEAR: "1 year",
  TWO_YEARS: "2 years",
  THREE_YEARS: "3 years",
  FIVE_YEARS: "5 years",
  TEN_YEARS: "10 years",
  SINCE_FIRST_TRADE: "Since first trade",
};

const ZERO = new Dec(0);

/** One instrument of the drags or lifts with its amount. */
export interface Driver {
  readonly name: string;
  readonly amount: Dec;
}

/**
 * The largest drags and lifts of a period for the lead card, up to three each, largest first: the money excess against
 * the benchmark when there is one, else the contributions (change overview-lead-focus, D1).
 */
export interface Drivers {
  readonly againstBenchmark: boolean;
  readonly drags: readonly Driver[];
  readonly lifts: readonly Driver[];
}

/**
 * The portfolio against the benchmark in one period, as fractions: the time-weighted return, the benchmark return and
 * their difference. The benchmark parts are null without a benchmark return.
 */
export interface Compare {
  readonly portfolio: Dec | null;
  readonly benchmark: Dec | null;
  readonly excess: Dec | null;
  readonly beforeTax: BeforeTax | null;
  readonly ttwror: Dec | null;
  readonly irr: Dec | null;
  readonly drivers: Drivers;
  readonly gold: BeforeTax | null;
  readonly growth: readonly GrowthPoint[];
  readonly reading: Reading | null;
  readonly stretches: readonly Stretch[] | null;
}

/** The money excess of the instruments of one kind, summed: complete when every instrument of the kind has one over its whole holding. */
export interface KindExcess {
  readonly kind: InstrumentKind;
  readonly moneyExcess: Dec;
  readonly complete: boolean;
}

export function benchmarkOf(input: PerformanceInput, result: PeriodResult): PeriodBenchmark | null {
  return input.benchmarks.find((b) => b.period.kind === result.period.kind) ?? null;
}

const ranked = (result: PeriodResult): InstrumentResult[] => result.instruments.filter((i) => !i.shortHolding);

const byUuid = (benchmark: PeriodBenchmark): Map<string, InstrumentBenchmark> =>
  new Map(benchmark.instruments.map((i) => [i.uuid, i]));

/**
 * The benchmark the instruments of a period are compared with: also when it has no return for the whole period but the
 * money comparison exists. That is so since the first trade when the prices start later: the instruments are then
 * compared from the comparison start, like the gap itself.
 */
export function driversBenchmark(benchmark: PeriodBenchmark | null): PeriodBenchmark | null {
  return benchmark?.benchmarkReturn != null || benchmark?.beforeTax != null ? benchmark : null;
}

/** The values of the first ranking, so the lead card names the same instruments as the table below it. */
export function drivers(result: PeriodResult, benchmark: PeriodBenchmark | null): Drivers {
  let value: (item: InstrumentResult) => Dec | null;
  if (benchmark != null) {
    const known = byUuid(benchmark);
    value = (i) => known.get(i.performance.uuid)?.moneyExcess ?? null;
  } else value = (i) => i.contribution;
  const items = ranked(result).map((item) => ({ item, amount: value(item) })).filter(
    (entry): entry is { item: InstrumentResult; amount: Dec } => entry.amount != null,
  );
  const driver = (entry: { item: InstrumentResult; amount: Dec }): Driver => ({
    name: entry.item.performance.name,
    amount: entry.amount,
  });
  const drags = items.filter((e) => e.amount.lt(0)).sort((a, b) => a.amount.cmp(b.amount)).slice(0, DRIVERS).map(
    driver,
  );
  const lifts = items.filter((e) => e.amount.gt(0)).sort((a, b) => b.amount.cmp(a.amount)).slice(0, DRIVERS).map(
    driver,
  );
  return { againstBenchmark: benchmark != null, drags, lifts };
}

/**
 * The level of the gap to the benchmark in a period (change add-excess-levels): the difference of the money comparison
 * before taxes in percentage points, else the excess return; the period's length counts from the comparison start when
 * the money comparison opens there. Null without a benchmark return or a usual swing.
 */
function level(input: PerformanceInput, result: PeriodResult, benchmark: PeriodBenchmark | null): Reading | null {
  const money = benchmark?.beforeTax ?? null;
  // since the first trade the benchmark return of the whole period is missing when the prices start later, while the
  // money comparison from the comparison start exists: the level then reads that comparison
  if ((benchmark?.benchmarkReturn ?? null) == null && money == null) return null;
  const difference = money != null
    ? beforeTaxPortfolioReturn(money).minus(beforeTaxBenchmarkReturn(money))
    : benchmark?.excess ?? null;
  const period = result.period;
  const from = period.kind === "SINCE_FIRST_TRADE" && money != null
    ? input.comparisonStart ?? period.opening
    : period.opening;
  return difference == null ? null : read(difference, input.trackingError, years(from, period.closing));
}

/** The comparison of one period, as the panel of the period holds it. */
export function compareOf(input: PerformanceInput, result: PeriodResult, benchmark: PeriodBenchmark | null): Compare {
  const kind = result.period.kind;
  const perf = result.performance;
  const benchmarkReturn = benchmark?.benchmarkReturn ?? null;
  // the level of the gap before taxes: one for the lead card, the excess figure and the Strategy verdict (change
  // add-excess-levels)
  const reading = level(input, result, benchmark);
  const beforeTax = benchmark?.beforeTax ?? null;
  return {
    portfolio: benchmarkReturn != null ? benchmark?.portfolioBeforeTax ?? null : perf.ttwror,
    benchmark: benchmarkReturn,
    excess: benchmarkReturn != null ? benchmark?.excess ?? null : null,
    beforeTax,
    ttwror: perf.ttwror,
    irr: perf.irr,
    drivers: drivers(result, driversBenchmark(benchmark)),
    // gold and the growth only next to the money comparison with the benchmark (change lead-chart-and-gold); it also
    // exists when the period opens before the first benchmark price
    gold: beforeTax != null && input.gold != null ? goldOf(input.gold, kind)?.beforeTax ?? null : null,
    growth: beforeTax != null ? growthOf(input, kind) : [],
    reading,
    // the gap per stretch, only next to the money comparison (change add-new-page-drove-view, D2)
    stretches: beforeTax != null ? stretchesOf(input, kind) : null,
  };
}

function kindExcess(
  result: PeriodResult,
  kind: InstrumentKind,
  known: ReadonlyMap<string, InstrumentBenchmark>,
): KindExcess {
  let sum: Dec | null = null;
  let complete = true;
  for (const item of result.instruments) {
    if (item.kind !== kind) continue;
    const ib = known.get(item.performance.uuid);
    const excess = ib?.moneyExcess ?? null;
    if (excess != null) sum = sum == null ? excess : sum.plus(excess);
    if (excess == null || ib!.partial) complete = false;
  }
  return { kind, moneyExcess: sum ?? ZERO, complete };
}

/** The money excess of each kind the period holds, in the order of the kinds table; empty without a benchmark. */
export function kindExcesses(result: PeriodResult, benchmark: PeriodBenchmark | null): KindExcess[] {
  if (benchmark == null) return [];
  const known = byUuid(benchmark);
  return result.kinds.filter((total) => total.instruments !== 0).map((total) => kindExcess(result, total.kind, known));
}

/** The change in value of the value bridge: the performance-driven change and net deposits, each in cents. */
export const valueChange = (result: PeriodResult): Dec =>
  result.performanceChange.toDecimalPlaces(2, Dec.ROUND_HALF_UP)
    .plus(result.performance.breakdown.netDeposits.toDecimalPlaces(2, Dec.ROUND_HALF_UP));
