# Tasks (phase 0)

## 1. Decision
- [x] 1.1 ADR 0002: Deno runtime, compiled executables, tests and coverage move with the code, parity gate, no mixed runtime, classic page ported (amended 2026-12-08).

## 2. Ground
- [x] 2.1 Deno pinned in the dev image and CI; `scripts/dev.sh job <task>` for fmt, lint, check, test.
- [x] 2.2 `job/` project with `deno.json`, the package layout and one ported leaf module (`Isin`) with tests.
- [x] 2.3 Page data types generated from `schema-1.json`, shared by `job/` and `web/`.
- [x] 2.4 A decimal library chosen and its license checked; recorded in `release/THIRD-PARTY.md` once shipped.

## 3. Fixtures and parity
- [x] 3.1 A recorder in the Java tests that writes the requests and answers of the synthetic runs to `src/test/resources/recorded/`.
- [x] 3.2 A replay server in `job/test/` that serves them, and a parity harness that compares a module's output with Java's.

## 4. Tests and coverage
- [x] 4.1 JaCoCo in the Maven build; the Java line coverage per class written to a baseline file (`job/test/coverage-baseline.json`).
- [x] 4.2 `deno coverage` in CI with a check that a ported module stays at or above its Java baseline.
- [x] 4.3 `job/test/MAP.md`: every Java test class and method, with its TypeScript counterpart once ported (`Isin` first).

## 5. Docs and checks
- [x] 5.1 `docs/development.md`: the port, the phases, how to run the TypeScript tests.
- [x] 5.2 CI job for `job/`; full Java and web tests; PR.

# Tasks (phase 1: reading)

## 6. HTTP layer and PP client
- [x] 6.1 `job/src/http/http_get.ts`: one GET on fetch, no redirects, bounded time, case-insensitive headers.
- [x] 6.2 `job/src/source/`: PP client, model, exception kinds (409 file-not-open as `FILE_NOT_OPEN` for exit status 75) and the valuation adapter, with the core types they need (`Money`, `HeldInstrument`, `SecuritiesValuation`).
- [x] 6.3 Numbers from PP stay exact decimals (`job/src/core/decimal.ts`); dates stay ISO text.

## 7. Tests and parity
- [x] 7.1 `PpClientTest`, `PpPerformanceClientTest`, `RestValuationAdapterTest` ported under their Java names, with a fake PP server and a recording HttpGet in `job/test/support/`.
- [x] 7.2 Parity on the recorded runs: the client builds every URL the Java job asked for and the valuation gives the golden account cash.
- [x] 7.3 Every ported file at or above its Java line coverage; test map updated.

# Tasks (phase 2: performance)

## 8. Part 2a: periods, returns and analysis
- [x] 8.1 `job/src/core/`: dates, performance periods, comparison start and date, stretches, benchmark prices and source, monthly and instrument returns, instrument kind, performance analysis, tax rate, excess level.
- [x] 8.2 `PerformancePeriodsTest`, `StretchesTest`, `ComparisonDateTest`, `ComparisonStartTest`, `BenchmarkPricesTest`, `ExcessLevelTest`, `MonthlyReturnsTest`, `PerformanceAnalysisTest` ported under their Java names.
- [x] 8.3 Every ported file at or above its Java line coverage; test map updated.

## 9. Part 2b: benchmark account and comparison
- [x] 9.1 `BenchmarkAccount`, `TradeMirror`, `BenchmarkComparison` with their tests ported under their Java names; coverage at the Java baseline.

## 10. Part 2c: risk and bets
- [x] 10.1 `RiskBudget`, `BetSettings`, `BetSplit`, `BetScoreboard`, `StrategyCheck` with their tests ported under their Java names; coverage at the Java baseline.
- [x] 10.2 `BetSplit.overlaps` moves with the look-through (`FundOverlap`) in phase 3 (done in 12.1); the page data figures meet the golden files at the phase 5 gate (task of phase 5).

# Tasks (phase 3: look-through)

## 11. Part 3a: compositions and instrument resolution
- [x] 11.1 `job/src/core/`: provider account, composition and its result, composition validation, instrument evidence and resolution, instrument resolver; `IoError` for Java's IOException.
- [x] 11.2 `CompositionValidatorTest` and `InstrumentResolverTest` ported under their Java names; coverage at the Java baseline.

