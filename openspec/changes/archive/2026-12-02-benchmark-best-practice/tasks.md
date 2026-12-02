## 1. Checks before code

- [x] 1.1 Confirm in PP's `openapi.yaml` at `rest-api-v1.0.0` that no option gives a before-tax time-weighted return (D3)
- [x] 1.2 Look for a distribution field in the provider's ETF profile, with probes only in `scratch/`, and delete the payloads after (D8)

## 2. Data and calculations

- [x] 2.1 Read monthly intervals anchored on the valuation date, plus the stubs for year to date and since the first trade, only with benchmark prices; drop the yearly requests (D2), with a request-count test
- [x] 2.2 Returns before taxes per interval and linked per period (D3), with the spec scenarios "Taxes added back" and "Linked period" as tests
- [x] 2.3 Period and instrument excess before taxes (D4), with the scenarios "Portfolio ahead" and "Excess before taxes"; `behind-benchmark` reads the new excess
- [x] 2.4 Risk-adjusted statistics and the exposure split (D5), with the scenarios "Excess from more market risk" and "Short history"
- [x] 2.5 Extra taxes and the step from before to after taxes since the first trade (D6), with the scenario "Benchmark gains from taxes"
- [x] 2.6 Cash share (D8), with the scenario "Cash held"

## 3. Page

- [x] 3.1 Performance summary: the excess tile before taxes with the before-tax return in its note; the returns-per-period rows before taxes (D9)
- [x] 3.2 Strategy view: the yearly table linked from months, the D5 measures and split, the cost of activity with extra taxes, the hurdle chain (D7)
- [x] 3.3 The before-to-after-taxes step on the Strategy view, and the cash share next to the comparison (D6, D8)
- [x] 3.4 Update the texts within the recommendation-word tests, and the expectations of the page and run tests

## 4. Verification and delivery

- [x] 4.1 Run `scripts/dev.sh test` and record the large test's size against 30,000 elements and 3 MB: 739 tests pass, 21,367 elements, 2.88 MB
- [x] 4.2 Measure a recalculation against the real PP and check the page in the browser; apply the cache from the design's risks only if needed: a full run took 10 seconds with the build, no cache needed
- [x] 4.3 Update the README (bases, monthly requests, statistics)
- [x] 4.4 Scan the diff for real values, run `scripts/dev.sh clean`, and commit on `feature/benchmark-best-practice`
- [x] 4.5 Push and open the pull request into `main` after the user agrees
