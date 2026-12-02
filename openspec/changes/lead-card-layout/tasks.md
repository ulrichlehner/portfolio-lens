# Tasks

Branch `feature/lead-card-layout`, pull request into `main`, commit type `feat`.

## 1. Verdict and scope

- [x] 1.1 Verdict texts name the money and the points at the same weight ("by EUR 500 and 1.00 pp after taxes"), for after taxes, before taxes and even (D1.1)
- [x] 1.2 Scope line "Same money and dates in the benchmark" with the coverage and cash notes (D1.2)

## 2. Comparison table

- [x] 2.1 `table.lead-compare` with Your portfolio, Benchmark, Difference (money and points); rows after taxes with the rate and before taxes (D1.3)
- [x] 2.2 One row without a rate, with the text on `LENS_TAX_RATE` below; one time-weighted row when there is no money comparison
- [x] 2.3 Styles in `Style.java`: alignment line, `--muted` header and second row, state colours in the Difference column, no new tokens (D2)

## 3. Why and sources

- [x] 3.1 `div.lead-why`: two columns "Cost the most" / "Helped the most" (or losses / gains), three rows each, one column at full width when the other is empty, stacked when narrow, unit line below (D1.4)
- [x] 3.2 `dl.lead-sources`: Benchmark, In Portfolio Performance, Tax rate with source and the period tax note (D1.5)
- [x] 3.3 Replace the sentence texts in `Texts.java` by labels (D3)

- [x] 3.4 Signals tab count not clipped: room above the badge inside `.sections`, bar height unchanged, `StyleTest` (D4)

## 4. Tests and verification

- [x] 4.1 `PerformancePageTest`: verdict with money and points, four parts in order, table rows with and without a rate, lists against the ranking, sources
- [x] 4.2 `scripts/dev.sh test` passes
- [x] 4.3 Real run, then the page in the browser at wide and narrow width, light and dark
- [ ] 4.4 Privacy scan of the diff, commit as `feat(page): ...`; push and open the pull request when the user authorizes it
- [ ] 4.5 `scripts/dev.sh clean`

## Verification

- `scripts/dev.sh test`: 744 tests, no failures.
- Real run against the local PP, page checked in the browser at 1400 px in light and 420 px in dark: verdict with
  money and points, the table with two rows, the two lists, the sources, no cut header and no overlap in the
  Difference column, the Signals count shown whole.
