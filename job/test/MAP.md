# Test map

Every Java test and the TypeScript test that ports it (change port-job-to-typescript). The Java tests are gone from
the repository; this is the frozen record of them, written on the day the Java code was removed. `deno task map` checks
that every test listed here still has its counterpart in `test/`, named `<JavaTestClass>.<method>`. The only tests
without one are the two generators of the Java vectors (`JavaVectorsTest`), which need the Java code.

Ported: 949 of 951 Java tests.

## io.portfoliolens.DependencyRulesTest

| Java test | TypeScript |
| --- | --- |
| testCoreUsesOnlyJdkGsonAndLens | test/meta/dependency_rules_test.ts |
| testNoPortfolioPerformanceEclipseOrApacheCode | test/meta/dependency_rules_test.ts |

## io.portfoliolens.FixturePrivacyTest

| Java test | TypeScript |
| --- | --- |
| testOnlyPublicOrInventedIsins | test/meta/fixture_privacy_test.ts |

## io.portfoliolens.core.BenchmarkAccountTest

| Java test | TypeScript |
| --- | --- |
| testSaleReinvested | test/core/benchmark_account_test.ts |
| testHoldingTheBenchmarkFundComparesEven | test/core/benchmark_account_test.ts |
| testSaleAboveTheAccount | test/core/benchmark_account_test.ts |
| testAverageCapital | test/core/benchmark_account_test.ts |
| testDividendTakenOut | test/core/benchmark_account_test.ts |
| testFlowWithoutPriceLeavesTheAccountUndefined | test/core/benchmark_account_test.ts |
| testAccountsAdd | test/core/benchmark_account_test.ts |

## io.portfoliolens.core.BenchmarkComparisonTest

| Java test | TypeScript |
| --- | --- |
| testPortfolioAheadBy1Point5Points | test/core/benchmark_comparison_test.ts |
| testPositionBoughtDuringThePeriodUsesTheDayBeforeThePurchase | test/core/benchmark_comparison_test.ts |
| testLotCarriedIntoThePeriodStartsAtTheOpeningDate | test/core/benchmark_comparison_test.ts |
| testWindowBeforeHistoryIsNotAvailableAndNeverZero | test/core/benchmark_comparison_test.ts |
| testOneUndefinedLotMakesTheMoneyExcessPartial | test/core/benchmark_comparison_test.ts |
| testOpenLotBehindTheBenchmark | test/core/benchmark_comparison_test.ts |
| testShortHoldingAndLeftOutLots | test/core/benchmark_comparison_test.ts |
| testOpenLotWithoutBenchmarkReturn | test/core/benchmark_comparison_test.ts |
| testMoneyExcessIsBeforeTaxes | test/core/benchmark_comparison_test.ts |
| testPortfolioBeforeTaxesAgainstTheMirroredAccount | test/core/benchmark_comparison_test.ts |
| testInstrumentWithAPurchaseWithoutValueDoesNotCount | test/core/benchmark_comparison_test.ts |
| testDividendTakenOut | test/core/benchmark_comparison_test.ts |
| testDepositKeptInCashChangesNothing | test/core/benchmark_comparison_test.ts |
| testNoInstrumentComparedHasNoPortfolioComparison | test/core/benchmark_comparison_test.ts |
| testAfterTaxesOnTheLiquidationBasis | test/core/benchmark_comparison_test.ts |
| testTaxRateFromBookingsSetOrNone | test/core/tax_rate_test.ts |
| testPeriodExcessIsBeforeTaxes | test/core/benchmark_comparison_test.ts |
| testMonthlyReturnsDecideThePeriod | test/core/benchmark_comparison_test.ts |
| testInstrumentExcessIsBeforeTaxes | test/core/benchmark_comparison_test.ts |
| testTaxStepFromBeforeToAfterTaxes | test/core/benchmark_comparison_test.ts |

## io.portfoliolens.core.BenchmarkPricesTest

| Java test | TypeScript |
| --- | --- |
| testWeekendOpeningUsesFriday | test/core/benchmark_prices_test.ts |
| testWindowBeforeHistoryIsUndefined | test/core/benchmark_prices_test.ts |
| testPriceOlderThanSevenDaysIsUndefined | test/core/benchmark_prices_test.ts |
| testConversionUsesTheRateOfThePriceDay | test/core/benchmark_prices_test.ts |
| testMissingRateIsUndefined | test/core/benchmark_prices_test.ts |
| testLastPriceDate | test/core/benchmark_prices_test.ts |

## io.portfoliolens.core.BetScoreboardTest

| Java test | TypeScript |
| --- | --- |
| testCoreAndTwoBets | test/core/bet_scoreboard_test.ts |
| testLeadFigures | test/core/bet_scoreboard_test.ts |
| testNoBets | test/core/bet_scoreboard_test.ts |
| testSoldBet | test/core/bet_scoreboard_test.ts |
| testExcessPerYear | test/core/bet_scoreboard_test.ts |
| testRowHeldUnderAYearShowsNoExcessPerYear | test/core/bet_scoreboard_test.ts |
| testNoCapitalMeansNoExcessPerYear | test/core/bet_scoreboard_test.ts |
| testGroupedInstrumentsAreOneRowWithTheSum | test/core/bet_scoreboard_test.ts |
| testTotalEqualsTheLeadCardFigure | test/core/bet_scoreboard_test.ts |
| testInstrumentLeftOutIsInNoRowAndTheCardKnowsWhy | test/core/bet_scoreboard_test.ts |
| testNothingComparedMeansNoCard | test/core/bet_scoreboard_test.ts |
| testLargeGapShortHistory | test/core/bet_scoreboard_test.ts |
| testConsistentWithLuck | test/core/bet_scoreboard_test.ts |
| testDistinguishable | test/core/bet_scoreboard_test.ts |
| testRowsWithoutInstrumentReturnsHaveNoMonths | test/core/bet_scoreboard_test.ts |
| testMonthsOfAGroupFromTheIntervals | test/core/bet_scoreboard_test.ts |

## io.portfoliolens.core.BetSplitTest

| Java test | TypeScript |
| --- | --- |
| testBroadFundIsCore | test/core/bet_split_test.ts |
| testRegionFundIsABet | test/core/bet_split_test.ts |
| testHalfSharedIsCore | test/core/bet_split_test.ts |
| testSingleShareIsABet | test/core/bet_split_test.ts |
| testFundWithoutCompositionIsABetAndCounted | test/core/bet_split_test.ts |
| testNoBenchmarkCompositionMakesEveryFundABet | test/core/bet_split_test.ts |
| testBenchmarkFundItselfIsCore | test/core/bet_split_test.ts |
| testNamedCoreReplacesTheMeasure | test/core/bet_split_test.ts |
| testNamedCoreIgnoresAnIsinNoInstrumentCarries | test/core/bet_split_test.ts |
| testTwoFundsInOneBet | test/core/bet_split_test.ts |
| testInstrumentWithoutIsinIsABet | test/core/bet_split_test.ts |

## io.portfoliolens.core.CompanyAttributesTest

| Java test | TypeScript |
| --- | --- |
| testCountryNamesMapToIsoCodesAndUnmappedNamesAreUnknown | test/core/company_attributes_test.ts |
| testIsinPrefixGivesCountryOnlyForAssignedCodes | test/core/company_attributes_test.ts |
| testRegisterCountryWinsOverProfileAndIsin | test/core/company_attributes_test.ts |
| testProfileCountryIsUsedWithoutRegisterHeadquarters | test/core/company_attributes_test.ts |
| testIsinPrefixIsTheLastResortAndOtherAttributesStayUnknown | test/core/company_attributes_test.ts |
| testInvalidCodesAreRejected | test/core/company_attributes_test.ts |

## io.portfoliolens.core.CompanyEnrichmentCacheTest

| Java test | TypeScript |
| --- | --- |
| testRegisterAndPermittedProfilesRoundTripIncludingNotFound | test/core/company_enrichment_cache_test.ts |
| testUnverifiedProfilesStayInMemoryWhileRegisterIsStored | test/core/company_enrichment_cache_test.ts |
| testWithdrawalDeletesProfilesKeepsRegisterAndStaleRequestsCannotStore | test/core/company_enrichment_cache_test.ts |
| testMaximumAgeExpiresProfilesAndCorruptFilesAreDropped | test/core/company_enrichment_cache_test.ts |
| testWithoutDirectoryEverythingStaysInMemory | test/core/company_enrichment_cache_test.ts |
| testRevenueRoundTripWithdrawalAndSessionOnly | test/core/company_enrichment_cache_test.ts |
| testRevenueFollowsMaximumAge | test/core/company_enrichment_cache_test.ts |

## io.portfoliolens.core.CompanyEnrichmentProgressTest

| Java test | TypeScript |
| --- | --- |
| testProfilesDoNotWaitForTheRegister | test/core/company_enrichment_progress_test.ts |
| testAnswersAreVisibleAtOnceAndStoredIncrementally | test/core/company_enrichment_progress_test.ts |
| testRegisterIsLimitedToTheLargestCompaniesWithoutProfiles | test/core/company_enrichment_progress_test.ts |
| testRegisterScopeCoversTheLargestCompanies | test/core/company_enrichment_progress_test.ts |
| testSnapshotCarriesTheRegisterEntity | test/core/company_enrichment_progress_test.ts |
| testUnreachableProviderBacksOffAndCompaniesBecomeUnknown | test/core/company_enrichment_progress_test.ts |
| testRateLimitedRegisterDoesNotStopProfiles | test/core/company_enrichment_progress_test.ts |
| testStopEndsThePassAndKeepsTheAnswers | test/core/company_enrichment_progress_test.ts |
| testStopInterruptsAWaitingRequest | test/core/company_enrichment_progress_test.ts |
| testIndividualFailuresAreRememberedPerCompany | test/core/company_enrichment_progress_test.ts |

## io.portfoliolens.core.CompanyEnrichmentServiceTest

| Java test | TypeScript |
| --- | --- |
| testLargestCompaniesFirstWithinBudgetAndRestIsUnknownUntilTheBudgetIsBack | test/core/company_enrichment_service_test.ts |
| testCachedAnswersAreNotRequestedAgainUntilThirtyDays | test/core/company_enrichment_service_test.ts |
| testRegisterIsScopedWinsCountryAndCanBeSwitchedOff | test/core/company_enrichment_service_test.ts |
| testCompaniesAreNotPendingWithoutProfileAccess | test/core/company_enrichment_service_test.ts |
| testProviderFailureIsRecordedInTheSharedBudgetAndStopsThePass | test/core/company_enrichment_service_test.ts |
| testRestartWithStoredDataNeedsNoRequests | test/core/company_enrichment_service_test.ts |

## io.portfoliolens.core.CompanyRevenueEnrichmentTest

| Java test | TypeScript |
| --- | --- |
| testRevenueFollowsProfilesInOrderOfValueWithinBudget | test/core/company_revenue_enrichment_test.ts |
| testRevenueLeavesRoomForTheProfilesOfLaterChunks | test/core/company_revenue_enrichment_test.ts |
| testRevenueIsCachedForNinetyDaysAndNotFoundToo | test/core/company_revenue_enrichment_test.ts |
| testAFailingCompanyIsSkippedAndRepeatedFailuresStopThePass | test/core/company_revenue_enrichment_test.ts |
| testRestartWithinNinetyDaysNeedsNoRequestsAndWithdrawalKeepsSessionData | test/core/company_revenue_enrichment_test.ts |
| testServiceWithoutRevenueSourceReportsNoRevenue | test/core/company_revenue_enrichment_test.ts |

## io.portfoliolens.core.ComparisonDateTest

| Java test | TypeScript |
| --- | --- |
| runDuringTheDayEndsOnTheNewestPriceDay | test/core/comparison_date_test.ts |
| pricesOfTheRunDayKeepTheValuationDate | test/core/comparison_date_test.ts |
| weekendRunEndsOnFriday | test/core/comparison_date_test.ts |
| olderGoldHoldsTheDateBack | test/core/comparison_date_test.ts |
| staleGoldDoesNotCount | test/core/comparison_date_test.ts |
| staleBenchmarkDoesNotCount | test/core/comparison_date_test.ts |
| withoutBenchmarkPricesTheValuationDate | test/core/comparison_date_test.ts |
| priceAfterTheValuationDateDoesNotMoveIt | test/core/comparison_date_test.ts |

## io.portfoliolens.core.ComparisonStartTest

| Java test | TypeScript |
| --- | --- |
| tradesBeforeTheHistoryStartOnTheFirstPriceDay | test/core/comparison_start_test.ts |
| tradesWithinTheHistoryKeepTheirOpening | test/core/comparison_start_test.ts |
| aShorterGoldHistoryMovesTheStart | test/core/comparison_start_test.ts |
| aFirstPriceOneDayAfterTheOpeningStillMovesTheStart | test/core/comparison_start_test.ts |
| noBenchmarkNoStart | test/core/comparison_start_test.ts |
| noDayLeftNoStart | test/core/comparison_start_test.ts |

## io.portfoliolens.core.CompositionCacheFixtureTest

| Java test | TypeScript |
| --- | --- |
| testRecordedCacheEqualsWhatTheStoreWrites | test/core/composition_cache_compat_test.ts |

