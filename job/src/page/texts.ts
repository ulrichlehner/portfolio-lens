// Port of io.portfoliolens.page.Texts: the English texts of the page, in the order of the Java class. Patterns use the
// placeholders of java.text.MessageFormat (see message_format.ts); `''` in a pattern is one quote. The values are the
// ones the Java class holds (test/data/java_page_vectors.json pins their digest).
import type { Exclusion } from "../core/trade_mirror.ts";

export const LabelBreakdown = "Breakdown";

export const LensQualityLookupFailed = "Lookup failed for {0,choice,1#1 fund|1<{0} funds}";

export const LensQualityNoComposition = "{0,choice,1#1 fund|1<{0} funds} without composition";

export const LensQualityNoValuation = "A security has no valuation";

export const LensQualityRejected = "Composition rejected for {0,choice,1#1 fund|1<{0} funds}";

export const LensQualityUnresolved = "Unresolved value: {0}";

export const LookThroughAttributeSourceIsinPrefix = "ISIN prefix";

export const LookThroughAttributeSourceProvider = "provider profile";

export const LookThroughAttributeSourceRegister = "legal entity register";

export const LookThroughBannerCheckKey = "Check API key...";

export const LookThroughBannerNoKey =
  "Funds and directly held shares are broken down by company with an Eulerpool API key.";

export const LookThroughBannerSetUpKey = "Set up API key...";

export const LookThroughBannerSuspended =
  "Eulerpool rejected the API key or its permission. Funds are not broken down until this is fixed.";

export const LookThroughBreakdownBy = "Group by";

export const LookThroughCategoryCashOrOther = "Cash or other assets";

export const LookThroughCategoryNetCash = "Net cash of funds";

export const LookThroughNetCashTooltip =
  "Negative cash balances that funds report as rows without identifier. Companies are shown at the funds' real weights; this amount reconciles them with the securities value.";

export const LookThroughNetCashNotShown = "Not shown: net cash of funds {0} ({1})";

export const LookThroughStatusNetCash = "Includes net cash {0} of the fund (rows without identifier)";

export const LookThroughStatusRejectedNetCash = "Rejected: negative net cash beyond {0}";

export const LookThroughStatusExplainNetCash =
  "The provider returned a composition whose rows without identifier net to a negative cash balance beyond {0} of the fund, which likely means leverage. The fund stays unresolved.";

export const LookThroughCategoryCashOrOtherTooltip =
  "Cash, bonds, derivatives and other positions in funds that are not company shares.";

export const LookThroughCategoryUngroupedEquity = "Ungrouped equity";

export const LookThroughCategoryUngroupedEquityTooltip =
  "Equity positions in funds that could not be assigned to a company.";

export const LookThroughCategoryUnresolved = "Not yet decomposed";

export const LookThroughCategoryUnresolvedTooltip =
  "Positions in funds that could not be assigned to a company: cash, funds within funds, bonds or securities without a classification.";

export const LookThroughCategoryUnverified = "Unverified provider positions";

export const LookThroughCategoryUnverifiedTooltip =
  "Positions reported by the data provider whose weights could not be verified.";

export const LookThroughChartBarColor = "Bar color:";

export const LookThroughChartEmpty = "No company exposure to show yet.";

export const LookThroughChartHeldDirectly = "Held directly";

export const LookThroughChartOverlap = "Overlap";

export const LookThroughChartThroughFunds = "Through funds";

export const LookThroughChartTileColor = "Tile color:";

export const LookThroughChartTopCompanies = "Top 20";

export const LookThroughChartTreemap = "Treemap";

export const LookThroughColumnCompany = "Company / instrument";

export const LookThroughColumnDirect = "Held directly";

export const LookThroughColumnGrouped = "{0} / company";

export const LookThroughColumnIndirect = "Through funds";

export const LookThroughColumnRank = "#";

export const LookThroughColumnShare = "Share of selected value";

export const LookThroughColumnTotal = "Total";

export const LookThroughCompanyDataComplete = "Company data: {0} of {1} loaded";

export const LookThroughCompanyDataLoading = "Company data: {0} of {1} loaded, loading more";

export const LookThroughCompanyDataNoAccess = "Company data: {0} of {1} loaded, access denied by the provider";

export const LookThroughCompanyDataNoKey = "Company data: {0} of {1} loaded, no API key configured";

export const LookThroughCompanyDataPaused = "Company data: {0} of {1} loaded, requests paused until {2}";

export const LookThroughCompanyDataPausedOpen = "Company data: {0} of {1} loaded, requests paused";

export const LookThroughCompanyDataUnavailable =
  "Company data: {0} of {1} loaded, provider not reachable, next attempt at {2}";

export const LookThroughCoverageCaption = "Coverage:";

export const LookThroughCoverageCompanies = "Companies";

export const LookThroughCoverageUnavailable =
  "Coverage cannot be calculated because the securities value is incomplete.";

export const LookThroughDetailCountry = "Country: {0} (source: {1})";

export const LookThroughDetailListings = "Includes {0}, linked to the same company by the GLEIF register";

export const LookThroughListing = "{0} ({1})";

export const LookThroughDetailRevenue = "{0} of revenue, period ending {1}";

export const LookThroughDetailRevenueFallback =
  "{0} of revenue, allocated to the headquarters country as fallback (no revenue data)";

export const LookThroughDetailRevenueScaled =
  "{0} of revenue, period ending {1}; reported entries add up to {2}, scaled to 100 %";

export const LookThroughDetailUnnamedInstrument = "Unnamed instrument";

export const LookThroughGroupCompanies = "{0} companies";

export const LookThroughGroupNoRevenue = "No revenue data ({0})";

export const LookThroughGroupPending = "Pending ({0})";

export const LookThroughGroupUnknown = "Unknown ({0})";

export const LookThroughGroupingCompany = "Company";

export const LookThroughGroupingCountry = "Country (headquarters)";

export const LookThroughGroupingCurrency = "Currency";

export const LookThroughGroupingIndustry = "Industry";

export const LookThroughGroupingMarket = "Market classification";

export const LookThroughGroupingRegion = "Region";

export const LookThroughGroupingRevenueRegion = "Revenue region";

export const LookThroughGroupingSector = "Sector";

export const LookThroughLabelCalculating = "Breakdown is being calculated...";

export const LookThroughLabelComplete = "Complete coverage";

export const LookThroughLabelDenominator =
  "Denominator: current value of held securities, excluding account cash ({0})";

export const LookThroughLabelEmptyPortfolio =
  "No current holdings in this portfolio file. The breakdown covers every instrument that Portfolio Performance reports as held.";

export const LookThroughLabelNoDenominator =
  "No denominator: share percentages are withheld because the held securities value is incomplete or zero.";

export const LookThroughLabelPartial = "Partial coverage";

export const LookThroughNoticePartial =
  "Coverage is partial: part of the securities value could not be looked through to companies.";

