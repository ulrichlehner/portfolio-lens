package io.portfoliolens.page;

/**
 * English texts of the Breakdown, ported from the strings the user wrote for the look-through view
 * of the PP development fork. Patterns use {@link java.text.MessageFormat} placeholders.
 */
public final class Texts
{
    private Texts()
    {
    }

    public static final String LabelBreakdown = "Breakdown";

    public static final String LensQualityLookupFailed = "Lookup failed for {0,choice,1#1 fund|1<{0} funds}";

    public static final String LensQualityNoComposition = "{0,choice,1#1 fund|1<{0} funds} without composition";

    public static final String LensQualityNoValuation = "A security has no valuation";

    public static final String LensQualityRejected = "Composition rejected for {0,choice,1#1 fund|1<{0} funds}";

    public static final String LensQualityUnresolved = "Unresolved value: {0}";

    public static final String LookThroughAttributeSourceIsinPrefix = "ISIN prefix";

    public static final String LookThroughAttributeSourceProvider = "provider profile";

    public static final String LookThroughAttributeSourceRegister = "legal entity register";

    public static final String LookThroughBannerCheckKey = "Check API key...";

    public static final String LookThroughBannerNoKey = "Funds and directly held shares are broken down by company with an Eulerpool API key.";

    public static final String LookThroughBannerSetUpKey = "Set up API key...";

    public static final String LookThroughBannerSuspended = "Eulerpool rejected the API key or its permission. Funds are not broken down until this is fixed.";

    public static final String LookThroughBreakdownBy = "Group by";

    public static final String LookThroughCategoryCashOrOther = "Cash or other assets";

    public static final String LookThroughCategoryNetCash = "Net cash of funds";

    public static final String LookThroughNetCashTooltip = "Negative cash balances that funds report as rows without identifier. Companies are shown at the funds' real weights; this amount reconciles them with the securities value.";

    public static final String LookThroughNetCashNotShown = "Not shown: net cash of funds {0} ({1})";

    public static final String LookThroughStatusNetCash = "Includes net cash {0} of the fund (rows without identifier)";

    public static final String LookThroughStatusRejectedNetCash = "Rejected: negative net cash beyond {0}";

    public static final String LookThroughStatusExplainNetCash = "The provider returned a composition whose rows without identifier net to a negative cash balance beyond {0} of the fund, which likely means leverage. The fund stays unresolved.";

    public static final String LookThroughCategoryCashOrOtherTooltip = "Cash, bonds, derivatives and other positions in funds that are not company shares.";

    public static final String LookThroughCategoryUngroupedEquity = "Ungrouped equity";

    public static final String LookThroughCategoryUngroupedEquityTooltip = "Equity positions in funds that could not be assigned to a company.";

    public static final String LookThroughCategoryUnresolved = "Not yet decomposed";

    public static final String LookThroughCategoryUnresolvedTooltip = "Positions in funds that could not be assigned to a company: cash, funds within funds, bonds or securities without a classification.";

    public static final String LookThroughCategoryUnverified = "Unverified provider positions";

    public static final String LookThroughCategoryUnverifiedTooltip = "Positions reported by the data provider whose weights could not be verified.";

    public static final String LookThroughChartBarColor = "Bar color:";

    public static final String LookThroughChartEmpty = "No company exposure to show yet.";

    public static final String LookThroughChartHeldDirectly = "Held directly";

    public static final String LookThroughChartOverlap = "Overlap";

    public static final String LookThroughChartThroughFunds = "Through funds";

    public static final String LookThroughChartTileColor = "Tile color:";

    public static final String LookThroughChartTopCompanies = "Top 20";

    public static final String LookThroughChartTreemap = "Treemap";

    public static final String LookThroughColumnCompany = "Company / instrument";

    public static final String LookThroughColumnDirect = "Held directly";

    public static final String LookThroughColumnGrouped = "{0} / company";

    public static final String LookThroughColumnIndirect = "Through funds";

    public static final String LookThroughColumnRank = "#";

    public static final String LookThroughColumnShare = "Share of selected value";

    public static final String LookThroughColumnTotal = "Total";

    public static final String LookThroughCompanyDataComplete = "Company data: {0} of {1} loaded";

    public static final String LookThroughCompanyDataLoading = "Company data: {0} of {1} loaded, loading more";

    public static final String LookThroughCompanyDataNoAccess = "Company data: {0} of {1} loaded, access denied by the provider";

    public static final String LookThroughCompanyDataNoKey = "Company data: {0} of {1} loaded, no API key configured";

    public static final String LookThroughCompanyDataPaused = "Company data: {0} of {1} loaded, requests paused until {2}";

    public static final String LookThroughCompanyDataPausedOpen = "Company data: {0} of {1} loaded, requests paused";

    public static final String LookThroughCompanyDataUnavailable = "Company data: {0} of {1} loaded, provider not reachable, next attempt at {2}";

    public static final String LookThroughCoverageCaption = "Coverage:";

    public static final String LookThroughCoverageCompanies = "Companies";

    public static final String LookThroughCoverageUnavailable = "Coverage cannot be calculated because the securities value is incomplete.";

    public static final String LookThroughDetailCountry = "Country: {0} (source: {1})";

    public static final String LookThroughDetailListings = "Includes {0}, linked to the same company by the GLEIF register";

    public static final String LookThroughListing = "{0} ({1})";

    public static final String LookThroughDetailRevenue = "{0} of revenue, period ending {1}";

    public static final String LookThroughDetailRevenueFallback = "{0} of revenue, allocated to the headquarters country as fallback (no revenue data)";

    public static final String LookThroughDetailRevenueScaled = "{0} of revenue, period ending {1}; reported entries add up to {2}, scaled to 100 %";

    public static final String LookThroughDetailUnnamedInstrument = "Unnamed instrument";

    public static final String LookThroughGroupCompanies = "{0} companies";

    public static final String LookThroughGroupNoRevenue = "No revenue data ({0})";

    public static final String LookThroughGroupPending = "Pending ({0})";

    public static final String LookThroughGroupUnknown = "Unknown ({0})";

    public static final String LookThroughGroupingCompany = "Company";

    public static final String LookThroughGroupingCountry = "Country (headquarters)";

    public static final String LookThroughGroupingCurrency = "Currency";

    public static final String LookThroughGroupingIndustry = "Industry";

    public static final String LookThroughGroupingMarket = "Market classification";

    public static final String LookThroughGroupingRegion = "Region";

    public static final String LookThroughGroupingRevenueRegion = "Revenue region";

    public static final String LookThroughGroupingSector = "Sector";

    public static final String LookThroughLabelCalculating = "Breakdown is being calculated...";

    public static final String LookThroughLabelComplete = "Complete coverage";

    public static final String LookThroughLabelDenominator = "Denominator: current value of held securities, excluding account cash ({0})";

    public static final String LookThroughLabelEmptyPortfolio = "No current holdings in this portfolio file. The breakdown covers every instrument that Portfolio Performance reports as held.";

    public static final String LookThroughLabelNoDenominator = "No denominator: share percentages are withheld because the held securities value is incomplete or zero.";

    public static final String LookThroughLabelPartial = "Partial coverage";
    public static final String LookThroughNoticePartial = "Coverage is partial: part of the securities value could not be looked through to companies.";
    public static final String LookThroughNoticeComplete = "Coverage is complete: the whole securities value is looked through to companies.";

    public static final String LookThroughLabelScope = "All portfolio positions with holdings as of {0}. Account cash is excluded.";

