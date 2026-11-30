# Tasks

## 1. Preconditions and branch

- [x] 1.1 Confirm `performance-insights` is merged and archived; compare its archived specs (periods, holding windows, short holding rule, excess definitions, risk metrics) with this change's specs and design, and update these artifacts first if they differ; verify with `scripts/openspec validate review-signals --strict`
- [x] 1.2 Create branch `feature/review-signals` from `main` and verify with `git status`

## 2. Signal evaluation

- [x] 2.1 Add the signal model (kind, subject, measured values with windows, threshold, ordering value), the per-kind result (evaluated with signals, or not evaluated with reason) and the left-out counts, with the kinds and thresholds as constants in one place (D1, D2); verify with a unit test that every kind has a threshold and a rule text
- [x] 2.2 Implement the exclusions of D4 (short holdings per period, trade warnings, lots under 30 days, short positions) with counts by reason; verify with tests for a recent purchase with a loss and a warned instrument from the spec
- [x] 2.3 Implement `behind-benchmark` with distinct windows (D3); verify with tests for two distinct windows behind, identical windows counted once and a single window
- [x] 2.4 Implement `behind-portfolio` and the full-period rule with the 7-day tolerance (D3); verify with tests for a position held for two full periods and one bought during the period
- [x] 2.5 Implement the benchmark maximum drawdown and `return-for-risk`; verify with tests for lower return with deeper drawdown, lower return with smaller drawdown, and a synthetic price series with a known drawdown
- [x] 2.6 Implement `fund-duplication` from the fund overlap and `held-via-funds` from the look-through (D5); verify with tests for the spec examples, a non-decomposed fund and an exposure through funds below 1 %
- [x] 2.7 Implement `small-position`, `lot-at-loss` and `costs-vs-result`; verify with tests for the spec examples, including a negative gross result
- [x] 2.8 Implement the not-evaluated reasons (no benchmark, fewer than two decomposed funds, no look-through, no trades); verify with tests for a run without benchmark and a file without trades

## 3. Job integration

- [x] 3.1 Call the evaluation in `job/LensRun` after performance and look-through; verify with a run test on a fake PP that the request counts to PP and the provider are unchanged by signal evaluation
- [x] 3.2 Add the `signals` object to `status.json` with the kind identifiers of D6 and the INFO log line; verify with tests that neither contains names, identifiers, amounts or returns, and with the status example from the spec

## 4. Page

- [x] 4.1 Add the Review section after Performance with the not-advice statement, the kinds with rule texts and thresholds, the signals with their reasons, the not-evaluated kinds and the left-out counts, using only existing tokens and blocks in `page/Style`; verify with page tests on a synthetic portfolio with and without benchmark, and with no signal firing
- [x] 4.2 Add signal chips with anchors to the Performance instrument table, the open lot table and the Funds table; verify with a page test that an instrument with two signals shows two chips linking to existing anchors
- [x] 4.3 Update the top bar and section order to five sections; verify with the page section tests updated for the new order and the no-performance scenario
- [x] 4.4 Extend the page size test with signals for 200 instruments and 10 funds (the size limit is defined for ten funds), with all 45 fund pairs firing `fund-duplication` and at least 30 `held-via-funds` signals; verify the file stays below 3 MB and 30,000 elements
- [ ] 4.5 Review all new texts for recommendation or rating wording; verify by reading the `page/Texts` changes against the spec "Signals are measurements, not advice" and check the section without scripts and in light and dark theme in the browser

## 5. Documentation

- [x] 5.1 Document the Review section, each signal kind with its rule and threshold, the missing fund running costs and the not-advice statement in the README; verify the "Notice" section is unchanged and `release/THIRD-PARTY.md` still lists every jar

## 6. Integration and delivery

- [x] 6.1 Run `scripts/dev.sh test` and `scripts/dev.sh package` one after the other; verify both pass
- [x] 6.2 Run `scripts/dev.sh run` against the local PP and inspect the Review section with `scripts/dev.sh page`; record only the signal counts per kind in design.md, no portfolio figures or names
- [x] 6.3 Run `scripts/openspec validate review-signals --strict`; verify it passes
- [x] 6.4 Scan the full diff for personal data (amounts, holdings, real ISINs, names, keys, tokens) and verify none is present
- [ ] 6.5 Commit as `feat(review): ...` with Conventional Commits, push and open a pull request into `main` only after the user authorizes it; verify the "Release preview" job reports a MINOR release
- [ ] 6.6 Run `scripts/dev.sh clean`; verify `target/` is gone

## Workflow follow-up

- Archive the change after the pull request is merged.