export const LookThroughNoticeComplete =
  "Coverage is complete: the whole securities value is looked through to companies.";

export const LookThroughLabelScope = "All portfolio positions with holdings as of {0}. Account cash is excluded.";

export const LookThroughLabelUnverifiedNotice =
  "The underlying issuers are shown from provider data, but the allocation semantics of the fund weights are not validated. Coverage stays partial.";

export const LookThroughNoticeConcentration = "{0} accounts for {1} of the portfolio value.";

export const LookThroughNoticeExcluded = "Not included: {0}";

export const LookThroughOverlapExcluded = "Not decomposed: {0}";

export const LookThroughOverlapLargestShared = "Largest shared companies";

export const LookThroughOverlapNeedTwoFunds = "At least two decomposed funds are needed to show the overlap.";

export const LookThroughOverlapShared = "Shared companies: {0}";

export const LookThroughOverlapSharedCount = "{0} shared";

export const LookThroughReasonAmbiguousClassification = "Ambiguous instrument type";

export const LookThroughReasonAmbiguousCompany = "Ambiguous company grouping";

export const LookThroughReasonAmbiguousIdentity = "Ambiguous identifier";

export const LookThroughReasonCompositionShortfall = "Portion not covered by the supplied weights";

export const LookThroughReasonLookupFailed = "Lookup failed, will retry";

export const LookThroughReasonLookupPending = "Not yet looked up";

export const LookThroughReasonMissingCompany = "No company grouping";

export const LookThroughReasonMissingComposition = "No composition available for this fund";

export const LookThroughReasonMissingConversion = "Missing currency conversion";

export const LookThroughReasonMissingIdentifiers = "No identifier";

export const LookThroughReasonMissingIdentity = "No classification";

export const LookThroughReasonMissingResolution = "No classification evidence";

export const LookThroughReasonMissingValuation = "Missing valuation";

export const LookThroughReasonNameNotCompany = "Name indicates fund, cash or derivative";

export const LookThroughReasonNoClassificationFound = "No classification found";

export const LookThroughReasonProviderWeightUnverified = "Provider weight, not validated";

export const LookThroughReasonTraversalStopped = "Decomposition stopped: cycle, depth limit or inconsistent identity";

export const LookThroughReasonUnknownClassification = "Unknown instrument type";

export const LookThroughReasonUnsupportedNegativePosition = "Unsupported negative position";

export const LookThroughReasonUnusableComposition = "Composition cannot be used (weights or exposure basis)";

export const LookThroughRefreshAction = "Refresh";

export const LookThroughRegionApac = "Asia Pacific";

export const LookThroughRegionEmea = "Europe, Middle East and Africa";

export const LookThroughRegionGreaterChina = "Greater China (China, Hong Kong, Taiwan)";

export const LookThroughRegionLatam = "Latin America";

export const LookThroughRegionOther = "Other or unspecified";

export const LookThroughRevenueCoverage =
  "Revenue data: {0} by revenue, {1} by headquarters as fallback, {2} without data; reporting periods: {3}.";

export const LookThroughRevenueCoverageNone = "No revenue data is available for the companies.";

export const LookThroughRevenueIncomplete =
  "{0} companies report revenue splits that do not add up to 100 %. They are scaled to 100 %.";

export const LookThroughSourceAssumed = "assumed, not confirmed";

export const LookThroughSourceDirect = "Direct holding";

export const LookThroughSourceIndirect = "via {0} (origin: {1})";

export const LookThroughStatusAgeFormatter = "{0,choice,0#less than an hour|1#one hour|1<{0,number} hours}";

export const LookThroughStatusAssumedCompanies =
  "{0,choice,1#1 position|1<{0,number,integer} positions} assumed to be companies ({1})";

export const LookThroughStatusAttemptAuthenticationFailed =
  "Authentication failed. Reconfigure the provider key before retrying.";

export const LookThroughStatusAttemptCancelled = "The last retrieval attempt was cancelled.";

export const LookThroughStatusAttemptEntitlementFailed =
  "Entitlement failed. Confirm the provider permission before retrying.";

export const LookThroughStatusAttemptFailed = "The last retrieval attempt failed.";

export const LookThroughStatusAttemptMalformedResponse =
  "The last response was not captured as a consistent composition.";

export const LookThroughStatusAttemptRateLimited =
  "The provider rate limit was reached during the last retrieval attempt.";

export const LookThroughStatusAttemptReceived =
  "Source data was retrieved from the provider. Retrieval itself is not a statement about consistency or completeness.";

export const LookThroughStatusAttemptUnavailable = "The provider has no composition data for this source right now.";

export const LookThroughStatusAttemptUnsupported = "The provider does not support composition data for this source.";

export const LookThroughStatusChecking = "Not retrieved yet";

export const LookThroughStatusColumnFund = "Instrument";

export const LookThroughStatusColumnRetrieved = "Composition date";

export const LookThroughStatusColumnShare = "Looked through";

export const LookThroughStatusColumnStatus = "Status";

export const LookThroughStatusExplainInvalidWeight =
  "The provider returned a composition with missing or invalid weights. The fund stays unresolved.";

export const LookThroughStatusExplainMalformed =
  "The provider response could not be read as a composition. The fund stays unresolved.";

export const LookThroughStatusExplainNegativeWeight =
  "The provider returned a composition with negative weights. The fund stays unresolved.";

export const LookThroughStatusExplainNotConfigured = "Without an Eulerpool API key this instrument is not broken down.";

export const LookThroughStatusExplainRejected =
  "The provider returned a composition that failed validation. The fund stays unresolved.";

export const LookThroughStatusExplainTotalAboveOne =
  "The provider returned a composition whose weights add up to more than 100 %. The fund stays unresolved.";

export const LookThroughStatusFailed = "Refresh failed";

export const LookThroughStatusFetching = "Fetching...";

export const LookThroughStatusFresh = "Retrieval is fresh: {0} ago";

export const LookThroughStatusHoldingsDate = "Holdings effective as of {0}";

export const LookThroughStatusHoldingsUnavailable = "The holdings effective date is not available.";

export const LookThroughStatusKeyRejected = "Key rejected";

export const LookThroughStatusLimitationDiskFailure =
  "Writing composition data to the Lens cache directory failed. Composition data was used for this run only; the next run retrieves it again.";

export const LookThroughStatusLimitationSessionOnly =
  "Provider data is neither requested nor stored until local storage is confirmed with LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true.";

export const LookThroughStatusMalformed = "Malformed provider response";

export const LookThroughStatusModeDiskFailure = "Session only: writing composition data to disk failed";

export const LookThroughStatusNettedIdentifierlessRows =
  "Cash and currency rows without identifier were netted; the remainder stays unresolved.";

export const LookThroughStatusNoAccess = "No access";

export const LookThroughStatusNoAttempt = "No retrieval attempt has been made yet.";

export const LookThroughStatusNoComposition = "No composition available";

export const LookThroughStatusNotConfigured = "No API key";