    public static final String LookThroughLabelUnverifiedNotice = "The underlying issuers are shown from provider data, but the allocation semantics of the fund weights are not validated. Coverage stays partial.";

    public static final String LookThroughNoticeConcentration = "{0} accounts for {1} of the portfolio value.";

    public static final String LookThroughNoticeExcluded = "Not included: {0}";

    public static final String LookThroughOverlapExcluded = "Not decomposed: {0}";

    public static final String LookThroughOverlapLargestShared = "Largest shared companies";

    public static final String LookThroughOverlapNeedTwoFunds = "At least two decomposed funds are needed to show the overlap.";

    public static final String LookThroughOverlapShared = "Shared companies: {0}";

    public static final String LookThroughOverlapSharedCount = "{0} shared";

    public static final String LookThroughReasonAmbiguousClassification = "Ambiguous instrument type";

    public static final String LookThroughReasonAmbiguousCompany = "Ambiguous company grouping";

    public static final String LookThroughReasonAmbiguousIdentity = "Ambiguous identifier";

    public static final String LookThroughReasonCompositionShortfall = "Portion not covered by the supplied weights";

    public static final String LookThroughReasonLookupFailed = "Lookup failed, will retry";

    public static final String LookThroughReasonLookupPending = "Not yet looked up";

    public static final String LookThroughReasonMissingCompany = "No company grouping";

    public static final String LookThroughReasonMissingComposition = "No composition available for this fund";

    public static final String LookThroughReasonMissingConversion = "Missing currency conversion";

    public static final String LookThroughReasonMissingIdentifiers = "No identifier";

    public static final String LookThroughReasonMissingIdentity = "No classification";

    public static final String LookThroughReasonMissingResolution = "No classification evidence";

    public static final String LookThroughReasonMissingValuation = "Missing valuation";

    public static final String LookThroughReasonNameNotCompany = "Name indicates fund, cash or derivative";

    public static final String LookThroughReasonNoClassificationFound = "No classification found";

    public static final String LookThroughReasonProviderWeightUnverified = "Provider weight, not validated";

    public static final String LookThroughReasonTraversalStopped = "Decomposition stopped: cycle, depth limit or inconsistent identity";

    public static final String LookThroughReasonUnknownClassification = "Unknown instrument type";

    public static final String LookThroughReasonUnsupportedNegativePosition = "Unsupported negative position";

    public static final String LookThroughReasonUnusableComposition = "Composition cannot be used (weights or exposure basis)";

    public static final String LookThroughRefreshAction = "Refresh";

    public static final String LookThroughRegionApac = "Asia Pacific";

    public static final String LookThroughRegionEmea = "Europe, Middle East and Africa";

    public static final String LookThroughRegionGreaterChina = "Greater China (China, Hong Kong, Taiwan)";

    public static final String LookThroughRegionLatam = "Latin America";

    public static final String LookThroughRegionOther = "Other or unspecified";

    public static final String LookThroughRevenueCoverage = "Revenue data: {0} by revenue, {1} by headquarters as fallback, {2} without data; reporting periods: {3}.";

    public static final String LookThroughRevenueCoverageNone = "No revenue data is available for the companies.";

    public static final String LookThroughRevenueIncomplete = "{0} companies report revenue splits that do not add up to 100 %. They are scaled to 100 %.";

    public static final String LookThroughSourceAssumed = "assumed, not confirmed";

    public static final String LookThroughSourceDirect = "Direct holding";

    public static final String LookThroughSourceIndirect = "via {0} (origin: {1})";

    public static final String LookThroughStatusAgeFormatter = "{0,choice,0#less than an hour|1#one hour|1<{0,number} hours}";

    public static final String LookThroughStatusAssumedCompanies = "{0,choice,1#1 position|1<{0,number,integer} positions} assumed to be companies ({1})";

    public static final String LookThroughStatusAttemptAuthenticationFailed = "Authentication failed. Reconfigure the provider key before retrying.";

    public static final String LookThroughStatusAttemptCancelled = "The last retrieval attempt was cancelled.";

    public static final String LookThroughStatusAttemptEntitlementFailed = "Entitlement failed. Confirm the provider permission before retrying.";

    public static final String LookThroughStatusAttemptFailed = "The last retrieval attempt failed.";

    public static final String LookThroughStatusAttemptMalformedResponse = "The last response was not captured as a consistent composition.";

    public static final String LookThroughStatusAttemptRateLimited = "The provider rate limit was reached during the last retrieval attempt.";

    public static final String LookThroughStatusAttemptReceived = "Source data was retrieved from the provider. Retrieval itself is not a statement about consistency or completeness.";

    public static final String LookThroughStatusAttemptUnavailable = "The provider has no composition data for this source right now.";

    public static final String LookThroughStatusAttemptUnsupported = "The provider does not support composition data for this source.";

    public static final String LookThroughStatusChecking = "Not retrieved yet";

    public static final String LookThroughStatusColumnFund = "Instrument";

    public static final String LookThroughStatusColumnRetrieved = "Composition date";

    public static final String LookThroughStatusColumnShare = "Looked through";

    public static final String LookThroughStatusColumnStatus = "Status";

    public static final String LookThroughStatusExplainInvalidWeight = "The provider returned a composition with missing or invalid weights. The fund stays unresolved.";

    public static final String LookThroughStatusExplainMalformed = "The provider response could not be read as a composition. The fund stays unresolved.";

    public static final String LookThroughStatusExplainNegativeWeight = "The provider returned a composition with negative weights. The fund stays unresolved.";

    public static final String LookThroughStatusExplainNotConfigured = "Without an Eulerpool API key this instrument is not broken down.";

    public static final String LookThroughStatusExplainRejected = "The provider returned a composition that failed validation. The fund stays unresolved.";

    public static final String LookThroughStatusExplainTotalAboveOne = "The provider returned a composition whose weights add up to more than 100 %. The fund stays unresolved.";

    public static final String LookThroughStatusFailed = "Refresh failed";

    public static final String LookThroughStatusFetching = "Fetching...";

    public static final String LookThroughStatusFresh = "Retrieval is fresh: {0} ago";

    public static final String LookThroughStatusHoldingsDate = "Holdings effective as of {0}";

    public static final String LookThroughStatusHoldingsUnavailable = "The holdings effective date is not available.";

    public static final String LookThroughStatusKeyRejected = "Key rejected";

    public static final String LookThroughStatusLimitationDiskFailure = "Writing composition data to the Lens cache directory failed. Composition data was used for this run only; the next run retrieves it again.";

    public static final String LookThroughStatusLimitationSessionOnly = "Provider data is neither requested nor stored until local storage is confirmed with LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true.";

    public static final String LookThroughStatusMalformed = "Malformed provider response";

    public static final String LookThroughStatusModeDiskFailure = "Session only: writing composition data to disk failed";

    public static final String LookThroughStatusNettedIdentifierlessRows = "Cash and currency rows without identifier were netted; the remainder stays unresolved.";

    public static final String LookThroughStatusNoAccess = "No access";

    public static final String LookThroughStatusNoAttempt = "No retrieval attempt has been made yet.";

    public static final String LookThroughStatusNoComposition = "No composition available";

    public static final String LookThroughStatusNotConfigured = "No API key";

    public static final String LookThroughStatusOk = "OK";

    public static final String LookThroughStatusPaneEmpty = "No composition data status is available yet.";

    public static final String LookThroughStatusPaneTitle = "Data status";

