# Design

## Context

- Lens reads one `PeriodResult` per period from PP (performance and instruments for an opening and a closing date).
  `PerformancePeriods.of` builds the since-first-trade period from the day before the first trade to the comparison
  date (change `comparison-date`).
- Within a period, a lot that started before the opening is a `LotWindow` with `startedInPeriod == false`, and its
  capital is its value at the opening. The 1, 3 and 5 year periods already compare such lots.
- `BenchmarkComparison.instrument` drops an instrument from the portfolio sums (`comparedInFull() == false`) when a
  lot has no benchmark return. Since the first trade, every lot older than 2020-01-02 has none, because
  `BenchmarkPrices.returnBetween` is undefined before the first price.
- `BenchmarkRefresher.HISTORY_START` is 2020-01-01. A probe of the provider on 2026-12-03 returned quotes from
  2020-01-02 for three ETFs whose listings are older (one since 2009), and quotes only, without dividends.
- PP's REST API v1 has no price history of a security, so PP cannot supply older benchmark prices.

## Goals / Non-Goals

**Goals:**
- Since the first trade, compare all capital held on or after the comparison start, with the same machinery as the
  shorter periods.
- Keep PP's own since-first-trade figures exactly as PP reports them.
- Pick up a longer provider history without a code change.

**Non-Goals:**
- A stand-in price series, or prices from any source other than the provider.
- Changes to the after-tax model.

## Decisions

### D1: A second read of the since-first-trade period, the compared window

When the comparison start is after the first trade, `LensRun` reads one more `PeriodResult` from PP: kind
`SINCE_FIRST_TRADE`, opening on the comparison start, closing on the comparison date. The benchmark and gold
comparisons since the first trade use this result; the panel's own figures use the full one. The panel carries both
and the comparison start.

The opening is the comparison start itself, not the day before: PP values the opening day at its close, and the
benchmark's first price is the close of that day, so both sides start from the same close.

Alternatives:
- Clip only the benchmark side and keep PP's figures since the first trade. Rejected: the two sides would cover
  different days, which is the mismatch `comparison-date` removed at the other end.
- Move the whole since-first-trade period to the comparison start. Rejected: PP's time-weighted return since the
  first trade would no longer match PP, and the period would no longer be "since first trade".
- Count partial instruments (compare the lots that have a return, drop the rest). Rejected: an instrument bought
  in 2018 and topped up in 2021 would be compared on the top-up alone, which overstates the weight of recent lots.

### D2: The comparison start

`ComparisonStart.of(opening, closing, benchmarkFirstPriceDay, goldFirstPriceDay)`: the later of the two first price
days, gold only when gold is compared, mirroring `ComparisonDate`. It applies when that day is after the period's
opening (the day before the first trade) and before its closing. Without benchmark prices there is none. When there
is none, no second read happens and nothing changes.

Any first price after the opening moves the start, even by one day: a return needs a price on or before its opening,
and the lookback of `returnBetween` only reaches backwards. (An earlier draft had a 7-day tolerance here; it was
wrong, because the lookback does not help a price that comes after the opening.)

### D3: Where the compared window is used

Every consumer of the since-first-trade money comparison (lead card, gold line, Strategy view, signals that compare
since the first trade) receives the comparison built from the compared window. `BenchmarkComparison.since` keeps the
period-level figures of the full period and takes the instruments and the money comparison from the compared window.

The Performance tab since the first trade is not affected: it shows no "vs benchmark" columns there, because the
period-level benchmark return is empty when the benchmark history starts after the opening. So the instrument table
needs no window note.

### D4: Taxes

A comparison from the comparison start is a shorter period in the sense of "Taxes in a shorter period": the
portfolio is taxed at the rate on its earnings of the window, like the benchmark. The Strategy step "Excess before
and after taxes" needs the taxes actually paid since the first trade and is left out, with a line that names the
basis. Alternative: show the step on the rate basis. Rejected for now, because the step's point is the taxes
actually paid.

The cost of activity and the chain still need the extra taxes per year. With a comparison start they are estimated
on the same basis: the rate times the portfolio's positive earnings in the window, less the rate times the
benchmark's, divided by the window's years. Showing zero would understate the cost.

### D5: History request

A full benchmark or gold request asks for quotes from 2000-01-01 instead of 2020-01-01. The refresher runs before
the trades are read, so a fixed early start is simpler than the first trade and gives the same result: the provider
returns what it has. The request count does not change. The cache keeps its format; `fullFetch` triggers a full
request every 30 days anyway.

### D6: Status file

`firstPriceDate` next to `lastPriceDate` in the `benchmark` and `gold` objects, from the cached series. Additive.

## Risks / Trade-offs

- [Two more PP requests per run] → Only when the comparison start is after the first trade; they are local loopback
  requests.
- [The page shows two starts for one period] → The lead card and the instrument table name the comparison start in
  one sentence; the Overview's returns per period keep PP's figures.
- [The provider extends its history later] → The next full request picks it up, the comparison start moves earlier,
  and the coverage text disappears once it reaches the first trade.
- [A request from 2000 could be refused by the provider] → The probe asked from 2015 without error; the task checks
  2000-01-01 once against the real provider before the constant changes. Checked on 2026-12-03: from 2000-01-01 the benchmark
  returns the same history as from 2020-01-01 (first price 2020-01-02), and gold returns more, from 2017-06-26, which
  the fixed start of 2020 had cut off.

## Migration Plan

No migration: the cache format is unchanged, and the next full refetch requests the longer range. Rollback is a
previous release, which reads the same cache.

## Open Questions

- The exact wording of the comparison start line on the page; settled while building the page, within the guide.