## io.portfoliolens.core.CompositionPersistencePolicyTest

| Java test | TypeScript |
| --- | --- |
| permittedAbsentDefaultsPersistent | test/core/composition_persistence_policy_test.ts |
| permittedOptOutSessionOnly | test/core/composition_persistence_policy_test.ts |
| prohibitedPreferenceOnSessionOnly | test/core/composition_persistence_policy_test.ts |
| unverifiedPreferenceOnSessionOnly | test/core/composition_persistence_policy_test.ts |
| unverifiedPreferenceExplicitTrueFalseSessionOnly | test/core/composition_persistence_policy_test.ts |
| effectiveModeConsistentWithDetail | test/core/composition_persistence_policy_test.ts |

## io.portfoliolens.core.CompositionPersistencePreferencesTest

| Java test | TypeScript |
| --- | --- |
| absentReturnsEmpty | test/core/composition_persistence_preferences_test.ts |
| setGetRoundTrip | test/core/composition_persistence_preferences_test.ts |
| localStorageConfirmationDefaultsOffAndIsPerAccount | test/core/composition_persistence_preferences_test.ts |
| oneListenerNotificationPerChange | test/core/composition_persistence_preferences_test.ts |
| perAccountIsolation | test/core/composition_persistence_preferences_test.ts |
| bindAppliesConfigureAndClosedHandleStopsNotifications | test/core/composition_persistence_preferences_test.ts |
| bindingWhileDisabledCreatesNoDirectory | test/core/composition_persistence_preferences_test.ts |

## io.portfoliolens.core.CompositionRefreshCoordinatorTest

| Java test | TypeScript |
| --- | --- |
| testDuplicateConstituentsShareResolutionAndKeepSourceLabels | test/core/composition_refresh_coordinator_test.ts |
| testKnownAnswersOfOverlappingFundsNeedNoBudget | test/core/composition_refresh_coordinator_test.ts |
| testLookupReleasesTheUnusedPartOfItsReservation | test/core/composition_refresh_coordinator_test.ts |
| testAuthenticationFailureStopsReservedClassificationWork | test/core/composition_refresh_coordinator_test.ts |
| testConstructionReadAndRedrawNeverScheduleRequests | test/core/composition_refresh_coordinator_test.ts |
| testCoalescesLabelsAndManualWithAutomaticButNotAccounts | test/core/composition_refresh_coordinator_test.ts |
| testCoalescesWhileProviderIsExecuting | test/core/composition_refresh_coordinator_test.ts |
| testRollingCadenceIncludesFailedAndManualAttempts | test/core/composition_refresh_coordinator_test.ts |
| testManualRefreshCannotBypassRetryAfterOrTransientBackoff | test/core/composition_refresh_coordinator_test.ts |
| testAuthAndEntitlementRequireActualConfigurationChange | test/core/composition_refresh_coordinator_test.ts |
| testQueuedWorkRechecksProviderBackoff | test/core/composition_refresh_coordinator_test.ts |
| testMissingInstrumentDoesNotDelayOtherFunds | test/core/composition_refresh_coordinator_test.ts |
| testFailureAndInvalidSnapshotsKeepPriorUsableDataAndDates | test/core/composition_refresh_coordinator_test.ts |
| testEnrichmentIsBoundedAndSharesCompositionBudget | test/core/composition_refresh_coordinator_test.ts |
| testEnrichmentRunsConcurrentlyWithinLookupCapAndKeepsRowOrder | test/core/composition_refresh_coordinator_test.ts |
| testCloseSkipsQueuedClassificationAndDiscardsRefresh | test/core/composition_refresh_coordinator_test.ts |
| testEnrichmentAuthenticationFailureSuspendsFurtherLookupsAndRefresh | test/core/composition_refresh_coordinator_test.ts |
| testEnrichmentRetryAfterIsSharedWithOtherAccounts | test/core/composition_refresh_coordinator_test.ts |
| testDuplicateRowsDoNotMultiplyUnsuccessfulEnrichment | test/core/composition_refresh_coordinator_test.ts |
| testUnexpectedProviderFailureIsSanitizedAndDoesNotSpin | test/core/composition_refresh_coordinator_test.ts |
| testWrongAccountSnapshotCannotCrossAccountBoundary | test/core/composition_refresh_coordinator_test.ts |
| testCloseCancelsQueuedWorkAndDiscardsLateCompletion | test/core/composition_refresh_coordinator_test.ts |
| testBoundedQueueAndExecutorRejectionDoNotConsumeQuotaOrCadence | test/core/composition_refresh_coordinator_test.ts |
| testUnverifiedCompositionIsKeptForDisplayButNeverAsUsable | test/core/composition_refresh_coordinator_test.ts |
| testConfigurationChangeInvalidatesQueuedAndLateResponses | test/core/composition_refresh_coordinator_test.ts |

## io.portfoliolens.core.CompositionRequestBudgetTest

| Java test | TypeScript |
| --- | --- |
| testWeightedProviderWideRollingAllowance | test/core/composition_request_budget_test.ts |
| testRetryAfterProtectsAllAccountsAndCannotBeShortened | test/core/composition_request_budget_test.ts |
| testAuthenticationAndEntitlementSuspensionIsAccountLocal | test/core/composition_request_budget_test.ts |
| testMissingOrExpiredRetryAfterUsesPositiveFallback | test/core/composition_request_budget_test.ts |
| testClockRollbackDoesNotRestoreQuota | test/core/composition_request_budget_test.ts |
| testUnknownOrInsufficientAllowanceDoesNotInventQuota | test/core/composition_request_budget_test.ts |
| testUnusedReservationIsReleasedFromTheOldestCharges | test/core/composition_request_budget_test.ts |
| testHeadroomKeepsUnitsForOtherRequests | test/core/composition_request_budget_test.ts |

## io.portfoliolens.core.CompositionStorePreferenceToggleTest

| Java test | TypeScript |
| --- | --- |
| toggleOffDeletesOnlyAffectedAccountAndOtherAccountSurvivesRestart | test/core/composition_store_preference_toggle_test.ts |
| pendingTicketCannotWriteAfterToggleOff | test/core/composition_store_preference_toggle_test.ts |
| reEnableWritesNothingRetroactivelyButLaterRefreshPersists | test/core/composition_store_preference_toggle_test.ts |
| preferenceOnWhilePolicyUnverifiedWritesNothingAndCreatesNoDirectory | test/core/composition_store_preference_toggle_test.ts |

## io.portfoliolens.core.CompositionStoreTest

| Java test | TypeScript |
| --- | --- |
| syntheticProviderProducesIdenticalValidationAndEngineResultsInBothModes | test/core/composition_store_test.ts |
| restartOfflineLoadsOriginalProvenanceAndNoSessionDataSurvives | test/core/composition_store_test.ts |
| providerWeightsWithoutDeclaredSemanticsArePersistedAndStayUnverified | test/core/composition_store_test.ts |
| failedInvalidEmptyAndMismatchedRefreshesNeverReplaceGoodData | test/core/composition_store_test.ts |
| validatedReplacementIsAtomicAndLeavesNoStagingFiles | test/core/composition_store_test.ts |
| interruptedStagingIsRemovedWithoutReplacingLastCommittedSnapshot | test/core/composition_store_test.ts |
| portableStoreWorksWithoutSecureDirectoryStreamsOrPosixPermissions | test/core/composition_store_test.ts |
| unsupportedAtomicMovePreservesOldRecordAndFallsBackToSession | test/core/composition_store_test.ts |
| ownedLookingDirectoryIsNeverDeletedAsACacheFile | test/core/composition_store_test.ts |
| failedDiskReplacementKeepsSessionResultAndPriorFile | test/core/composition_store_test.ts |
| retentionExpiresAtOriginalRetrievalBoundaryEvenOnFailedRefresh | test/core/composition_store_test.ts |
| startupAndReducedRetentionDeleteExpiredEntriesAcrossAccount | test/core/composition_store_test.ts |
| withdrawalAndReenableInvalidatePendingWritesButPreserveMemory | test/core/composition_store_test.ts |
| optOutAndExplicitDeletionInvalidatePendingWrites | test/core/composition_store_test.ts |
| unknownPermissionNeverWritesEvenWithEnabledPreference | test/core/composition_store_test.ts |
| accountProviderAndFundIsolationUseHashedPaths | test/core/composition_store_test.ts |
| corruptChecksumSchemaAndValidationVersionsAreDiscardedOnRestart | test/core/composition_store_test.ts |
| wrongIdentityAndInvalidDataInOtherwiseValidEnvelopeAreDiscarded | test/core/composition_store_test.ts |
| futureRetrievalAndExtremeWeightsAreRejectedEqually | test/core/composition_store_test.ts |
| symlinkDirectoryAndRecordNeverReadOrModifyTargets | test/core/composition_store_test.ts |
| normalizedTraversalIsRejectedAndConstructorDoesNotCreateDirectory | test/core/composition_store_test.ts |
| latestRefreshWinsAndClosedOrReusedTicketsCannotWrite | test/core/composition_store_test.ts |
| boundedCodecRejectsOversizedCountsAndTruncation | test/core/composition_store_test.ts |
| duplicateRowsDecimalTextAndAllProvenanceDatesRoundTripWithoutNormalization | test/core/composition_store_test.ts |
| classificationEvidenceSurvivesRestartIncludingEmptyAnswers | test/core/composition_store_test.ts |
| classificationEvidenceFollowsPolicyWithdrawalAndGeneration | test/core/composition_store_test.ts |
| classificationEvidenceExpiresAndCorruptRecordsAreDropped | test/core/composition_store_test.ts |
| unverifiedAccountNeverStoresClassificationEvidence | test/core/composition_store_test.ts |
| evidenceCodecRoundTripsAllAssertions | test/core/composition_store_test.ts |
| answerWithoutCompositionIsStoredAndFollowsWithdrawalAndExpiry | test/core/composition_store_test.ts |
| sessionCloseDiscardsMemoryAndTicketsBelongToExactlyOneStore | test/core/composition_store_test.ts |
| withdrawalSynchronizesWithCommitAndThenDeletesItsPublishedData | test/core/composition_store_test.ts |

## io.portfoliolens.core.CompositionValidatorTest

| Java test | TypeScript |
| --- | --- |
| testArithmeticAcceptanceKeepsUnknownSemanticsUnverified | test/core/composition_validator_test.ts |
| testVerifiedSemanticsAreReportedIndependentlyOfArithmetic | test/core/composition_validator_test.ts |
| testArithmeticRejectsMissingAndNegativeWeightsRegardlessOfSemantics | test/core/composition_validator_test.ts |
| testPartialFractionsAreNotNormalized | test/core/composition_validator_test.ts |
| testTiniestPositiveShortfallIsRetainedExactly | test/core/composition_validator_test.ts |
| testDecimalAdditionZeroAndScientificNotationAreExact | test/core/composition_validator_test.ts |
| testDuplicatesStayOrderedAndContributeSeparately | test/core/composition_validator_test.ts |
| testNormalizedTopHoldingsAndUnknownDenominatorAreRejectedEvenAtOne | test/core/composition_validator_test.ts |
| testUnsupportedExposureSemanticsAreRejectedWithoutDeduplicating | test/core/composition_validator_test.ts |
| testMissingMalformedAndNonfiniteWeightsRejectWholeSnapshot | test/core/composition_validator_test.ts |
| testNegativeRowsAreNotDroppedEvenWhenSumIsOne | test/core/composition_validator_test.ts |
| testOverfullTotalsAreRejectedWithoutToleranceOrNormalization | test/core/composition_validator_test.ts |
| testProviderRoundingExcessIsAcceptedWithoutNormalization | test/core/composition_validator_test.ts |
| testAllProblemsRemainAvailableForDiagnostics | test/core/composition_validator_test.ts |
| testEmptyRowsLeaveEntireNavUnresolved | test/core/composition_validator_test.ts |
| testCompletenessDeclarationCannotHideShortfall | test/core/composition_validator_test.ts |
| testReconciledSumDoesNotEstablishCompletenessOrIdentity | test/core/composition_validator_test.ts |
| testNegativeRowsWithoutIdentifierAreNettedIntoOneUnresolvedRow | test/core/composition_validator_test.ts |
| testNettedRowUsesLargestPositiveRowWithoutIdentifier | test/core/composition_validator_test.ts |
| testRowsWithoutIdentifierStaySeparateWithoutNegativeRow | test/core/composition_validator_test.ts |
| testSmallNegativeNetWithoutIdentifierIsNetCash | test/core/composition_validator_test.ts |
| testIdentifiedRowsAboveOneBalancedByNetCash | test/core/composition_validator_test.ts |
| testNetCashAtTheLimitIsUsable | test/core/composition_validator_test.ts |
| testNegativeNetBeyondTheLimitRejects | test/core/composition_validator_test.ts |
| testRoundingExcessWithNetCashReconcilesToOne | test/core/composition_validator_test.ts |
| testNegativeIdentifiedRowRejectsEvenIfRowsWithoutIdentifierCouldAbsorbIt | test/core/composition_validator_test.ts |
| testNettingDoesNotHideOverfullTotal | test/core/composition_validator_test.ts |
| testNettingKeepsMissingWeightFatal | test/core/composition_validator_test.ts |
| testZeroNetWithoutIdentifierLeavesNoNettedRow | test/core/composition_validator_test.ts |
| testNettedRowsTakePartInRoundingExcessCorrection | test/core/composition_validator_test.ts |
| testOnlyNettingAndNetCashDiagnosticsAreNotFatal | test/core/composition_validator_test.ts |