    public static final String LookThroughStatusPendingRefresh = "(pending for a later run)";

    public static final String LookThroughStatusProviderAccount = "Provider {0}, local account {1}";

    public static final String LookThroughStatusProviderRefreshedDate = "Provider source refreshed {0}";

    public static final String LookThroughStatusProviderRefreshedUnavailable = "The provider did not report when its source was last refreshed.";

    public static final String LookThroughStatusRateLimited = "Limit reached";

    public static final String LookThroughStatusRateLimitedRetry = "Limit reached, retry {0}";

    public static final String LookThroughStatusRejected = "Rejected by validation";

    public static final String LookThroughStatusRejectedInvalidWeight = "Rejected: missing or invalid weights";

    public static final String LookThroughStatusRejectedNegativeWeight = "Rejected: negative weights";

    public static final String LookThroughStatusRejectedTotalAboveOne = "Rejected: total above 100 %";

    public static final String LookThroughStatusRetainedAfterFailure = "Refresh failed, older data used";

    public static final String LookThroughStatusRetrievalDate = "Retrieved {0}";

    public static final String LookThroughStatusRetryHint = "Next retry is possible after {0}";

    public static final String LookThroughStatusRowCollapse = "Hide data status";

    public static final String LookThroughStatusRowExpand = "Show data status";

    public static final String LookThroughStatusRowFailed = "{0} failed";

    public static final String LookThroughStatusRowFailedRetry = "{0} failed, next attempt {1}";

    public static final String LookThroughStatusRowRunning = "Lookups: {0} active, {1} waiting, {2} of {3} answered";

    public static final String LookThroughStatusRowSettled = "Funds with data: {0}, without composition: {1}";

    public static final String LookThroughStatusRowTooltip = "Show or hide the data status";

    public static final String LookThroughStatusSourceDataComplete = "The provider declares the composition complete.";

    public static final String LookThroughStatusSourceDataPartial = "The provider declares the composition partial.";

    public static final String LookThroughStatusSourceDataUnknown = "The provider does not declare a composition completeness.";

    public static final String LookThroughStatusSourceDenominatorReportedHoldings = "Composition rows are allocated in percent of the reported holdings.";

    public static final String LookThroughStatusSourceDenominatorTotalFundNav = "Composition rows are allocated in percent of the total fund net asset value.";

    public static final String LookThroughStatusSourceDenominatorUnknown = "The composition denominator is not specified.";

    public static final String LookThroughStatusStale = "Retrieval is older than 24 hours: {0} ago";

    public static final String LookThroughStopRefresh = "Stop refresh";

    public static final String LookThroughSummaryAsOf = "As of {0}";

    public static final String LookThroughSummaryConcentration = "Spread";

    public static final String LookThroughSummaryConcentrationTooltip = "The portfolio is about as concentrated as {0} equally sized companies. The shares of the {1} recognized companies are squared, added and the reciprocal of that sum is taken. Example: 1 / (0.3333^2 + 0.3333^2 + 0.3333^2) rounds to 3. The same 100 percent split as 50, 25 and 25 percent gives 1 / (0.5^2 + 0.25^2 + 0.25^2) about 2.67, so the concentration increased. A smaller value means higher concentration, a value near the total means evenly spread. The basis is the recognized companies, the unresolved remainder does not count.";

    public static final String LookThroughSummaryConcentrationValue = "like ~{0} equal companies";

    public static final String LookThroughSummaryConcentrationBasis = "of {0} companies";

    public static final String LookThroughSummaryFunds = "Funds looked through";

    public static final String LookThroughSummaryLargest = "Largest company";

    public static final String LookThroughSummaryLargestTooltip = "The largest single company and its share of the portfolio value.";

    public static final String LookThroughSummaryOf = "{0} of {1}";

    public static final String LookThroughSummaryResolved = "Looked through";

    public static final String LookThroughSummaryTopTen = "Top 10 companies";

    public static final String LookThroughSummaryValue = "Securities value";

    public static final String LookThroughSummaryValueIncomplete = "{0} (incomplete)";

    public static final String PrefEulerpoolPersistenceModePersistent = "Provider data is stored in the Lens cache directory.";

    public static final String PrefEulerpoolPersistenceModeSessionOnly = "Provider data is not stored.";

    public static final String PrefEulerpoolPersistenceReasonPolicyProhibited = "Provider data is not used because the provider does not permit retention.";

    public static final String PrefEulerpoolPersistenceReasonPolicyUnverified = "Provider data is not used until local storage is confirmed (LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true).";

    public static final String PrefEulerpoolPersistenceReasonUserOptOut = "Provider data is not used because retention is turned off.";

    // ---- Views

