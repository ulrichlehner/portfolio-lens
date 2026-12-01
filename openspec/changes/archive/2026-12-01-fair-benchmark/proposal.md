# Proposal

## Why

The page compares the portfolio with its benchmark on two different bases:
- **Portfolio:** PP's time-weighted return, after fees and after taxes. PP books both as part of the
  performance-driven change, and its REST API v1 offers no return before taxes. `taxesAndFees` changes only the
  cost basis, not a return.
- **Benchmark:** the price change of an ETF, before any tax and order fee. It is after the fund's own running costs
  and any tax withheld inside the fund, which are in its price.

An investor who pays taxes on dividends and realized gains therefore always looks worse than the benchmark, even
with the same investments. On a real portfolio the taxes of one year were of the same order as the whole gap the
lead card showed. The lead card answers "am I ahead or behind", so it has to compare like with like.

## What Changes

- **Fair comparison before taxes:** the lead card compares, for the selected period, what the portfolio earned
  before taxes and after fees with what the same money would have earned in the benchmark over the same dates.
  - Money in the benchmark: Lens already computes what each lot's capital would have earned in the benchmark from
    the lot's start to its end.
  - Portfolio earnings: the instruments' money contribution with their taxes added back.
  - The headline is the difference in money, for example "Behind the benchmark by EUR 1,234 before taxes". Both
    sides are also shown as a simple return on that same money ("+9.8% vs +11.2% on the same money and dates").
- **Why before taxes and after fees:**
  - Taxes depend on when gains are realized and dividends received, and an accumulating ETF held unsold defers
    them. Adding a modelled tax to the benchmark would depend on the country and be a guess.
  - Order and account fees are a real cost of the chosen investments compared with holding the ETF, so they stay
    in.
- **Coverage stated:** only instruments whose every lot can be compared count. Cash does not count, so holding cash
  is not judged. The card states the share of the period's capital that was compared when it is below 100%.
- **Basis stated wherever the benchmark is compared:** the time-weighted figures stay in the Performance key
  figures, labelled with their basis: portfolio "after taxes and fees", benchmark "price, before taxes". Their
  hints explain why they differ from the lead card.
- **Lift and drag:** the money excess per instrument in "What lifts and drags against the benchmark" adds the
  instrument's taxes back too, so the ranking and the lead card agree.

This is a `feat` and releases a MINOR version. It changes figures shown on the page, not `status.json`, settings or
cache.

### Out of scope

- A time-weighted return before taxes. It needs daily values that PP's REST API does not provide.
- Modelled taxes on the benchmark, such as a national tax on accumulating funds.
- The Review signals. "Behind benchmark" still compares the instruments' time-weighted returns, after taxes, with
  the benchmark price return. Their rule and counts stay as they are, and their explanation states this basis. A
  fair signal rule would be a change of its own.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`:
  - new requirement "Portfolio against the benchmark before taxes" (the money comparison, its coverage and its
    simple returns)
  - "Instrument against the benchmark" (money excess before taxes)
- `page-views`: "Overview content" (the lead card uses the fair comparison and states its basis).
- `performance-view`: "Performance summary" (the time-weighted figures name their basis).

## Impact

- **Code:** `core/BenchmarkComparison` (taxes added back per instrument, portfolio totals and coverage),
  `page/OverviewSection` (lead card), `page/PerformanceSection` (labels, hints, lift and drag), `page/Texts` and
  tests.
- **Requests:** none. The instruments' taxes are already read (`expenses.taxes`).
- **Page size:** a few elements more in the lead card.
- **Order:** planned after `view-tabs` and before `more-periods`, which then carries the fair comparison into every
  period.
