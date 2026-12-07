# Tasks

## 1. Settings

- [x] 1.1 Read `LENS_CORE` and `LENS_BETS` in `LensConfig` with the errors of the spec; verify with new cases in the configuration test (`scripts/dev.sh test LensConfigTest`).

## 2. Split into core and bets

- [ ] 2.1 Request and cache the benchmark fund's composition through the composition store when `LENS_CORE` is not set; verify with a `FakePpServer` run that counts one request and none on the second run.
- [ ] 2.2 Add the split (overlap with the benchmark of at least 50%, `LENS_CORE`, `LENS_BETS`, funds without a composition) in a new core class; verify with a unit test per scenario of "Core and bets", "Core setting" and "Bet groups".

## 3. Rows and verdict

- [ ] 3.1 Build the core row, the bet rows and the total row from the `TradeMirror` result; verify with unit tests for "Scoreboard rows", "Total equals the lead card" and "Lead sentence".
- [ ] 3.2 Read the monthly instrument returns from PP, one GET per interval, only with benchmark prices; verify with a `FakePpServer` test that counts the requests and with "Benchmark off".
- [ ] 3.3 Move the risk calculation of `MonthlyReturns` to a shared method and compute the verdict per row; verify with unit tests for the three scenarios of "Luck verdict per row" and unchanged `MonthlyReturns` tests.

## 4. Page

- [ ] 4.1 Render the card in `StrategySection` with texts in `Texts`, design tokens only; verify with a page test for the rows, the sold mark, the left-out note and the missing-composition note.
- [ ] 4.2 Extend the recommendation-word test to the card's texts; verify that it passes.
- [ ] 4.3 Add the concept "Core and bets", a tour step, the "How to read" note and a what's new entry at the top of `GuideTexts.WhatsNew`; verify with `GuidePageTest`.

## 5. Docs

- [ ] 5.1 Add `LENS_CORE` and `LENS_BETS` to the configuration table in `README.md` and describe the card in the `docs/` page of the Strategy view; verify by reading the rendered Markdown.

## 6. Verification and delivery

- [ ] 6.1 Run `scripts/dev.sh test` and the script tests; all pass.
- [ ] 6.2 Make one run against a local PP (`scripts/dev.sh run`), check that the total row equals the lead card and note the run time before and after.
- [ ] 6.3 Scan the diff for personal data (`sh .agents/scripts/secret-scan.sh`), commit on `feat/add-bet-scoreboard` and open the pull request into `main` with the `pr` skill, once the user authorizes the push.
