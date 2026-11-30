# Tasks

## 1. Spike: benchmark prices from Eulerpool

- [x] 1.1 With the user's key, request `/api/1/etf/quotes/{ISIN}` for a well-known accumulating ACWI ETF and a distributing ETF, store the payloads only in `scratch/`, and record in design.md: years of history, date gaps, and whether prices are split adjusted (verified by comparing with a known split or stating that none could be checked)
- [x] 1.2 Determine the price currency (check `/api/1/etf/profile/{ISIN}` and the quote documentation) and the FX endpoint's format, and record the source of the currency in design.md D6
- [x] 1.3 Record how quote and FX requests count against the plan and what the plan allows for local caching (from the provider's terms, not assumed); delete the payloads from `scratch/` and verify the folder holds none
- [x] 1.4 If any finding contradicts the specs or design (D5, D6), update the artifacts before group 5 and confirm with the user

## 2. Branch

- [x] 2.1 Create branch `feature/performance-insights` from `main` and verify with `git status`

## 3. PP performance and trade reads

- [x] 3.1 Add the records for performance, instrument performance and per-lot trades (with warnings) to `source/PpModel`, with tolerant parsing of unknown fields and enum values; verify with parser tests on synthetic JSON, including a missing required field that names endpoint and field
- [x] 3.2 Add the three GET reads to `source/PpClient` with the parameters of design D2; verify with a fake `HttpGet` test that asserts method GET, no `Origin` header and the exact query parameters

## 4. Performance calculation

- [x] 4.1 Implement the period dates of design D1; verify with tests for YTD, 1Y, 3Y, since first trade, a portfolio younger than 3 years and a file without trades
- [x] 4.2 Implement money contribution, currency part and the "Cash and other" residual (D3); verify with a synthetic test where instrument contributions plus residual equal closing − opening − net deposits
- [x] 4.3 Implement lot windows, instrument holding windows, the short holding rule and incomplete marking for trade warnings (D4); verify with tests for a lot carried into the period, a lot opened inside it, a partially sold instrument and a warned instrument
- [x] 4.4 Implement grouping by instrument kind with the existing classifier; verify that group sums plus residual equal the total

## 5. Benchmark

- [x] 5.1 Add `LENS_BENCHMARK` to `job/LensConfig` with ISIN validation and include it, the reporting currency and the latest cached benchmark day in the fingerprint; verify with config tests for unset, valid and malformed values
- [x] 5.2 Implement the provider client for quotes and FX reusing transport, token handling, budget and backoff, gated by key and local storage confirmation; verify with fake transport tests that requests carry only the ISIN and dates, and that no request is made without key or confirmation
- [x] 5.3 Implement the versioned price cache with incremental fetch, a full refetch every 30 days, discarding on ISIN or currency change and deletion when the confirmation is off; verify with tests including an unknown cache version
- [x] 5.4 Implement benchmark return for a window (last price on or before, 7-day staleness, currency conversion) and the excess per period, per instrument (money excess per D4) and per open lot; verify with tests for weekend dates, a window before the history, the money excess example and the open lot example from the spec
- [x] 5.5 Make benchmark failures non-fatal (fallback to cache, reason recorded); verify with a test where the provider fails and the run still writes the page

## 6. Job integration

- [x] 6.1 Read performance and trades only when the run recalculates, with isolation of non-fatal PP errors (D8); verify with a run test that a skipped run sends no performance request
- [x] 6.2 Extend `check` with the benchmark report; verify with tests for benchmark without key and malformed ISIN
- [x] 6.3 Add the `performance` and `benchmark` objects to `status.json` and the INFO log line; verify with tests that neither contains amounts, returns, names or the ISIN

## 7. Page

- [x] 7.1 Add the Performance section with period tabs, summary, value bridge, instrument table, contributors, grouping by kind, open lots and data status, using only the existing tokens and blocks in `page/Style`; verify with page tests on a synthetic portfolio, with and without benchmark
- [x] 7.2 Update the top bar and section order to four sections; verify with the existing page section tests updated for the new order
- [x] 7.3 Server-render the 1-year view for use without scripts and keep period and sort in the address; verify with a test of the static HTML and a browser check of reload and keyboard operation in light and dark theme
- [x] 7.4 Extend the page size test with four periods of performance data for 200 instruments; verify the file stays below 3 MB and 30,000 elements
- [x] 7.5 Review all new texts for recommendation wording and plain labels; verify by reading `page/Texts` changes against the spec "Facts without recommendations"

## 8. Documentation

- [x] 8.1 Document `LENS_BENCHMARK`, the price-only caveat, the recommendation of an accumulating ETF and the provider notice in the README; verify the "Notice" section is unchanged and `release/THIRD-PARTY.md` still lists every jar

## 9. Integration and delivery

- [x] 9.1 Run `scripts/dev.sh test` and `scripts/dev.sh package` one after the other; verify both pass
- [x] 9.2 Run `scripts/dev.sh check` and `scripts/dev.sh run` against the local PP with a benchmark and inspect the page with `scripts/dev.sh page`; record run time and request counts in design.md without portfolio figures
- [x] 9.3 Run `scripts/openspec validate performance-insights --strict`; verify it passes
- [x] 9.4 Scan the full diff for personal data (amounts, holdings, real ISINs other than public benchmark examples, keys, tokens) and verify none is present
- [x] 9.5 Commit as `feat(performance): ...` with Conventional Commits, push and open a pull request into `main` only after the user authorizes it; verify the "Release preview" job reports a MINOR release
- [x] 9.6 Run `scripts/dev.sh clean`; verify `target/` is gone

## Workflow follow-up

- Archive the change after the pull request is merged.
- Plan `review-signals` as the next change on top of this one.
