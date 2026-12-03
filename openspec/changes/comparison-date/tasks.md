# Tasks

Branch `fix/comparison-date` from `main`.

## 1. Comparison date

- [x] 1.1 Pure function for the comparison date (D2): valuation date, benchmark and gold newest price days, 7-day staleness rule; unit tests for run during the day, same day, weekend, gold one day older, stale gold, no benchmark (`scripts/dev.sh test`)
- [x] 1.2 `LensRun.readPerformance` and `monthly` use the comparison date for `PerformancePeriods.of` and `MonthlyReturns.boundaries` (D1); test with synthetic PP responses that every period and interval request closes on the comparison date when the newest benchmark price is the day before
- [x] 1.3 Test that a period comparison ends both sides on the same day: `PerformancePageTest.testComparisonEndsOnTheLastDayWithBenchmarkPrices` serves benchmark prices up to the Friday before a Monday valuation date and checks that every period and interval request closes on that Friday; benchmark and gold returns and the last growth chart point use the period closing, so they end on the same day

## 2. Page

- [x] 2.1 `PerformanceInput` carries the comparison date; the data status of the Performance view adds "Compared up to {date}, the last day with benchmark prices" when it is earlier than the valuation date (D4); page test for both cases
- [x] 2.2 Lead card sources on the Overview and in the Strategy view add the same line under the same condition; page test for both cases
- [x] 2.3 Text in `Texts`; no new colour, token or element outside the design guide (`openspec/specs/page-design/spec.md`)

## 3. Docs and verification

- [x] 3.1 README: the comparison date, that it can be a day before the holdings date during the day, and that open lots stay on the valuation date; check each claim against the code
- [x] 3.2 `scripts/dev.sh test` passes
- [x] 3.3 Real run against the local PP during the day: the page states the comparison date and the lead card figures close on it; real data stays in `scratch/` and is deleted afterwards
- [x] 3.4 Privacy scan of the diff; commit as `fix(performance): ...`; push and open the pull request into `main` when the user authorizes it (committed; not pushed yet)
- [x] 3.5 `scripts/dev.sh clean`
