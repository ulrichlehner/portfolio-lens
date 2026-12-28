# Tasks

## 1. Page data
- [x] 1.1 Count how many companies have a symbol, on the owner's machine: only the count leaves it, nothing from the portfolio.
- [x] 1.2 `isins`, `symbols`, `wkns` per company, `symbol` and `wkn` per position; schema 1.6.0, golden files, tests per scenario.

## 2. Search
- [x] 2.1 `web/src/lib/find.ts`: matching, order and the open part of the portfolio; a unit test per scenario.
- [x] 2.2 The search card with its answers, several matches and no match; text in the address.
- [x] 2.3 Browser tests: keyboard, no layout shift, no sideways scroll at 320 px, axe in light and dark, 4,000 companies.

## 3. Docs and evidence
- [x] 3.1 `README.md` and `docs/how-it-works.md`.
- [x] 3.2 Screenshots from synthetic data for the PR.
- [x] 3.3 Privacy scan of the diff, all checks, then one PR into `main` with the archived change.
