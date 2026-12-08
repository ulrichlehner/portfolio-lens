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
- [ ] 19.1 `LensRun` and `Main` (the `lens` commands and exit statuses) with the full-run tests (the 12 tests of `PageDataTest`: they build the page through `LensRun` and the fake PP and provider servers, and `testNewPageAndClassicPage`, `testStandardPortfolio` and `testPortfolioWithPerformance` also read the classic page and `PageFigures`, which follow in phase 6; `LensRunTest`, `PerformanceRunTest`, `BetScoreboardRunTest`, `UnchangedRunsTest`, `NetCashRunTest`, `RunsKeepResolutionsTest`, `GoldStoreTest`, `ExcessLevelRunTest`, `LargePortfolioTest`); the run writes `lens-data.json` and the new page (the classic page follows in phase 6).
- [ ] 19.2 Gate: the TypeScript job writes byte-identical `lens-data.json` on every golden file and the large portfolio, reads a cache the Java job wrote, and every Java test of the job outside `page/` has a TypeScript counterpart in the test map.