export const LookThroughStatusOk = "OK";

export const LookThroughStatusPaneEmpty = "No composition data status is available yet.";

export const LookThroughStatusPaneTitle = "Data status";

export const LookThroughStatusPendingRefresh = "(pending for a later run)";

export const LookThroughStatusProviderAccount = "Provider {0}, local account {1}";

export const LookThroughStatusProviderRefreshedDate = "Provider source refreshed {0}";

export const LookThroughStatusProviderRefreshedUnavailable =
  "The provider did not report when its source was last refreshed.";

export const LookThroughStatusRateLimited = "Limit reached";

export const LookThroughStatusRateLimitedRetry = "Limit reached, retry {0}";

export const LookThroughStatusRejected = "Rejected by validation";

export const LookThroughStatusRejectedInvalidWeight = "Rejected: missing or invalid weights";

export const LookThroughStatusRejectedNegativeWeight = "Rejected: negative weights";

export const LookThroughStatusRejectedTotalAboveOne = "Rejected: total above 100 %";

export const LookThroughStatusRetainedAfterFailure = "Refresh failed, older data used";

export const LookThroughStatusRetrievalDate = "Retrieved {0}";

export const LookThroughStatusRetryHint = "Next retry is possible after {0}";

export const LookThroughStatusRowCollapse = "Hide data status";

export const LookThroughStatusRowExpand = "Show data status";

export const LookThroughStatusRowFailed = "{0} failed";

export const LookThroughStatusRowFailedRetry = "{0} failed, next attempt {1}";

export const LookThroughStatusRowRunning = "Lookups: {0} active, {1} waiting, {2} of {3} answered";

export const LookThroughStatusRowSettled = "Funds with data: {0}, without composition: {1}";

export const LookThroughStatusRowTooltip = "Show or hide the data status";

export const LookThroughStatusSourceDataComplete = "The provider declares the composition complete.";

export const LookThroughStatusSourceDataPartial = "The provider declares the composition partial.";

export const LookThroughStatusSourceDataUnknown = "The provider does not declare a composition completeness.";

export const LookThroughStatusSourceDenominatorReportedHoldings =
  "Composition rows are allocated in percent of the reported holdings.";

export const LookThroughStatusSourceDenominatorTotalFundNav =
  "Composition rows are allocated in percent of the total fund net asset value.";

export const LookThroughStatusSourceDenominatorUnknown = "The composition denominator is not specified.";

export const LookThroughStatusStale = "Retrieval is older than 24 hours: {0} ago";

export const LookThroughStopRefresh = "Stop refresh";

export const LookThroughSummaryAsOf = "As of {0}";

export const LookThroughSummaryConcentration = "Spread";

export const LookThroughSummaryConcentrationTooltip =
  "The portfolio is about as concentrated as {0} equally sized companies. The shares of the {1} recognized companies are squared, added and the reciprocal of that sum is taken. Example: 1 / (0.3333^2 + 0.3333^2 + 0.3333^2) rounds to 3. The same 100 percent split as 50, 25 and 25 percent gives 1 / (0.5^2 + 0.25^2 + 0.25^2) about 2.67, so the concentration increased. A smaller value means higher concentration, a value near the total means evenly spread. The basis is the recognized companies, the unresolved remainder does not count.";

export const LookThroughSummaryConcentrationValue = "like ~{0} equal companies";

export const LookThroughSummaryConcentrationBasis = "of {0} companies";

export const LookThroughSummaryFunds = "Funds looked through";

export const LookThroughSummaryLargest = "Largest company";

export const LookThroughSummaryLargestTooltip = "The largest single company and its share of the portfolio value.";

export const LookThroughSummaryOf = "{0} of {1}";

export const LookThroughSummaryResolved = "Looked through";

export const LookThroughSummaryTopTen = "Top 10 companies";

export const LookThroughSummaryValue = "Securities value";

export const LookThroughSummaryValueIncomplete = "{0} (incomplete)";

export const PrefEulerpoolPersistenceModePersistent = "Provider data is stored in the Lens cache directory.";

export const PrefEulerpoolPersistenceModeSessionOnly = "Provider data is not stored.";

export const PrefEulerpoolPersistenceReasonPolicyProhibited =
  "Provider data is not used because the provider does not permit retention.";

export const PrefEulerpoolPersistenceReasonPolicyUnverified =
  "Provider data is not used until local storage is confirmed (LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true).";

export const PrefEulerpoolPersistenceReasonUserOptOut = "Provider data is not used because retention is turned off.";

export const OverviewHeading = "Overview";

export const OverviewAhead = "Ahead of the benchmark by {0}";

export const OverviewAheadBeforeTax = "Ahead of the benchmark by {0} before taxes";

export const OverviewAheadAfterTax = "Ahead of the benchmark by {0} after taxes";

export const OverviewBehindAfterTax = "Behind the benchmark by {0} after taxes";

export const OverviewEvenAfterTax = "Even with the benchmark after taxes";

export const OverviewRateInferred = "from your bookings";

export const OverviewRateSet = "set with LENS_TAX_RATE";

export const OverviewRateMatched = "{0}, matched from your bookings";

export const OverviewPeriodTax = "tax on this period's earnings; your actual taxes count since the first trade";

export const OverviewComparedFromTax =
  "tax on the earnings from the comparison start; your actual taxes are not used, because some of them belong to earlier years";

export const OverviewNoTaxRate =
  "Before taxes. No tax rate could be taken from your bookings; set LENS_TAX_RATE to compare after taxes.";

export const OverviewAfterTaxHint =
  "Both sides as if everything were sold today. Your side: what your instruments earned, less the taxes you paid and the tax a sale today would cost on their gains. The benchmark: what the same money would have earned over the same dates, less the same tax, since it sells when you sold and today for the rest. Taxes your funds already paid on deemed income count against the tax of a sale today, and the benchmark is taxed at the same rate on all it earned, which covers its own yearly fund tax. Only the tax on investment income is modelled, at one rate, with losses offsetting gains within the period. Cash and instruments whose trades are not all known do not count.";

export const OverviewBehindBeforeTax = "Behind the benchmark by {0} before taxes";

export const OverviewEvenBeforeTax = "Even with the benchmark before taxes";

export const OverviewCoverage = "compares {0} of the value in your instruments";

export const OverviewLeftOut = "left out: {0}";

export const OverviewLeftOutOne = "{0} instrument for {1}";

export const OverviewLeftOutMany = "{0} instruments for {1}";

export const OverviewBeforeTaxHint =
  "What your instruments earned with their taxes added back, against a benchmark account that copies their cash flows: their value at the start of the period, each purchase, each sale and each dividend, at the benchmark price of that day. Both are returns on the same average money. Taxes depend on the dates of sales and dividends, so they are left out; fees stay in. Cash is not part of it, and instruments whose trades are not all known are left out. The lists below compare each instrument lot by lot, so they need not add up to this figure. The time-weighted returns after taxes are in the Performance view.";

