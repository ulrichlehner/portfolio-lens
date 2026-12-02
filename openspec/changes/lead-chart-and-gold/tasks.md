# Tasks

Branch `feature/lead-chart-and-gold` from `main`.

## 1. Gold prices

- [x] 1.1 Check that Eulerpool has prices for `DE000A0S9GB0` (D2); if not, try `IE00B579F325`; if neither, pause and ask
- [x] 1.2 `BenchmarkCache` takes its file name; gold in `gold/gold.json`, benchmark unchanged (D2)
- [x] 1.3 `LENS_GOLD` in `LensConfig`: default `DE000A0S9GB0`, `none`, ISIN check; `docs/lens.env.example`
- [x] 1.4 Gold refresh in `LensRun` within the run time limit and the request budget; gold failures do not fail the run
- [x] 1.5 `gold` object in `status.json` with the benchmark states
- [x] 1.6 Tests: config, cache separation, refresh, status object, failure keeps the run

## 2. Comparison against gold

- [x] 2.1 Before- and after-tax comparison with the gold prices, same rate and period rule (D3)
- [x] 2.2 Gold line below the lead card table, with marker; left out without gold
- [x] 2.3 Tests with synthetic prices: ahead and behind gold, no gold

## 3. Growth chart

- [x] 3.1 Guide first: `--c-port`, `--c-gold` with light and dark values; `StyleTest` 3:1 on panel and tints (D5)
- [x] 3.2 Growth series from the month intervals and the price series, per period (D1)
- [x] 3.3 Line chart in `Charts`: strokes, line at 100, dates, end labels, legend, text equivalent (D4)
- [x] 3.4 Lead card grid: chart right on wide screens, below on narrow ones; Overview and Strategy
- [x] 3.5 Tests: series values, no chart under two intervals, markup and text equivalent

## 4. Meaning markers and row stripes

- [x] 4.1 Guide first: "Meaning markers" and "Row stripes", token `--row-alt` (D6, D7)
- [x] 4.2 Marker helper and its use in every place listed in D6
- [x] 4.3 Stripes on tables with more than five data rows, skipping detail, group and total rows
- [x] 4.4 Tests: marked and unmarked figures, stripe class and token contrast

## 5. Docs and verification

- [x] 5.1 README: gold comparison, `LENS_GOLD`, the `gold` object, the chart, more requests
- [x] 5.2 `scripts/dev.sh test` passes
- [x] 5.3 Real run; every view at 1400 px and 420 px, light and dark; chart, gold line, markers and stripes
- [x] 5.4 Privacy scan of the diff, commit as `feat(page): ...`; push and open the pull request when the user authorizes it
- [x] 5.5 `scripts/dev.sh clean`