## io.portfoliolens.core.ExcessLevelTest

| Java test | TypeScript |
| --- | --- |
| testOneYear | test/core/excess_level_test.ts |
| testFourYears | test/core/excess_level_test.ts |
| testShortHistoryHasNoUsualSwing | test/core/excess_level_test.ts |
| testAboutLevel | test/core/excess_level_test.ts |
| testWithinTheUsualSwings | test/core/excess_level_test.ts |
| testClearlyAhead | test/core/excess_level_test.ts |
| testOnTheBoundary | test/core/excess_level_test.ts |
| testNoGapIsAboutLevelAndNoTrackingErrorGivesNoSwing | test/core/excess_level_test.ts |
| testTheReadingCarriesTheSizeInUsualSwings | test/core/excess_level_test.ts |

## io.portfoliolens.core.FundOverlapTest

| Java test | TypeScript |
| --- | --- |
| testSumOfSmallerWeightsAndSharedCount | test/core/fund_overlap_test.ts |
| testFundWithoutCompositionIsExcluded | test/core/fund_overlap_test.ts |
| testNestedFundCountsForTheHeldFundAndDirectHoldingsAreIgnored | test/core/fund_overlap_test.ts |
| testDisjointFundsAndSingleFund | test/core/fund_overlap_test.ts |

## io.portfoliolens.core.InstrumentResolverTest

| Java test | TypeScript |
| --- | --- |
| testSameNameDoesNotMatchDifferentInstruments | test/core/instrument_resolver_test.ts |
| testMissingIdentifiersNeverUseLabelLookup | test/core/instrument_resolver_test.ts |
| testBlankIdentifiersRemainMissing | test/core/instrument_resolver_test.ts |
| testIdentifiersAreScopedByNamespace | test/core/instrument_resolver_test.ts |
| testIsinAndCompanyDoNotProveEquity | test/core/instrument_resolver_test.ts |
| testKnownEquityWithoutCompanyIsUngrouped | test/core/instrument_resolver_test.ts |
| testShareClassesRemainDistinctUntilExplicitCompanyEvidence | test/core/instrument_resolver_test.ts |
| testDepositaryReceiptNeedsExplicitUnderlyingCompanyEvidence | test/core/instrument_resolver_test.ts |
| testAmbiguousIdentityDoesNotChooseFirstCandidate | test/core/instrument_resolver_test.ts |
| testConflictingAliasCannotBeIgnored | test/core/instrument_resolver_test.ts |
| testConflictingClassificationIsUnresolved | test/core/instrument_resolver_test.ts |
| testConflictingCompaniesLeaveKnownEquityUngrouped | test/core/instrument_resolver_test.ts |
| testCashOtherAndNestedFundsAreDistinct | test/core/instrument_resolver_test.ts |
| testOneBudgetAdmittedLookupCanResolveMissingIsinUsingProviderIdentifier | test/core/instrument_resolver_test.ts |
| testLookupCanEnrichClassificationAndCompanyWithIndependentProvenance | test/core/instrument_resolver_test.ts |
| testEmptyLookupDoesNotRetry | test/core/instrument_resolver_test.ts |
| testAnsweredLookupWithoutClassificationAssumesCompanyOfIsin | test/core/instrument_resolver_test.ts |
| testIdentityWithoutClassificationIsAssumedCompanyAfterLookup | test/core/instrument_resolver_test.ts |
| testNoCompanyIsAssumedWithoutAnsweredLookup | test/core/instrument_resolver_test.ts |
| testClassifiedNonCompanyIsNeverAssumedCompany | test/core/instrument_resolver_test.ts |
| testNamesOfFundsCashBondsAndDerivativesAreNotAssumedCompanies | test/core/instrument_resolver_test.ts |
| testCompanyNamesWithAmbiguousWordsAreStillAssumedCompanies | test/core/instrument_resolver_test.ts |
| testFailedLookupPreservesUngroupedEvidence | test/core/instrument_resolver_test.ts |
| testCompleteEvidenceDoesNotConsumeBudget | test/core/instrument_resolver_test.ts |
| testEvidenceAndResultsAreImmutableAndRejectEmptyAssertions | test/core/instrument_resolver_test.ts |

## io.portfoliolens.core.IsinTest

| Java test | TypeScript |
| --- | --- |
| testPublicIsinsAreValid | test/core/isin_test.ts |
| testMalformedOrWrongCheckDigit | test/core/isin_test.ts |

## io.portfoliolens.core.LookThroughEngineTest

| Java test | TypeScript |
| --- | --- |
| testNetCashOfFundKeepsTheHoldingReconciled | test/core/look_through_engine_test.ts |
| testTwoShareClassesCountAsOneCompany | test/core/look_through_engine_test.ts |
| testLargestListingLeadsAndTotalsStay | test/core/look_through_engine_test.ts |
| testNoRegisterLinkKeepsListingsApart | test/core/look_through_engine_test.ts |
| testNetCashBeyondTheLimitLeavesTheFundUnresolved | test/core/look_through_engine_test.ts |
| testDirectAndTwoFundsOverlapPreservesDuplicateRowsWithoutParentDoubleCount | test/core/look_through_engine_test.ts |
| testSpecificationSixtyDirectFortyHalfValidatedIsExactlyEightyTwenty | test/core/look_through_engine_test.ts |
| testAllFourCategoriesAndUnknownTypesAndIdentities | test/core/look_through_engine_test.ts |
| testMissingCompositionAndMissingPrecomputedResolutionRemainUnresolved | test/core/look_through_engine_test.ts |
| testUnusableSnapshotsKeepEntireValueAndDiagnosticsWithoutInventedShortfall | test/core/look_through_engine_test.ts |
| testTinyShortfallIsNotRoundedAwayAndWeightsAreNotNormalized | test/core/look_through_engine_test.ts |
| testNestedUnusableFundAndMissingRowResolutionOnlyAffectTheirBranches | test/core/look_through_engine_test.ts |
| testEightEdgeLeafUsableNinthEdgeOnlyAffectedBranchUnresolved | test/core/look_through_engine_test.ts |
| testCyclesUseVerifiedIdentityAndOnlyStopCurrentBranch | test/core/look_through_engine_test.ts |
| testRepeatedNestedFundOnIndependentPathsAndOwnedPositionIsNotGlobalCycle | test/core/look_through_engine_test.ts |
| testSelectedSnapshotIsUsedWholeAndWrongFundCannotBeSubstituted | test/core/look_through_engine_test.ts |
| testMissingValuationDenominatorAndExcludedShortAreRetained | test/core/look_through_engine_test.ts |
| testEmptySelectionDoesNotInventPercentages | test/core/look_through_engine_test.ts |
| testUnverifiedWeightsExpandIntoClassifiedIssuers | test/core/look_through_engine_test.ts |
| testUnverifiedShortfallStaysUnresolvedAndIsNeverNormalized | test/core/look_through_engine_test.ts |
| testArithmeticallyInvalidUnverifiedSourceStaysEntirelyUnresolved | test/core/look_through_engine_test.ts |
| testRoundingExcessCompositionReconcilesExactly | test/core/look_through_engine_test.ts |
| testBroadFundWithIdentifierlessRowsReconcilesAtRealisticSize | test/core/look_through_engine_test.ts |
| testNegativeRowsWithoutIdentifierAreNettedIntoUnresolvedRemainder | test/core/look_through_engine_test.ts |

## io.portfoliolens.core.MonthlyReturnsTest

| Java test | TypeScript |
| --- | --- |
| testTaxesAddedBack | test/core/monthly_returns_test.ts |
| testDepositsCountHalf | test/core/monthly_returns_test.ts |
| testNoCapitalNoReturn | test/core/monthly_returns_test.ts |
| testLinkedPeriod | test/core/monthly_returns_test.ts |
| testBoundariesCoverMonthsYearEndsAndOpenings | test/core/monthly_returns_test.ts |
| testMonthEndClampsToTheLastDay | test/core/monthly_returns_test.ts |
| testSmallSteadyExcessIsConsistentWithLuck | test/core/monthly_returns_test.ts |
| testExcessFromMoreMarketRisk | test/core/monthly_returns_test.ts |
| testAlphaConsistentWithLuck | test/core/monthly_returns_test.ts |
| testExcessFromExposureOnly | test/core/monthly_returns_test.ts |
| testAlphaZeroNeedsInfiniteYears | test/core/monthly_returns_test.ts |
| testAlphaDistinguishable | test/core/monthly_returns_test.ts |
| testShortHistory | test/core/monthly_returns_test.ts |
| testGrowthOf100 | test/core/monthly_returns_test.ts |

## io.portfoliolens.core.PerformanceAnalysisTest

| Java test | TypeScript |
| --- | --- |
| testContributionOfAHeldPosition | test/core/performance_analysis_test.ts |
| testMissingGroupsCountAsZero | test/core/performance_analysis_test.ts |
| testResidualMakesInstrumentsAndCashEqualThePortfolioChange | test/core/performance_analysis_test.ts |
| testCashAndOtherExample | test/core/performance_analysis_test.ts |
| testLotCarriedIntoThePeriodGetsItsShareOfTheOpeningValue | test/core/performance_analysis_test.ts |
| testPartiallySoldInstrumentHasAClosedAndAnOpenLot | test/core/performance_analysis_test.ts |
| testLotsOutsideThePeriodAreIgnored | test/core/performance_analysis_test.ts |
| testRecentPurchaseIsAShortHoldingWithoutAnnualizedReturn | test/core/performance_analysis_test.ts |
| testHoldingOfThirtyDaysIsNotShort | test/core/performance_analysis_test.ts |
| testAnnualizedReturnOnlyForWindowsOfAtLeastOneYear | test/core/performance_analysis_test.ts |
| testWarnedInstrumentIsIncompleteAndOthersAreNot | test/core/performance_analysis_test.ts |
| testShortAndUnknownDirectionLotsAreExcludedWithReason | test/core/performance_analysis_test.ts |
| testCarriedLotWithoutOpeningValueIsExcluded | test/core/performance_analysis_test.ts |
| testInstrumentSoldDuringThePeriodKeepsItsContribution | test/core/performance_analysis_test.ts |
| testKindGroupsPlusResidualEqualTheChange | test/core/performance_analysis_test.ts |
| testClassifierTypesMapToKinds | test/core/performance_analysis_test.ts |
| testFirstTradeDate | test/core/performance_analysis_test.ts |

## io.portfoliolens.core.PerformancePeriodsTest

| Java test | TypeScript |
| --- | --- |
| testOldPortfolioHasAllPeriods | test/core/performance_periods_test.ts |
| testPortfolioYoungerThanThreeYears | test/core/performance_periods_test.ts |
| testPeriodOpeningTheDayBeforeTheFirstTradeIsAvailable | test/core/performance_periods_test.ts |
| testFirstTradeThisYearMakesYearToDateStartLate | test/core/performance_periods_test.ts |
| testFileWithoutTradesHasNoPeriods | test/core/performance_periods_test.ts |
| testLeapDayValuationDate | test/core/performance_periods_test.ts |

## io.portfoliolens.core.PersistedAdmissionStateTest

| Java test | TypeScript |
| --- | --- |
| testRestoredBudgetRefusesBeyondCapacityWithinWindow | test/core/persisted_admission_state_test.ts |
| testRestoredChargesExpireAfterWindow | test/core/persisted_admission_state_test.ts |
| testRestoredRetryDeadlineDefersRequests | test/core/persisted_admission_state_test.ts |
| testRestoredSuspensionLiftsOnlyWithNewConfiguration | test/core/persisted_admission_state_test.ts |
| testRestoredAttemptKeepsCadenceAcrossProcesses | test/core/persisted_admission_state_test.ts |
| testUnfinishedAttemptIsNotPersisted | test/core/persisted_admission_state_test.ts |

## io.portfoliolens.core.RevenueSplitTest

| Java test | TypeScript |
| --- | --- |
| testCountryRegionAndRestOfWorldMembers | test/core/revenue_split_test.ts |
| testRegionTableAndCountryNamesWithoutMember | test/core/revenue_split_test.ts |
| testGreaterChinaVariantsFormARegionOfTheirOwn | test/core/revenue_split_test.ts |
| testRemainderLabelsStayOtherOrUnspecified | test/core/revenue_split_test.ts |
| testAmericasVariants | test/core/revenue_split_test.ts |
| testEmeaVariants | test/core/revenue_split_test.ts |
| testAsiaPacificVariants | test/core/revenue_split_test.ts |
| testCountryNamesAreMatchedTolerantly | test/core/revenue_split_test.ts |
| testIncompleteSplitIsScaledAndKeepsReportedSum | test/core/revenue_split_test.ts |
| testScaledSharesAddUpToExactlyOneHundred | test/core/revenue_split_test.ts |
| testDuplicatesMergeAndNonPositiveEntriesAreIgnored | test/core/revenue_split_test.ts |
| testFractionsAreTreatedAsPercentages | test/core/revenue_split_test.ts |
| testNothingUsableIsNoSplit | test/core/revenue_split_test.ts |
| testMemberKeyRoundTrip | test/core/revenue_split_test.ts |