export const OverviewAfterTaxBasis = "time-weighted, before taxes and after fees on both sides";

export const PerformanceAfterTaxes = "after taxes and fees";

export const OverviewBehind = "Behind the benchmark by {0}";

export const OverviewEven = "Even with the benchmark";

export const LevelAbout = "About level with the benchmark";

export const LevelBehindWithin = "Behind the benchmark, within the usual swings";

export const LevelAheadWithin = "Ahead of the benchmark, within the usual swings";

export const LevelClearlyBehind = "Clearly behind the benchmark";

export const LevelClearlyAhead = "Clearly ahead of the benchmark";

export const LevelVerdictClearlyBehind = "Clearly behind the benchmark by {0}{1}";

export const LevelVerdictClearlyAhead = "Clearly ahead of the benchmark by {0}{1}";

export const LevelVerdictBehindWithin = "Behind the benchmark, within the usual swings, by {0}{1}";

export const LevelVerdictAheadWithin = "Ahead of the benchmark, within the usual swings, by {0}{1}";

export const LevelVerdictAboutBehind = "About level with the benchmark: {0} behind{1}";

export const LevelVerdictAboutAhead = "About level with the benchmark: {0} ahead{1}";

export const LevelVerdictAboutEven = "About level with the benchmark{1}";

export const LevelBasisBeforeTax = " before taxes";

export const LevelExplanation =
  "The usual swing of this period is {0}. A portfolio like this one ends within {0} of the benchmark in about two of three such periods by chance alone.";

export const LevelShortHistory =
  "The history is too short to judge the size of the gap: at least {0} months are needed.";

export const LevelScaleLabelBehind = "Behind";

export const LevelScaleLabelBenchmark = "Benchmark";

export const LevelScaleLabelAhead = "Ahead";

export const LevelScaleKey = "Dark band: one usual swing. Light band: 1.96 usual swings.";

export const LevelScaleAlt = "Scale of the gap to the benchmark. Gap: {0}. Usual swing: {1}. Level: {2}.";

export const LevelGapBehind = "{0} behind";

export const LevelGapAhead = "{0} ahead";

export const LevelGapNone = "none";

export const OverviewBenchmarkKind = ", price return";

export const OverviewAnd = "and";

export const OverviewScope = "Your purchases, sales and dividends mirrored in the benchmark";

export const OverviewColPortfolio = "Your portfolio";

export const OverviewColBenchmark = "Benchmark";

export const OverviewColDifference = "Difference";

export const OverviewRowAfterTax = "After taxes";

export const OverviewRowBeforeTax = "Before taxes";

export const OverviewRowTimeWeighted = "Time-weighted, before taxes";

export const OverviewCostMost = "Cost the most against the benchmark";

export const OverviewHelpedMost = "Helped the most against the benchmark";

export const OverviewLargestLosses = "Largest losses";

export const OverviewLargestGains = "Largest gains";

export const OverviewWhyUnitExcess = "Money excess in {0}, before taxes";

export const OverviewWhyUnitContribution = "Contributions in {0}";

export const OverviewSourceBenchmark = "Benchmark";

export const OverviewSourceGold = "Gold";

export const OverviewGoldAheadAfterTax = "Ahead of gold by {0} after taxes";

export const OverviewGoldBehindAfterTax = "Behind gold by {0} after taxes";

export const OverviewGoldEvenAfterTax = "Even with gold after taxes";

export const OverviewGoldAheadBeforeTax = "Ahead of gold by {0} before taxes";

export const OverviewGoldBehindBeforeTax = "Behind gold by {0} before taxes";

export const OverviewGoldEvenBeforeTax = "Even with gold before taxes";

export const OverviewGoldHint =
  "The same purchases, sales and dividends mirrored in gold at the gold price of each day, before taxes like the verdict.";

export const GrowthTitle = "Growth of 100";

export const GrowthHint =
  "What 100 at the start of the period grew to, time-weighted and before taxes, with the month intervals linked. It shows the path of the returns; the table compares the same money, so its figures can differ from the end of the lines.";

export const GrowthPortfolio = "Your portfolio";

export const GrowthBenchmark = "Benchmark";

export const GrowthValues = "Values";

export const GrowthDate = "Date";

export const OverviewSourcePp = "In Portfolio Performance";

export const OverviewSourceTax = "Tax rate";

export const OverviewSourceCompared = "Compared up to";

export const OverviewComparedValue = "{0}, the last day with benchmark prices";

export const OverviewSourceComparedFrom = "Compared from";

export const OverviewComparedFromValue =
  "{0}, the first day with benchmark prices; positions held then count at their value on that day";

export const OverviewComparedFromValueGold =
  "{0}, the first day with benchmark and gold prices; positions held then count at their value on that day";

export const OverviewRangeFromBenchmark =
  "The comparison starts on this day because no benchmark prices exist earlier.";

export const OverviewRangeFromGold =
  "The comparison starts on this day because no benchmark or gold prices exist earlier.";

export const PerformanceComparisonStartsLater =
  "The comparison with the benchmark starts on the first day with benchmark prices; your own figures cover the whole history.";

export const PerformanceComparisonStartsLaterGold =
  "The comparison with the benchmark and gold starts on the first day with prices for both; your own figures cover the whole history.";

export const OverviewPpValue = "TTWROR {0} · IRR {1} · after taxes and fees";

export const OverviewPpValueNoIrr = "TTWROR {0} · after taxes and fees";

export const OverviewReturnOnly = "Time-weighted return {0}";

export const OverviewPeriodsTitle = "Returns per period";

export const OverviewPeriodsHint =
  "The time-weighted return of the portfolio with its taxes added back, after fees, and the return of the benchmark, both before taxes, in each period, on one scale. The card at the top also compares after taxes.";

export const OverviewPeriodAria = "{0}: portfolio {1}, benchmark {2}";

export const OverviewLegendGain = "Portfolio, gain";

export const OverviewLegendLoss = "Portfolio, loss";

export const OverviewLegendBenchmark = "Benchmark";

export const OverviewNotAvailable = "not available";

export const ViewsLabel = "Views";

export const NewPage = "New page";

export const OverviewSignalsTitle = "Signals";

export const OverviewExposuresTitle = "Largest companies";

export const OverviewCompanyColumn = "Company";

export const OverviewShareColumn = "Share";

export const OverviewSignalsShown = "{0} of {1} signals, in the order of the Signals view.";

export const PerformanceHeading = "Performance";

export const PerformanceNoTrades = "There is no performance to show yet: the file contains no trade.";

export const PerformanceFailed = "Performance could not be shown. {0}";

export const PerformanceNoPeriod = "No period is available yet.";

export const PerformancePeriodUnavailable = "{0}: not available, the period would start before the first trade.";

export const PerformanceNotAvailable = "not available";

export const PerformanceTtwror = "Time-weighted return";

