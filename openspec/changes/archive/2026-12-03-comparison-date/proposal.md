# Proposal

## Why

Every performance period closes on PP's holdings valuation date, which is the day of the run. The provider has
end-of-day prices only, so a run during the day finds the newest benchmark and gold price on the day before. A
benchmark return then takes the last price on or before the closing date (up to 7 days old) and ends one trading day
earlier than the portfolio return, which PP values with the prices it has for the run day, possibly intraday quotes.
The portfolio gets one more day of market move than the benchmark and gold, and the lead card can flip between ahead
and behind for that reason alone.

Observed: a run on 2026-12-03 at about 10:00 compared the portfolio as of 2026-12-03 with a benchmark and gold whose
newest price day in `status.json` was 2026-12-02.

## What Changes

- **Comparison date.** When a benchmark has prices, the performance periods close on the comparison date: the
  valuation date, or the newest benchmark price day when that is earlier. With gold shown, its newest price day counts
  as well. A yardstick whose newest price is more than 7 days before the valuation date does not hold the date back,
  because it is not compared anyway. Without a benchmark the periods close on the valuation date as before.
- All portfolio figures of the performance part (lead cards, Performance view, Strategy view, monthly returns, growth
  chart, signals) use the same closing date, so a portfolio return and the benchmark return it is compared with always
  end on the same day. Portfolio returns are read from PP for that day, so the intraday move of the run day no longer
  enters any comparison.
- **Stated on the page.** The performance data status and the lead card sources say up to which date the comparison
  runs when that is earlier than the valuation date, for example "Compared up to 2026-12-02, the last day with
  benchmark prices".
- README: the comparison date and why it can be a day before the holdings date.

No change to the public interface: no setting, command, exit status, `status.json` field or cache format changes
(`benchmark.lastPriceDate` and `gold.lastPriceDate` already show the date). Commit type `fix`, so **PATCH**.

### Out of scope

- Open lots against the benchmark. PP's trades endpoint has no date parameter, so the current value of an open lot is
  always as of the valuation date. Those rows keep comparing up to the valuation date; the section states the
  benchmark price day it used.
- The look-through (holdings) views, which stay on the valuation date.
- Fetching intraday benchmark or gold prices, or another provider.
- Changing the 7-day staleness rule for benchmark prices.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `portfolio-performance`: periods close on the comparison date instead of always on the valuation date.
- `benchmark-comparison`: a new requirement defining the comparison date; the portfolio and the yardsticks end on the
  same day.
- `performance-view`: the data status names the comparison date when it differs from the valuation date.
- `page-views`: the lead card sources name the comparison date when it differs from the valuation date.

## Impact

- `job/LensRun.readPerformance` and `monthly`: compute the comparison date from the benchmark and gold outcomes and
  pass it to `PerformancePeriods.of` and `MonthlyReturns.boundaries` instead of `holdings().date()`.
- A small pure helper (for example in `core/BenchmarkPrices` or a new `core/ComparisonDate`) with unit tests.
- `page/PerformanceInput`, `page/PerformanceSection`, `page/OverviewSection`, `page/Texts`: the comparison date text.
- No extra PP requests: the same calls are sent with an earlier closing date.
- README.
