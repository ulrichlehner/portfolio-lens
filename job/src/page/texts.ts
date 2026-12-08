// The texts of the page that the page model uses, from io.portfoliolens.page.Texts (the English wording of the Breakdown and
// its status rows). Only the texts that the ported model classes need are here; the page writers of phase 6 add the rest.
// Patterns use the placeholders of java.text.MessageFormat (see message_format.ts).

export const LookThroughAttributeSourceIsinPrefix = "ISIN prefix";

export const LookThroughAttributeSourceProvider = "provider profile";

export const LookThroughAttributeSourceRegister = "legal entity register";

export const LookThroughCategoryCashOrOther = "Cash or other assets";

export const LookThroughCategoryNetCash = "Net cash of funds";

export const LookThroughStatusNetCash = "Includes net cash {0} of the fund (rows without identifier)";

export const LookThroughStatusRejectedNetCash = "Rejected: negative net cash beyond {0}";

export const LookThroughStatusExplainNetCash =
  "The provider returned a composition whose rows without identifier net to a negative cash balance beyond {0} of the fund, which likely means leverage. The fund stays unresolved.";

export const LookThroughCategoryUngroupedEquity = "Ungrouped equity";

export const LookThroughCategoryUnresolved = "Not yet decomposed";

export const LookThroughCategoryUnverified = "Unverified provider positions";

export const LookThroughChartOverlap = "Overlap";

export const LookThroughCompanyDataComplete = "Company data: {0} of {1} loaded";

export const LookThroughCompanyDataLoading = "Company data: {0} of {1} loaded, loading more";

export const LookThroughCompanyDataNoAccess = "Company data: {0} of {1} loaded, access denied by the provider";

export const LookThroughCompanyDataNoKey = "Company data: {0} of {1} loaded, no API key configured";

export const LookThroughCompanyDataPaused = "Company data: {0} of {1} loaded, requests paused until {2}";

export const LookThroughCompanyDataPausedOpen = "Company data: {0} of {1} loaded, requests paused";

export const LookThroughCompanyDataUnavailable =
  "Company data: {0} of {1} loaded, provider not reachable, next attempt at {2}";

export const LookThroughCoverageCompanies = "Companies";

export const LookThroughDetailCountry = "Country: {0} (source: {1})";

export const LookThroughDetailListings = "Includes {0}, linked to the same company by the GLEIF register";

export const LookThroughListing = "{0} ({1})";

export const LookThroughDetailRevenue = "{0} of revenue, period ending {1}";

export const LookThroughDetailRevenueFallback =
  "{0} of revenue, allocated to the headquarters country as fallback (no revenue data)";

export const LookThroughDetailRevenueScaled =
  "{0} of revenue, period ending {1}; reported entries add up to {2}, scaled to 100 %";

export const LookThroughGroupNoRevenue = "No revenue data ({0})";

export const LookThroughGroupPending = "Pending ({0})";

export const LookThroughGroupUnknown = "Unknown ({0})";

export const LookThroughGroupingCompany = "Company";

export const LookThroughGroupingCountry = "Country (headquarters)";

export const LookThroughGroupingCurrency = "Currency";

export const LookThroughGroupingIndustry = "Industry";

export const LookThroughGroupingRegion = "Region";

export const LookThroughGroupingRevenueRegion = "Revenue region";

export const LookThroughGroupingSector = "Sector";

export const LookThroughLabelComplete = "Complete coverage";

export const LookThroughLabelDenominator =
  "Denominator: current value of held securities, excluding account cash ({0})";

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

export const LookThroughStatusRowFailed = "{0} failed";

export const LookThroughStatusRowFailedRetry = "{0} failed, next attempt {1}";

export const LookThroughStatusRowRunning = "Lookups: {0} active, {1} waiting, {2} of {3} answered";

export const LookThroughStatusRowSettled = "Funds with data: {0}, without composition: {1}";

export const LookThroughStatusSourceDataComplete = "The provider declares the composition complete.";

export const LookThroughStatusSourceDataPartial = "The provider declares the composition partial.";

export const LookThroughStatusSourceDataUnknown = "The provider does not declare a composition completeness.";

export const LookThroughStatusSourceDenominatorReportedHoldings =
  "Composition rows are allocated in percent of the reported holdings.";

export const LookThroughStatusSourceDenominatorTotalFundNav =
  "Composition rows are allocated in percent of the total fund net asset value.";

export const LookThroughStatusSourceDenominatorUnknown = "The composition denominator is not specified.";

export const LookThroughStatusStale = "Retrieval is older than 24 hours: {0} ago";

export const LookThroughSummaryAsOf = "As of {0}";

export const LookThroughSummaryConcentrationTooltip =
  "The portfolio is about as concentrated as {0} equally sized companies. The shares of the {1} recognized companies are squared, added and the reciprocal of that sum is taken. Example: 1 / (0.3333^2 + 0.3333^2 + 0.3333^2) rounds to 3. The same 100 percent split as 50, 25 and 25 percent gives 1 / (0.5^2 + 0.25^2 + 0.25^2) about 2.67, so the concentration increased. A smaller value means higher concentration, a value near the total means evenly spread. The basis is the recognized companies, the unresolved remainder does not count.";

export const LookThroughSummaryConcentrationValue = "like ~{0} equal companies";

export const LookThroughSummaryOf = "{0} of {1}";

export const LookThroughSummaryValueIncomplete = "{0} (incomplete)";

export const PrefEulerpoolPersistenceModePersistent = "Provider data is stored in the Lens cache directory.";

export const PrefEulerpoolPersistenceModeSessionOnly = "Provider data is not stored.";

export const PrefEulerpoolPersistenceReasonPolicyProhibited =
  "Provider data is not used because the provider does not permit retention.";

export const PrefEulerpoolPersistenceReasonPolicyUnverified =
  "Provider data is not used until local storage is confirmed (LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true).";

export const PrefEulerpoolPersistenceReasonUserOptOut = "Provider data is not used because retention is turned off.";