export const PerformanceTtwrorHint =
  "The return of the portfolio without the effect of deposits and withdrawals, after taxes and fees as Portfolio Performance books them.";

export const PerformanceIrr = "Money-weighted return";

export const PerformanceIrrHint =
  "The internal rate of return. It takes the timing and size of deposits and withdrawals into account.";

export const PerformanceChange = "Performance-driven change";

export const PerformanceChangeHint = "The closing value less the opening value and the net deposits.";

export const PerformanceBenchmarkReturn = "Benchmark return";

export const PerformanceBenchmarkPrices = "prices end {0}";

export const PerformanceExcessReturn = "Excess return";

export const PerformanceVs = "{0} vs {1}";

export const PerformanceExcessBasis = "before taxes: {0} vs {1}";

export const BenchmarkCashShare = "cash {0} of the value, the benchmark holds none";

export const PercentagePoints = "percentage points";

export const PerformanceExcessReturnHint =
  "pp means percentage points: the time-weighted return of the portfolio with its taxes added back, after fees, less the return of the benchmark, both before taxes. +11% against +14% is −3 pp. The Overview also compares after taxes, in money.";

export const PerformanceBenchmarkCaveat =
  "The benchmark is measured by price only, so a distributing ETF understates its return. An accumulating ETF is recommended as the benchmark.";

export const PerformanceBenchmarkNotConfigured =
  "The benchmark is turned off with LENS_BENCHMARK=none. Set LENS_BENCHMARK to the ISIN of an ETF, or remove it for the default, to compare the portfolio with it.";

export const PerformanceBenchmarkNoKey =
  "No benchmark is shown: it needs an Eulerpool API key (LENS_EULERPOOL_API_KEY).";

export const PerformanceBenchmarkNotConfirmed =
  "No benchmark is shown: provider data is used only after LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true is set.";

export const PerformanceBenchmarkUnknownCurrency =
  "No benchmark is shown: the provider does not state the currency of the price series.";

export const PerformanceBenchmarkUnavailable =
  "No benchmark is shown: its prices could not be loaded and none are stored.";

export const PerformanceBenchmarkStale =
  "No benchmark is shown for this period: the stored prices end on {0} and do not cover it.";

export const PerformanceBenchmarkNotCovered =
  "No benchmark is shown for this period: the benchmark prices do not cover it.";

export const PerformanceBenchmarkNotCoveredShort = "prices do not cover this period";

export const PerformanceBridgeTitle = "Value bridge";

export const PerformanceBridgeHint =
  "How the opening value became the closing value. Net deposits are not part of the performance.";

export const PerformanceBridgeItem = "Item";

export const PerformanceBridgeAmount = "Amount";

export const PerformanceBridgeUnrealized = "Unrealized gains";

export const PerformanceBridgeRealized = "Realized gains";

export const PerformanceBridgeIncome = "Income";

export const PerformanceBridgeFees = "Fees";

export const PerformanceBridgeTaxes = "Taxes";

export const PerformanceBridgeCurrency = "Currency effect";

export const PerformanceBridgeOther = "Not itemised";

export const PerformanceBridgeDeposits = "Net deposits (not performance)";

export const PerformanceInstrumentsTitle = "Instruments";

export const PerformanceInstrumentsHint =
  "Return: the time-weighted return of the instrument in the period, which Portfolio Performance calculates before taxes and after fees.\nContribution: realized and unrealized gains plus dividends less fees and taxes.\nCurrency part: the share of the gains that comes from exchange rate changes.\nCosts: fees and taxes.\nBenchmark: the benchmark return over the time the instrument was held in the period.\nExcess: the return less the benchmark return, both before taxes, in percentage points.\nMoney excess: the contribution with its taxes added back, less what the benchmark would have earned on the same capital over the same time.\nSold: the position was closed in the period.\nShort holding: held fewer than 30 days in the period; it is not ranked among the largest contributors.\nIncomplete lot data: Portfolio Performance reported a trade warning, so figures based on lots are missing.\nPartial: some lots could not be compared with the benchmark, so the money excess covers only part of the contribution.";

export const PerformanceColInstrument = "Instrument";

export const PerformanceColSignals = "Signals";

export const PerformanceSubBridge = "Value bridge";

export const PerformanceSubKinds = "By instrument kind";

export const PerformanceSubLots = "Open lots";

export const PerformanceColReturn = "Return";

export const PerformanceColContribution = "Contribution";

export const PerformanceColCurrency = "Currency part";

export const PerformanceColDividends = "Dividends";

export const PerformanceColCosts = "Costs";

export const PerformanceColVolatility = "Volatility";

export const PerformanceColDrawdown = "Max drawdown";

export const PerformanceColMoneyExcess = "Money excess before taxes";

export const PerformanceMarkSold = "sold";

export const PerformanceMarkSoldOn = "sold {0}";

export const ReviewNothingLeftOut = "Nothing was left out of the evaluation.";

export const PerformanceColVsBenchmark = "vs benchmark";

export const ChipSignals = "{0,choice,1#1 signal|1<{0,number,integer} signals}";

export const PerformanceBenchmarkNamed = "{0}, price, before taxes";

export const PerformanceDetailBenchmark = "Benchmark over the holding window";

export const PerformanceSoldGroup = "Sold in this period";

export const PerformanceBridgeValueChange = "Change in value";

export const PerformanceBridgeFromTo = "{0} {1} on {2} → {0} {3} on {4}";

export const PerformanceMarkShort = "short holding";

export const PerformanceMarkIncomplete = "incomplete lot data";

export const PerformanceMarkPartial = "partial";

export const PerformanceCashAndOther = "Cash and other";

export const PerformanceTotal = "Total";

export const PerformanceAmountsIn = "Amounts in {0}";

export const PerformanceContributorsTitle = "Largest contributors";

export const PerformanceContributorsHint =
  "The five largest gains and losses by contribution. Short holdings are not ranked.";

export const PerformanceContributorsNone = "No instrument has a gain or a loss to rank.";

export const PerformanceExcessTitle = "What lifts and drags against the benchmark";

export const PerformanceExcessHint =
  "Money excess before taxes: what an instrument earned with its taxes added back, less what the benchmark would have earned on the same capital over the same time. Fees stay in. The five largest each way. Short holdings are not ranked.";

export const PerformanceExcessNone = "No instrument has a money excess to rank.";

export const PerformanceColAmount = "Amount";

export const PerformanceKindsTitle = "By instrument kind";

export const PerformanceKindsHint =
  "The contributions of the instruments added up by kind. With the cash and other row they add up to the total.";

export const PerformanceKindFund = "Funds";

export const PerformanceKindShare = "Shares";

export const PerformanceKindOther = "Other instruments";

export const PerformanceColKind = "Kind";

export const PerformanceColCount = "Instruments";

export const PerformanceLotsTitle = "Open lots against the benchmark";

export const PerformanceLotsHint =
  "Each open lot with the benchmark return since the purchase day. The difference is the current value less the entry amount grown by the benchmark return.";