## io.portfoliolens.core.ReviewSignalsTest

| Java test | TypeScript |
| --- | --- |
| testEveryKindHasAThresholdAndARuleText | test/core/review_signals_test.ts |
| testResultHasEveryKindInOrderAndEveryLeftOutReason | test/core/review_signals_test.ts |
| testRecentPurchaseWithALossIsLeftOut | test/core/review_signals_test.ts |
| testWarnedInstrumentFiresNothingAndIsCounted | test/core/review_signals_test.ts |
| testShortHoldingInAPeriodIsLeftOutOnce | test/core/review_signals_test.ts |
| testShortPositionIsLeftOutOfLotAtLoss | test/core/review_signals_test.ts |
| testTwoDistinctWindowsBehind | test/core/review_signals_test.ts |
| testSameWindowIsCountedOnce | test/core/review_signals_test.ts |
| testOnlyOneWindowDoesNotFire | test/core/review_signals_test.ts |
| testHeldForTwoFullPeriodsBehindThePortfolio | test/core/review_signals_test.ts |
| testBoughtDuringThePeriodCountsOnlyTheFullPeriod | test/core/review_signals_test.ts |
| testFullPeriodToleranceIsSevenDays | test/core/review_signals_test.ts |
| testBehindThePortfolioComparesBeforeTaxes | test/core/review_signals_test.ts |
| testBehindThePortfolioUsesTheMonthlyReturnWithABenchmark | test/core/review_signals_test.ts |
| testBenchmarkMaxDrawdownOfAKnownSeries | test/core/benchmark_prices_test.ts |
| testLowerReturnAndDeeperDrawdownFires | test/core/review_signals_test.ts |
| testLowerReturnAndSmallerDrawdownDoesNotFire | test/core/review_signals_test.ts |
| testTwoFundsOverlappingBySeventyPercent | test/core/review_signals_test.ts |
| testFundsBelowTheThresholdAndANonDecomposedFund | test/core/review_signals_test.ts |
| testShareAlsoHeldThroughTwoFunds | test/core/review_signals_test.ts |
| testSmallExposureThroughFundsDoesNotFire | test/core/review_signals_test.ts |
| testLeftoverPosition | test/core/review_signals_test.ts |
| testRecentPurchaseIsNotASmallPosition | test/core/review_signals_test.ts |
| testLotDownEighteenPercentWithoutBenchmark | test/core/review_signals_test.ts |
| testLotAtLossShowsTheBenchmarkReturnWhenAvailable | test/core/review_signals_test.ts |
| testCostsTakeAThirdOfTheGain | test/core/review_signals_test.ts |
| testNegativeGrossResultDoesNotFire | test/core/review_signals_test.ts |
| testSignalsOfAKindAreOrderedByValue | test/core/review_signals_test.ts |
| testRunWithoutBenchmark | test/core/review_signals_test.ts |
| testFileWithoutTrades | test/core/review_signals_test.ts |

## io.portfoliolens.core.RiskBudgetTest

| Java test | TypeScript |
| --- | --- |
| testLargestDropOnTheSameDates | test/core/risk_budget_test.ts |
| testDropIsZeroWithoutAFallAndEmptyWithoutPoints | test/core/risk_budget_test.ts |
| testAboveTheLimit | test/core/risk_budget_test.ts |
| testWithinTheLimit | test/core/risk_budget_test.ts |
| testNoLimitSet | test/core/risk_budget_test.ts |
| testShortHistory | test/core/risk_budget_test.ts |
| testLargestConstituent | test/core/risk_budget_test.ts |

## io.portfoliolens.core.StrategyCheckTest

| Java test | TypeScript |
| --- | --- |
| testCostOfActivityHasThreeParts | test/core/strategy_check_test.ts |
| testExtraTaxesFromTheComparisonStartUseTheShorterPeriodBasis | test/core/strategy_check_test.ts |
| testFundFeesAYear | test/core/strategy_check_test.ts |
| testFundFeesNameUnknownFunds | test/core/strategy_check_test.ts |
| testUnknownTerIsNamedAndLeftOut | test/core/strategy_check_test.ts |
| testChainFromBeforeCostsToAfterTaxes | test/core/strategy_check_test.ts |
| testNoChainWithoutTheMeasures | test/core/strategy_check_test.ts |
| testBreakEvenOfKeepingAFund | test/core/strategy_check_test.ts |
| testBreakEvenInAFlatMarketIsZero | test/core/strategy_check_test.ts |
| testBreakEvenWithoutARangeAssumesZero | test/core/strategy_check_test.ts |
| testSwitchTaxLessTaxPrepaidOnDeemedIncome | test/core/strategy_check_test.ts |
| testNoGainToTax | test/core/strategy_check_test.ts |
| testSaleShowsTaxAndOffsettingLosses | test/core/strategy_check_test.ts |
| testCostDragUsesTheBenchmarksRange | test/core/strategy_check_test.ts |

## io.portfoliolens.core.StretchesTest

| Java test | TypeScript |
| --- | --- |
| testOneYearIsCutToQuarters | test/core/stretches_test.ts |
| testYearToDateFromYearEnd | test/core/stretches_test.ts |
| testLongerPeriodsInCalendarYears | test/core/stretches_test.ts |
| testEmptyPeriod | test/core/stretches_test.ts |

## io.portfoliolens.core.TradeMirrorTest

| Java test | TypeScript |
| --- | --- |
| testOpeningValueAndPartialSale | test/core/trade_mirror_test.ts |
| testBuyInsideThePeriod | test/core/trade_mirror_test.ts |
| testTransferChangesNothing | test/core/trade_mirror_test.ts |
| testLotBoughtBeforeTheBenchmarkHistory | test/core/trade_mirror_test.ts |
| testDividendsLeaveOnTheirDates | test/core/trade_mirror_test.ts |
| testOneDividendInAMonthLeavesOnItsDate | test/core/trade_mirror_test.ts |
| testSeveralDividendsInAMonthLeaveOnItsClosing | test/core/trade_mirror_test.ts |
| testReasonsToLeaveOut | test/core/trade_mirror_test.ts |
| testInstrumentWithATradeWarning | test/core/trade_mirror_test.ts |
| testSoldInstrumentWithAWarning | test/core/trade_mirror_test.ts |
| testFlowWithoutPrice | test/core/trade_mirror_test.ts |

## io.portfoliolens.data.NextPageTest

| Java test | TypeScript |
| --- | --- |
| testDataGoesIntoTheSlot | test/data/page_data_writer_test.ts |
| testClosingTagIsEscaped | test/data/page_data_writer_test.ts |
| testTemplateWithoutSlot | test/data/page_data_writer_test.ts |

## io.portfoliolens.job.BenchmarkLeaderCacheTest

| Java test | TypeScript |
| --- | --- |
| testKeptAnswerAndFreshness | test/job/benchmark_leader_cache_test.ts |
| testNoUsableCompositionIsKept | test/job/benchmark_leader_cache_test.ts |
| testBrokenOrOtherVersionIsDeleted | test/job/benchmark_leader_cache_test.ts |

## io.portfoliolens.job.BenchmarkRefresherTest

| Java test | TypeScript |
| --- | --- |
| testNotConfigured | test/job/benchmark_refresher_test.ts |
| testFirstFillRequestsProfileAndQuotesAndStores | test/job/benchmark_refresher_test.ts |
| testForeignCurrencyAddsTheFullFxHistory | test/job/benchmark_refresher_test.ts |
| testSecondRunOnTheSameDayMakesNoRequest | test/job/benchmark_refresher_test.ts |
| testNextDayIsIncrementalFromTheLastCachedDay | test/job/benchmark_refresher_test.ts |
| testFullRefetchEvery30Days | test/job/benchmark_refresher_test.ts |
| testPriceJumpAbove40PercentTriggersAFullRefetch | test/job/benchmark_refresher_test.ts |
| testChangeBelowThresholdStaysIncremental | test/job/benchmark_refresher_test.ts |
| testChangedIsinDiscardsTheCache | test/job/benchmark_refresher_test.ts |
| testChangedReportingCurrencyDiscardsTheCache | test/job/benchmark_refresher_test.ts |
| testUnknownCacheVersionIsDiscardedAndRefetched | test/job/benchmark_refresher_test.ts |
| testUnreadableCacheIsDiscarded | test/job/benchmark_refresher_test.ts |
| testTurningConfirmationOffDeletesTheCacheAndMakesNoRequest | test/job/benchmark_refresher_test.ts |
| testNoKey | test/job/benchmark_refresher_test.ts |
| testFailureWithoutCacheGivesTheReason | test/job/benchmark_refresher_test.ts |
| testFailureWithCacheUsesTheCachedPrices | test/job/benchmark_refresher_test.ts |
| testPartialFetchLeavesTheCacheUnchanged | test/job/benchmark_refresher_test.ts |
| testLatestDayForTheFingerprint | test/job/benchmark_refresher_test.ts |
| testCacheFileHoldsNoKeyAndNoPortfolioData | test/job/benchmark_refresher_test.ts |
| testNameIsAskedOnceForACacheWithout | test/job/benchmark_refresher_test.ts |
| testMissingNameIsAskedAgainOnceADay | test/job/benchmark_refresher_test.ts |

## io.portfoliolens.job.BetScoreboardRunTest

| Java test | TypeScript |
| --- | --- |
| testRowsHoldCoreBetsAndTotal | test/job/bet_scoreboard_run_test.ts |
| testSoldInstrumentIsMarked | test/job/bet_scoreboard_run_test.ts |
| testLeftOutInstrumentIsNamedInTheNote | test/job/bet_scoreboard_run_test.ts |
| testTotalEqualsTheLeadCard | test/job/bet_scoreboard_run_test.ts |
| testBenchmarkCompositionIsRequestedOnceAndKept | test/job/bet_scoreboard_run_test.ts |
| testCoreSettingReplacesTheOverlapMeasure | test/job/bet_scoreboard_run_test.ts |
| testMissingBenchmarkCompositionIsNamed | test/job/bet_scoreboard_run_test.ts |
| testOneInstrumentReadPerIntervalAndGetOnly | test/job/bet_scoreboard_run_test.ts |
| testNoBenchmarkNoCardAndNoReads | test/job/bet_scoreboard_run_test.ts |
| testCardTextHasNoRecommendationWords | test/job/bet_scoreboard_run_test.ts |
| testCompaniesOnlyTheBenchmarkHoldsCauseNoRequests | test/job/bet_scoreboard_run_test.ts |
| testFundWithoutCompositionIsNotComparedAndShowsNoOverlap | test/job/bet_scoreboard_run_test.ts |

## io.portfoliolens.job.CacheFixtureTest

| Java test | TypeScript |
| --- | --- |
| testRecordedCacheEqualsWhatTheClassesWrite | test/job/cache_compat_test.ts |

## io.portfoliolens.job.CountingHttpGetTest

| Java test | TypeScript |
| --- | --- |
| testCountsByTypeAndOutcomeWithoutIdentifiers | test/job/counting_http_get_test.ts |
| testLogLevelAppliesToLensOnly | test/job/counting_http_get_test.ts |
| testFineLogsOneLinePerRequestWithTheIsinOnly | test/job/counting_http_get_test.ts |

## io.portfoliolens.job.ExcessLevelRunTest

| Java test | TypeScript |
| --- | --- |
| testTrackingErrorReachesThePageAndEveryViewSaysTheSameLevel | test/job/excess_level_run_test.ts |
| testShortHistoryHasNoUsualSwing | test/job/excess_level_run_test.ts |

## io.portfoliolens.job.FundCostCacheTest

| Java test | TypeScript |
| --- | --- |
| testEntriesSurviveAStoreAndLoad | test/job/fund_cost_cache_test.ts |
| testEntryIsFreshFor30Days | test/job/fund_cost_cache_test.ts |
| testBrokenOrOtherVersionFileIsDeleted | test/job/fund_cost_cache_test.ts |

## io.portfoliolens.job.GoldStoreTest

| Java test | TypeScript |
| --- | --- |
| testGoldAndBenchmarkKeepTheirOwnFiles | test/job/gold_store_test.ts |
| testStatusHasTheGoldPriceRange | test/job/gold_store_test.ts |
| testStatusHasAGoldObjectWithoutTheIsin | test/job/gold_store_test.ts |

## io.portfoliolens.job.GuidePageTest

| Java test | TypeScript |
| --- | --- |
| testGuideOnTheWholePage | test/job/guide_page_test.ts |

## io.portfoliolens.job.LargePortfolioTest

| Java test | TypeScript |
| --- | --- |
| testPageOfFourThousandCompanies | test/job/large_portfolio_test.ts |

## io.portfoliolens.job.LensConfigTest

