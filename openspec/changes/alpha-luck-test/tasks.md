# Tasks

## 1. Branch

- [x] 1.1 Work on the branch `fix/alpha-luck-test` from `main`; verify with `git branch --show-current`.

## 2. Measures

- [x] 2.1 Add the residual risk and the years needed for alpha to `MonthlyReturns.Risk`, with whether alpha is
  distinguishable from luck (design D1, D2); verify with unit tests for "Alpha consistent with luck" (0.3, about 43
  years), "Excess from exposure only" (no appraisal ratio) and alpha zero (infinite years).

## 3. Page

- [x] 3.1 Add the sentence on alpha after the sentence on beta and alpha (design D3); verify with a page test for the
  sentence and `testStrategyHasNoRecommendationWords`.

## 4. README

- [x] 4.1 Name the verdict on alpha and the residual risk in "Comparison with the benchmark"; verify each statement
  against the spec and the code.

## 5. Integration and pull request

- [x] 5.1 Run the whole suite with `scripts/dev.sh test` and verify that it passes.
- [x] 5.2 Scan the diff for personal data (names, amounts, holdings, ISINs of real portfolios, keys); verify that only
  synthetic values appear.
- [x] 5.3 Commit as `fix(strategy): test alpha against luck`, push, and open a pull request into `main`, only when
  the user authorizes it; verify that the CI job "Release preview" announces a PATCH release.

## Workflow follow-up

- Archive the change after the pull request is merged.
- Run `scripts/dev.sh clean` when the work is finished.