export const PerformanceColPurchased = "Purchased";

export const PerformanceColEntry = "Entry";

export const PerformanceColCurrentValue = "Current value";

export const PerformanceColBenchmarkSince = "Benchmark since purchase";

export const PerformanceColDifference = "Difference";

export const PerformanceLotsNone = "No lot is open.";

export const PerformanceStatusValuation = "Valuation date {0}";

export const PerformanceStatusCompared = "Compared up to {0}, the last day with benchmark prices";

export const PerformanceStatusCostBasis = "Cost basis: FIFO, taxes and fees are excluded from it";

export const PerformanceStatusLastPrice = "Last benchmark price {0}";

export const PerformanceStatusWarnings = "Trade warnings: {0}";

export const PerformanceWarningRows =
  "{0,choice,1#1 instrument has|1<{0} instruments have} incomplete lot data; the rows concerned are marked.";

export const ReviewHeading = "Signals";

export const ReviewStatement =
  "Signals are measurements against fixed rules. They are not recommendations and do not rate any position. Each signal shows the values it was measured from and the rule it meets. The thresholds are fixed.";

export const ReviewThreshold = "Threshold: {0}";

export const ReviewNoSignal = "No position meets this rule.";

export const ReviewNoSignalAtAll = "No position meets any rule.";

export const ReviewNotEvaluated = "Not evaluated: {0}";

export const ReviewWhy = "Why it fires: {0}";

export const ReviewNotEvaluatedNoBenchmark = "no benchmark prices are available.";

export const ReviewNotEvaluatedBenchmarkNotConfigured = "the benchmark is turned off with LENS_BENCHMARK=none.";

export const ReviewNotEvaluatedBenchmarkNoKey = "the benchmark needs an Eulerpool API key (LENS_EULERPOOL_API_KEY).";

export const ReviewNotEvaluatedBenchmarkNotConfirmed =
  "the benchmark is used only after LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true is set.";

export const ReviewNotEvaluatedBenchmarkUnknownCurrency =
  "the provider does not state the currency of the benchmark prices.";

export const ReviewNotEvaluatedBenchmarkUnavailable = "the benchmark prices could not be loaded and none are stored.";

export const ReviewNotEvaluatedFewFunds = "fewer than two decomposed funds are held.";

export const ReviewNotEvaluatedNoLookThrough = "no look-through is available.";

export const ReviewNotEvaluatedNoTrades = "the file contains no trades.";

export const ReviewNotEvaluatedNoPeriod = "the periods this rule needs are not available yet.";

export const ReviewNotEvaluatedNoSecuritiesValue =
  "the securities value is incomplete, so no share of it can be calculated.";

export const ReviewLeftOutTitle = "Left out of the evaluation";

export const FundsTileCount = "Funds held";

export const FundsTileValue = "Value in funds";

export const FundsTileOverlap = "Fund pairs over the overlap threshold";

export const QualityTileFunds = "Funds with a composition";

export const QualityTileStatus = "Data status";

export const QualityTileNoProblem = "No problem found";

export const ReviewGroupPerformance = "Performance";

export const ReviewGroupStructure = "Structure";

export const ReviewGroupLots = "Lots";

export const ReviewGroupCosts = "Costs";

export const ReviewTileNone = "No signal";

export const ReviewTileNotEvaluated = "not evaluated";

export const ReviewLotCount = "{0,choice,1#1 lot|1<{0} lots}";

export const ReviewLotLabel = "{0} shares";

export const ReviewSubBought = "bought {0}";

export const ReviewSubWindows = "{0,choice,1#1 window|1<{0} windows} below the benchmark";

export const ReviewKeyPeriods = "{0,choice,1#1 period|1<{0} periods}";

export const ReviewSubPeriods = "below the portfolio return";

export const ReviewSubRisk = "drawdown {0}, benchmark {1} and {2}";

export const ReviewSubShared = "{0} shared companies";

export const ReviewSubThroughFunds = "through funds, {0} held directly";

export const ReviewSubSmall = "of the securities value";

export const ReviewSubOfResult = "of the gross result of {0}";

export const ReviewEmptyNoSignal = "No signal: {0}.";

export const ReviewEmptyNotEvaluated = "Not evaluated: {0}: {1}";

export const ReviewTracksPeriods = "1Y\n3Y\nMax";

export const ReviewTracksRisk = "Return\nDrawdown";

export const ReviewTracksCosts = "Result\nCosts";

export const ReviewLegendPositive = "Above zero";

export const ReviewLegendNegative = "Below zero";

export const ReviewLegendPortfolio = "Portfolio return";

export const ReviewLegendBenchmark = "Benchmark";

export const ReviewLegendThreshold = "Threshold";

export const ReviewLegendShare = "Share";

export const ReviewLegendThroughFunds = "Through funds";

export const ReviewLegendShareThroughFunds = "Share, through funds";

export const ReviewLegendDirect = "Held directly";

export const ReviewLegendCosts = "Fees and taxes";

export const ReviewLeftOutShortHolding = "Instruments held fewer than 30 days in an evaluated period";

export const ReviewLeftOutRecentLot = "Open lots held fewer than 30 days";

export const ReviewLeftOutRecentPurchase =
  "Instruments first bought fewer than 30 days before the valuation date (small position)";

export const ReviewLeftOutIncompleteLotData =
  "Instruments with trade warnings from Portfolio Performance (incomplete lot data)";

export const ReviewLeftOutShortPosition = "Short positions (lot at loss)";

export const ReviewLabelBehindBenchmark = "Behind benchmark";

export const ReviewLabelBehindPortfolio = "Behind portfolio";

export const ReviewLabelReturnForRisk = "Return for risk";

export const ReviewLabelFundDuplication = "Fund duplication";

export const ReviewLabelHeldViaFunds = "Held via funds";

export const ReviewLabelSmallPosition = "Small position";

export const ReviewLabelLotAtLoss = "Lot at loss";

export const ReviewLabelCostsVsResult = "Costs vs result";

export const ReviewRuleBehindBenchmark =
  "The return of an instrument is below the benchmark return in at least 2 of its holding windows in the periods 1 year, 3 years and since the first trade. Periods with the same holding window count once. Both returns are before taxes and after fees.";

export const ReviewRuleBehindPortfolio =
  "The time-weighted return of an instrument is below the portfolio return in at least 2 of the periods 1 year, 3 years and since the first trade in which the instrument was held for the whole period. Both returns are before taxes: Portfolio Performance calculates the instrument's without taxes, and Lens adds the portfolio's taxes back.";

export const ReviewRuleReturnForRisk =
  "Over the longest period of at least 1 year in which an instrument was held for the whole period, its return is lower than the benchmark return and its maximum drawdown is larger than the benchmark maximum drawdown.";

export const ReviewRuleFundDuplication = "Two decomposed funds overlap by the threshold or more.";