| Java test | TypeScript |
| --- | --- |
| testDefaults | test/job/lens_config_test.ts |
| testMissingTokenAndOutputAreNamed | test/job/lens_config_test.ts |
| testSecretFromFileWithoutTrailingLineBreak | test/job/lens_config_test.ts |
| testSecretBothDirectAndFileIsAnError | test/job/lens_config_test.ts |
| testUnreadableSecretFileIsNamed | test/job/lens_config_test.ts |
| testInvalidKeyNamesSettingButNotTheKey | test/job/lens_config_test.ts |
| testEnvironmentWinsOverPropertiesFile | test/job/lens_config_test.ts |
| testNonLoopbackUrlIsAConfigurationError | test/job/lens_config_test.ts |
| testConfirmationAcceptsOnlyTrueAndFalse | test/job/lens_config_test.ts |
| testUnconfirmedKeyState | test/job/lens_config_test.ts |
| testInvalidNumbersAndDurations | test/job/lens_config_test.ts |
| testBenchmarkUnsetValidAndMalformed | test/job/lens_config_test.ts |
| testBenchmarkChangesTheFingerprintPart | test/job/lens_config_test.ts |
| testTaxRateSetting | test/job/lens_config_test.ts |
| testRiskLimits | test/job/lens_config_test.ts |
| testGoldUnsetValidAndMalformed | test/job/lens_config_test.ts |
| testCoreAndBetsUnsetByDefault | test/job/lens_config_test.ts |
| testCoreNamed | test/job/lens_config_test.ts |
| testMalformedCoreNamesTheSetting | test/job/lens_config_test.ts |
| testBetGroups | test/job/lens_config_test.ts |
| testInvalidBetGroupsNameTheSetting | test/job/lens_config_test.ts |
| testGroupedInstrumentCannotBeNamedAsCore | test/job/lens_config_test.ts |
| testCoreAndBetsChangeTheFingerprintPart | test/job/lens_config_test.ts |

## io.portfoliolens.job.LensRunTest

| Java test | TypeScript |
| --- | --- |
| testFullRunWritesPageWithGetOnlyAndNoSecretsOrAmountsInLogs | test/job/lens_run_test.ts |
| testNothingChangedSkipsWithoutProviderRequests | test/job/lens_run_test.ts |
| testPriceChangeRecalculatesWithoutProviderRequests | test/job/lens_run_test.ts |
| testUnconfirmedKeyMakesNoRequestsDeletesProviderDataAndWarns | test/job/lens_run_test.ts |
| testWithoutKeyNoRequestsAndNoKeyBanner | test/job/lens_run_test.ts |
| testOverlappingRunIsLocked | test/job/lens_run_test.ts |
| testLostStateStartsEmpty | test/job/lens_run_test.ts |
| testUnreachablePpKeepsPageAndRecordsFailure | test/job/lens_run_test.ts |
| testExhaustedBudgetLeavesLookupsPendingAcrossRuns | test/job/lens_run_test.ts |
| testRunTimeLimitLeavesTheRestPending | test/job/lens_run_test.ts |
| testUnwritableOutputDirectory | test/job/lens_run_test.ts |
| testCheckFailsForKeyWithoutConfirmation | test/job/lens_run_test.ts |
| testCheckPassesAndNamesFileAndVersion | test/job/lens_run_test.ts |
| testCheckWithMissingTokenAndSecretArgument | test/job/lens_run_test.ts |
| testConfiguredFileNotOpenExitsWithTempfail | test/job/lens_run_test.ts |
| testNoFileOpenExitsWithTempfail | test/job/lens_run_test.ts |
| testFileClosedDuringTheRunExitsWithTempfail | test/job/lens_run_test.ts |
| testRejectedTokenAndSeveralFilesKeepStatus69 | test/job/lens_run_test.ts |
| testMainRunExitStatus | test/job/lens_run_test.ts |

## io.portfoliolens.job.LookThroughAnalysisTest

| Java test | TypeScript |
| --- | --- |
| testCurrentSelectionProducesResultBeforeAnyProviderResponse | test/job/look_through_analysis_test.ts |
| testRetainedEvidenceCombinesDirectAndIndirectExposureWithoutNormalizing | test/job/look_through_analysis_test.ts |
| testUnverifiedCompositionExpandsIntoClassifiedConstituents | test/job/look_through_analysis_test.ts |
| testChangedPricesRecalculateWithoutStoredDerivedResults | test/job/look_through_analysis_test.ts |
| testInvalidCompositionIsNotReportedAsMissingClassification | test/job/look_through_analysis_test.ts |
| testIdentifierlessPositionIsNotInventedAsCash | test/job/look_through_analysis_test.ts |
| testAnsweredEmptyLookupOfListedShareIsAssumedCompany | test/job/look_through_analysis_test.ts |
| testFailedLookupStaysUnresolvedAndKeepsItsStatus | test/job/look_through_analysis_test.ts |
| testReasonTextsDistinguishLookupOutcomes | test/job/look_through_analysis_test.ts |

## io.portfoliolens.job.LookThroughSessionTest

| Java test | TypeScript |
| --- | --- |
| testUnavailableAndUnvalidatedRowsDoNotStallSelection | test/job/look_through_session_test.ts |
| testWholeSelectionDrainsAndDuplicateViewsCoalesce | test/job/look_through_session_test.ts |
| testCorrectedCredentialsResumeAutomaticRetrieval | test/job/look_through_session_test.ts |
| testInitialRetrievalCadenceManualRefreshAndMemoryOnlyReads | test/job/look_through_session_test.ts |
| testStatusReadsDoNotInvalidatePendingStoreWrites | test/job/look_through_session_test.ts |
| testUnusableSourceKeepsItsProvenanceWithoutEnteringCalculation | test/job/look_through_session_test.ts |
| testClassificationCacheIsAccountLocal | test/job/look_through_session_test.ts |
| testFailedHeldClassificationCanRetryWithoutRefetchingComposition | test/job/look_through_session_test.ts |
| testSameIsinWithDifferentTickersReusesClassification | test/job/look_through_session_test.ts |
| testConfirmedAccountReadsStoredCompositionAfterRestartWithoutProviderCalls | test/job/look_through_session_test.ts |
| testUndeclaredProviderCompositionIsStoredAndUsedAfterRestart | test/job/look_through_session_test.ts |
| testTransientClassificationFailureStaysUnresolvedAndIsRetried | test/job/look_through_session_test.ts |
| testUnverifiedAccountStoresNothingAndWithdrawalRemovesCacheContents | test/job/look_through_session_test.ts |
| testStoredAnswerWithoutCompositionNeedsNoRequestAfterRestart | test/job/look_through_session_test.ts |
| testEnrichmentRunsAfterResultsOnlyWithKeyAndExposesAttributes | test/job/look_through_session_test.ts |
| testConstituentProfileIsSharedWithEnrichmentAcrossOverlappingFunds | test/job/look_through_session_test.ts |

## io.portfoliolens.job.NetCashRunTest

| Java test | TypeScript |
| --- | --- |
| testFundWithNetCashIsUsedAndTheNetCashShownOnItsOwn | test/job/net_cash_run_test.ts |
| testPageWithoutNetCashShowsNoNetCashLine | test/job/net_cash_run_test.ts |
| testNetCashBeyondTheLimitIsRejectedWithItsReason | test/job/net_cash_run_test.ts |
| testFundRejectedUnderOlderRulesIsEvaluatedAgainAfterTheUpgrade | test/job/net_cash_run_test.ts |
| testWithoutTheRulesChangeARejectedFundWaitsForItsCadence | test/job/net_cash_run_test.ts |

## io.portfoliolens.job.PageDataTest

| Java test | TypeScript |
| --- | --- |
| testRunWritesPageDataNextToPage | test/job/page_data_test.ts |
| testBenchmarkWeights | test/job/page_data_test.ts |
| testNoBenchmarkWeightsWithCore | test/job/page_data_test.ts |
| testOnlyHeldCompanies | test/job/page_data_test.ts |
| testGapPerStretch | test/job/page_data_test.ts |
| testStretchNotAnswered | test/job/page_data_test.ts |
| testNewPageAndClassicPage | test/job/page_data_test.ts |
| testNoSecrets | test/job/page_data_test.ts |
| testFactsNotMarkup | test/job/page_data_test.ts |
| testNamedComparisons | test/job/page_data_test.ts |
| testStandardPortfolio | test/job/page_data_test.ts |
| testPortfolioWithPerformance | test/job/page_data_test.ts |

## io.portfoliolens.job.PageSmokeTest

| Java test | TypeScript |
| --- | --- |
| testPageStructure | test/job/page_smoke_test.ts |
| testTopBarHoldsTheViewTabsAndNothingOfOneView | test/job/page_smoke_test.ts |
| testSectionsAndNavigation | test/job/page_smoke_test.ts |
| testPageWithoutScriptsShowsEveryView | test/job/page_smoke_test.ts |
| testStyleKeepsTheLayoutStable | test/job/page_smoke_test.ts |
| testDataQualityLineAndMark | test/job/page_smoke_test.ts |
| testFailedLookupRaisesAttentionWithItsText | test/job/page_smoke_test.ts |
| testFundsAreListedOnceAndNotInTheDataStatus | test/job/page_smoke_test.ts |
| testFundsTableColumnsMatchAndTheNameKeepsAWidth | test/job/page_smoke_test.ts |

## io.portfoliolens.job.PerformancePageTest

| Java test | TypeScript |
| --- | --- |
| testIntervalsBeforeTaxesChainFromTheFirstTradeOnlyWithABenchmark | test/job/performance_page_test.ts |
| testComparisonEndsOnTheLastDayWithBenchmarkPrices | test/job/performance_page_test.ts |
| testComparisonStartsOnTheFirstDayWithBenchmarkPrices | test/job/performance_page_test.ts |
| testComparisonStartIsNotNamedWhenThePricesCoverTheFirstTrade | test/job/performance_page_test.ts |
| testComparisonOnTheValuationDateIsNotNamed | test/job/performance_page_test.ts |
| testSectionOrderAndTopBar | test/job/performance_page_test.ts |
| testWithBenchmarkShowsTheOneYearViewWithoutScripts | test/job/performance_page_test.ts |
| testInstrumentTableIsSortedByContributionWithTotalsLast | test/job/performance_page_test.ts |
| testValueBridgeAddsUpInEveryPeriod | test/job/performance_page_test.ts |
| testEveryPeriodIsRenderedOnTheServer | test/job/performance_page_test.ts |
| testOverviewShowsFiguresContributorsSignalsAndExposures | test/job/performance_page_test.ts |
| testOverviewLeadsWithThePortfolioAgainstTheBenchmark | test/job/performance_page_test.ts |
| testOverviewShowsTheReturnsOfEveryPeriod | test/job/performance_page_test.ts |
| testOverviewWithoutBenchmarkStatesHowToSetOne | test/job/performance_page_test.ts |
| testSubTabsAreNotInTheAddressWithoutScriptsAndOnlyOnePeriodShows | test/job/performance_page_test.ts |
| testEveryIdOfThePageIsUnique | test/job/performance_page_test.ts |
| testNamesTruncateWithTheFullNameInTheTitle | test/job/performance_page_test.ts |
| testLargestContributorsDoNotRankShortHoldings | test/job/performance_page_test.ts |
| testKindsAddUpToTheTotal | test/job/performance_page_test.ts |
| testOpenLotsAreSortedByTheDifferenceAscending | test/job/performance_page_test.ts |
| testWithoutBenchmarkNamesTheSettingAndHasNoBenchmarkColumns | test/job/performance_page_test.ts |
| testNoTradesStateLeavesTheOtherSectionsAsBefore | test/job/performance_page_test.ts |
| testFailedStateStatesTheReason | test/job/performance_page_test.ts |
| testAnUnavailablePeriodIsDisabledWithItsReason | test/job/performance_page_test.ts |
| testNoRecommendationWords | test/job/performance_page_test.ts |
| testReplaceTableNamesTheAssumedReturn | test/job/performance_page_test.ts |
| testRiskBudgetCardAndBenchmarkComposition | test/job/performance_page_test.ts |
| testNoRiskBudgetWithoutBenchmark | test/job/performance_page_test.ts |
| testStrategyHasNoRecommendationWords | test/job/performance_page_test.ts |
| testEveryPeriodShowsTheSameKeyFigures | test/job/performance_page_test.ts |
| testStatusLineKeepsItsHintInline | test/job/performance_page_test.ts |
| testStaleBenchmarkNamesTheLastPriceDate | test/job/performance_page_test.ts |
| testPageSizeWithFourPeriodsOfTwoHundredInstruments | test/job/performance_page_test.ts |
| testSamplePageForTheBrowser | test/job/performance_page_test.ts |
| testBridgeIsAWaterfallInEveryPeriod | test/job/performance_page_test.ts |
| testInstrumentRowsHaveBarsColouredBySign | test/job/performance_page_test.ts |
| testKindsTableBarsTheContribution | test/job/performance_page_test.ts |
| testFundsAndQualityTilesAndCoverageBar | test/job/performance_page_test.ts |

## io.portfoliolens.job.PerformanceRunTest