    public static final String OverviewHeading = "Overview";
    public static final String OverviewAhead = "Ahead of the benchmark by {0}";
    public static final String OverviewAheadBeforeTax = "Ahead of the benchmark by {0} before taxes";
    public static final String OverviewAheadAfterTax = "Ahead of the benchmark by {0} after taxes";
    public static final String OverviewBehindAfterTax = "Behind the benchmark by {0} after taxes";
    public static final String OverviewEvenAfterTax = "Even with the benchmark after taxes";
    public static final String OverviewRateInferred = "from your bookings";
    public static final String OverviewRateSet = "set with LENS_TAX_RATE";
    public static final String OverviewRateMatched = "{0}, matched from your bookings";
    public static final String OverviewPeriodTax = "tax on this period's earnings; your actual taxes count since the first trade";
    public static final String OverviewComparedFromTax = "tax on the earnings from the comparison start; your actual taxes are not used, because some of them belong to earlier years";
    public static final String OverviewNoTaxRate = "Before taxes. No tax rate could be taken from your bookings; set LENS_TAX_RATE to compare after taxes.";
    public static final String OverviewAfterTaxHint = "Both sides as if everything were sold today. Your side: what your instruments earned, less the taxes you paid and the tax a sale today would cost on their gains. The benchmark: what the same money would have earned over the same dates, less the same tax, since it sells when you sold and today for the rest. Taxes your funds already paid on deemed income count against the tax of a sale today, and the benchmark is taxed at the same rate on all it earned, which covers its own yearly fund tax. Only the tax on investment income is modelled, at one rate, with losses offsetting gains within the period. Cash and instruments whose trades are not all known do not count.";
    public static final String OverviewBehindBeforeTax = "Behind the benchmark by {0} before taxes";
    public static final String OverviewEvenBeforeTax = "Even with the benchmark before taxes";
    public static final String OverviewCoverage = "compares {0} of the value in your instruments";
    public static final String OverviewLeftOut = "left out: {0}";
    public static final String OverviewLeftOutOne = "{0} instrument for {1}";
    public static final String OverviewLeftOutMany = "{0} instruments for {1}";
    public static final String OverviewBeforeTaxHint = "What your instruments earned with their taxes added back, against a benchmark account that copies their cash flows: their value at the start of the period, each purchase, each sale and each dividend, at the benchmark price of that day. Both are returns on the same average money. Taxes depend on the dates of sales and dividends, so they are left out; fees stay in. Cash is not part of it, and instruments whose trades are not all known are left out. The lists below compare each instrument lot by lot, so they need not add up to this figure. The time-weighted returns after taxes are in the Performance view.";
    public static final String OverviewAfterTaxBasis = "time-weighted, before taxes and after fees on both sides";
    public static final String PerformanceAfterTaxes = "after taxes and fees";
    public static final String OverviewBehind = "Behind the benchmark by {0}";
    public static final String OverviewEven = "Even with the benchmark";
    // the levels of a gap to the benchmark (change add-excess-levels): one wording in every view
    public static final String LevelAbout = "About level with the benchmark";
    public static final String LevelBehindWithin = "Behind the benchmark, within the usual swings";
    public static final String LevelAheadWithin = "Ahead of the benchmark, within the usual swings";
    public static final String LevelClearlyBehind = "Clearly behind the benchmark";
    public static final String LevelClearlyAhead = "Clearly ahead of the benchmark";
    public static final String LevelVerdictClearlyBehind = "Clearly behind the benchmark by {0}{1}";
    public static final String LevelVerdictClearlyAhead = "Clearly ahead of the benchmark by {0}{1}";
    public static final String LevelVerdictBehindWithin = "Behind the benchmark, within the usual swings, by {0}{1}";
    public static final String LevelVerdictAheadWithin = "Ahead of the benchmark, within the usual swings, by {0}{1}";
    public static final String LevelVerdictAboutBehind = "About level with the benchmark: {0} behind{1}";
    public static final String LevelVerdictAboutAhead = "About level with the benchmark: {0} ahead{1}";
    public static final String LevelVerdictAboutEven = "About level with the benchmark{1}";
    public static final String LevelBasisBeforeTax = " before taxes";
    public static final String LevelExplanation = "The usual swing of this period is {0}. A portfolio like this one ends within {0} of the benchmark in about two of three such periods by chance alone.";
    public static final String LevelShortHistory = "The history is too short to judge the size of the gap: at least {0} months are needed.";
    public static final String LevelScaleLabelBehind = "Behind";
    public static final String LevelScaleLabelBenchmark = "Benchmark";
    public static final String LevelScaleLabelAhead = "Ahead";
    public static final String LevelScaleKey = "Dark band: one usual swing. Light band: 1.96 usual swings.";
    public static final String LevelScaleAlt = "Scale of the gap to the benchmark. Gap: {0}. Usual swing: {1}. Level: {2}.";
    public static final String LevelGapBehind = "{0} behind";
    public static final String LevelGapAhead = "{0} ahead";
    public static final String LevelGapNone = "none";
    public static final String OverviewBenchmarkKind = ", price return";
    public static final String OverviewAnd = "and";
    public static final String OverviewScope = "Your purchases, sales and dividends mirrored in the benchmark";
    public static final String OverviewColPortfolio = "Your portfolio";
    public static final String OverviewColBenchmark = "Benchmark";
    public static final String OverviewColDifference = "Difference";
    public static final String OverviewRowAfterTax = "After taxes";
    public static final String OverviewRowBeforeTax = "Before taxes";
    public static final String OverviewRowTimeWeighted = "Time-weighted, before taxes";
    public static final String OverviewCostMost = "Cost the most against the benchmark";
    public static final String OverviewHelpedMost = "Helped the most against the benchmark";
    public static final String OverviewLargestLosses = "Largest losses";
    public static final String OverviewLargestGains = "Largest gains";
    public static final String OverviewWhyUnitExcess = "Money excess in {0}, before taxes";
    public static final String OverviewWhyUnitContribution = "Contributions in {0}";
    public static final String OverviewSourceBenchmark = "Benchmark";
    public static final String OverviewSourceGold = "Gold";
    public static final String OverviewGoldAheadAfterTax = "Ahead of gold by {0} after taxes";
    public static final String OverviewGoldBehindAfterTax = "Behind gold by {0} after taxes";
    public static final String OverviewGoldEvenAfterTax = "Even with gold after taxes";
    public static final String OverviewGoldAheadBeforeTax = "Ahead of gold by {0} before taxes";
    public static final String OverviewGoldBehindBeforeTax = "Behind gold by {0} before taxes";
    public static final String OverviewGoldEvenBeforeTax = "Even with gold before taxes";
    public static final String OverviewGoldHint = "The same purchases, sales and dividends mirrored in gold at the gold price of each day, before taxes like the verdict.";

    /** Why an instrument is left out of the mirror, completing "1 instrument for ...". */
    public static String leftOutReason(io.portfoliolens.core.TradeMirror.Exclusion reason)
    {
        return switch (reason)
        {
            case INCOMPLETE_TRADES -> "incomplete trade data";
            case SHORT -> "a short position";
            case UNKNOWN_DIRECTION -> "an unknown position type";
            case NO_VALUE -> "a purchase or sale without a value";
            case NO_OPENING_VALUE -> "no value at the start";
            case NO_PRICE -> "a day without a benchmark price";
        };
    }
    public static final String GrowthTitle = "Growth of 100";
    public static final String GrowthHint = "What 100 at the start of the period grew to, time-weighted and before taxes, with the month intervals linked. It shows the path of the returns; the table compares the same money, so its figures can differ from the end of the lines.";
    public static final String GrowthPortfolio = "Your portfolio";
    public static final String GrowthBenchmark = "Benchmark";
    public static final String GrowthValues = "Values";
    public static final String GrowthDate = "Date";
    public static final String OverviewSourcePp = "In Portfolio Performance";
    public static final String OverviewSourceTax = "Tax rate";

    public static final String OverviewSourceCompared = "Compared up to";

    public static final String OverviewComparedValue = "{0}, the last day with benchmark prices";
    public static final String OverviewSourceComparedFrom = "Compared from";
    public static final String OverviewComparedFromValue = "{0}, the first day with benchmark prices; positions held then count at their value on that day";
    public static final String OverviewComparedFromValueGold = "{0}, the first day with benchmark and gold prices; positions held then count at their value on that day";
    public static final String OverviewRangeFromBenchmark = "The comparison starts on this day because no benchmark prices exist earlier.";
    public static final String OverviewRangeFromGold = "The comparison starts on this day because no benchmark or gold prices exist earlier.";
    public static final String PerformanceComparisonStartsLater = "The comparison with the benchmark starts on the first day with benchmark prices; your own figures cover the whole history.";
    public static final String PerformanceComparisonStartsLaterGold = "The comparison with the benchmark and gold starts on the first day with prices for both; your own figures cover the whole history.";
    public static final String OverviewPpValue = "TTWROR {0} \u00b7 IRR {1} \u00b7 after taxes and fees";
    public static final String OverviewPpValueNoIrr = "TTWROR {0} \u00b7 after taxes and fees";
    public static final String OverviewReturnOnly = "Time-weighted return {0}";
    public static final String OverviewPeriodsTitle = "Returns per period";
    public static final String OverviewPeriodsHint = "The time-weighted return of the portfolio with its taxes added back, after fees, and the return of the benchmark, both before taxes, in each period, on one scale. The card at the top also compares after taxes.";
    public static final String OverviewPeriodAria = "{0}: portfolio {1}, benchmark {2}";
    public static final String OverviewLegendGain = "Portfolio, gain";
    public static final String OverviewLegendLoss = "Portfolio, loss";
    public static final String OverviewLegendBenchmark = "Benchmark";
    public static final String OverviewNotAvailable = "not available";

    public static final String ViewsLabel = "Views";

    /** The header link from the classic page to the new page (change switch-to-new-page, D4). */
    public static final String NewPage = "New page";

    public static final String OverviewSignalsTitle = "Signals";

    public static final String OverviewExposuresTitle = "Largest companies";

    public static final String OverviewCompanyColumn = "Company";

    public static final String OverviewShareColumn = "Share";

    public static final String OverviewSignalsShown = "{0} of {1} signals, in the order of the Signals view.";

    // ---- Performance section

