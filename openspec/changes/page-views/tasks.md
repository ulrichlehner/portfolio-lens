# Tasks

## 1. Preconditions and branch

- [ ] 1.1 Confirm `review-signals` is merged and archived; compare the archived `breakdown-view`, `performance-view` and `review-signals` specs with this change's deltas (the MODIFIED blocks must start from the archived text) and update these artifacts first if they differ; verify with `scripts/openspec validate page-views --strict`
- [ ] 1.2 Create branch `feature/page-views` from `main` and verify with `git status`

## 2. View model and address

- [ ] 2.1 Render every section as a view with its heading in the spec order and add the view tabs to the top bar, with the Review signal count; verify with page tests for order, headings and the tab count
- [ ] 2.2 Implement view switching with `data-view` (D1) and keyboard-operable tabs with selected state; verify with a page logic test and a no-script test that all views are shown and the tabs link to the headings
- [ ] 2.3 Add `view` to the address with the mapping for earlier addresses (D2), and make internal links (data quality line, chips, overview items) switch view and target in one update; verify with `PageLogicTest` cases for each mapping rule and for a chip link keeping the grouping
- [ ] 2.4 Move "Breakdown by" and the company search into the Exposure toolbar and the period tabs into the Performance toolbar (D9); verify with a page test that the top bar contains neither

## 3. Stable layout

- [ ] 3.1 Render all periods on the server as stacked variants (D3, D4) for key figures, instrument table and sub-tab panels, remove the script table building and the period JSON; verify with a page test that every available period's rows are in the static HTML and the 1-year variant is the visible default
- [ ] 3.2 Switch performance, open lot, Review and Overview tables to fixed layout with `ch` widths per column kind resolved at header weight, names truncated with the full name in the title (D5); verify with a page test of the column classes and a browser measurement that column edges do not move on a period switch and a sort
- [ ] 3.3 Move signal chips into a fixed-width chip column with "+n" (D6); verify with a page test for a row with three signals and a browser check that row heights are equal
- [ ] 3.4 Add `scrollbar-gutter:stable` and tabular digits (D7); verify with a style test and a browser check of a view switch from a short to a long view

## 4. Views

- [ ] 4.1 Add the Overview renderer (D8) with key figures, contributors per period, first five signals, largest exposures and the data quality line, each leading to its view; verify with page tests with and without benchmark and without trades
- [ ] 4.2 Restructure the Performance view into key figures, instrument table and sub-tabs (value bridge, by kind, open lots) with the selection kept across periods, and remove the contributor lists from it; verify with page tests for the sub-tabs and the scripts-disabled order
- [ ] 4.3 Review all new texts and labels for plain wording; verify by reading the `page/Texts` changes against AGENTS.md "Writing texts"
- [ ] 4.4 Extend the page size test to the server-rendered periods; verify the page stays below 3 MB and 30,000 elements and record the size in design.md

## 5. Documentation

- [ ] 5.1 Update the README description of the page to the six views; verify the "Notice" section is unchanged

## 6. Integration and delivery

- [ ] 6.1 Run `scripts/dev.sh test` and `scripts/dev.sh package` one after the other; verify both pass
- [ ] 6.2 Check a synthetic sample page in the browser in light and dark theme: view switching, reload with each view, an earlier address, period and sub-tab switches, sorting and chips, and measure that column edges and the content above the acted-on element do not move; record the result in design.md
- [ ] 6.3 Run `scripts/dev.sh run` against the local PP and open the page with `scripts/dev.sh page`; verify it shows the Overview without console errors
- [ ] 6.4 Run `scripts/openspec validate page-views --strict`; verify it passes
- [ ] 6.5 Scan the full diff for personal data and verify none is present
- [ ] 6.6 Commit as `feat(page): ...`, push and open a pull request into `main` only after the user authorizes it; verify the "Release preview" job reports a MINOR release
- [ ] 6.7 Run `scripts/dev.sh clean`; verify `target/` is gone

## Workflow follow-up

- Archive the change after the pull request is merged.