export const ReviewRuleHeldViaFunds =
  "A company is held directly, and its exposure through funds is at the threshold or more of the look-through total.";

export const ReviewRuleSmallPosition =
  "The value of a held instrument is below the threshold of the securities value on the valuation date.";

export const ReviewRuleLotAtLoss =
  "The return of an open lot since its purchase, as reported by Portfolio Performance, is at the threshold or lower.";

export const ReviewRuleCostsVsResult =
  "Over 1 year, the fees and taxes of an instrument are at the threshold or more of its gross result, and the gross result is positive. Fund running costs are not included.";

export const ReviewThresholdBehindBenchmark = "{0} windows below the benchmark";

export const ReviewThresholdBehindPortfolio = "{0} periods below the portfolio";

export const ReviewThresholdReturnForRisk = "a window of at least {0} year";

export const ReviewThresholdFundDuplication = "{0} overlap";

export const ReviewThresholdHeldViaFunds = "{0} of the portfolio";

export const ReviewThresholdSmallPosition = "{0} of the securities value";

export const ReviewThresholdLotAtLoss = "a loss of {0}";

export const ReviewThresholdCostsVsResult = "{0} of the gross result";

export const ReviewWhyBehindBenchmark = "below the benchmark in {0} windows, the rule is at least {1}.";

export const ReviewWhyBehindPortfolio = "below the portfolio in {0} periods, the rule is at least {1}.";

export const ReviewWhyReturnForRisk =
  "lower return and larger maximum drawdown than the benchmark over a window of at least {0} year.";

export const ReviewWhyFundDuplication = "the overlap of the two funds is {0}, the rule is {1} or more.";

export const ReviewWhyHeldViaFunds =
  "the company is held directly and through funds at {0} of the portfolio, the rule is {1} or more.";

export const ReviewWhySmallPosition = "the value is {0} of the securities value, the rule is below {1}.";

export const ReviewWhyLotAtLoss = "the lot return since purchase is {0}, the rule is a loss of {1} or more.";

export const ReviewWhyCostsVsResult =
  "fees and taxes are {0} of the gross result, the rule is {1} or more. Fund running costs are not included.";

export const StrategyHeading = "Strategy";

export const StrategyNotice =
  "Measurements and conditions from your own figures, not recommendations. Past returns say little about future ones.";

export const StrategyNone = "The Strategy view needs a benchmark and at least one trade.";

export const StrategyVerdictTitle = "Since the first trade";

export const StrategyCostTitle = "Cost of activity";

export const StrategyCostHint =
  "What the chosen way of investing costs per year compared with the same money in the benchmark: fees and the extra taxes against the benchmark (paid, and owed at a sale today, less what the benchmark would owe) per year since the first trade, and the yearly running costs of the funds above the benchmark's at today's values.";

export const StrategyCostBasis = "per year over {0} years";

export const StrategyCostFees = "Fees";

export const StrategyCostTaxes = "Extra taxes against the benchmark";

export const StrategyCostRunning = "Fund running costs above the benchmark";

export const StrategyCostTotal = "Total, {0} of the securities value";

export const StrategyTaxesFrom =
  "Extra taxes estimated from {0}, the comparison start: the tax rate on each side's earnings since then. Your actual taxes are not used, because some of them belong to earlier years, so the step from before to after taxes is left out.";

export const StrategyUnknownTer = "Running costs unknown, left out: {0}.";

export const StrategyColItem = "Part";

export const StrategyColPerYear = "Per year";

export const StrategyEvidenceTitle = "Excess per calendar year, before taxes";

export const StrategyEvidenceHint =
  "The portfolio's time-weighted return with its taxes added back, after fees and fund costs, against the benchmark's return, for each complete calendar year. Both sides are before your taxes.";

export const StrategyEvidenceNone = "No complete calendar year with a benchmark return yet.";

export const StrategyColYear = "Year";

export const StrategyColPortfolio = "Portfolio";

export const StrategyColBenchmark = "Benchmark";

export const StrategyColExcess = "Excess";

export const StrategyHurdleTitle = "Luck and market exposure";

export const StrategyEvidenceShort =
  "The history is too short for the measures: they need at least 36 months with a benchmark return, {0} are available.";

export const StrategyEvidenceMeasures =
  "From {0} months before taxes: mean excess {1} a year, tracking error {2}, information ratio {3}. Telling this mean from zero at the 95% level takes {4} years.";

export const StrategyLuck = "With {0} years measured, the excess is consistent with luck.";

export const StrategyDistinguishable =
  "With {0} years measured, the excess is distinguishable from luck at the 95% level.";

export const StrategyHurdle =
  "Beta {0} against the benchmark: about {1} a year of the excess comes from the market exposure and about {2} a year (alpha) at the same exposure. The risk-free rate is taken as zero.";

export const StrategyAlphaLuck =
  "Measured against the residual risk of {0} a year, the part of the monthly returns the benchmark does not explain, alpha is consistent with luck: telling it from zero at the 95% level takes {1} years.";

export const StrategyAlphaDistinguishable =
  "Measured against the residual risk of {0} a year, the part of the monthly returns the benchmark does not explain, alpha is distinguishable from luck at the 95% level.";

export const StrategyChainTitle = "From before costs to after taxes";

export const StrategyChainHint =
  "Per year, as a share of the securities value. The mean excess before taxes comes from the monthly returns, the costs from the money since the first trade, so the chain is approximate.";

export const StrategyChainBeforeCosts = "Excess before costs";

export const StrategyChainFees = "Fees";

export const StrategyChainRunning = "Fund running costs above the benchmark";

export const StrategyChainBeforeTax = "Excess before taxes";

export const StrategyChainTaxes = "Extra taxes against the benchmark";

export const StrategyChainAfterTax = "Excess after taxes";

export const StrategyTaxTitle = "Before and after taxes since the first trade";

export const StrategyTaxHint =
  "On the same money and dates as the Overview. The benchmark owes its taxes only at a sale; taxes the portfolio paid earlier are part of the cost of its activity.";

export const StrategyTaxBefore = "Excess before taxes";

export const StrategyTaxPaid = "Taxes the portfolio paid";

export const StrategyTaxSale = "Tax a sale today adds for the portfolio";

export const StrategyTaxBenchmark = "Tax the benchmark would owe at a sale today";

export const StrategyTaxExtra = "Extra taxes of the portfolio";

export const StrategyTaxAfter = "Excess after taxes";

export const StrategyColStep = "Step";

export const StrategyColMeasure = "Measure";

export const StrategyColLimit = "Your limit";

export const StrategyRiskTitle = "Risk budget";