| Java test | TypeScript |
| --- | --- |
| testRecalculatingRunReadsEachPeriodOnceAndReportsInStatusAndLog | test/job/performance_run_test.ts |
| testStatusAndLogHoldNoAmountsReturnsNamesOrIsin | test/job/performance_run_test.ts |
| testSignalsAddNoRequestsToPpOrProvider | test/job/performance_run_test.ts |
| testStatusHasSignalsPerKindAndSkippedRunKeepsThem | test/job/performance_run_test.ts |
| testFailedPerformanceStillListsAllKindsAsNotEvaluated | test/job/performance_run_test.ts |
| testSkippedRunSendsNoPerformanceOrTradeRequest | test/job/performance_run_test.ts |
| testFailingPerformanceEndpointStillWritesThePage | test/job/performance_run_test.ts |
| testUnauthorizedPerformanceKeepsTheExitStatus | test/job/performance_run_test.ts |
| testFileWithoutTradesHasNoPeriods | test/job/performance_run_test.ts |
| testCheckWithBenchmarkButWithoutKeyNamesBothNeeds | test/job/performance_run_test.ts |
| testCheckReportsNoBenchmark | test/job/performance_run_test.ts |
| testCheckReportsTheDefaultBenchmark | test/job/performance_run_test.ts |
| testCheckRejectsMalformedIsinByName | test/job/performance_run_test.ts |

## io.portfoliolens.job.ReviewPageTest

| Java test | TypeScript |
| --- | --- |
| testSectionListsEveryKindWithRuleAndThresholdWithoutScripts | test/job/review_page_test.ts |
| testSignalsHaveAnchorsAndChipsLinkToThem | test/job/review_page_test.ts |
| testWithoutBenchmarkNamesTheReason | test/job/review_page_test.ts |
| testNoRecommendationWords | test/job/review_page_test.ts |
| testSamplePageForTheBrowser | test/job/review_page_test.ts |
| testTilesFollowTheGroupsAndCountTheirSignals | test/job/review_page_test.ts |
| testTileLineNamesNotEvaluatedKinds | test/job/review_page_test.ts |
| testEverySignalRowHasAChartAndEveryKindWithSignalsHasAnAxisAndALegend | test/job/review_page_test.ts |
| testOpenedRowsShowOneValuePerLineAndTheLeftOutListHasNoZeros | test/job/review_page_test.ts |

## io.portfoliolens.job.RunStateAttemptsTest

| Java test | TypeScript |
| --- | --- |
| testAttemptsAreReadAsWritten | test/job/run_state_attempts_test.ts |
| testAttemptOfAnEarlierReleaseHasNoComposition | test/job/run_state_attempts_test.ts |

## io.portfoliolens.job.RunsKeepResolutionsTest

| Java test | TypeScript |
| --- | --- |
| testExhaustedBudgetKeepsEarlierResolutions | test/job/runs_keep_resolutions_test.ts |
| testTransientFailuresKeepEarlierResolutions | test/job/runs_keep_resolutions_test.ts |
| testRunTimeLimitKeepsEarlierResolutionsAndContinues | test/job/runs_keep_resolutions_test.ts |

## io.portfoliolens.job.StatusFixtureTest

| Java test | TypeScript |
| --- | --- |
| testRecordedStatusAndStateEqualWhatTheClassesWrite | test/job/status_compat_test.ts |

## io.portfoliolens.job.UnchangedRunsTest

| Java test | TypeScript |
| --- | --- |
| testLaterRunsOnUnchangedInputMakeAlmostNoRequests | test/job/unchanged_runs_test.ts |
| testHeldShareOutsideFundsAndAwkwardProfilesSettleAtZeroRequests | test/job/unchanged_runs_test.ts |
| testRunCutByTheTimeLimitFinishesLaterAndSettles | test/job/unchanged_runs_test.ts |
| testRunsAfterTransientErrorsSettleQuickly | test/job/unchanged_runs_test.ts |
| testOneAlwaysFailingCompanyDoesNotMakeEveryRunExpensive | test/job/unchanged_runs_test.ts |
| testStoppedLookupsNameTheActualLimit | test/job/unchanged_runs_test.ts |
| testCompositionNotStoredByAnEarlierRunIsRequestedAgain | test/job/unchanged_runs_test.ts |
| testRunCutByTheTimeLimitLeavesNoLookupRunning | test/job/unchanged_runs_test.ts |

## io.portfoliolens.page.CashShareTest

| Java test | TypeScript |
| --- | --- |
| testCashHeld | test/page/cash_share_test.ts |
| testLittleCashIsNotNamed | test/page/cash_share_test.ts |

## io.portfoliolens.page.ChartColorsTest

| Java test | TypeScript |
| --- | --- |
| testTileCarriesItsDirectPartForTheStylesheetMix | test/page/chart_colors_test.ts |
| testTwentyStepsAndClamping | test/page/chart_colors_test.ts |
| testTheStylesheetMixesTheTwoTokens | test/page/chart_colors_test.ts |

## io.portfoliolens.page.ChartsTest

| Java test | TypeScript |
| --- | --- |
| testDomainOfAlwaysContainsZeroAndScales | test/page/charts_test.ts |
| testDomainSpanHasNoZeroAndKeepsAMargin | test/page/charts_test.ts |
| testAtClampsToTheChart | test/page/charts_test.ts |
| testCellBarForAPositiveValue | test/page/charts_test.ts |
| testCellBarForANegativeValue | test/page/charts_test.ts |
| testCellBarWithoutZeroInTheRangeHasNoZeroLine | test/page/charts_test.ts |
| testCellBarIsAtLeastHalfAPercentWide | test/page/charts_test.ts |
| testCellMarkIsNarrowAndMuted | test/page/charts_test.ts |
| testColourFollowsTheSign | test/page/charts_test.ts |
| testPctDropsAZeroDecimal | test/page/charts_test.ts |
| testLayersStyleHasOneEntryPerLayerInEveryList | test/page/charts_test.ts |
| testLayerKinds | test/page/charts_test.ts |

## io.portfoliolens.page.ClassificationsTest

| Java test | TypeScript |
| --- | --- |
| testEveryInhabitedIsoCountryHasARegion | test/page/classifications_test.ts |
| testExamples | test/page/classifications_test.ts |
| testElevenSectorsAndProviderAlias | test/page/classifications_test.ts |

## io.portfoliolens.page.DataQualityTest

| Java test | TypeScript |
| --- | --- |
| testNothingToReportWithoutProblems | test/page/data_quality_test.ts |
| testFailedLookupRaisesAttention | test/page/data_quality_test.ts |
| testRejectedCompositionRaisesAttention | test/page/data_quality_test.ts |
| testFundWithoutCompositionRaisesAttention | test/page/data_quality_test.ts |
| testSecurityWithoutValuationRaisesAttention | test/page/data_quality_test.ts |
| testSmallUnresolvedValueIsANote | test/page/data_quality_test.ts |
| testUnresolvedValueRaisesAttention | test/page/data_quality_test.ts |
| testFirstProblemWinsInTheDocumentedOrder | test/page/data_quality_test.ts |
| testUnvalidatedWeightsAloneDoNotRaiseAttention | test/page/data_quality_test.ts |

## io.portfoliolens.page.ExcessLevelPageTest

| Java test | TypeScript |
| --- | --- |
| testClearlyBehindInTheVerdict | test/page/excess_level_page_test.ts |
| testAboutLevelInTheVerdict | test/page/excess_level_page_test.ts |
| testWithinTheUsualSwingsInTheVerdict | test/page/excess_level_page_test.ts |
| testHistoryTooShortInTheVerdict | test/page/excess_level_page_test.ts |
| testExplanationNamesTheUsualSwing | test/page/excess_level_page_test.ts |
| testLeadCardCarriesAStateOnlyWhenClear | test/page/excess_level_page_test.ts |
| testDifferenceAboutLevelStaysPlain | test/page/excess_level_page_test.ts |
| testScaleMarkerInsideTheInnerRange | test/page/excess_level_page_test.ts |
| testScaleMarkerFarOutsideSitsAtTheEnd | test/page/excess_level_page_test.ts |
| testNoScaleWithoutAUsualSwing | test/page/excess_level_page_test.ts |
| testPerformanceExcessFigureUsesTheSameLevel | test/page/excess_level_page_test.ts |
| testPeriodSinceTheFirstTradeWithPricesStartingLaterHasALevel | test/page/excess_level_page_test.ts |

## io.portfoliolens.page.FundRowsTest

| Java test | TypeScript |
| --- | --- |
| testFundsAreSortedByValueWithShareAndCompanies | test/page/fund_rows_test.ts |
| testFundWithoutCompositionShowsDashes | test/page/fund_rows_test.ts |
| testSecurityOfUnknownClassificationIsNotAFund | test/page/fund_rows_test.ts |

## io.portfoliolens.page.GoldLineTest

| Java test | TypeScript |
| --- | --- |
| testAheadAfterTaxes | test/page/gold_line_test.ts |
| testBehindBeforeTaxesWithOtherCoverage | test/page/gold_line_test.ts |
| testEven | test/page/gold_line_test.ts |

## io.portfoliolens.page.GrowthChartTest

| Java test | TypeScript |
| --- | --- |
| testThreeLinesWithEndValuesAndTextEquivalent | test/page/growth_chart_test.ts |
| testWithoutGoldAndTooShort | test/page/growth_chart_test.ts |
| testEndLabelsDoNotOverlap | test/page/growth_chart_test.ts |

## io.portfoliolens.page.GuideTest

| Java test | TypeScript |
| --- | --- |
| testConceptsAreShortAndUnique | test/page/guide_test.ts |
| testGuideExplainsAndNeverAdvises | test/page/guide_test.ts |
| testStepsFollowTheViewsWithOneToThreeEach | test/page/guide_test.ts |
| testTermsAreMarkedOncePerTableAndOnlyOnce | test/page/guide_test.ts |
| testNotesAndConceptsAreEscapedAndReadableWithoutScript | test/page/guide_test.ts |
| testGuideTokensHaveALightAndADarkValue | test/page/guide_test.ts |
| testStoredStateHoldsOnlyTheGuideFields | test/page/guide_test.ts |
| testVersionHandOverAndResume | test/page/guide_test.ts |
| testWhatsNewEntriesAreShortDatedAndUnique | test/page/guide_test.ts |
| testTheUsualSwingHasAConceptATourNoteAndTheNewestEntry | test/page/guide_test.ts |
| testWhatsNewMarksOnlyUnseenRecentEntries | test/page/guide_test.ts |
| testStepsWithoutTheirElementAreLeftOut | test/page/guide_test.ts |
| testPopoverStaysInsideTheWindow | test/page/guide_test.ts |

## io.portfoliolens.page.JavaVectorsTest

| Java test | TypeScript |
| --- | --- |
| textVectorsAreCurrent | none: generator of the Java vectors |
| pageVectorsAreCurrent | none: generator of the Java vectors |

## io.portfoliolens.page.LookThroughBannerTest

| Java test | TypeScript |
| --- | --- |
| testRefreshProgressIsNotABanner | test/page/look_through_banner_test.ts |
| testSuspendedAccessWinsOverMissingKeyAndEmptyPortfolio | test/page/look_through_banner_test.ts |
| testWithoutKeyARejectionIsReportedAsMissingKey | test/page/look_through_banner_test.ts |
| testMissingKeyIsOnlyReportedWhenFundsNeedAComposition | test/page/look_through_banner_test.ts |
| testEmptyPortfolioIsTheLastBanner | test/page/look_through_banner_test.ts |
| testConfiguredKeyWithoutProblemsShowsNoBanner | test/page/look_through_banner_test.ts |
| testUnconfirmedKeyWinsOverEveryOtherState | test/page/look_through_banner_test.ts |

## io.portfoliolens.page.LookThroughCompanyDataTextTest

| Java test | TypeScript |
| --- | --- |
| testNoLineWithoutCompanies | test/page/look_through_company_data_text_test.ts |
| testLoadingAndComplete | test/page/look_through_company_data_text_test.ts |
| testUnavailableNamesTheRetryTimeToday | test/page/look_through_company_data_text_test.ts |
| testPauseUntilTomorrowNamesTheDate | test/page/look_through_company_data_text_test.ts |
| testNoKeyAndNoAccess | test/page/look_through_company_data_text_test.ts |

## io.portfoliolens.page.LookThroughDataStatusTest

