# Tasks

## 1. Branch

- [x] 1.1 Work on the branch `feature/risk-budget` from `main`; verify with `git branch --show-current`.

## 2. Settings

- [x] 2.1 Parse `LENS_LIMIT_DRAWDOWN`, `LENS_LIMIT_TRACKING_ERROR` and `LENS_LIMIT_COMPANY` in `LensConfig` as optional
  percentages above 0 and at most 100 (design D5), and report them in `lens check`; verify with `LensConfig` tests for
  "Invalid limit", "Limit with a comma" and "Check command".

## 3. Measures

- [x] 3.1 Compute the largest drop of the portfolio's growth before taxes and of the benchmark on the same points from
  the comparison start (design D1); verify with a unit test for "Largest drop on the same dates" (20.00% and 14.29%).
- [x] 3.2 Build the risk budget from the drop, the tracking error of the risk comparison and the largest company
  shares, with each limit and whether the value is above it (design D2, D3, D5); verify with unit tests for "Above
  the limit", "Within the limit", "No limit set" and "Short history".

## 4. Benchmark composition

- [x] 4.1 Read the benchmark's composition on its own with a budget permit, keep only its largest constituent in a
  versioned cache file asked again at most every 30 days, and delete it without the confirmation (design D4); verify
  with tests for "First read" (exposures unchanged), "Kept answer" (no request), "No usable composition" and "No
  confirmation" (no request, file deleted).

## 5. Page

- [x] 5.1 Show the card "Risk budget" after the evidence table of the Strategy view (design D6), without benchmark not
  at all; verify with page tests for the rows, "above your limit", "not set", the approximate label, "No benchmark",
  and `testStrategyHasNoRecommendationWords`.

## 6. README

- [x] 6.1 Add the three settings to "Configuration", describe the card in the Strategy view and in "How the numbers
  are calculated" (month ends, approximate company share, no defaults), and name the benchmark's composition request;
  verify each statement against the specs and the code.

## 7. Integration and pull request

- [x] 7.1 Run the whole suite with `scripts/dev.sh test` and verify that it passes.
- [x] 7.2 Scan the diff for personal data (names, amounts, holdings, ISINs of real portfolios, keys); verify that only
  synthetic values appear.
- [ ] 7.3 Commit as `feat(strategy): add a risk budget`, push, and open a pull request into `main`, only when the user
  authorizes it; name the three new settings in the commit body and the pull request; verify that the CI job "Release
  preview" announces a MINOR release.

## Workflow follow-up

- Archive the change after the pull request is merged.
- Run `scripts/dev.sh clean` when the work is finished.
