# Proposal

## Why

The page says how the portfolio did against the benchmark, but not how much risk it took to get there. A risk budget
puts three measures of risk next to the benchmark's and next to limits the user sets, so the user sees whether the
way of investing stays inside the risk they accept.

## What Changes

- The Strategy view gets a card "Risk budget" with three rows: the largest drop, the distance from the benchmark
  (tracking error), and the largest single company through the look-through. Each row shows the portfolio's value,
  the benchmark's value and the user's limit.
- The largest drop of the portfolio is measured on the monthly interval returns before taxes that Lens already reads,
  and the benchmark's on the same dates, from the comparison start.
- The tracking error is the one the Strategy view already reports from at least 36 monthly returns.
- The largest company share of the portfolio comes from the look-through and is labelled approximate. The benchmark's
  comes from the benchmark fund's own composition, read on its own at most every 30 days without looking up its
  constituents; only its largest constituent is kept.
- Three new optional settings, `LENS_LIMIT_DRAWDOWN`, `LENS_LIMIT_TRACKING_ERROR` and `LENS_LIMIT_COMPANY`, each a
  percentage. Without a setting the row shows "not set". A value above its limit shows in the bad colour with a mark.
- `lens check` shows each limit or that it is not set.
- README: the new settings, the card, and the composition request for the benchmark.

This is a `feat`: the settings extend the public interface compatibly, so a merge publishes a MINOR release.

Out of scope:
- a review signal or a `status.json` field for a limit that is exceeded;
- default limits;
- merging share classes and depositary receipts of one company (GOOG and GOOGL, ADRs) in the look-through;
- risk measures other than these three, such as volatility or value at risk;
- limits per period: the card covers the period since the first trade, as the Strategy view does.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `strategy-check`: adds the risk budget card.
- `lens-job`: adds the three limit settings and their report in `lens check`.
- `fund-compositions`: adds the composition of the benchmark fund.

## Impact

- Code: `job/LensConfig` (settings), `job/LensRun` and a small cache file (benchmark composition read), `core`
  (drawdown on interval returns, the risk budget), `page/StrategySection` and `page/Texts` (card).
- Requests: one composition request for the benchmark at most every 30 days, counted against `LENS_REQUEST_BUDGET`.
  No new request to PP.
- Interface: three new `LENS_*` settings.