    public static final String PerformanceHeading = "Performance";

    public static final String PerformanceNoTrades = "There is no performance to show yet: the file contains no trade.";

    public static final String PerformanceFailed = "Performance could not be shown. {0}";

    public static final String PerformanceNoPeriod = "No period is available yet.";

    public static final String PerformancePeriodUnavailable = "{0}: not available, the period would start before the first trade.";

    public static final String PerformanceNotAvailable = "not available";

    public static final String PerformanceTtwror = "Time-weighted return";

    public static final String PerformanceTtwrorHint = "The return of the portfolio without the effect of deposits and withdrawals, after taxes and fees as Portfolio Performance books them.";

    public static final String PerformanceIrr = "Money-weighted return";

    public static final String PerformanceIrrHint = "The internal rate of return. It takes the timing and size of deposits and withdrawals into account.";

    public static final String PerformanceChange = "Performance-driven change";

    public static final String PerformanceChangeHint = "The closing value less the opening value and the net deposits.";

    public static final String PerformanceBenchmarkReturn = "Benchmark return";

    public static final String PerformanceBenchmarkPrices = "prices end {0}";

    public static final String PerformanceExcessReturn = "Excess return";

    public static final String PerformanceVs = "{0} vs {1}";

    public static final String PerformanceExcessBasis = "before taxes: {0} vs {1}";

    public static final String BenchmarkCashShare = "cash {0} of the value, the benchmark holds none";
    public static final String PercentagePoints = "percentage points";
    public static final String PerformanceExcessReturnHint = "pp means percentage points: the time-weighted return of the portfolio with its taxes added back, after fees, less the return of the benchmark, both before taxes. +11% against +14% is \u22123 pp. The Overview also compares after taxes, in money.";

    public static final String PerformanceBenchmarkCaveat = "The benchmark is measured by price only, so a distributing ETF understates its return. An accumulating ETF is recommended as the benchmark.";

    public static final String PerformanceBenchmarkNotConfigured = "The benchmark is turned off with LENS_BENCHMARK=none. Set LENS_BENCHMARK to the ISIN of an ETF, or remove it for the default, to compare the portfolio with it.";

    public static final String PerformanceBenchmarkNoKey = "No benchmark is shown: it needs an Eulerpool API key (LENS_EULERPOOL_API_KEY).";

    public static final String PerformanceBenchmarkNotConfirmed = "No benchmark is shown: provider data is used only after LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true is set.";

    public static final String PerformanceBenchmarkUnknownCurrency = "No benchmark is shown: the provider does not state the currency of the price series.";

    public static final String PerformanceBenchmarkUnavailable = "No benchmark is shown: its prices could not be loaded and none are stored.";

    public static final String PerformanceBenchmarkStale = "No benchmark is shown for this period: the stored prices end on {0} and do not cover it.";

    public static final String PerformanceBenchmarkNotCovered = "No benchmark is shown for this period: the benchmark prices do not cover it.";
    public static final String PerformanceBenchmarkNotCoveredShort = "prices do not cover this period";

    public static final String PerformanceBridgeTitle = "Value bridge";

    public static final String PerformanceBridgeHint = "How the opening value became the closing value. Net deposits are not part of the performance.";

    public static final String PerformanceBridgeItem = "Item";

    public static final String PerformanceBridgeAmount = "Amount";


    public static final String PerformanceBridgeUnrealized = "Unrealized gains";

    public static final String PerformanceBridgeRealized = "Realized gains";

    public static final String PerformanceBridgeIncome = "Income";

    public static final String PerformanceBridgeFees = "Fees";

    public static final String PerformanceBridgeTaxes = "Taxes";

    public static final String PerformanceBridgeCurrency = "Currency effect";

    public static final String PerformanceBridgeOther = "Not itemised";

    public static final String PerformanceBridgeDeposits = "Net deposits (not performance)";


    public static final String PerformanceInstrumentsTitle = "Instruments";

    public static final String PerformanceInstrumentsHint = "Return: the time-weighted return of the instrument in the period, which Portfolio Performance calculates before taxes and after fees.\n"
                    + "Contribution: realized and unrealized gains plus dividends less fees and taxes.\n"
                    + "Currency part: the share of the gains that comes from exchange rate changes.\n"
                    + "Costs: fees and taxes.\n"
                    + "Benchmark: the benchmark return over the time the instrument was held in the period.\n"
                    + "Excess: the return less the benchmark return, both before taxes, in percentage points.\n"
                    + "Money excess: the contribution with its taxes added back, less what the benchmark would have earned on the same capital over the same time.\n"
                    + "Sold: the position was closed in the period.\n"
                    + "Short holding: held fewer than 30 days in the period; it is not ranked among the largest contributors.\n"
                    + "Incomplete lot data: Portfolio Performance reported a trade warning, so figures based on lots are missing.\n"
                    + "Partial: some lots could not be compared with the benchmark, so the money excess covers only part of the contribution.";

    public static final String PerformanceColInstrument = "Instrument";

    public static final String PerformanceColSignals = "Signals";

    public static final String PerformanceSubBridge = "Value bridge";

    public static final String PerformanceSubKinds = "By instrument kind";

    public static final String PerformanceSubLots = "Open lots";

    public static final String PerformanceColReturn = "Return";

    public static final String PerformanceColContribution = "Contribution";

    public static final String PerformanceColCurrency = "Currency part";

    public static final String PerformanceColDividends = "Dividends";

    public static final String PerformanceColCosts = "Costs";

    public static final String PerformanceColVolatility = "Volatility";

    public static final String PerformanceColDrawdown = "Max drawdown";



    public static final String PerformanceColMoneyExcess = "Money excess before taxes";

    public static final String PerformanceMarkSold = "sold";
    public static final String PerformanceMarkSoldOn = "sold {0}";
    public static final String ReviewNothingLeftOut = "Nothing was left out of the evaluation.";
    public static final String PerformanceColVsBenchmark = "vs benchmark";
    public static final String ChipSignals = "{0,choice,1#1 signal|1<{0,number,integer} signals}";
    public static final String PerformanceBenchmarkNamed = "{0}, price, before taxes";
    public static final String PerformanceDetailBenchmark = "Benchmark over the holding window";
    public static final String PerformanceSoldGroup = "Sold in this period";
    public static final String PerformanceBridgeValueChange = "Change in value";
    public static final String PerformanceBridgeFromTo = "{0} {1} on {2} \u2192 {0} {3} on {4}";

    public static final String PerformanceMarkShort = "short holding";

    public static final String PerformanceMarkIncomplete = "incomplete lot data";

    public static final String PerformanceMarkPartial = "partial";

    public static final String PerformanceCashAndOther = "Cash and other";

    public static final String PerformanceTotal = "Total";

    public static final String PerformanceAmountsIn = "Amounts in {0}";

    public static final String PerformanceContributorsTitle = "Largest contributors";

    public static final String PerformanceContributorsHint = "The five largest gains and losses by contribution. Short holdings are not ranked.";

    public static final String PerformanceContributorsNone = "No instrument has a gain or a loss to rank.";

    public static final String PerformanceExcessTitle = "What lifts and drags against the benchmark";

    public static final String PerformanceExcessHint = "Money excess before taxes: what an instrument earned with its taxes added back, less what the benchmark would have earned on the same capital over the same time. Fees stay in. The five largest each way. Short holdings are not ranked.";

    public static final String PerformanceExcessNone = "No instrument has a money excess to rank.";






    public static final String PerformanceColAmount = "Amount";

