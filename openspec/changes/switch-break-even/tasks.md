# Tasks

## 1. Branch

- [x] 1.1 Work on the branch `fix/switch-break-even` from `main`; verify with `git branch --show-current`.

## 2. Tax today on the liquidation basis

- [x] 2.1 Extract the per-instrument rule of `BeforeTax.liquidationTax` into one static helper and use it there;
  verify that the existing `BenchmarkComparisonTest` tests still pass with `scripts/dev.sh test BenchmarkComparisonTest`.
- [x] 2.2 Use the helper for the switch tax in `StrategyCheck.switches` (design D4); add a test for the scenario "Tax
  prepaid on deemed income" (125) and "No gain to tax" (0), and verify with `scripts/dev.sh test StrategyCheckTest`.

## 3. Break-even

- [x] 3.1 Pass the range into `switches` and compute the break-even as `K^(1/h) - (1 + r)` with
  `K = G - (T/V)(G - 1)`, `r` the middle return or 0 without a range, and no TER term (design D1 to D3); keep the
  TER difference as its own field.
- [x] 3.2 Replace the assertions of `testBreakEvenOfKeepingAFund` with the corrected scenario "Break-even" (-0.27% at
  5 years, -0.24% at 10 years with a middle return of 6%), and add tests for "Flat benchmark" (0.00%) and "No return
  range" (0.00%, assumed return 0); verify with `scripts/dev.sh test StrategyCheckTest`.

## 4. Page

- [x] 4.1 Rewrite `Texts.StrategyReplaceHint` and render the assumed return next to the table, or that 0% is assumed
  without a range (design D5); verify with a test in `PerformancePageTest`, which renders the Strategy section, that
  the replace table names the return (`scripts/dev.sh test PerformancePageTest`). The shared synthetic funds are at a
  loss, so the page shows the "No gain to tax" case (0.00% without a sign); the negative break-even is verified in
  `StrategyCheckTest`.
- [x] 4.2 Check the new texts against the requirement "Measurements and conditions only": no text recommends keeping
  or replacing; verified with `PerformancePageTest.testStrategyHasNoRecommendationWords`.

## 5. README

- [x] 5.1 Extend the Strategy view description in `README.md` with one sentence on the break-even: the excess per year
  after the fund's costs above which keeping a fund ends ahead, with both sides sold at the end and the benchmark's
  middle return assumed; verify that the statement matches the spec and the code.

## 6. Integration and pull request

- [x] 6.1 Run the whole suite with `scripts/dev.sh test` and verify that it passes.
- [x] 6.2 Scan the diff for personal data (names, amounts, holdings, ISINs of real portfolios, keys); verify that only
  synthetic values appear.
- [ ] 6.3 Commit as `fix(strategy): correct keep-or-switch break-even`, push, and open a pull request into `main`,
  only when the user authorizes it; verify that the CI job "Release preview" announces a PATCH release.

## Workflow follow-up

- Archive the change after the pull request is merged.
- Run `scripts/dev.sh clean` when the work is finished.
