# Proposal

## Why

The lead card of the Overview and the Strategy view says whether the portfolio is ahead of the benchmark, but on a
wide screen its right half is empty, and the answer is a single figure: you cannot see how the gap came about over
the period. The user also wants a second, very different yardstick, gold, and the page should make the meaning of
every number visible at once: gains and losses, ahead and behind, at a glance and without reading signs. Long
tables are hard to follow along a row.

## What Changes

- **Chart in the lead card.** The empty right side of the lead card on the Overview and in the Strategy view shows a
  line chart: growth of 100 over the selected period for the portfolio, the benchmark and gold, before taxes, one
  point per month interval that Lens already computes. The end value of each line is printed at its end, and the
  values are in a text equivalent. On narrow screens the chart goes below the table.
- **Gold as a second comparison.** Lens prices gold with an exchange-traded gold product, by default Xetra-Gold
  (`DE000A0S9GB0`, physically backed, in EUR), set with the new setting `LENS_GOLD` (an ISIN, or `none`). The lead
  card adds one line below its table: ahead of or behind gold in money and percentage points after taxes, on the same
  basis as the benchmark (same money, same dates, same tax rate). Gold is a line in the chart.
- **Meaning markers (guide rule).** Every number whose sign means good or bad for the user (a difference to the
  benchmark or gold, an excess, a contribution, a gain or a loss) is shown in its state colour and with a direction
  mark: ▲ for up, ▼ for down. Neutral numbers (values, shares, counts, costs, taxes, rates) are not marked. Applied on
  every view.
- **Row stripes (guide rule).** Tables with more than five data rows get a subtle background on every other data row,
  from a new token `--row-alt` with a light and a dark value; detail and group rows are skipped.
- README: the gold comparison, `LENS_GOLD` and the chart.

Interface: a new setting `LENS_GOLD` and a new object `gold` in `status.json` (state and newest price day, like
`benchmark`); the gold prices are cached in their own file in `LENS_CACHE_DIR`. One to three more provider requests
per day. All additions, so **MINOR**.

### Out of scope

- Gold in the signals, in the per-instrument and per-lot comparisons of the Performance view and in the Strategy
  tables (cost of activity, calendar years, risk measures, keep or replace). Gold appears only in the lead cards and
  their charts.
- Tax rules that treat gold differently, such as the German exemption after one year for Xetra-Gold. Gold is taxed at
  the same rate as the benchmark.
- More than two yardsticks, or a free list of benchmarks.
- A chart of the money comparison over time (see design D1).

## Capabilities

### New Capabilities

- `gold-comparison`: gold as a second yardstick: the `LENS_GOLD` setting, its prices and cache, the comparison after
  and before taxes, and its state in `status.json`.

### Modified Capabilities

- `page-views`: the lead card gets the growth chart and the line against gold.
- `page-graphics`: a lead chart of growth of 100, and data colours for the portfolio line and gold.
- `page-design`: the rules "Meaning markers" and "Row stripes", with the token `--row-alt`.

## Impact

- `job/LensConfig`, `job/LensRun`, `job/StatusFile`: the setting, a second price refresh, the `gold` object.
- `job/BenchmarkCache`, `job/BenchmarkRefresher`: reused for gold with their own file, so the benchmark cache is not
  overwritten.
- `core/BenchmarkComparison`, `core/MonthlyReturns`: the comparison and the growth series for any price series.
- `page/OverviewSection`, `page/StrategySection`, `page/Charts`, `page/Style`, `page/Texts` and the tables of every
  view for the markers and stripes.
- README, `docs/lens.env.example`.
- Whether Eulerpool has prices for `DE000A0S9GB0` is not verified yet; the first task checks it (design D2).