    public static final String PerformanceKindsTitle = "By instrument kind";

    public static final String PerformanceKindsHint = "The contributions of the instruments added up by kind. With the cash and other row they add up to the total.";

    public static final String PerformanceKindFund = "Funds";

    public static final String PerformanceKindShare = "Shares";

    public static final String PerformanceKindOther = "Other instruments";

    public static final String PerformanceColKind = "Kind";

    public static final String PerformanceColCount = "Instruments";

    public static final String PerformanceLotsTitle = "Open lots against the benchmark";

    public static final String PerformanceLotsHint = "Each open lot with the benchmark return since the purchase day. The difference is the current value less the entry amount grown by the benchmark return.";

    public static final String PerformanceColPurchased = "Purchased";

    public static final String PerformanceColEntry = "Entry";

    public static final String PerformanceColCurrentValue = "Current value";

    public static final String PerformanceColBenchmarkSince = "Benchmark since purchase";

    public static final String PerformanceColDifference = "Difference";

    public static final String PerformanceLotsNone = "No lot is open.";

    public static final String PerformanceStatusValuation = "Valuation date {0}";

    public static final String PerformanceStatusCompared = "Compared up to {0}, the last day with benchmark prices";

    public static final String PerformanceStatusCostBasis = "Cost basis: FIFO, taxes and fees are excluded from it";

    public static final String PerformanceStatusLastPrice = "Last benchmark price {0}";

    public static final String PerformanceStatusWarnings = "Trade warnings: {0}";

    public static final String PerformanceWarningRows = "{0,choice,1#1 instrument has|1<{0} instruments have} incomplete lot data; the rows concerned are marked.";

    // ---- Review section

    public static final String ReviewHeading = "Signals";

    public static final String ReviewStatement = "Signals are measurements against fixed rules. They are not recommendations and do not rate any position. Each signal shows the values it was measured from and the rule it meets. The thresholds are fixed.";

    public static final String ReviewThreshold = "Threshold: {0}";

    public static final String ReviewNoSignal = "No position meets this rule.";

    public static final String ReviewNoSignalAtAll = "No position meets any rule.";

    public static final String ReviewNotEvaluated = "Not evaluated: {0}";

    public static final String ReviewWhy = "Why it fires: {0}";

    public static final String ReviewNotEvaluatedNoBenchmark = "no benchmark prices are available.";

    public static final String ReviewNotEvaluatedBenchmarkNotConfigured = "the benchmark is turned off with LENS_BENCHMARK=none.";

    public static final String ReviewNotEvaluatedBenchmarkNoKey = "the benchmark needs an Eulerpool API key (LENS_EULERPOOL_API_KEY).";

    public static final String ReviewNotEvaluatedBenchmarkNotConfirmed = "the benchmark is used only after LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true is set.";

    public static final String ReviewNotEvaluatedBenchmarkUnknownCurrency = "the provider does not state the currency of the benchmark prices.";

    public static final String ReviewNotEvaluatedBenchmarkUnavailable = "the benchmark prices could not be loaded and none are stored.";

    public static final String ReviewNotEvaluatedFewFunds = "fewer than two decomposed funds are held.";

    public static final String ReviewNotEvaluatedNoLookThrough = "no look-through is available.";

    public static final String ReviewNotEvaluatedNoTrades = "the file contains no trades.";

    public static final String ReviewNotEvaluatedNoPeriod = "the periods this rule needs are not available yet.";

    public static final String ReviewNotEvaluatedNoSecuritiesValue = "the securities value is incomplete, so no share of it can be calculated.";

    public static final String ReviewLeftOutTitle = "Left out of the evaluation";
    public static final String FundsTileCount = "Funds held";
    public static final String FundsTileValue = "Value in funds";
    public static final String FundsTileOverlap = "Fund pairs over the overlap threshold";
    public static final String QualityTileFunds = "Funds with a composition";
    public static final String QualityTileStatus = "Data status";
    public static final String QualityTileNoProblem = "No problem found";
    public static final String ReviewGroupPerformance = "Performance";
    public static final String ReviewGroupStructure = "Structure";
    public static final String ReviewGroupLots = "Lots";
    public static final String ReviewGroupCosts = "Costs";
    public static final String ReviewTileNone = "No signal";
    public static final String ReviewTileNotEvaluated = "not evaluated";
    public static final String ReviewLotCount = "{0,choice,1#1 lot|1<{0} lots}";
    public static final String ReviewLotLabel = "{0} shares";
    public static final String ReviewSubBought = "bought {0}";
    public static final String ReviewSubWindows = "{0,choice,1#1 window|1<{0} windows} below the benchmark";
    public static final String ReviewKeyPeriods = "{0,choice,1#1 period|1<{0} periods}";
    public static final String ReviewSubPeriods = "below the portfolio return";
    public static final String ReviewSubRisk = "drawdown {0}, benchmark {1} and {2}";
    public static final String ReviewSubShared = "{0} shared companies";
    public static final String ReviewSubThroughFunds = "through funds, {0} held directly";
    public static final String ReviewSubSmall = "of the securities value";
    public static final String ReviewSubOfResult = "of the gross result of {0}";
    public static final String ReviewEmptyNoSignal = "No signal: {0}.";
    public static final String ReviewEmptyNotEvaluated = "Not evaluated: {0}: {1}";
    public static final String ReviewTracksPeriods = "1Y\n3Y\nMax";
    public static final String ReviewTracksRisk = "Return\nDrawdown";
    public static final String ReviewTracksCosts = "Result\nCosts";
    public static final String ReviewLegendPositive = "Above zero";
    public static final String ReviewLegendNegative = "Below zero";
    public static final String ReviewLegendPortfolio = "Portfolio return";
    public static final String ReviewLegendBenchmark = "Benchmark";
    public static final String ReviewLegendThreshold = "Threshold";
    public static final String ReviewLegendShare = "Share";
    public static final String ReviewLegendThroughFunds = "Through funds";
    public static final String ReviewLegendShareThroughFunds = "Share, through funds";
    public static final String ReviewLegendDirect = "Held directly";
    public static final String ReviewLegendCosts = "Fees and taxes";

    public static final String ReviewLeftOutShortHolding = "Instruments held fewer than 30 days in an evaluated period";

    public static final String ReviewLeftOutRecentLot = "Open lots held fewer than 30 days";

    public static final String ReviewLeftOutRecentPurchase = "Instruments first bought fewer than 30 days before the valuation date (small position)";

    public static final String ReviewLeftOutIncompleteLotData = "Instruments with trade warnings from Portfolio Performance (incomplete lot data)";

    public static final String ReviewLeftOutShortPosition = "Short positions (lot at loss)";

    public static final String ReviewLabelBehindBenchmark = "Behind benchmark";

    public static final String ReviewLabelBehindPortfolio = "Behind portfolio";

    public static final String ReviewLabelReturnForRisk = "Return for risk";

    public static final String ReviewLabelFundDuplication = "Fund duplication";

    public static final String ReviewLabelHeldViaFunds = "Held via funds";

    public static final String ReviewLabelSmallPosition = "Small position";

    public static final String ReviewLabelLotAtLoss = "Lot at loss";

    public static final String ReviewLabelCostsVsResult = "Costs vs result";

    public static final String ReviewRuleBehindBenchmark = "The return of an instrument is below the benchmark return in at least 2 of its holding windows in the periods 1 year, 3 years and since the first trade. Periods with the same holding window count once. Both returns are before taxes and after fees.";

