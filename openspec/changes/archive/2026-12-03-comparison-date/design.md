# Design

## Context

`LensRun.readPerformance` builds the periods with `PerformancePeriods.of(holdings().date(), firstTrade)` and the
monthly intervals with `MonthlyReturns.boundaries(first, valuation, openings)`, so every PP performance request closes
on the holdings date. `BenchmarkPrices.returnBetween` takes the last price on or before each date and accepts a price
up to 7 days older than the date (`MAX_STALENESS_DAYS`). `BenchmarkRefresher` requests quotes up to the UTC day of the
run, and the provider delivers end-of-day prices, so during the day the newest price is from the day before. The
benchmark then closes one trading day before the portfolio, in `BenchmarkComparison.compare` (period and instruments),
in `MonthlyReturns.growth` (the last chart point) and in the gold comparison, which reuses `compare` with the gold
prices. The page fingerprint already contains the newest benchmark and gold price days, so a run after the next price
arrives recalculates.

## Goals / Non-Goals

**Goals:**
- One closing date for the portfolio and its yardsticks in every period, interval and chart point.
- No extra PP or provider requests.

**Non-Goals:**
- Open lots: PP's trades endpoint has no date, so their current value stays as of the valuation date.
- Look-through views.

## Decisions

### D1. Shift the whole performance read to the comparison date

The comparison date `C` replaces the valuation date as input to `PerformancePeriods.of` and to `monthly(...)`.
Every figure of the performance part then closes on `C`: the period returns, the instrument returns and
contributions, the monthly intervals, the growth chart, the Strategy view and the signals built from them.

Alternatives:
- Read the portfolio a second time up to `C` only for the comparisons. Rejected: the page would show a portfolio return
  up to the valuation date next to one up to `C`, and the lead card's table and the Performance view would disagree.
  It also doubles the period and instrument requests.
- Keep the valuation date and only mark the benchmark as one day older. Rejected: the figures stay unfair, which is
  the defect.
- End the benchmark on the valuation date with the previous price (today's behaviour) and wait for the next run.
  Rejected for the same reason; the flip between ahead and behind would remain.

### D2. How `C` is computed

A pure function: `C = min(valuation, lastDay(benchmark), lastDay(gold))`, where a yardstick counts only when it has
prices and its newest day is at most `BenchmarkPrices.MAX_STALENESS_DAYS` before the valuation date. Gold counts only
when it is compared (a benchmark is configured and gold is not `none`). A newest price day after the valuation date
cannot occur in practice; `min` handles it. Without benchmark prices `C` is the valuation date. Gold older than the
benchmark by a day or two (different exchange holidays) holds `C` back for both, so the benchmark and gold lines of the
chart end on the same day.

### D3. PP's valuation on `C`

PP values the portfolio on `C` with its stored price of that day (or the last before it), the same end-of-day basis as
the provider. Intraday quotes of the run day no longer enter a comparison. If PP lacks a close for `C` for an
instrument, PP's own rule applies, as it does for any historical date today.

### D4. Page texts

`PerformanceInput` carries `C` next to the valuation date. When `C` is earlier, the performance data status adds
"Compared up to {C}, the last day with benchmark prices" and the lead card sources on the Overview and in the Strategy
view add the same line. Dates use the page's ISO format. The wording names benchmark prices also when gold held the
date back, because gold is shown only next to a benchmark; the tooltip-free sentence stays short.

### D5. Interface and release

No setting, `status.json` field, exit status or cache format changes. `benchmark.lastPriceDate` and
`gold.lastPriceDate` already let a reader derive `C`. The change fixes shipped behaviour: commit type `fix`, PATCH.

## Risks / Trade-offs

- [The performance part shows figures up to the day before while the holdings show today] → stated on the page (D4)
  and in the README.
- [A run during the day and one in the evening of the same day can differ] → the evening run has the new price day,
  so the fingerprint changes and the page is recalculated up to the new `C`; both runs are fair comparisons.
- [Gold with a different holiday calendar holds the benchmark back a day] → accepted; one date for the whole card is
  easier to read than two.
- [Open lots still mix dates] → out of scope, named in the spec; their benchmark return uses the last price on or
  before the valuation date as today.
