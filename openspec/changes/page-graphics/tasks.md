# Tasks

## 1. Preconditions and branch

- [x] 1.1 Confirm `page-views` is merged and archived; compare the archived `review-signals` "Review section" with this change's MODIFIED block and the archived `page-views` specs with the `page-graphics` requirements, and update these artifacts first if they differ; verify with `scripts/openspec validate page-graphics --strict`
- [x] 1.2 Create branch `feature/page-graphics` from `main` and verify with `git status`

## 2. Chart building blocks

- [x] 2.1 Add the data colour tokens `--c-pos`, `--c-neg` and `--c-bench` with light and dark values, the `.tile` building block and the table bar rules (D1, D5, D7) to `Style`, and describe them in its header; verify with a style test that each new colour token has a dark value and that no colour appears outside `:root`
- [x] 2.2 Add the shared renderer `page/Charts` for zero line, bar, stacked bar, threshold line, benchmark dot and waterfall with `role="img"` and an `aria-label` (D2, D8), and a helper that writes the bar custom properties of a table cell from a value and a column scale (D1, D4); verify with unit tests for scaling, both signs, the zero position, the waterfall running totals and the label text

## 3. Review

- [x] 3.1 Render the group tiles with counts per group and kind, muted groups and not-evaluated kinds, linking to the group headings through the view address (D6); verify with page tests with all groups firing, with no signal and with a kind that was not evaluated
- [x] 3.2 Render one row per signal with subject, chart and short value for each of the eight kinds, with the rule and reason in `details` elements and the `#signal-…` ids kept (D6); verify with page tests per kind for the chart marks and the label text, and that every chip still resolves to a row
- [x] 3.3 Group lot signals per instrument with "n lots" and the order from the spec; verify with a page test with three losing lots of one instrument

## 4. Overview, Performance, Funds and Data quality

- [x] 4.1 Draw the Overview contributors as table bars on both sides of one zero line per period, the largest exposures as bars with their share and the small coverage bar in the data quality line; verify with page tests for the bar properties per period and for the coverage bar
- [x] 4.2 Draw the value bridge as a waterfall per period with net deposits set apart, and the contributions by kind as table bars; verify with a page test that the last waterfall step ends at the closing value
- [x] 4.3 Add the contribution bar and, with a benchmark, the return-versus-benchmark mark to the instrument table, scaled per column and period (D4); verify with page tests with and without benchmark and a browser measurement that no column or row moves on a period switch and a sort
- [x] 4.4 Move the key figures of Exposure, Overview, Performance, Funds and Data quality to tiles (D7); verify with page tests for each view
- [x] 4.5 Review all new texts and labels for plain wording; verify by reading the `page/Texts` changes against AGENTS.md "Writing texts"

## 5. Size and documentation

- [x] 5.1 Run the page size test with every signal kind firing at scale; verify the page stays below 3 MB and 30,000 elements, apply the D3 fallback if not, and record the size in design.md
- [x] 5.2 Update the README description of the page; verify the "Notice" section is unchanged

## 6. Integration and delivery

- [x] 6.1 Run `scripts/dev.sh test` and `scripts/dev.sh package` one after the other; verify both pass
- [x] 6.2 Check a synthetic sample page in the browser, light theme and at 800 px: Review tiles and rows, Overview and Performance charts per period, sorting, chips, and scripts disabled; record the result in design.md
- [ ] 6.3 Run `scripts/dev.sh run` against the local PP, open the page with `scripts/dev.sh page`, and ask the user to check the dark theme; verify there are no console errors
- [x] 6.4 Run `scripts/openspec validate page-graphics --strict`; verify it passes
- [x] 6.5 Scan the full diff for personal data and verify none is present
- [ ] 6.6 Commit as `feat(page): ...`, push and open a pull request into `main` only after the user authorizes it; verify the "Release preview" job reports a MINOR release
- [ ] 6.7 Run `scripts/dev.sh clean`; verify `target/` is gone

## Workflow follow-up

- Archive the change after the pull request is merged.