    public static final String ReviewRuleBehindPortfolio = "The time-weighted return of an instrument is below the portfolio return in at least 2 of the periods 1 year, 3 years and since the first trade in which the instrument was held for the whole period. Both returns are before taxes: Portfolio Performance calculates the instrument's without taxes, and Lens adds the portfolio's taxes back.";

    public static final String ReviewRuleReturnForRisk = "Over the longest period of at least 1 year in which an instrument was held for the whole period, its return is lower than the benchmark return and its maximum drawdown is larger than the benchmark maximum drawdown.";

    public static final String ReviewRuleFundDuplication = "Two decomposed funds overlap by the threshold or more.";

    public static final String ReviewRuleHeldViaFunds = "A company is held directly, and its exposure through funds is at the threshold or more of the look-through total.";

    public static final String ReviewRuleSmallPosition = "The value of a held instrument is below the threshold of the securities value on the valuation date.";

    public static final String ReviewRuleLotAtLoss = "The return of an open lot since its purchase, as reported by Portfolio Performance, is at the threshold or lower.";

    public static final String ReviewRuleCostsVsResult = "Over 1 year, the fees and taxes of an instrument are at the threshold or more of its gross result, and the gross result is positive. Fund running costs are not included.";

    public static final String ReviewThresholdBehindBenchmark = "{0} windows below the benchmark";

    public static final String ReviewThresholdBehindPortfolio = "{0} periods below the portfolio";

    public static final String ReviewThresholdReturnForRisk = "a window of at least {0} year";

    public static final String ReviewThresholdFundDuplication = "{0} overlap";

    public static final String ReviewThresholdHeldViaFunds = "{0} of the portfolio";

    public static final String ReviewThresholdSmallPosition = "{0} of the securities value";

    public static final String ReviewThresholdLotAtLoss = "a loss of {0}";

    public static final String ReviewThresholdCostsVsResult = "{0} of the gross result";

    public static final String ReviewWhyBehindBenchmark = "below the benchmark in {0} windows, the rule is at least {1}.";

    public static final String ReviewWhyBehindPortfolio = "below the portfolio in {0} periods, the rule is at least {1}.";

    public static final String ReviewWhyReturnForRisk = "lower return and larger maximum drawdown than the benchmark over a window of at least {0} year.";

    public static final String ReviewWhyFundDuplication = "the overlap of the two funds is {0}, the rule is {1} or more.";

    public static final String ReviewWhyHeldViaFunds = "the company is held directly and through funds at {0} of the portfolio, the rule is {1} or more.";

    public static final String ReviewWhySmallPosition = "the value is {0} of the securities value, the rule is below {1}.";

    public static final String ReviewWhyLotAtLoss = "the lot return since purchase is {0}, the rule is a loss of {1} or more.";

    public static final String ReviewWhyCostsVsResult = "fees and taxes are {0} of the gross result, the rule is {1} or more. Fund running costs are not included.";

    // ---- Strategy view (change strategy-check)

    public static final String StrategyHeading = "Strategy";

    public static final String StrategyNotice = "Measurements and conditions from your own figures, not recommendations. Past returns say little about future ones.";

    public static final String StrategyNone = "The Strategy view needs a benchmark and at least one trade.";

    public static final String StrategyVerdictTitle = "Since the first trade";

    public static final String StrategyCostTitle = "Cost of activity";

    public static final String StrategyCostHint = "What the chosen way of investing costs per year compared with the same money in the benchmark: fees and the extra taxes against the benchmark (paid, and owed at a sale today, less what the benchmark would owe) per year since the first trade, and the yearly running costs of the funds above the benchmark's at today's values.";

    public static final String StrategyCostBasis = "per year over {0} years";

    public static final String StrategyCostFees = "Fees";

    public static final String StrategyCostTaxes = "Extra taxes against the benchmark";

    public static final String StrategyCostRunning = "Fund running costs above the benchmark";

    public static final String StrategyCostTotal = "Total, {0} of the securities value";

    /** Change comparison-start, D4. */
    public static final String StrategyTaxesFrom = "Extra taxes estimated from {0}, the comparison start: the tax rate on each side's earnings since then. Your actual taxes are not used, because some of them belong to earlier years, so the step from before to after taxes is left out.";

    public static final String StrategyUnknownTer = "Running costs unknown, left out: {0}.";

    public static final String StrategyColItem = "Part";

    public static final String StrategyColPerYear = "Per year";

    public static final String StrategyEvidenceTitle = "Excess per calendar year, before taxes";

    public static final String StrategyEvidenceHint = "The portfolio's time-weighted return with its taxes added back, after fees and fund costs, against the benchmark's return, for each complete calendar year. Both sides are before your taxes.";

    public static final String StrategyEvidenceNone = "No complete calendar year with a benchmark return yet.";

    public static final String StrategyColYear = "Year";

    public static final String StrategyColPortfolio = "Portfolio";

    public static final String StrategyColBenchmark = "Benchmark";

    public static final String StrategyColExcess = "Excess";

    public static final String StrategyHurdleTitle = "Luck and market exposure";

    public static final String StrategyEvidenceShort = "The history is too short for the measures: they need at least 36 months with a benchmark return, {0} are available.";

    public static final String StrategyEvidenceMeasures = "From {0} months before taxes: mean excess {1} a year, tracking error {2}, information ratio {3}. Telling this mean from zero at the 95% level takes {4} years.";

    public static final String StrategyLuck = "With {0} years measured, the excess is consistent with luck.";

    public static final String StrategyDistinguishable = "With {0} years measured, the excess is distinguishable from luck at the 95% level.";

    public static final String StrategyHurdle = "Beta {0} against the benchmark: about {1} a year of the excess comes from the market exposure and about {2} a year (alpha) at the same exposure. The risk-free rate is taken as zero.";

    public static final String StrategyAlphaLuck = "Measured against the residual risk of {0} a year, the part of the monthly returns the benchmark does not explain, alpha is consistent with luck: telling it from zero at the 95% level takes {1} years.";

    public static final String StrategyAlphaDistinguishable = "Measured against the residual risk of {0} a year, the part of the monthly returns the benchmark does not explain, alpha is distinguishable from luck at the 95% level.";

    public static final String StrategyChainTitle = "From before costs to after taxes";

    public static final String StrategyChainHint = "Per year, as a share of the securities value. The mean excess before taxes comes from the monthly returns, the costs from the money since the first trade, so the chain is approximate.";

    public static final String StrategyChainBeforeCosts = "Excess before costs";

    public static final String StrategyChainFees = "Fees";

    public static final String StrategyChainRunning = "Fund running costs above the benchmark";

    public static final String StrategyChainBeforeTax = "Excess before taxes";

    public static final String StrategyChainTaxes = "Extra taxes against the benchmark";

    public static final String StrategyChainAfterTax = "Excess after taxes";

    public static final String StrategyTaxTitle = "Before and after taxes since the first trade";

    public static final String StrategyTaxHint = "On the same money and dates as the Overview. The benchmark owes its taxes only at a sale; taxes the portfolio paid earlier are part of the cost of its activity.";

    public static final String StrategyTaxBefore = "Excess before taxes";

    public static final String StrategyTaxPaid = "Taxes the portfolio paid";

    public static final String StrategyTaxSale = "Tax a sale today adds for the portfolio";

    public static final String StrategyTaxBenchmark = "Tax the benchmark would owe at a sale today";

    public static final String StrategyTaxExtra = "Extra taxes of the portfolio";

