// Synthetic performance input for the page model tests: one period since the first trade, one year without a benchmark.
import type { BeforeTax, PeriodBenchmark } from "../../src/core/benchmark_comparison.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { PeriodResult } from "../../src/core/performance_analysis.ts";
import type { Period, PeriodKind } from "../../src/core/performance_periods.ts";
import type { PerformanceInput } from "../../src/page/performance_input.ts";
import { without } from "../../src/page/performance_input.ts";

export const OPENING = "2020-01-01";
export const CLOSING = "2026-01-15";

export const periodOf = (kind: PeriodKind, available = true): Period => ({
  kind,
  opening: OPENING,
  closing: CLOSING,
  available,
});

export function resultOf(period: Period): PeriodResult {
  const zero = new Dec(0);
  return {
    period,
    performance: {
      openingDate: period.opening,
      closingDate: period.closing,
      reportingCurrency: "EUR",
      ttwror: new Dec("0.08"),
      irr: new Dec("0.07"),
      breakdown: {
        openingValue: new Dec(50000),
        unrealizedCapitalGains: zero,
        realizedCapitalGains: zero,
        income: zero,
        fees: zero,
        taxes: zero,
        currencyGains: zero,
        netDeposits: zero,
        closingValue: new Dec(50000),
      },
    },
    instruments: [],
    performanceChange: zero,
    cashAndOther: zero,
    kinds: [],
  };
}

/** 8% against 9% on 50,000: behind by 500. */
export function beforeTax(): BeforeTax {
  return {
    beforeTax: new Dec(4000),
    earned: new Dec(4500),
    capital: new Dec(50000),
    comparedWeight: new Dec(1),
    totalWeight: new Dec(1),
    taxesPaid: new Dec(100),
    unrealized: new Dec(300),
    items: [{ taxes: new Dec(100), base: new Dec(200), unrealized: new Dec(100) }],
    leftOut: new Map(),
  };
}

export function comparison(period: Period): PeriodBenchmark {
  const before = beforeTax();
  return {
    period,
    portfolioReturn: new Dec("0.08"),
    benchmarkReturn: new Dec("0.09"),
    excess: new Dec("-0.01"),
    instruments: [],
    beforeTax: before,
    portfolioBeforeTax: new Dec("0.08"),
  };
}

/** An OK input with a benchmark comparison for the periods since the first trade and a year only for the result. */
export function okInput(overrides: Partial<PerformanceInput> = {}): PerformanceInput {
  const since = periodOf("SINCE_FIRST_TRADE");
  const year = periodOf("ONE_YEAR");
  return {
    ...without("OK", null, "EUR", "OK", CLOSING, "IE00SYNTH0001", null),
    periods: [since, year],
    results: [resultOf(since), resultOf(year)],
    benchmarks: [comparison(since)],
    ...overrides,
  };
}
