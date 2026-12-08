// Port of io.portfoliolens.page.PageFacts: the figures the page sections compute from the page input, as facts for the
// page data (change add-page-data-contract): the same section objects compute them, so the page and the page data
// cannot drift apart. In the port the computation is `performance_facts.ts`; the page section itself is phase 6.
import type { Dec } from "../core/decimal.ts";
import {
  afterTax as afterTaxOf,
  afterTaxBenchmarkReturn,
  afterTaxDifference,
  afterTaxPortfolioReturn,
  type BeforeTax,
  benchmarkReturn,
  coverage,
  difference,
  portfolioReturn,
} from "../core/benchmark_comparison.ts";
import type { PeriodKind } from "../core/performance_periods.ts";
import type { PageInput } from "./page_input.ts";
import {
  benchmarkOf,
  type Compare,
  compareOf,
  type KindExcess,
  kindExcesses,
  LABELS,
  valueChange,
} from "./performance_facts.ts";

/**
 * One period of the Overview and the Performance view. `valueChange` the change in value of the value bridge:
 * performance-driven change and net deposits; `kinds` the money excess of each kind of instrument, as the kinds table
 * shows it, empty without a benchmark.
 */
export interface Period {
  readonly kind: PeriodKind;
  readonly label: string;
  readonly compare: Compare;
  readonly beforeTax: Money | null;
  readonly gold: Money | null;
  readonly valueChange: Dec | null;
  readonly kinds: readonly KindExcess[];
}

/**
 * The money comparison of a period, with the figures the lead card derives from it. `points` the difference of the two
 * returns, which the lead card shows in percentage points; `afterTax` after taxes, on the basis the lead card uses for
 * this period, null without a tax rate.
 */
export interface Money {
  readonly difference: Dec;
  readonly portfolioReturn: Dec;
  readonly benchmarkReturn: Dec;
  readonly points: Dec;
  readonly coverage: Dec;
  readonly afterTax: AfterTax | null;
}

export interface AfterTax {
  readonly portfolio: Dec;
  readonly benchmark: Dec;
  readonly capital: Dec;
  readonly difference: Dec;
  readonly portfolioReturn: Dec;
  readonly benchmarkReturn: Dec;
  readonly points: Dec;
  readonly wholeHistory: boolean;
}

function money(b: BeforeTax, rate: Dec | null, whole: boolean): Money {
  return {
    difference: difference(b),
    portfolioReturn: portfolioReturn(b),
    benchmarkReturn: benchmarkReturn(b),
    points: portfolioReturn(b).minus(benchmarkReturn(b)),
    coverage: coverage(b),
    afterTax: rate == null ? null : (() => {
      const after = afterTaxOf(b, rate, whole);
      return {
        portfolio: after.portfolio,
        benchmark: after.benchmark,
        capital: after.capital,
        difference: afterTaxDifference(after),
        portfolioReturn: afterTaxPortfolioReturn(after),
        benchmarkReturn: afterTaxBenchmarkReturn(after),
        points: afterTaxPortfolioReturn(after).minus(afterTaxBenchmarkReturn(after)),
        wholeHistory: whole,
      };
    })(),
  };
}

/** The periods in the order of the page. */
export function periods(input: PageInput): Period[] {
  const performance = input.performance;
  const out: Period[] = [];
  if (performance.state !== "OK") return out;
  for (const result of performance.results) {
    const kind = result.period.kind;
    const whole = kind === "SINCE_FIRST_TRADE" && performance.comparisonStart == null;
    const rate = performance.taxRate?.rate ?? null;
    const benchmark = benchmarkOf(performance, result);
    const compare = compareOf(performance, result, benchmark);
    out.push({
      kind,
      label: LABELS[kind],
      compare,
      beforeTax: compare.beforeTax == null ? null : money(compare.beforeTax, rate, whole),
      gold: compare.gold == null ? null : money(compare.gold, rate, whole),
      valueChange: valueChange(result),
      kinds: kindExcesses(result, benchmark),
    });
  }
  return out;
}