    public static final String StrategyTaxAfter = "Excess after taxes";

    public static final String StrategyColStep = "Step";
    public static final String StrategyColMeasure = "Measure";
    public static final String StrategyColLimit = "Your limit";
    public static final String StrategyRiskTitle = "Risk budget";
    public static final String StrategyRiskHint = "Three measures of risk since the first trade, from the comparison start, for the portfolio and the benchmark, next to the limits you set with LENS_LIMIT_DRAWDOWN, LENS_LIMIT_TRACKING_ERROR and LENS_LIMIT_COMPANY. Lens sets no limit of its own. The largest drop is the largest fall from a previous high, before taxes, measured at the month ends of the monthly returns for both sides, so a drop within a month can be deeper. The distance from the benchmark is the tracking error of the monthly returns per year; the benchmark is the reference, so its own is zero. The largest company is its share of the securities value through the look-through; it is approximate, because funds without a composition are missing and share classes of one company count apart. The benchmark's is the largest weight in its fund's composition.";
    public static final String StrategyRiskDrawdown = "Largest drop";
    public static final String StrategyRiskTracking = "Distance from the benchmark (tracking error)";
    public static final String StrategyRiskCompany = "Largest single company";
    public static final String StrategyRiskCompanyNamed = "Largest single company: {0}";
    public static final String StrategyRiskApproximate = "approximate";
    public static final String StrategyRiskAbove = "above your limit";
    public static final String StrategyRiskNotSet = "not set";
    public static final String StrategyRiskTrackingShort = "The distance from the benchmark needs at least 36 monthly returns.";
    public static final String StrategyRiskBenchmarkCompany = "The benchmark''s largest company: {0}.";
    public static final String StrategyRiskNoComposition = "No composition is available for the benchmark fund, so its largest company is not shown.";

    public static final String StrategyColAmount = "Amount";

    public static final String StrategyReplaceTitle = "Keep a fund or replace it with the benchmark";

    public static final String StrategyReplaceHint = "Replacing a fund means a sale today, taxed at the rate on its unrealized gain, less tax the fund already paid on deemed income. The break-even is the excess per year, after the fund's costs, above which keeping the fund ends ahead over that horizon, with both sides sold at its end and taxed at the same rate. Keeping only postpones the tax, so the break-even is zero when the benchmark is flat and below zero when it rises: the fund can trail the benchmark by that much and still end even.";

    public static final String StrategyReplaceReturn = "break-even at a benchmark return of {0} a year, the middle of its rolling returns";

    public static final String StrategyReplaceNoReturn = "break-even at a benchmark return of 0% a year, because the benchmark's history is too short for a range of returns";

    public static final String StrategyReplaceNone = "No fund in the portfolio.";

    public static final String StrategyColFund = "Fund";

    public static final String StrategyColValue = "Value";

    public static final String StrategyColTaxNow = "Tax today";

    public static final String StrategyColTerDifference = "Running costs vs benchmark";

    public static final String StrategyColBreakEven5 = "Break-even 5 years";

    public static final String StrategyColBreakEven10 = "Break-even 10 years";

    public static final String StrategySaleTitle = "Sale of a position";

    public static final String StrategySaleHint = "The open lots a sale would close in FIFO order, the realized gain, the tax at the rate, and lots of other positions at a loss that could offset the gain. Open a row for the lots.";

    public static final String StrategySaleNone = "No open position.";

    public static final String StrategySaleLot = "Lot from {0}: {1}";

    public static final String StrategySaleOffset = "Offset, {0}, lot from {1}: {2}";

    public static final String StrategyColPosition = "Position";

    public static final String StrategyColLots = "Lots";

    public static final String StrategyColGain = "Gain";

    public static final String StrategyColTax = "Tax";

    public static final String StrategyColOffsets = "Losses elsewhere";

    public static final String StrategyDragTitle = "Running costs over time";

    public static final String StrategyDragHint = "What a fund's yearly running costs add up to over 5 and 10 years, from a low to a high return. This is no forecast.";

    public static final String StrategyDragNone = "No fund with known running costs.";

    public static final String StrategyRange = "low {0}, middle {1}, high {2} a year: the 10th, 50th and 90th percentile of the benchmark''s rolling {4}-year returns in {3} years of its history";

    public static final String StrategyCol5Years = "5 years";

    public static final String StrategyCol10Years = "10 years";

    // ---- the bets against the benchmark (change add-bet-scoreboard)

    public static final String StrategyBetsTitle = "Your bets against the benchmark";

    public static final String StrategyBetsHint = "Each instrument is core or a bet, and each row shows what its instruments earned before taxes, less what the same money would have earned in the benchmark, bought and sold on the same days. This is the comparison of the Overview since its comparison start, and the rows add up to its money difference. The excess per year is that difference over the row's average capital and the years it was held; a row held for less than a year shows none. The verdict compares the monthly returns of a row with the benchmark's, over the months the row was held throughout, at the 95% level; it needs at least 36 months.";

    public static final String StrategyBetsUnit = "Amounts in {0}, before taxes · {1} to {2}";

    public static final String StrategyBetsLead = "{0} of the securities value is in bets. Before taxes the bets earned {1} and the core {2}.";

    public static final String StrategyBetsNone = "The portfolio holds no bets: every instrument is part of the core. Before taxes the core earned {0}.";

    public static final String StrategyBetsLess = "{0} less than the same money in the benchmark";

    public static final String StrategyBetsMore = "{0} more than the same money in the benchmark";

    public static final String StrategyBetsSame = "as much as the same money in the benchmark";

    public static final String StrategyBetsCoreLess = "{0} less";

    public static final String StrategyBetsCoreMore = "{0} more";

    public static final String StrategyBetsCoreSame = "the same";

    public static final String StrategyBetsCoreExplained = "Core: a fund that has at least half of its weight in common with the benchmark's holdings, and the benchmark fund itself.";

    public static final String StrategyBetsCoreNamed = "Core: the instruments you name in LENS_CORE.";

    public static final String StrategyBetsBetExplained = "Bet: every other instrument. A bet is a deviation from the benchmark, not a judgement of the instrument.";

    public static final String StrategyBetsMissing = "The benchmark's holdings were not available, so every fund counts as a bet. LENS_CORE names the core without them.";

    public static final String StrategyBetsUncomparedOne = "One fund could not be compared with the benchmark''s holdings and counts as a bet: {0}.";

    public static final String StrategyBetsUncomparedMany = "{0} funds could not be compared with the benchmark''s holdings and count as bets: {1}.";

    public static final String StrategyBetsRowCore = "Core";

    public static final String StrategyBetsRowTotal = "Total";

    public static final String StrategyBetsColRow = "Row";

    public static final String StrategyBetsColShare = "Share of value";

    public static final String StrategyBetsColFirst = "First held";

    public static final String StrategyBetsColExcess = "Excess before taxes";

    public static final String StrategyBetsColPerYear = "Excess per year";

    public static final String StrategyBetsColMonths = "Months";

    public static final String StrategyBetsColVerdict = "Verdict";

    public static final String StrategyBetsColNeeded = "Years needed";

    public static final String StrategyBetsLuck = "consistent with luck";

    public static final String StrategyBetsDistinguishable = "distinguishable from luck";

    public static final String StrategyBetsShort = "history too short";

    public static final String StrategyBetsNeeded = "about {0}";

    public static final String StrategyBetsNeededMany = "more than 999";

    public static final String StrategyBetsDetailShared = "{0}: {1} of its weight in common with the benchmark";
}