## 12. Part 3b: look-through engine and overlap
- [x] 12.1 `LookThroughEngine`, `LookThroughResult`, `LookThroughContribution`, `FundOverlap` and `BetSplit.overlaps` with their tests ported under their Java names; coverage at the Java baseline.

## 13. Part 3c: company data and signals
- [x] 13.1 `CompanyAttributes` (country codes from the JDK list), `CompanyProfile`, `RegisterRecord`, `RevenueSplit`, `SignalKind`, `ReviewSignals` with their tests.

## 14. Part 4a: provider clients
- [x] 14.1 `InstrumentClassifier`, `FundCompositionProvider`, `CompositionCredentials`, `EulerpoolFundCompositionProvider`, `EulerpoolBenchmarkSource` and `GleifCompanyRegister` with their tests (`ProviderRequestContentTest` included) ported under their Java names; coverage at the Java baseline. Keys never reach logs or errors; requests carry identifiers only.

## 15. Part 4b: composition cache, budget and refresh
- [x] 15.1 `CompositionStore`, `SessionCompositionStore`, `VersionedCompositionStore`, `CompositionCacheCodec`, `CompositionPersistencePolicy`, `CompositionPersistencePreferences`, `CompositionRequestBudget` and `CompositionRefreshCoordinator` with their tests; a test reads a cache the Java job wrote. Also port `EulerpoolBenchmarkSourceTest.testHttpFailuresAreReasonsNotExceptionsWithPayload` and `testAuthenticationFailureSuspendsTheAccount` against the real budget, replace `job/test/support/fake_budget.ts`, and move `EnrichmentFailure` and `RequestBudget` out of `job/src/core/enrichment_ports.ts`.

## 16. Part 4c: company enrichment and job caches
- [x] 16.1 `CompanyEnrichmentCache`, `CompanyEnrichmentService`, `AtomicFiles`, `BenchmarkCache`, `BenchmarkLeaderCache`, `FundCostCache` and `BenchmarkRefresher` with their tests; Java-written cache files read back unchanged. Replace `job/test/support/memory_profile_cache.ts` with the real cache in the three `EulerpoolFundCompositionProviderTest` tests that share profiles, and move `ProfileCache`, `Register`, `REGISTER_BATCH` and `RegisterRateLimited` out of `job/src/core/enrichment_ports.ts`.

## 17. Part 5a: configuration and run state
- [x] 17.1 `LensConfig`, `ExitStatus`, `CountingHttpGet`, `RunState` and `StatusFile` with their tests (`LensConfigTest`, `CountingHttpGetTest`, `RunStateAttemptsTest`, `PersistedAdmissionStateTest`); `status.json` and `state.json` written byte-identically to the Java-written `StatusFixtureTest` files. `CountingHttpGetTest.testLogLevelAppliesToLensOnly` tests `Main.configureLogging` and the JDK's own loggers: it is ported with `Main` (19.1).

## 18. Part 5b: page data and look-through session
- [x] 18.1 The page model classes that `PageData` reads, ported ahead of phase 6 (no HTML): `PageInput`, `PerformanceInput`, `PageFacts`, `LookThroughGrouping`, `LookThroughRefreshController`, `LookThroughDataStatus`, `LookThroughViewPresenter` and `FundRows` with their tests.
- [x] 18.2 `PageData`, `LookThroughAnalysis` and `LookThroughSession` with their tests: `NextPageTest` (3 of 3), `LookThroughAnalysisTest` (9 of 9) and `LookThroughSessionTest` (16 of 16) are ported; the 12 tests of `PageDataTest` move to 19.1, as each builds the page through `LensRun`. The writer is checked here against the number and key text of the Java code (`job/test/data/java_text_vectors.json`), against the pretty-printing of the golden files, and on a synthetic page input (`job/test/support/page_input_fixture.ts`); `job/test/support/golden.ts` compares page data with a golden file byte for byte, for 19.1 and 19.2.

