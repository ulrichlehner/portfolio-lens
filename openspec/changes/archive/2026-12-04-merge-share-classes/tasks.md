# Tasks

## 1. Branch

- [x] 1.1 Work on the branch `fix/merge-share-classes` from `main`; verify with `git branch --show-current`.

## 2. Register scope

- [x] 2.1 Ask the register for the `REGISTER_LIMIT` largest companies whatever their prefix or profile, and expose
  the LEI of each answered identity in the enrichment snapshot (design D2, D3); verify with tests for "Company with a
  profile country" and "Smaller company".

## 3. Merge

- [x] 3.1 Add `LookThroughResult.merged` grouping companies by LEI under the member with the largest total, ties by
  ISIN, with totals and contributions unchanged (design D1, D3, D5); verify with unit tests for "Two share classes"
  (one company of 1,000), "Depositary receipt", "No register link" and reconciliation.
- [x] 3.2 Use the merged result in `LensRun` for the fund overlaps, the review signals and the page, and not with the
  register switched off; verify with tests that the two funds overlap in the merged company and for "Register
  switched off".

## 4. Page

- [x] 4.1 Name the other listings of a merged company in its row detail (design D4); verify with a page test.

## 5. README

- [x] 5.1 Describe the merge and its limits in "Look-through", and the wider register lookup where GLEIF and
  `LENS_REGISTER_LOOKUP` are described; verify each statement against the specs and the code.

## 6. Integration and pull request

- [x] 6.1 Run the whole suite with `scripts/dev.sh test` and verify that it passes.
- [x] 6.2 Scan the diff for personal data (names, amounts, holdings, ISINs of real portfolios, keys); verify that only
  synthetic values and allowlisted public ISINs appear.
- [x] 6.3 Commit as `fix(look-through): merge listings of one company`, push, and open a pull request into `main`,
  only when the user authorizes it; verify that the CI job "Release preview" announces a PATCH release.

## Workflow follow-up

- Archive the change after the pull request is merged.
- Run `scripts/dev.sh clean` when the work is finished.
