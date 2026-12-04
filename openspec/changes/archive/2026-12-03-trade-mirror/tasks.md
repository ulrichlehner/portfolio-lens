# Tasks

## 1. Branch

- [x] 1.1 Work on the branch `feature/trade-mirror` from `main`; verify with `git branch --show-current`.

## 2. Benchmark account

- [x] 2.1 Add a pure class in `core` that holds a unit balance per account, applies netted daily flows at
  `BenchmarkPrices.priceOn`, allows a negative balance, and returns closing value, earnings and the modified Dietz
  average capital (design D2, D3); verify with unit tests for the scenarios "Sale reinvested" (+1,800), "Holding the
  benchmark fund" (0), "Sale above the account" (-2,200 and -200) and "Average capital" (15,000 and +10.00%), run with
  `scripts/dev.sh test` on the new test class.

## 3. Cash flows and what is left out

- [x] 3.1 Build each instrument's flows for a window from its opening value, its per-lot trades and its dated
  dividends (design D1), netting same-day flows; verify with unit tests for opening values, partial sales, a
  transfer that ends and restarts a lot at the same value (no change), and "Lot bought before the benchmark history".
- [x] 3.2 Leave out instruments by the reasons of design D5, weigh the compared share by the larger of opening and
  closing value, and count the left-out instruments per reason; verify with unit tests for "Instrument with a trade
  warning" (90%) and "Sold instrument with a warning".

## 4. Dividend reads

- [x] 4.1 Read `/performance/instruments` with `metrics=income` per monthly interval in the loop of the interval
  reads, only with benchmark prices, and date each instrument's dividends by `lastDividend` or the interval's closing
  (design D4); serve the reads from the synthetic PP fixtures; verify with tests for "One dividend in a month",
  "Several dividends in a month" and "No benchmark" (no request), and that the request count grows by one per interval.

## 5. Comparison

- [x] 5.1 Build the portfolio's `BeforeTax` in `BenchmarkComparison.compare` from the accounts (design D6), keep the
  instrument comparison on lot windows, and keep `since`; verify with `BenchmarkComparisonTest` updated to the
  scenarios "Behind before taxes" (-500, +9.86% against +10.57%), "Dividend taken out" (-1,380) and "Deposit kept in
  cash" (`scripts/dev.sh test BenchmarkComparisonTest`).
- [x] 5.2 Compare gold through the same accounts with gold prices; verify with the gold tests and the scenario "Same
  start as the benchmark".
- [x] 5.3 Check that the after-tax comparison, the tax step and the Strategy view's extra taxes still pass their tests
  unchanged; verify with `scripts/dev.sh test StrategyCheckTest` and `BenchmarkComparisonTest`.

## 6. Page

- [x] 6.1 Lead the Overview and Strategy lead card with the comparison before taxes and put the after-tax row second
  (design D7); verify with `PerformancePageTest` and `OverviewSection` tests for "Behind the benchmark", "Money and
  points in the verdict" and "Rate matched from the bookings".
- [x] 6.2 Rewrite `OverviewScope` and the hints for the mirror of buys, sales and dividends, that cash is not part of
  it, and that instruments are compared lot by lot; show the compared share with the count of left-out instruments per
  reason; verify with page tests and `testStrategyHasNoRecommendationWords`.

## 7. README

- [x] 7.1 Rewrite "Comparison with the benchmark": the account that mirrors buys, sales and dividends, the price of the
  day, cash not counted, the average capital, what is left out and the compared share, and the one additional income
  request per monthly interval; say that the Overview leads with the figure before taxes and update the gold section;
  verify each statement against the specs and the code.

## 8. Integration and pull request

- [x] 8.1 Run the whole suite with `scripts/dev.sh test` and verify that it passes.
- [x] 8.2 Scan the diff for personal data (names, amounts, holdings, ISINs of real portfolios, keys); verify that only
  synthetic values appear.
- [x] 8.3 Commit as `feat(benchmark): mirror buys and sales in the benchmark`, push, and open a pull request into
  `main`, only when the user authorizes it; verify that the CI job "Release preview" announces a MINOR release.
  Committed as `feat(benchmark): mirror cash flows in benchmark`, since the planned subject exceeds 50 characters;
  merged as pull request 71.

## Workflow follow-up

- Archive the change after the pull request is merged.
- Run `scripts/dev.sh clean` when the work is finished.
