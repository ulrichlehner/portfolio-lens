# Proposal

## Why

Several comparisons put the portfolio and the benchmark on different bases. The time-weighted return from Portfolio
Performance (PP) is after the taxes the investor paid, while the benchmark's return is before taxes. This happens in
the Performance excess, the instrument excess, the `behind-benchmark` signal and the Strategy view's yearly excess.
The benchmark then gains from the investor's taxes, not from better investing. The industry answer (GIPS) is to
compare returns before investor taxes and after all fees, on time-weighted returns linked from at least monthly
intervals. After-tax results are shown as a separate, supplemental comparison. The evidence also needs more than five
yearly points, and it must tell excess that comes from more market risk apart from excess at the same risk.

## What Changes

- **One basis per comparison, the same on both sides, always named.** The primary comparison is before investor
  taxes and after fees and fund costs, against the benchmark's total return. The existing after-tax comparison on
  the liquidation basis stays as the net outcome.
- **Before-tax time-weighted return of the portfolio.** It is linked from monthly intervals, with the taxes of each
  interval added back. It replaces PP's after-tax return in every excess: the period excess in Performance, the
  rows of the returns-per-period chart, and the excess per window used by the `behind-benchmark` signal.
- **Before-tax instrument excess.** The instrument's return with its taxes added back, against the benchmark over
  its holding window.
- **Risk-adjusted comparison from monthly returns.** Tracking error, information ratio, beta and alpha against the
  benchmark, and the years needed to tell the excess from luck. These replace the five yearly points of the Strategy
  view. With a risk-free rate of zero, named.
- **Where the benchmark gains, since the first trade.** The before-tax excess in money, less the portfolio's extra
  taxes, gives the after-tax excess. The extra taxes are split into those already paid and those a sale today would
  add. The Strategy view's yearly figures become one chain: excess before costs, fees, running costs, the before-tax
  excess, taxes, and the after-tax excess.
- **Benchmark fit.** The compared share of the portfolio is shown with every comparison.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`: the portfolio and instrument excess are before taxes. New requirements cover monthly
  returns, the risk-adjusted comparison, the excess decomposition and the benchmark fit.
- `performance-view`: the summary names the before-tax basis of the excess, instead of mixing an after-tax return
  with a before-tax benchmark.
- `strategy-check`: the evidence comes from monthly returns with beta and alpha. The hurdle becomes the chain from
  the excess before costs to the excess after taxes.

## Impact

- **PP requests:** one more GET `/performance` per month since the first trade, made only when benchmark prices
  exist and only on recalculation. For example, 120 requests for 10 years. They replace the yearly requests of
  `strategy-check`. This is a compatible interface change (MINOR).
- **Code:**
  - `job/LensRun` (monthly reads)
  - `core` (a new `MonthlyReturns`, `BenchmarkComparison`, `StrategyCheck`, `ReviewSignals` through the excess)
  - `page` (`PerformanceSection`, `OverviewSection`, `StrategySection`, `Texts`), tests and the README
- **Behaviour:** `behind-benchmark` can fire less often, because the portfolio side no longer loses its taxes. The
  rule and its thresholds are unchanged.
- **Unchanged:** `status.json` and the cache.

## Out of scope

- A benchmark per asset class, blended or custom benchmarks.
- A risk-free rate source. Alpha is against the benchmark with a rate of zero.
- Before-tax instrument returns from monthly instrument requests. The instrument add-back is per period.
- Changing the after-tax method, the tax rate inference or the signal thresholds.
