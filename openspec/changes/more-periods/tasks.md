## 1. Benchmark name

- [x] 1.1 Check with the user's own key whether the `etf/profile` response of the benchmark holds a `name`, in `scratch/` only, and delete the payload afterwards
- [x] 1.2 Read the optional name in `EulerpoolBenchmarkSource`, and keep it in `BenchmarkCache` as an optional field with version 1 (D7)
- [x] 1.3 Request the profile once when the cache has prices but no name, and test both cache directions with synthetic files
- [x] 1.4 Show "<name> · <ISIN>" in the Overview lead card and the Performance benchmark figure, and the ISIN alone without a name

## 2. Periods

- [x] 2.1 Add `TWO_YEARS`, `FIVE_YEARS` and `TEN_YEARS` with labels, availability and status identifiers (D1), and extend the period tests
- [x] 2.2 Check that `ReviewSignals` still compares only 1 year, 3 years and since the first trade, with a test that more periods change no signal
- [x] 2.3 Keep the same key figure tiles in every period, with a muted "not available" tile and its reason (D5)

## 3. Periods on demand

- [x] 3.1 Render only the default period as markup, and embed the others as finished text in `perf-data` (D2)
- [x] 3.2 Build a selected period from the data in `PerformanceScript` with the same markup, and keep built periods (D2, D6)
- [x] 3.3 Add the period tabs to the Overview toolbar with one shared selection in the page address, and let the returns-per-period chart list all periods (D4)
- [x] 3.4 Add the Node parity test that builds the default period from its data and compares it with the server markup (D3)

## 4. Verification

- [x] 4.1 Run `scripts/dev.sh test` and record the large test's size with seven periods against 30,000 elements and 3 MB
- [x] 4.2 Check in the browser on the real page that every period shows, nothing above the period tabs moves on a switch, and the tiles keep their width
- [x] 4.3 Update the README on periods and the benchmark name
- [x] 4.4 Run `scripts/dev.sh clean`