| Java test | TypeScript |
| --- | --- |
| testUnvalidatedSourceShowsRetrievalWithoutBecomingRetainedData | test/page/look_through_data_status_test.ts |
| testCachedUnverifiedCompositionShowsItsRetrievalWithoutAnAttempt | test/page/look_through_data_status_test.ts |
| testHoldingsDateUnavailableKeepsProviderRefreshAndRetrievalDistinct | test/page/look_through_data_status_test.ts |
| testFreshAtExactly24HoursAndStaleOneSecondLater | test/page/look_through_data_status_test.ts |
| testFailedRefreshKeepsRetainedDatesAndReportsTheFailure | test/page/look_through_data_status_test.ts |
| testFailedRefreshWithRetainedDataIsAWarningWithReasonAndDatesInTheTooltip | test/page/look_through_data_status_test.ts |
| testRejectedKeyIsAnErrorAndSuspendsAccess | test/page/look_through_data_status_test.ts |
| testStorageLineShowsTheReasonInsteadOfTheMode | test/page/look_through_data_status_test.ts |
| testEveryStatusMapsToADistinctText | test/page/look_through_data_status_test.ts |
| testUnconfirmedAndDiskFailureCarryALimitationButPersistentDoesNot | test/page/look_through_data_status_test.ts |
| testClosedStoreIsDisplayedLikeASessionOnlyStore | test/page/look_through_data_status_test.ts |
| testRetryHintAppearsWheneverTheNextAttemptIsKnown | test/page/look_through_data_status_test.ts |
| testSourceDeclarationDenominatorAndReportedHoldingsTexts | test/page/look_through_data_status_test.ts |
| testWithoutRetentionOnlyTheAttemptTextIsVisible | test/page/look_through_data_status_test.ts |
| testAnalysisIsAlwaysShownWithoutUploadOrMappingRequirement | test/page/look_through_data_status_test.ts |
| testBuildingTheStatusModelNeverTriggersAGatewayRequest | test/page/look_through_data_status_test.ts |
| testCompositionWithNegativeWeightsIsRejectedWithItsReason | test/page/look_through_data_status_test.ts |
| testRejectionReasonFollowsAFixedPriority | test/page/look_through_data_status_test.ts |
| testNettedRowsWithoutIdentifierAreNamedInTheTooltip | test/page/look_through_data_status_test.ts |
| testUsableDataShowsTheCalculatedShare | test/page/look_through_data_status_test.ts |
| testShortTextsForFailuresAndSuspension | test/page/look_through_data_status_test.ts |
| testPendingRefreshIsFetchingWithoutShare | test/page/look_through_data_status_test.ts |
| testUnclassifiedSecurityWithoutAttemptIsListedAsNotRetrieved | test/page/look_through_data_status_test.ts |
| testMissingCredentialsAreTerminalAndNotProgress | test/page/look_through_data_status_test.ts |
| testMissingCredentialsDoNotOverrideAnAttemptOrRetainedData | test/page/look_through_data_status_test.ts |
| testSecurityClassifiedAsDirectEquityIsNotListed | test/page/look_through_data_status_test.ts |
| testReceivedCompositionStaysListedWhateverTheClassification | test/page/look_through_data_status_test.ts |
| testStatusRowCountsRunningAndAnsweredLookupsAndNamesTheFailure | test/page/look_through_data_status_test.ts |
| testStatusRowNamesWaitingLookupsWithoutCallingThemData | test/page/look_through_data_status_test.ts |
| testStatusRowSummarizesSettledDataWithoutProgressWording | test/page/look_through_data_status_test.ts |
| testStatusRowWithoutRowsIsEmpty | test/page/look_through_data_status_test.ts |
| testSummaryLineJoinsAllFactsForPersistentStorage | test/page/look_through_data_status_test.ts |
| testSummaryLineKeepsALimitedPersistenceAsItsOwnWarning | test/page/look_through_data_status_test.ts |
| testSummaryLineWithoutCompanyDataKeepsTheStorageFact | test/page/look_through_data_status_test.ts |

## io.portfoliolens.page.LookThroughViewPresenterTest

| Java test | TypeScript |
| --- | --- |
| testCalculatingStateUntilTheFirstResult | test/page/look_through_view_presenter_test.ts |
| testMergedCompanyNamesItsOtherListings | test/page/look_through_view_presenter_test.ts |
| testDirectlyClassifiedSecuritiesExcludeFundsAndUnknownSecurities | test/page/look_through_view_presenter_test.ts |
| testDirectAndTwoFundOverlapAggregatesIntoOneCompanyWithTraceableSources | test/page/look_through_view_presenter_test.ts |
| testSingleDirectCompanyIsCompleteWhileZeroCategoriesStayVisible | test/page/look_through_view_presenter_test.ts |
| testIncompleteValuationWithholdsEveryShareAndStaysPartial | test/page/look_through_view_presenter_test.ts |
| testExcludedNegativePositionStaysVisibleAndPreventsCompleteStatus | test/page/look_through_view_presenter_test.ts |
| testRoundedResidualKeepsResultPartialAlthoughSharesReachOne | test/page/look_through_view_presenter_test.ts |
| testUnverifiedCompositionCompletenessStaysPartialDespiteExactAllocation | test/page/look_through_view_presenter_test.ts |
| testAffirmativelyCompleteCompositionCanReachCompleteCoverage | test/page/look_through_view_presenter_test.ts |
| testValuedFundWithZeroResidualStaysCountedWithoutZeroRows | test/page/look_through_view_presenter_test.ts |
| testCompaniesWorthLessThanTheMinorUnitAreNeitherListedNorRanked | test/page/look_through_view_presenter_test.ts |
| testCompaniesSortByTotalDescendingThenByIdentifier | test/page/look_through_view_presenter_test.ts |
| testChartModelHasOnlyCompaniesWithDirectAndIndirectParts | test/page/look_through_view_presenter_test.ts |
| testChartModelWithoutCompaniesIsEmpty | test/page/look_through_view_presenter_test.ts |
| testChartModelSortsAndCapsTheTopCompanies | test/page/look_through_view_presenter_test.ts |
| testLegendListsOnlyCategoriesWithAValue | test/page/look_through_view_presenter_test.ts |
| testEveryRowCarriesItsExactValueAndCategory | test/page/look_through_view_presenter_test.ts |
| testUnverifiedCompositionShowsIssuerWithNoticeAndPartialCoverage | test/page/look_through_view_presenter_test.ts |
| testEmptyPortfolioIsReportedAsEmptyWithoutInventingCategories | test/page/look_through_view_presenter_test.ts |
| testKnownFundWithoutCompositionHasSpecificExplanation | test/page/look_through_view_presenter_test.ts |
| testShortfallDoesNotLookLikeMissingClassification | test/page/look_through_view_presenter_test.ts |
| testCompleteDeclarationCannotValidateUnknownAllocationSemantics | test/page/look_through_view_presenter_test.ts |
| testEqualResultsProduceEqualAndUniqueKeys | test/page/look_through_view_presenter_test.ts |
| testDistinctCompaniesWithTheSameLabelKeepDistinctKeys | test/page/look_through_view_presenter_test.ts |
| testSummaryOfPartialCoverageCountsFundsAndSplitsCoverage | test/page/look_through_view_presenter_test.ts |
| testTinyUnresolvedRemainderStaysVisibleAndNeverReadsAsFullCoverage | test/page/look_through_view_presenter_test.ts |
| testMissingDenominatorWithholdsPercentagesAndNamesTheMissingValuation | test/page/look_through_view_presenter_test.ts |
| testOnlyDirectHoldingsNeedNoComposition | test/page/look_through_view_presenter_test.ts |
| testEmptyPortfolioHasNoCoverageAndNeedsNoComposition | test/page/look_through_view_presenter_test.ts |
| testCountryGroupsSumToTheCompanyExposureWithUnknownAndPending | test/page/look_through_view_presenter_test.ts |
| testCompanyGroupingKeepsFlatRows | test/page/look_through_view_presenter_test.ts |
| testRegionsUseTheLensRegionTable | test/page/look_through_view_presenter_test.ts |
| testSectorsMapToGicsByNameAndKeepUnmatchedNames | test/page/look_through_view_presenter_test.ts |
| testCurrencyGroupsAndStableKeysWhenEnrichmentMovesACompany | test/page/look_through_view_presenter_test.ts |
| testRevenueRegionSplitsCompaniesAndTotalsEqualTheCompanyExposure | test/page/look_through_view_presenter_test.ts |
| testRevenueRegionFallsBackToTheHeadquartersCountry | test/page/look_through_view_presenter_test.ts |
| testRevenueRegionWithoutAnyDataKeepsAllCompaniesUnallocated | test/page/look_through_view_presenter_test.ts |
| testOverlapMatrixOfTwoFundsAndItsTooltip | test/page/look_through_view_presenter_test.ts |
| testOverlapNeedsTwoDecomposedFundsAndNamesTheOthers | test/page/look_through_view_presenter_test.ts |
| testLargestCompanyOfEvenlySpreadCompanies | test/page/look_through_view_presenter_test.ts |
| testLargestCompanyAboveTenPercentIsDominant | test/page/look_through_view_presenter_test.ts |
| testLargestCompanyBelowTenPercentIsNotDominant | test/page/look_through_view_presenter_test.ts |
| testConcentrationOfEvenlySpreadCompaniesIsTheirCount | test/page/look_through_view_presenter_test.ts |
| testConcentrationTooltipExplainsTheCalculationWithTwoExamples | test/page/look_through_view_presenter_test.ts |
| testConcentrationUsesSharesOfCompanyExposure | test/page/look_through_view_presenter_test.ts |
| testConcentrationIsWithheldWithoutCompanyExposure | test/page/look_through_view_presenter_test.ts |
| testListedConstituentWithoutClassificationIsAssumedCompany | test/page/look_through_view_presenter_test.ts |
| testCompanyAboveTenPercentIsNamedByTheAttentionIndicator | test/page/look_through_view_presenter_test.ts |
| testLargestCompanyIsWithheldWithoutCompanyExposure | test/page/look_through_view_presenter_test.ts |

## io.portfoliolens.page.PageLogicTest

| Java test | TypeScript |
| --- | --- |
| testParseAddress | test/page/page_logic_test.ts |
| testPerformanceStateInTheAddress | test/page/page_logic_test.ts |
| testViewInTheAddress | test/page/page_logic_test.ts |
| testAddressWithoutViewMapsToTheViewThatHoldsIt | test/page/page_logic_test.ts |
| testSwitchingTheViewKeepsTheRestOfTheAddress | test/page/page_logic_test.ts |
| testSubTabInTheAddress | test/page/page_logic_test.ts |
| testNoPeriodInTheAddressSelectsTheDefaultInEveryStack | test/page/page_logic_test.ts |
| testChangesOfViewAndSubTabKeepEveryOtherPart | test/page/page_logic_test.ts |
| testViewsOfTheScriptAreThoseOfTheServer | test/page/page_logic_test.ts |
| testFormatAddress | test/page/page_logic_test.ts |
| testLevelOfAGroup | test/page/page_logic_test.ts |
| testPartOfACompany | test/page/page_logic_test.ts |
| testLevelThatDoesNotExist | test/page/page_logic_test.ts |
| testMergedLevels | test/page/page_logic_test.ts |
| testExploredLevelShowsMembersUntilHalfIsMerged | test/page/page_logic_test.ts |
| testExploredLevelShowsAtMostThreeThousandMembers | test/page/page_logic_test.ts |
| testExploredLevelWithSmallRestIsUnchanged | test/page/page_logic_test.ts |
| testCrumbs | test/page/page_logic_test.ts |
| testSearch | test/page/page_logic_test.ts |

## io.portfoliolens.page.PageViewsTest

| Java test | TypeScript |
| --- | --- |
| testOneChipCountsTheSignalsOfARow | test/page/page_views_test.ts |
| testMissingBenchmarkNamesItsCause | test/page/page_views_test.ts |
| testLotsAreGroupedPerInstrumentWithAscendingReturns | test/page/page_views_test.ts |

## io.portfoliolens.page.PerformanceTableParityTest

| Java test | TypeScript |
| --- | --- |
| testScriptWritesTheServersTable | test/page/performance_table_parity_test.ts |
| testMeaningMarkers | test/page/performance_table_parity_test.ts |

## io.portfoliolens.page.StrategyEvidenceTest

| Java test | TypeScript |
| --- | --- |
| testAlphaConsistentWithLuck | test/page/strategy_evidence_test.ts |
| testAlphaDistinguishable | test/page/strategy_evidence_test.ts |
| testExcessFromExposureOnly | test/page/strategy_evidence_test.ts |

## io.portfoliolens.page.StyleTest

| Java test | TypeScript |
| --- | --- |
| testDataColoursHaveALightAndADarkValue | test/page/style_test.ts |
| testDarkValuesDifferFromLightValues | test/page/style_test.ts |
| testNoColourLiteralOutsideTheTokenBlocks | test/page/style_test.ts |
| testOneDisclosureControlWithoutTextTriangles | test/page/style_test.ts |
| testTileLinesLeadFromLabelToCount | test/page/style_test.ts |
| testInfoHintGetsNoDisclosureChevron | test/page/style_test.ts |
| testChipsAndFixedTableHeadersAreNotCut | test/page/style_test.ts |
| testHoverRowsBetweenLinesAreFlat | test/page/style_test.ts |
| testOverlapTextHasAContrastColourOnDarkCells | test/page/style_test.ts |
| testFourFontSizesForHtmlText | test/page/style_test.ts |
| testSpacingTokensAndCards | test/page/style_test.ts |
| testReviewRowsAndTallExposureAndOverlap | test/page/style_test.ts |
| testOneTabDesignAndTheSignalBadge | test/page/style_test.ts |
| testPairedCardsHaveEqualHeight | test/page/style_test.ts |
| testEmphasisLevelsAreReadable | test/page/style_test.ts |
| testOneAlignmentLinePerCardWithChevronsInTheGutter | test/page/style_test.ts |
| testStateColoursKeepTheContrastOnTheirTints | test/page/style_test.ts |
| testLeadCardBoldsTheHeadlineRowAndTheAmounts | test/page/style_test.ts |
| testStateCardTintsItsText | test/page/style_test.ts |
| testViewTabCountIsNotClipped | test/page/style_test.ts |
| testStateCardHasAnOutlineOnItsTint | test/page/style_test.ts |
| testLineColoursAndStripesKeepTheirContrast | test/page/style_test.ts |
| testNarrowScreensKeepThePageWidth | test/page/style_test.ts |
| testStripesAndHoverKeepTheBars | test/page/style_test.ts |
| testSpaceAboveHeadings | test/page/style_test.ts |
| testTouchScreens | test/page/style_test.ts |