## 19. Part 5c: the run, the commands and the gate
- [x] 19.1 `LensRun` and `Main` (the `lens` commands, arguments, exit statuses and logging) with the full-run tests, in `job/src/job/lens_run.ts` and `job/src/main.ts`; `deno task lens` runs them with `--allow-env=LENS_*,HOME,USERPROFILE,XDG_CACHE_HOME --allow-net --allow-read --allow-write` (the command reads only the names of the configuration, not the whole environment). The run writes `lens-data.json` and the new `index.html` (the template `web/build/index.html` with the page data embedded); the classic page is an injected seam (`ClassicPageWriter` in `job/src/job/page_seam.ts`, `Environment.classic`) that phase 6 plugs in, so until then a run writes none. Ported with every `@Test`: `PageDataTest` (12 of 12), `LensRunTest` (19 of 19), `PerformanceRunTest` (13 of 13), `BetScoreboardRunTest` (12 of 12), `UnchangedRunsTest` (8 of 8), `NetCashRunTest` (5 of 5), `RunsKeepResolutionsTest` (3 of 3), `GoldStoreTest` (3 of 3), `ExcessLevelRunTest` (2 of 2), `LargePortfolioTest` (1 of 1), `CountingHttpGetTest.testLogLevelAppliesToLensOnly` (the JDK loggers `javax.net.ssl` and `jdk.internal.httpclient.debug` are Java-only and are left out, with a comment) and `FakePpServerTest` (2 of 2), `DependencyRulesTest` (2 of 2: imports of `job/src` are its own modules, `node:` built-ins and `decimal.js`) and `FixturePrivacyTest` (1 of 1: the ISINs of `job/src`, `job/test`, `src/test` and `src/main`). Moves to phase 6 (the classic page `lens-classic.html` and `PageFigures`), each marked by a comment in the test: the classic page that `PageDataTest.testNewPageAndClassicPage`, `testStandardPortfolio` and `testPortfolioWithPerformance` read next to the data, the figures goldens `standard.figures.txt`, `performance.figures.txt` and `large.figures.sha256` and `PageDataTest.assertParity` (data against the figures of the classic page); in `LensRunTest` the signal badge, the banner element and its position, the budget element and its sentence, the figure `EUR 23,440.00` and the confirmation hint on the banner (each replaced by the same fact in `index.html`, `lens-data.json` or `status.json`); in `BetScoreboardRunTest` the wording of the card and its notes and `testCardTextHasNoRecommendationWords` on the classic card (replaced by the facts of `strategy.bets`, the labels and verdicts of its rows checked for the words); in `NetCashRunTest` the notes "Not shown: net cash of funds ..." and "includes net cash" and the chart rects (replaced by the net cash row, the status kind and explanation of the fund, and the non-negative coverage segments); in `ExcessLevelRunTest` the words of the levels and the scale figure in three views (replaced by the reading of the period and the tracking error); in `LargePortfolioTest` the size and element budget of the classic page, its `perf-data`, `variant`, `data-signal` and `data-zoom` markup and "Click to explore" (replaced by the schema, the fingerprints, the size of the page data and the counts of signals and rows). Whole classes that read only the classic page and so move with it: `GuidePageTest` (1), `PageSmokeTest` (9), `PerformancePageTest` (38) and `ReviewPageTest` (9).
- [x] 19.2 Gate: `lens-data.json` of the TypeScript job is byte-identical to `golden/standard.json` and `golden/performance.json` (`assertGoldenData`), the fingerprints of the large portfolio equal `golden/large.fingerprint.json` (`assertGoldenFingerprint`), and a run reads the cache and the status that the Java job wrote (`test/job/java_cache_gate_test.ts` with `recorded/run/`: the fingerprint of the Java run is accepted, so the unchanged portfolio is skipped; a changed price is recalculated from the stored compositions and profiles; the page data of a recalculation equals the Java run's byte for byte; no provider request for held data). Every Java test of the job outside `page/` has a counterpart in the test map except the 57 tests of the four classic-page classes of 19.1, which move to phase 6.

## 20. Part 6a: classic page building blocks
- [x] 20.1 `Html`, `Values`, `Texts` (whole), `Style`, `ChartColors`, `Views`, `LevelWords`, `DataQuality`, `LookThroughInputs`, `Charts`, `GrowthChart` and `TreemapLayout` in `job/src/page/`, with `StyleTest` (26 of 26), `ChartColorsTest` (3 of 3), `ChartsTest` (12 of 12), `DataQualityTest` (9 of 9), `GrowthChartTest` (3 of 3) and `TreemapLayoutTest` (6 of 6). `Values` was ported in 5b and needed nothing more. `texts.ts` and `style.ts` are generated from the compiled Java classes (every constant, and the style sheet line by line), so their bytes are Java's. The text that Java formats is pinned by `job/test/data/java_page_vectors.json`, written by running the Java classes: `String.format("%.1f")` (`java_format.ts`, half up on the shortest digits of the double; also checked against 1.5 million Java results), the cell bars, marks and layers of `Charts` over 13 domains, 14 growth charts, the words and scale of `LevelWords` over every level, the rectangles of `TreemapLayout` bit for bit, `Html`, `Views`, `ChartColors`, and the SHA-256 of every `Texts` constant and of the whole style sheet. Two small moves until their Java owners are ported: `Html.hint` (Java: `PageWriter.hint`, part 6c) and the section ids in `views.ts` (Java: `OverviewSection.ID` and so on, part 6b: the sections import them from there); `LevelWords.plainPoints` needs only the unsigned part of `PerformanceSection.points` and carries it. The first assertion of `StyleTest.testTouchScreens` reads `Script.JS` and is ported with the script (21.1).

## 21. Part 6b: classic page sections and scripts
- [x] 21.1 `OverviewSection`, `PerformanceSection`, `ReviewSection`, `StrategySection`, `Script`, `ViewScript` and `PerformanceScript` with their tests (`CashShareTest`, `ExcessLevelPageTest`, `GoldLineTest`, `PageViewsTest`, `StrategyEvidenceTest`, `PageLogicTest`). Ported to `job/src/page/` with `CashShareTest` (2 of 2), `ExcessLevelPageTest` (12 of 12), `GoldLineTest` (3 of 3), `PageViewsTest` (3 of 3, one more assertion on the anchor ids), `StrategyEvidenceTest` (3 of 3) and `PageLogicTest` (19 of 19, the page script runs in Deno), and the first assertion of `StyleTest.testTouchScreens`. The script constants are generated from the compiled Java classes (`script.ts`, `view_script.ts`, `performance_script.ts`), so their bytes are Java's; `script.ts` ends before `GuideScript.JS` (`JS_WITHOUT_GUIDE`, `scriptWith`), which belongs to part 6c. `JavaVectorsTest` now also pins the script parts (SHA-256 and length) and the HTML of the four sections on 14 synthetic cases (`SectionFixtures.java`, mirrored by `job/test/support/section_fixtures.ts`): all 56 texts are equal byte for byte. Two small helpers taken from part 6c: `guide_marks.ts` (`Guide.MARKS` and `Guide.markTerms`, which depend only on `Texts`) and `performance_format.ts` (the static formats of `PerformanceSection`, shared with `ReviewSection` and `LevelWords` so the modules form no cycle).

## 22. Part 6c: guide, page writer and the classic gate
- [x] 22.1 `Guide`, `GuideTexts`, `GuideScript` and `PageWriter` in `job/src/page/` (`guide_texts.ts` and `guide_script.ts` are generated from the compiled Java classes, so their bytes are Java's), plugged into the run's classic page seam (`CLASSIC_WRITER` in `page_seam.ts`): a run writes `lens-classic.html` beside the new `index.html`, and `index.html` itself where the build has no new page. Ported with every `@Test`: `GuideTest` (13 of 13), `GuidePageTest` (1 of 1), `PageSmokeTest` (9 of 9), `PerformancePageTest` (38 of 38), `ReviewPageTest` (9 of 9), `TreemapParityTest` (2 of 2) and `PerformanceTableParityTest` (2 of 2); the page script of the two parity tests runs in Deno with `new Function` where Java runs Node.js. `PageFigures` is in `job/test/support/page_figures.ts` (with `assertParity` and its known gaps), `GoldenFiles.assertText` and `hash` in `golden.ts`, and the helpers the classic-page tests share in `page_run.ts` and `xml_check.ts`. The classic-page assertions that phase 5 moved here are restored: `PageDataTest` (the classic page, the figures goldens `standard.figures.txt` and `performance.figures.txt`, `assertParity`), `LargePortfolioTest` (`large.figures.sha256`, the size and element budget, `perf-data`, the variants, the signals, the merged tile label), `LensRunTest` (badge, banner and its position, budget, `EUR 23,440.00`), `BetScoreboardRunTest` (the wording of the card and its notes, the recommendation words), `NetCashRunTest` (the notes, the rejection, the chart rects) and `ExcessLevelRunTest` (the words of the levels and the scale figure in three views); the checks on `lens-data.json` that phase 5 added stay beside them. The page's `BigDecimal` text (`data-v`, the `data-direct`, `data-indirect` and `data-total` of the groups, revenue fractions) needs the scale of a decimal, so `Dec` in `core/decimal.ts` now tracks it (`big_scale.ts`: `scaleOf`, `withScale`, `toPlainString`), including the scale of `divide(MathContext)`; decimals read from JSON and from PP carry the scale of their text.
- [x] 22.2 Gate: the TypeScript job writes `lens-classic.html` byte-identical to the Java job on the two golden portfolios (SHA-256 and length in `job/test/data/java_page_vectors.json`, written by `JavaVectorsTest`; `test/job/classic_page_gate_test.ts` compares them), the figures of the TypeScript pages equal the golden files `standard.figures.txt`, `performance.figures.txt` and `large.figures.sha256`, and every Java test has a TypeScript counterpart in the test map except the two generator methods of `JavaVectorsTest` (`textVectorsAreCurrent` and `pageVectorsAreCurrent`), which write and check the vectors and so exist only on the Java side.

## 23. Part 7a: releases ship the TypeScript job
- [x] 23.1 `deno task compile` builds the executable for one target with the version of the release (`VERSION` in `job/src/version.ts`) and the new page (`web/build/index.html`) compiled in; the executable runs `check` and `run` with the permissions of `deno task lens` and no prompt. `job/scripts/compile.ts` (`deno task compile --target <triple> --version <version> --output <path>`) compiles `src/main.ts` with the permissions of `deno task lens` plus `--no-prompt`, `--include ../web/build/index.html`, and `VERSION` set for the build (`src/version.ts` is restored afterwards, default `dev`); it fails when the web build is missing. Argument, version and permission checks are in `test/scripts/scripts_test.ts`. Not verified here: the sandbox blocks the download of the `denort` runtime (`dl.deno.land`), so no executable was built; the dry run of 23.5 shows that the compiled `newPageTemplate()` finds the page.
- [x] 23.2 The release workflow builds the archives of D9 for the five targets of D1, runs the TypeScript suite before it, checks each executable on a runner of its platform where GitHub offers one (`check` without configuration exits 64, the version is the release's), and publishes them; the release notes no longer ask for Java. `release.yml` builds the page, runs `check`, `test`, `coverage` and `up-to-date` of `job/`, compiles the five targets, archives them as `portfolio-lens-<version>-<target>.tar.gz` with `.sha256`, checks the Linux x64 executable (exit 64, `PortfolioLens/<version>` inside), and a `verify` matrix runs `check` on Linux arm64, macOS arm64 and Windows (x64 macOS: `file` only). The release job needs `plan`, `build` and `verify` and its notes no longer ask for Java. `ci.yml` runs the third-party check in the `job` job, since only that job has Deno. A run of the Linux x64 executable against the fake PP server (`job/scripts/smoke-executable.ts`) checks that it writes both pages, so the new page is compiled in, and logs the release's version.
- [x] 23.3 `release/THIRD-PARTY.md` lists what the executable carries (the Deno runtime and the npm and JSR packages of `job/src`), and `scripts/third-party-check.sh` compares the list with the module graph of `job/src/main.ts`. `release/THIRD-PARTY.md` lists the Deno runtime and `decimal.js@10.6.0`; `scripts/third-party-check.sh` compares the list with the npm and JSR modules of `deno info --json job/src/main.ts` (the test uses a synthetic JSON).
- [x] 23.4 Docs: `README.md`, `docs/releases.md`, `docs/configuration.md` and `docs/development.md` describe the executables (no Java needed; macOS quarantine of an unsigned download); the "Releases" heading stays. `README.md`, `docs/releases.md`, `docs/configuration.md` and `docs/development.md` describe the executables, the five archives and the macOS quarantine; `AGENTS.md` Stack table has a Deno line.
- [ ] 23.5 Gate: a dry run of the release workflow on the branch builds all archives; the user runs the Java job and the executable side by side on the real portfolio, each with its own copy of the cache, output in `scratch/` only, and the files are equal. Commit type `feat!` (version 2.0.0).

## 24. Part 7b: Java removed
- [ ] 24.1 The Java code, its tests, `pom.xml` and the Maven CI jobs are removed; the schema, recorded fixtures and golden files move under `job/` and `web/` reads them there; the Java-written vectors stay as fixed test data.
- [ ] 24.2 The dev image, `scripts/dev.sh`, CI and the required checks of the branch ruleset run the TypeScript suite only (the user changes the ruleset); `AGENTS.md` (rules 8 and 10, commands, tests, stack) names the TypeScript files of the classic page.
- [ ] 24.3 Gate: the test map has no Java test left without a counterpart, and CI runs the TypeScript suite only. Commit type `build` (no release).

## 25. Archive
- [ ] 25.1 Sync the `job-port` spec and archive the change.