export const StrategyRiskHint =
  "Three measures of risk since the first trade, from the comparison start, for the portfolio and the benchmark, next to the limits you set with LENS_LIMIT_DRAWDOWN, LENS_LIMIT_TRACKING_ERROR and LENS_LIMIT_COMPANY. Lens sets no limit of its own. The largest drop is the largest fall from a previous high, before taxes, measured at the month ends of the monthly returns for both sides, so a drop within a month can be deeper. The distance from the benchmark is the tracking error of the monthly returns per year; the benchmark is the reference, so its own is zero. The largest company is its share of the securities value through the look-through; it is approximate, because funds without a composition are missing and share classes of one company count apart. The benchmark's is the largest weight in its fund's composition.";

export const StrategyRiskDrawdown = "Largest drop";

export const StrategyRiskTracking = "Distance from the benchmark (tracking error)";

export const StrategyRiskCompany = "Largest single company";

export const StrategyRiskCompanyNamed = "Largest single company: {0}";

export const StrategyRiskApproximate = "approximate";

export const StrategyRiskAbove = "above your limit";

export const StrategyRiskNotSet = "not set";

export const StrategyRiskTrackingShort = "The distance from the benchmark needs at least 36 monthly returns.";

export const StrategyRiskBenchmarkCompany = "The benchmark''s largest company: {0}.";

export const StrategyRiskNoComposition =
  "No composition is available for the benchmark fund, so its largest company is not shown.";

export const StrategyColAmount = "Amount";

export const StrategyReplaceTitle = "Keep a fund or replace it with the benchmark";

export const StrategyReplaceHint =
  "Replacing a fund means a sale today, taxed at the rate on its unrealized gain, less tax the fund already paid on deemed income. The break-even is the excess per year, after the fund's costs, above which keeping the fund ends ahead over that horizon, with both sides sold at its end and taxed at the same rate. Keeping only postpones the tax, so the break-even is zero when the benchmark is flat and below zero when it rises: the fund can trail the benchmark by that much and still end even.";

export const StrategyReplaceReturn =
  "break-even at a benchmark return of {0} a year, the middle of its rolling returns";

export const StrategyReplaceNoReturn =
  "break-even at a benchmark return of 0% a year, because the benchmark's history is too short for a range of returns";

export const StrategyReplaceNone = "No fund in the portfolio.";

export const StrategyColFund = "Fund";

export const StrategyColValue = "Value";

export const StrategyColTaxNow = "Tax today";

export const StrategyColTerDifference = "Running costs vs benchmark";

export const StrategyColBreakEven5 = "Break-even 5 years";

export const StrategyColBreakEven10 = "Break-even 10 years";

export const StrategySaleTitle = "Sale of a position";

export const StrategySaleHint =
  "The open lots a sale would close in FIFO order, the realized gain, the tax at the rate, and lots of other positions at a loss that could offset the gain. Open a row for the lots.";

export const StrategySaleNone = "No open position.";

export const StrategySaleLot = "Lot from {0}: {1}";

export const StrategySaleOffset = "Offset, {0}, lot from {1}: {2}";

export const StrategyColPosition = "Position";

export const StrategyColLots = "Lots";

export const StrategyColGain = "Gain";

export const StrategyColTax = "Tax";

export const StrategyColOffsets = "Losses elsewhere";

export const StrategyDragTitle = "Running costs over time";

export const StrategyDragHint =
  "What a fund's yearly running costs add up to over 5 and 10 years, from a low to a high return. This is no forecast.";

export const StrategyDragNone = "No fund with known running costs.";

export const StrategyRange =
  "low {0}, middle {1}, high {2} a year: the 10th, 50th and 90th percentile of the benchmark''s rolling {4}-year returns in {3} years of its history";

export const StrategyCol5Years = "5 years";

export const StrategyCol10Years = "10 years";

export const StrategyBetsTitle = "Your bets against the benchmark";

export const StrategyBetsHint =
  "Each instrument is core or a bet, and each row shows what its instruments earned before taxes, less what the same money would have earned in the benchmark, bought and sold on the same days. This is the comparison of the Overview since its comparison start, and the rows add up to its money difference. The excess per year is that difference over the row's average capital and the years it was held; a row held for less than a year shows none. The verdict compares the monthly returns of a row with the benchmark's, over the months the row was held throughout, at the 95% level; it needs at least 36 months.";

export const StrategyBetsUnit = "Amounts in {0}, before taxes · {1} to {2}";

export const StrategyBetsLead =
  "{0} of the securities value is in bets. Before taxes the bets earned {1} and the core {2}.";

export const StrategyBetsNone =
  "The portfolio holds no bets: every instrument is part of the core. Before taxes the core earned {0}.";

export const StrategyBetsLess = "{0} less than the same money in the benchmark";

export const StrategyBetsMore = "{0} more than the same money in the benchmark";

export const StrategyBetsSame = "as much as the same money in the benchmark";

export const StrategyBetsCoreLess = "{0} less";

export const StrategyBetsCoreMore = "{0} more";

export const StrategyBetsCoreSame = "the same";

export const StrategyBetsCoreExplained =
  "Core: a fund that has at least half of its weight in common with the benchmark's holdings, and the benchmark fund itself.";

export const StrategyBetsCoreNamed = "Core: the instruments you name in LENS_CORE.";

export const StrategyBetsBetExplained =
  "Bet: every other instrument. A bet is a deviation from the benchmark, not a judgement of the instrument.";

export const StrategyBetsMissing =
  "The benchmark's holdings were not available, so every fund counts as a bet. LENS_CORE names the core without them.";

export const StrategyBetsUncomparedOne =
  "One fund could not be compared with the benchmark''s holdings and counts as a bet: {0}.";

export const StrategyBetsUncomparedMany =
  "{0} funds could not be compared with the benchmark''s holdings and count as bets: {1}.";

export const StrategyBetsRowCore = "Core";

export const StrategyBetsRowTotal = "Total";

export const StrategyBetsColRow = "Row";

export const StrategyBetsColShare = "Share of value";

export const StrategyBetsColFirst = "First held";

export const StrategyBetsColExcess = "Excess before taxes";

export const StrategyBetsColPerYear = "Excess per year";

export const StrategyBetsColMonths = "Months";

export const StrategyBetsColVerdict = "Verdict";

export const StrategyBetsColNeeded = "Years needed";

export const StrategyBetsLuck = "consistent with luck";

export const StrategyBetsDistinguishable = "distinguishable from luck";

export const StrategyBetsShort = "history too short";

export const StrategyBetsNeeded = "about {0}";

export const StrategyBetsNeededMany = "more than 999";

export const StrategyBetsDetailShared = "{0}: {1} of its weight in common with the benchmark";

/** Why an instrument is left out of a comparison, as a phrase for a sentence. */
export function leftOutReason(reason: Exclusion): string {
  switch (reason) {
    case "INCOMPLETE_TRADES":
      return "incomplete trade data";
    case "SHORT":
      return "a short position";
    case "UNKNOWN_DIRECTION":
      return "an unknown position type";
    case "NO_VALUE":
      return "a purchase or sale without a value";
    case "NO_OPENING_VALUE":
      return "no value at the start";
    case "NO_PRICE":
      return "a day without a benchmark price";
  }
}