## io.portfoliolens.page.TreemapLayoutTest

| Java test | TypeScript |
| --- | --- |
| testTilesCoverTheAreaInProportion | test/page/treemap_layout_test.ts |
| testTilesAreSquarishForThePaperExample | test/page/treemap_layout_test.ts |
| testHundredsOfTinyCompaniesKeepOwnTilesInSizeOrder | test/page/treemap_layout_test.ts |
| testZeroWeightsAndEmptyAreaAreSkipped | test/page/treemap_layout_test.ts |
| testGroupsGetHeaderStripAndMembersInside | test/page/treemap_layout_test.ts |
| testMergedTileIsPlacedLast | test/page/treemap_layout_test.ts |

## io.portfoliolens.page.TreemapParityTest

| Java test | TypeScript |
| --- | --- |
| testJavaAndPageScriptGiveTheSameTreemap | test/page/treemap_parity_test.ts |
| testMergedLabelText | test/page/treemap_parity_test.ts |

## io.portfoliolens.provider.CompositionCredentialsTest

| Java test | TypeScript |
| --- | --- |
| testValidKeyIsReturned | test/provider/composition_credentials_test.ts |
| testMissingKeyIsUnconfigured | test/provider/composition_credentials_test.ts |
| testInvalidKeysAreRefused | test/provider/composition_credentials_test.ts |
| testUnreadableStoreIsUnavailableWithoutLeakingTheKey | test/provider/composition_credentials_test.ts |

## io.portfoliolens.provider.EulerpoolBenchmarkSourceTest

| Java test | TypeScript |
| --- | --- |
| testProfileQuotesAndFxRequestsCarryOnlyIdentifiersAndDates | test/provider/eulerpool_benchmark_source_test.ts |
| testNoRequestWithoutKey | test/provider/eulerpool_benchmark_source_test.ts |
| testNoRequestWithoutConfirmation | test/provider/eulerpool_benchmark_source_test.ts |
| testBudgetRefusalMakesNoRequest | test/provider/eulerpool_benchmark_source_test.ts |
| testUnknownOrMalformedCurrency | test/provider/eulerpool_benchmark_source_test.ts |
| testMalformedSeries | test/provider/eulerpool_benchmark_source_test.ts |
| testHttpFailuresAreReasonsNotExceptionsWithPayload | test/provider/eulerpool_benchmark_source_test.ts |
| testAuthenticationFailureSuspendsTheAccount | test/provider/eulerpool_benchmark_source_test.ts |
| testTransportFailureAndInvalidKey | test/provider/eulerpool_benchmark_source_test.ts |
| testIdentifiersAreRestricted | test/provider/eulerpool_benchmark_source_test.ts |
| testFxRangeCoversTheMissingDays | test/core/benchmark_source_test.ts |

## io.portfoliolens.provider.EulerpoolFundCompositionProviderTest

| Java test | TypeScript |
| --- | --- |
| testIdentifierOnlyRequestUsesBearerHeaderAndIsinPreference | test/provider/eulerpool_fund_composition_provider_test.ts |
| testExactDecimalAndIndependentProvenanceWithoutAcceptanceClaims | test/provider/eulerpool_fund_composition_provider_test.ts |
| testHundredPercentAndEquityLabelDoNotValidateSemantics | test/provider/eulerpool_fund_composition_provider_test.ts |
| testNullAndMissingFieldsRemainUnknown | test/provider/eulerpool_fund_composition_provider_test.ts |
| testEmptyResponsesAreNotReplacementSnapshots | test/provider/eulerpool_fund_composition_provider_test.ts |
| testMalformedResponseIsRedacted | test/provider/eulerpool_fund_composition_provider_test.ts |
| testDuplicatesSignedAndOverfullWeightsAreNotDiscardedOrNormalized | test/provider/eulerpool_fund_composition_provider_test.ts |
| testMixedRowRefreshDatesAreNotReportedAsNewestOrEffectiveDate | test/provider/eulerpool_fund_composition_provider_test.ts |
| testProviderSymbolLookupWithoutSearchOrEnrichmentRequests | test/provider/eulerpool_fund_composition_provider_test.ts |
| testMissingOrUnsafeIdentifiersDoNotCauseRequests | test/provider/eulerpool_fund_composition_provider_test.ts |
| testMissingAndInvalidCredentialsDoNotCauseRequests | test/provider/eulerpool_fund_composition_provider_test.ts |
| testAccountsAreResolvedIndependentlyOnEveryCall | test/provider/eulerpool_fund_composition_provider_test.ts |
| testFailureStatusesNeverExposeReflectedBodyOrRetryForAuth | test/provider/eulerpool_fund_composition_provider_test.ts |
| testRateLimitRetryMetadataUsesClockAndHttpDate | test/provider/eulerpool_fund_composition_provider_test.ts |
| testTransportAndCredentialErrorsAreRedacted | test/provider/eulerpool_fund_composition_provider_test.ts |
| testDiscoveryIsSafelyUnconfiguredAndPersistenceAlwaysUnverified | test/provider/eulerpool_fund_composition_provider_test.ts |
| testPersistencePermittedOnlyForConfirmedAccount | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassifyStockAsGroupedEquity | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassifyEtfAsFundWithoutCompany | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassifyBondThroughBondListFallback | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassifyUnknownReturnsEmpty | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassificationDoesNotHideTransportErrors | test/provider/eulerpool_fund_composition_provider_test.ts |
| testProfileFallbackRequiresMatchingIdentity | test/provider/eulerpool_fund_composition_provider_test.ts |
| testDifferentIsinIsNotAcceptedFromSingleOrTickerMatch | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassificationFailureStopsFallbackRequests | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClassificationRequestCostBoundsFallbacks | test/provider/eulerpool_fund_composition_provider_test.ts |
| testConstituentIsClassifiedFromItsProfileInOneRequestAndSharesIt | test/provider/eulerpool_fund_composition_provider_test.ts |
| testProfileNotFoundIsSharedAndSearchDecides | test/provider/eulerpool_fund_composition_provider_test.ts |
| testSearchAnswerForOtherIsinOrMalformedBodyIsAnAnsweredLookup | test/provider/eulerpool_fund_composition_provider_test.ts |
| testClientErrorsOfOneInstrumentAreAnsweredLookups | test/provider/eulerpool_fund_composition_provider_test.ts |
| testServerErrorsAndTimeoutsAreNotAnswers | test/provider/eulerpool_fund_composition_provider_test.ts |
| testInstrumentWithoutIsinIsOnlySearched | test/provider/eulerpool_fund_composition_provider_test.ts |
| testSecondaryTickerDoesNotCreateConflictingAliasesAcrossFunds | test/provider/eulerpool_fund_composition_provider_test.ts |
| testLegitimateDuplicateRowsAreKept | test/provider/eulerpool_fund_composition_provider_test.ts |
| testRepeatedSecurityWithSameNominalAndDifferentWeightIsMalformed | test/provider/eulerpool_fund_composition_provider_test.ts |
| testCompanyProfileFieldsAreParsedStrictly | test/provider/eulerpool_fund_composition_provider_test.ts |
| testCompanyProfileUnmappedCountryNotFoundAndMalformedAnswers | test/provider/eulerpool_fund_composition_provider_test.ts |
| testRevenueRegionsUseLatestPeriodAndLargestGeographicalAxis | test/provider/eulerpool_fund_composition_provider_test.ts |
| testRevenueRegionsNotFoundEmptyAndMalformedAnswers | test/provider/eulerpool_fund_composition_provider_test.ts |

## io.portfoliolens.provider.FundCompositionProviderTest

| Java test | TypeScript |
| --- | --- |
| testDiscoveredProvidersAreSubstitutableWithoutOwnedConstituents | test/provider/fund_composition_provider_test.ts |
| testPoliciesAndPreferencesAreIsolatedByProviderAndAccount | test/provider/fund_composition_provider_test.ts |
| testRawRowsRemainImmutableAndAvailableForValidation | test/provider/fund_composition_provider_test.ts |
| testFailuresCannotReplaceSnapshotsOrInventProvenance | test/provider/fund_composition_provider_test.ts |
| testRetentionRequiresAnExplicitGrant | test/provider/fund_composition_provider_test.ts |

## io.portfoliolens.provider.GleifCompanyRegisterTest

| Java test | TypeScript |
| --- | --- |
| testSingleIsinIsAttributedWithHeadquartersAndLegalCountry | test/provider/gleif_company_register_test.ts |
| testEmptyBatchIsDefinitiveForAllIsins | test/provider/gleif_company_register_test.ts |
| testBatchWithRecordsFallsBackToSingleLookupsAndAmbiguityIsNoRecord | test/provider/gleif_company_register_test.ts |
| testUnassignedCountryIsUnknownAndMalformedAnswersFail | test/provider/gleif_company_register_test.ts |
| testRateLimitCarriesRetryTime | test/provider/gleif_company_register_test.ts |

## io.portfoliolens.provider.ProviderRequestContentTest

| Java test | TypeScript |
| --- | --- |
| testEulerpoolRequestsCarryOnlyTheIdentifierAndKey | test/provider/provider_request_content_test.ts |
| testRegisterRequestsCarryOnlyIdentifiersAndNoKey | test/provider/provider_request_content_test.ts |

## io.portfoliolens.source.PpClientTest

| Java test | TypeScript |
| --- | --- |
| testOnlyGetWithoutOriginAndTokenExceptForVersion | test/source/pp_client_test.ts |
| testNonLoopbackUrlIsRefusedBeforeAnyRequest | test/source/pp_client_test.ts |
| testVersionToleratesUnknownAndMissingOptionalFields | test/source/pp_client_test.ts |
| testUnreachablePp | test/source/pp_client_test.ts |
| testRejectedTokenIsNamedWithoutPrintingIt | test/source/pp_client_test.ts |
| testProblemTypesMapToDistinctKinds | test/source/pp_client_test.ts |
| testFilesIgnoreUnknownFields | test/source/pp_client_test.ts |
| testHoldingsMapping | test/source/pp_client_test.ts |
| testReportingCurrencyIsPassedAsQueryParameter | test/source/pp_client_test.ts |
| testMissingRequiredFieldNamesEndpointAndField | test/source/pp_client_test.ts |
| testInstrumentsWithAbsentOptionalFieldsAndNullCurrency | test/source/pp_client_test.ts |

## io.portfoliolens.source.PpPerformanceClientTest

| Java test | TypeScript |
| --- | --- |
| testPerformanceRequestAndMapping | test/source/pp_performance_client_test.ts |
| testPerformanceWithoutReportingCurrency | test/source/pp_performance_client_test.ts |
| testPerformanceMissingBreakdownFieldNamesEndpointAndField | test/source/pp_performance_client_test.ts |
| testInstrumentPerformanceRequestAndMapping | test/source/pp_performance_client_test.ts |
| testInstrumentGroupMissingRequiredFieldNamesEndpointAndField | test/source/pp_performance_client_test.ts |
| testTradesRequestAndMapping | test/source/pp_performance_client_test.ts |
| testUnknownTradeStatusAndDirectionAreKept | test/source/pp_performance_client_test.ts |
| testTradesWithoutWarningsFieldAreRefused | test/source/pp_performance_client_test.ts |
| testTradeMissingRequiredFieldNamesEndpointAndField | test/source/pp_performance_client_test.ts |

## io.portfoliolens.source.RestValuationAdapterTest

| Java test | TypeScript |
| --- | --- |
| testCashAndUnknownTypesAreOutsideTheDenominator | test/source/rest_valuation_adapter_test.ts |
| testConvertedHoldingEntersWithReportingCurrencyValue | test/source/rest_valuation_adapter_test.ts |
| testEdgeCasesBecomeDiagnostics | test/source/rest_valuation_adapter_test.ts |
| testSilentOneToOneConversionIsMissingConversion | test/source/rest_valuation_adapter_test.ts |
| testShortIsExcludedWithoutReducingPositiveDenominator | test/source/rest_valuation_adapter_test.ts |
| testEmptySelectionHasNoPercentageDenominator | test/source/rest_valuation_adapter_test.ts |
| testAmountsRoundHalfEvenToHundredths | test/source/rest_valuation_adapter_test.ts |
| testInstrumentWithoutMasterDataKeepsHoldingName | test/source/rest_valuation_adapter_test.ts |

## io.portfoliolens.testing.FakePpServerTest

| Java test | TypeScript |
| --- | --- |
| testRefusesOriginHeaderAndAcceptsPlainRequests | test/support/fake_pp_server_test.ts |
| testRefusesNonLoopbackHostHeader | test/support/fake_pp_server_test.ts |
