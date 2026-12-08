// Port of LookThroughDataStatusTest: synthetic-only tests of the status model. All facts are plain records with fixed
// dates against a fixed clock. Optional values are null; instants are ISO text; durations are seconds.
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import {
  type Completeness,
  type CompositionStatus,
  type Constituent,
  type Denominator,
  type FundComposition,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import type { EffectiveMode } from "../../src/core/composition_persistence_policy.ts";
import type { Refresh, Snapshot } from "../../src/core/composition_refresh_coordinator.ts";
import type { State } from "../../src/core/composition_store.ts";
import { identifiersKey } from "../../src/core/session_composition_store.ts";
import {
  type FundFacts,
  fundFacts,
  type FundStatus,
  type GlobalFacts,
  isAccessSuspended,
  listed,
  type Model,
  newFundFacts,
  NOT_AVAILABLE,
  present,
  shareText,
  STALE_AFTER,
  storageText,
  summaryLine,
  summaryRow,
  tooltipText,
} from "../../src/page/look_through_data_status.ts";
import type { RefreshGateway } from "../../src/page/look_through_refresh_controller.ts";
import { format } from "../../src/page/message_format.ts";
import * as Texts from "../../src/page/texts.ts";

const NOW = "2026-03-01T16:00:00Z";
const CLOCK = { now: () => new Date(NOW), zone: "UTC" };
const at = (offsetSeconds: number) =>
  new Date(Date.parse(NOW) + offsetSeconds * 1000).toISOString().replace(".000Z", "Z");
const RETRIEVAL = at(-3 * 3600);
const PROVIDER_REFRESHED = at(-5 * 3600);
const HOLDINGS_DATE = "2026-02-28";
const ACCOUNT = providerAccount("synthetic", "test");
const PARTIAL: Completeness = "PARTIAL";
const NAV: Denominator = "TOTAL_FUND_NAV";

const instrument = (identifier: string): CompositionInstrument => ({
  label: `Synthetic fund ${identifier}`,
  identifiers: { "synthetic:instrument": identifier },
});
const FUND = instrument("SYNTH-A");

function composition(
  retrieval: string,
  providerRefreshed: string | null,
  holdings: string | null,
  completeness: Completeness,
  denominator: Denominator,
): FundComposition {
  return {
    provenance: {
      source: ACCOUNT,
      fund: FUND,
      retrievedAt: retrieval,
      providerRefreshedAt: providerRefreshed,
      holdingsEffectiveDate: holdings,
    },
    denominator,
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness,
    constituents: [{ instrument: instrument("SYNTH-CO"), weight: "1.0" }],
  };
}

const model = (
  state: State,
  mode: "PERSISTENT" | "SESSION_ONLY",
  reason: EffectiveMode["reason"],
  funds: FundFacts[],
): Model => present(CLOCK, { storeState: state, effectiveMode: { mode, reason } }, funds);

const sessionOnly = (): GlobalFacts => ({
  storeState: "SESSION_ONLY",
  effectiveMode: { mode: "SESSION_ONLY", reason: "POLICY_UNVERIFIED" },
});

function singleFundModel(
  retained: FundComposition | null,
  attempt: CompositionStatus | null,
  retryAfter: string | null,
): Model {
  const facts = newFundFacts(FUND, ACCOUNT, retained, attempt, retryAfter, false);
  return model("SESSION_ONLY", "SESSION_ONLY", "POLICY_UNVERIFIED", [facts]);
}

const first = (m: Model): FundStatus => m.funds[0];
const snapshotOf = (
  attemptedAt: string | null,
  latestAttempt: Snapshot["latestAttempt"],
  usable: FundComposition | null,
  unverified: FundComposition | null,
): Snapshot => ({
  attemptedAt,
  latestAttempt,
  usableComposition: usable,
  unverifiedComposition: unverified,
  resolutions: [],
});

Deno.test("LookThroughDataStatusTest.testUnvalidatedSourceShowsRetrievalWithoutBecomingRetainedData", () => {
  const preview = composition(RETRIEVAL, PROVIDER_REFRESHED, null, PARTIAL, "UNKNOWN");
  const snapshot = snapshotOf(RETRIEVAL, { status: "RECEIVED", composition: preview, retryAfter: null }, null, preview);
  const facts = fundFacts(snapshot, ACCOUNT, FUND, false);
  assertEquals(facts.retained, null);
  const status = first(model("SESSION_ONLY", "SESSION_ONLY", "POLICY_UNVERIFIED", [facts]));
  assertEquals(status.retrieval, RETRIEVAL);
  assertEquals(status.providerRefreshedAt, PROVIDER_REFRESHED);
  assertEquals(status.latestAttempt, "RECEIVED");
  assert(status.denominatorText != null);
});

Deno.test("LookThroughDataStatusTest.testCachedUnverifiedCompositionShowsItsRetrievalWithoutAnAttempt", () => {
  // A run that reads the composition from the cache sends no request, so there is no attempt and no source preview,
  // only the stored data.
  const cached = composition(RETRIEVAL, PROVIDER_REFRESHED, HOLDINGS_DATE, PARTIAL, "UNKNOWN");
  const snapshot = snapshotOf(null, null, null, cached);
  const facts = fundFacts(snapshot, ACCOUNT, FUND, false);
  assertEquals(facts.latestAttempt, null);
  assertEquals(facts.sourcePreview, null);

  const status = first(present(CLOCK, sessionOnly(), [facts]));
  assert(status.usableData);
  assertEquals(status.retrieval, RETRIEVAL);
  assertEquals(status.retrievedDateText, "2026-03-01 13:00");
  assertEquals(status.holdingsEffectiveDate, HOLDINGS_DATE);
});

Deno.test("LookThroughDataStatusTest.testHoldingsDateUnavailableKeepsProviderRefreshAndRetrievalDistinct", () => {
  const status = first(singleFundModel(composition(RETRIEVAL, PROVIDER_REFRESHED, null, PARTIAL, NAV), null, null));

  assertEquals(status.fundLabel, "Synthetic fund SYNTH-A");
  assertEquals(status.providerAccountText, "Provider synthetic, local account test");
  assertEquals(status.holdingsEffectiveDate, null);
  assertEquals(status.holdingsText, "The holdings effective date is not available.");

  assertEquals(status.retrieval, RETRIEVAL);
  assertEquals(status.providerRefreshedAt, PROVIDER_REFRESHED);
  assert(status.providerRefreshedText != null);
  assert(status.retrievalText != null);
  assertFalse(status.retrievalText === status.providerRefreshedText);
  assertFalse(status.retrievalText === status.holdingsText);
  assertFalse(status.providerRefreshedText === status.holdingsText);
});

Deno.test("LookThroughDataStatusTest.testFreshAtExactly24HoursAndStaleOneSecondLater", () => {
  const fresh = first(singleFundModel(composition(at(-STALE_AFTER), null, null, PARTIAL, NAV), null, null));
  assertEquals(fresh.freshness, "FRESH");
  assert(fresh.freshnessText != null);

  const stale = first(singleFundModel(composition(at(-STALE_AFTER - 1), null, null, PARTIAL, NAV), null, null));
  assertEquals(stale.freshness, "STALE");
  assert(stale.freshnessText != null);
  assertStringIncludes(stale.freshnessText, "24 hours");
  assertFalse(stale.freshnessText === fresh.freshnessText);
});

Deno.test("LookThroughDataStatusTest.testFailedRefreshKeepsRetainedDatesAndReportsTheFailure", () => {
  const status = first(singleFundModel(composition(RETRIEVAL, PROVIDER_REFRESHED, null, PARTIAL, NAV), "FAILED", null));

  assertEquals(status.attemptText, "The last retrieval attempt failed.");
  assertEquals(status.latestAttempt, "FAILED");
  assertEquals(status.retrieval, RETRIEVAL);
  assertEquals(status.providerRefreshedAt, PROVIDER_REFRESHED);
  assertEquals(status.freshness, "FRESH");
});

Deno.test("LookThroughDataStatusTest.testFailedRefreshWithRetainedDataIsAWarningWithReasonAndDatesInTheTooltip", () => {
  const status = first(
    singleFundModel(composition(RETRIEVAL, PROVIDER_REFRESHED, HOLDINGS_DATE, PARTIAL, NAV), "FAILED", null),
  );

  assertEquals(status.health, "WARNING");
  assert(status.retrievedDateText != null);

  const tooltip = tooltipText(status);
  assertStringIncludes(tooltip, "The last retrieval attempt failed.");
  assertStringIncludes(tooltip, status.retrievalText!);
  assertStringIncludes(tooltip, status.providerRefreshedText!);
  assertStringIncludes(tooltip, status.holdingsText!);
  assertStringIncludes(tooltip, status.retrievedDateText);
  assertStringIncludes(tooltip, status.providerAccountText);
});

Deno.test("LookThroughDataStatusTest.testRejectedKeyIsAnErrorAndSuspendsAccess", () => {
  const rejected = singleFundModel(null, "AUTHENTICATION_FAILED", null);

  assertEquals(first(rejected).health, "ERROR");
  assert(isAccessSuspended(rejected));

  const healthy = singleFundModel(composition(RETRIEVAL, null, null, PARTIAL, NAV), "RECEIVED", null);
  assertEquals(first(healthy).health, "OK");
  assertFalse(isAccessSuspended(healthy));

  const nothing = singleFundModel(null, null, null);
  assertEquals(first(nothing).health, "NONE");
});

Deno.test("LookThroughDataStatusTest.testStorageLineShowsTheReasonInsteadOfTheMode", () => {
  const m = singleFundModel(null, null, null);

  assertEquals(storageText(m), m.reasonText);
});

Deno.test("LookThroughDataStatusTest.testEveryStatusMapsToADistinctText", () => {
  const expected: Record<CompositionStatus, string> = {
    RECEIVED:
      "Source data was retrieved from the provider. Retrieval itself is not a statement about consistency or completeness.",
    UNAVAILABLE: "The provider has no composition data for this source right now.",
    UNSUPPORTED: "The provider does not support composition data for this source.",
    MALFORMED_RESPONSE: "The last response was not captured as a consistent composition.",
    RATE_LIMITED: "The provider rate limit was reached during the last retrieval attempt.",
    AUTHENTICATION_FAILED: "Authentication failed. Reconfigure the provider key before retrying.",
    ENTITLEMENT_FAILED: "Entitlement failed. Confirm the provider permission before retrying.",
    FAILED: "The last retrieval attempt failed.",
    CANCELLED: "The last retrieval attempt was cancelled.",
  };

  const statuses = Object.keys(expected) as CompositionStatus[];
  assertEquals(statuses.length, 9);
  const texts = new Set<string>();
  for (const status of statuses) {
    const row = first(singleFundModel(null, status, null));
    assertEquals(row.attemptText, expected[status]);
    texts.add(row.attemptText);
  }
  assertEquals(texts.size, 9);

  const withoutAttempt = first(singleFundModel(null, null, null));
  assertEquals(withoutAttempt.attemptText, "No retrieval attempt has been made yet.");
});

Deno.test("LookThroughDataStatusTest.testUnconfirmedAndDiskFailureCarryALimitationButPersistentDoesNot", () => {
  const session = model("SESSION_ONLY", "SESSION_ONLY", "POLICY_UNVERIFIED", []);
  assertEquals(session.mode, "SESSION_ONLY");
  assert(session.limitationText != null);
  // the job has no session: without stored data the provider is not used at all (design D6)
  assertEquals(session.limitationText, Texts.LookThroughStatusLimitationSessionOnly);
  assertStringIncludes(session.limitationText, "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true");
  assertEquals(session.reason, "POLICY_UNVERIFIED");
  assert(session.reasonText != null);

  const failure = model("DISK_FAILURE", "SESSION_ONLY", "POLICY_UNVERIFIED", []);
  assertEquals(failure.mode, "DISK_FAILURE");
  assert(failure.limitationText != null);
  assertStringIncludes(failure.limitationText, "Writing composition data to the Lens cache directory failed");
  assertStringIncludes(failure.limitationText, "the next run retrieves it again");

  const persistent = model("PERSISTENT", "PERSISTENT", "PERMITTED", []);
  assertEquals(persistent.mode, "PERSISTENT");
  assertEquals(persistent.limitationText, null);
  assertEquals(persistent.reasonText, null);
});

Deno.test("LookThroughDataStatusTest.testClosedStoreIsDisplayedLikeASessionOnlyStore", () => {
  const closed = model("CLOSED", "SESSION_ONLY", "POLICY_UNVERIFIED", []);
  assertEquals(closed.mode, "SESSION_ONLY");
  assert(closed.limitationText != null);

  const persistent = model("PERSISTENT", "PERSISTENT", "PERMITTED", []);
  assertFalse(closed.modeText === persistent.modeText);
});

Deno.test("LookThroughDataStatusTest.testRetryHintAppearsWheneverTheNextAttemptIsKnown", () => {
  const retryAt = at(30 * 60);
  const rateLimited = first(singleFundModel(null, "RATE_LIMITED", retryAt));
  assert(rateLimited.retryText != null);
  assertStringIncludes(rateLimited.retryText, "Next retry is possible after");
  assertEquals(rateLimited.retryAfter, retryAt);

  const rateLimitedWithoutDate = first(singleFundModel(null, "RATE_LIMITED", null));
  assertEquals(rateLimitedWithoutDate.retryText, null);

  // A deferred quota or cadence has no attempt yet but still knows the date.
  const deferredWithoutAttempt = first(singleFundModel(null, null, retryAt));
  assert(deferredWithoutAttempt.retryText != null);
  assertEquals(deferredWithoutAttempt.attemptText, "No retrieval attempt has been made yet.");

  const failedWithDate = first(singleFundModel(null, "FAILED", retryAt));
  assert(failedWithDate.retryText != null);
});

Deno.test("LookThroughDataStatusTest.testSourceDeclarationDenominatorAndReportedHoldingsTexts", () => {
  const complete = composition(RETRIEVAL, null, HOLDINGS_DATE, "COMPLETE", NAV);
  const completeStatus = first(singleFundModel(complete, null, null));
  assertEquals(completeStatus.sourceDataText, "The provider declares the composition complete.");
  assertEquals(
    completeStatus.denominatorText,
    "Composition rows are allocated in percent of the total fund net asset value.",
  );
  assertStringIncludes(completeStatus.holdingsText!, "Holdings effective as of");
  assert(completeStatus.freshnessText != null);
  assert(completeStatus.retrievalText != null);

  const unverified = composition(RETRIEVAL, null, HOLDINGS_DATE, "UNKNOWN", "UNKNOWN");
  const unverifiedStatus = first(singleFundModel(unverified, null, null));
  assertEquals(unverifiedStatus.sourceDataText, "The provider does not declare a composition completeness.");
  assertEquals(unverifiedStatus.denominatorText, "The composition denominator is not specified.");
});

Deno.test("LookThroughDataStatusTest.testWithoutRetentionOnlyTheAttemptTextIsVisible", () => {
  const status = first(singleFundModel(null, null, null));

  assertEquals(status.retrieval, null);
  assertEquals(status.retrievalText, null);
  assertEquals(status.providerRefreshedAt, null);
  assertEquals(status.freshness, null);
  assertEquals(status.freshnessText, null);
  assertEquals(status.sourceDataText, null);
  assertEquals(status.denominatorText, null);
  assertEquals(status.attemptText, "No retrieval attempt has been made yet.");
  assertEquals(status.holdingsText, "The holdings effective date is not available.");
  assertFalse(status.refreshPending);
});

Deno.test("LookThroughDataStatusTest.testAnalysisIsAlwaysShownWithoutUploadOrMappingRequirement", () => {
  const persistent = model("PERSISTENT", "PERSISTENT", "PERMITTED", []);
  const session = model("SESSION_ONLY", "SESSION_ONLY", "POLICY_UNVERIFIED", []);
  const failure = model("DISK_FAILURE", "SESSION_ONLY", "POLICY_UNVERIFIED", []);

  assert(persistent.canShowWithoutUploadOrMapping);
  assert(session.canShowWithoutUploadOrMapping);
  assert(failure.canShowWithoutUploadOrMapping);
});

/** Counts gateway operations: a request is a refresh, a read is not. */
class CountingGateway implements RefreshGateway {
  readCalls = 0;
  refreshCalls = 0;

  read(): Snapshot {
    this.readCalls++;
    const retained = composition(RETRIEVAL, PROVIDER_REFRESHED, HOLDINGS_DATE, PARTIAL, NAV);
    return snapshotOf(RETRIEVAL, { status: "RECEIVED", composition: retained, retryAfter: null }, retained, null);
  }

  refresh(): Promise<Refresh> {
    this.refreshCalls++;
    return Promise.resolve({
      disposition: "COMPLETED",
      snapshot: snapshotOf(null, null, null, null),
      retryAt: null,
    });
  }
}

Deno.test("LookThroughDataStatusTest.testBuildingTheStatusModelNeverTriggersAGatewayRequest", () => {
  const gateway = new CountingGateway();
  const expected = composition(RETRIEVAL, PROVIDER_REFRESHED, HOLDINGS_DATE, PARTIAL, NAV);

  // The view wiring reads once from the memory-only store; building and re-rendering the model never reads or
  // requests again.
  const facts = fundFacts(gateway.read(), ACCOUNT, FUND, false);
  assertEquals(gateway.readCalls, 1);
  assertEquals(gateway.refreshCalls, 0);
  assertEquals(facts.retained, expected);

  for (let i = 0; i < 100; i++) {
    const row = first(present(CLOCK, sessionOnly(), [facts]));
    assertEquals(row.fundLabel, "Synthetic fund SYNTH-A");
    assertEquals(row.freshness, "FRESH");
  }

  assertEquals(gateway.refreshCalls, 0);
  assertEquals(gateway.readCalls, 1);
});

function weighted(...weights: (string | null)[]): FundComposition {
  const constituents: Constituent[] = weights.map((weight, index) => ({
    instrument: instrument(`SYNTH-CO-${index}`),
    weight,
  }));
  return {
    provenance: {
      source: ACCOUNT,
      fund: FUND,
      retrievedAt: RETRIEVAL,
      providerRefreshedAt: null,
      holdingsEffectiveDate: null,
    },
    denominator: NAV,
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: PARTIAL,
    constituents,
  };
}

/** A received composition that validation rejected: no usable data. */
function rejected(preview: FundComposition): FundStatus {
  const facts = newFundFacts(FUND, ACCOUNT, null, "RECEIVED", null, false, preview);
  return first(present(CLOCK, sessionOnly(), [facts]));
}

Deno.test("LookThroughDataStatusTest.testCompositionWithNegativeWeightsIsRejectedWithItsReason", () => {
  const status = rejected(weighted("1.1", "-0.1"));

  assertEquals(status.health, "ERROR");
  assertEquals(status.kind, "REJECTED_NEGATIVE_WEIGHT");
  assertEquals(status.statusText, "Rejected: negative weights");
  assertFalse(status.usableData);
  assert(
    tooltipText(status).startsWith(
      "The provider returned a composition with negative weights. The fund stays unresolved.\n",
    ),
  );
  assertStringIncludes(tooltipText(status), "Synthetic fund SYNTH-A");

  // The calculation reports a zero share for the unresolved fund; the pane shows a dash instead.
  const shares = new Map([[identifiersKey(FUND.identifiers), "0,00 %"]]);
  assertEquals(shareText(status, shares), NOT_AVAILABLE);
});

Deno.test("LookThroughDataStatusTest.testRejectionReasonFollowsAFixedPriority", () => {
  // negative weight and total above one: the negative weight wins
  assertEquals(rejected(weighted("1.2", "-0.1")).kind, "REJECTED_NEGATIVE_WEIGHT");
  assertEquals(rejected(weighted("0.7", "0.6")).statusText, "Rejected: total above 100 %");
  assertEquals(rejected(weighted("0.5", null)).statusText, "Rejected: missing or invalid weights");
  assertEquals(rejected(weighted("0.5", "n/a")).statusText, "Rejected: missing or invalid weights");
});

function withUnidentifiedRows(
  denominator: Denominator,
  identified: string,
  ...unidentified: string[]
): FundComposition {
  const constituents: Constituent[] = [{ instrument: instrument("SYNTH-CO"), weight: identified }];
  for (const weight of unidentified) {
    constituents.push({ instrument: { label: "Synthetic cash row", identifiers: {} }, weight });
  }
  return {
    provenance: {
      source: ACCOUNT,
      fund: FUND,
      retrievedAt: RETRIEVAL,
      providerRefreshedAt: null,
      holdingsEffectiveDate: null,
    },
    denominator,
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: PARTIAL,
    constituents,
  };
}

Deno.test("LookThroughDataStatusTest.testNettedRowsWithoutIdentifierAreNamedInTheTooltip", () => {
  const hint = "Cash and currency rows without identifier were netted; the remainder stays unresolved.";
  const netted = withUnidentifiedRows(NAV, "0.9995", "0.0007", "-0.0002");

  const retained = first(singleFundModel(netted, "RECEIVED", null));
  assertEquals(retained.kind, "OK");
  assertEquals(retained.health, "OK");
  assert(retained.usableData);
  assertEquals(retained.nettingText, hint);
  assertStringIncludes(tooltipText(retained), `\n${hint}\n`);

  // Arithmetic-only data is used by the calculation as well.
  const arithmetic = withUnidentifiedRows("UNKNOWN", "0.9995", "0.0007", "-0.0002");
  const facts = newFundFacts(FUND, ACCOUNT, null, "RECEIVED", null, false, arithmetic, arithmetic);
  const unverified = first(present(CLOCK, sessionOnly(), [facts]));
  assertEquals(unverified.kind, "OK");
  assertStringIncludes(tooltipText(unverified), hint);

  // Without a negative row nothing is netted and no hint is shown.
  const plain = first(singleFundModel(withUnidentifiedRows(NAV, "0.9995", "0.0005"), "RECEIVED", null));
  assertEquals(plain.nettingText, null);
  assertFalse(tooltipText(plain).includes(hint));

  // A small negative net is the fund's net cash: the row stays OK and names it.
  const netCash = first(singleFundModel(withUnidentifiedRows(NAV, "1.03", "-0.035", "0.005"), "RECEIVED", null));
  assertEquals(netCash.kind, "OK");
  assertEquals(netCash.nettingText, null);
  assert(netCash.netCashText!.startsWith("Includes net cash -3"), String(netCash.netCashText));
  assertStringIncludes(tooltipText(netCash), netCash.netCashText!);

  // A negative net beyond the limit is rejected with its own reason.
  const negativeNet = rejected(withUnidentifiedRows(NAV, "1.0", "0.01", "-0.13"));
  assertEquals(negativeNet.kind, "REJECTED_NET_CASH_BEYOND_LIMIT");
  assert(negativeNet.statusText.startsWith("Rejected: negative net cash beyond 10"), negativeNet.statusText);
  assertStringIncludes(negativeNet.explanation!, "leverage");
  assertEquals(negativeNet.nettingText, null);
});

Deno.test("LookThroughDataStatusTest.testUsableDataShowsTheCalculatedShare", () => {
  const status = first(singleFundModel(composition(RETRIEVAL, null, null, PARTIAL, NAV), "RECEIVED", null));

  assertEquals(status.kind, "OK");
  assertEquals(status.statusText, "OK");
  assert(status.usableData);
  assertEquals(shareText(status, new Map([[identifiersKey(FUND.identifiers), "42,00 %"]])), "42,00 %");
  assertFalse(tooltipText(status).startsWith("The provider returned"));
});

Deno.test("LookThroughDataStatusTest.testShortTextsForFailuresAndSuspension", () => {
  const retained = composition(RETRIEVAL, null, null, PARTIAL, NAV);
  assertEquals(first(singleFundModel(retained, "FAILED", null)).statusText, "Refresh failed, older data used");
  assertEquals(first(singleFundModel(null, "RATE_LIMITED", null)).statusText, "Limit reached");
  assert(first(singleFundModel(null, "RATE_LIMITED", at(30 * 60))).statusText.startsWith("Limit reached, retry "));
  assertEquals(first(singleFundModel(null, "AUTHENTICATION_FAILED", null)).statusText, "Key rejected");
  assertEquals(first(singleFundModel(null, "ENTITLEMENT_FAILED", null)).statusText, "No access");
  assertEquals(first(singleFundModel(null, "MALFORMED_RESPONSE", null)).statusText, "Malformed provider response");
  assertEquals(first(singleFundModel(null, "UNAVAILABLE", null)).statusText, "No composition available");
});

Deno.test("LookThroughDataStatusTest.testPendingRefreshIsFetchingWithoutShare", () => {
  const facts = newFundFacts(FUND, ACCOUNT, null, null, null, true);
  const status = first(present(CLOCK, sessionOnly(), [facts]));

  assertEquals(status.health, "PENDING");
  assertEquals(status.kind, "FETCHING");
  assertEquals(status.statusText, "Fetching...");
  assertEquals(shareText(status, new Map([[identifiersKey(FUND.identifiers), "0,00 %"]])), NOT_AVAILABLE);
});

Deno.test("LookThroughDataStatusTest.testUnclassifiedSecurityWithoutAttemptIsListedAsNotRetrieved", () => {
  const m = singleFundModel(null, null, null);

  const rows = listed(m, new Set());
  assertEquals(rows.length, 1);
  assertEquals(rows[0].kind, "CHECKING");
  assertEquals(rows[0].statusText, "Not retrieved yet");
});

Deno.test("LookThroughDataStatusTest.testMissingCredentialsAreTerminalAndNotProgress", () => {
  const facts = newFundFacts(FUND, ACCOUNT, null, null, null, false);

  const withoutKey = present(CLOCK, sessionOnly(), [facts], false);
  const row = first(withoutKey);
  assertEquals(row.kind, "NOT_CONFIGURED");
  assertEquals(row.statusText, Texts.LookThroughStatusNotConfigured);
  assert(row.explanation != null);
  assertFalse(row.usableData);
  assertEquals(listed(withoutKey, new Set()).length, 1);

  // A configured or an unknown key keeps the transient state.
  const withKey = present(CLOCK, sessionOnly(), [facts], true);
  assertEquals(first(withKey).kind, "CHECKING");
  assertEquals(first(present(CLOCK, sessionOnly(), [facts])).kind, "CHECKING");
});

Deno.test("LookThroughDataStatusTest.testMissingCredentialsDoNotOverrideAnAttemptOrRetainedData", () => {
  const rejectedFacts = newFundFacts(FUND, ACCOUNT, null, "AUTHENTICATION_FAILED", null, false);
  const rejectedModel = present(CLOCK, sessionOnly(), [rejectedFacts], false);
  assertEquals(first(rejectedModel).kind, "KEY_REJECTED");

  const retained = newFundFacts(FUND, ACCOUNT, composition(RETRIEVAL, null, null, PARTIAL, NAV), null, null, false);
  const retainedModel = present(CLOCK, sessionOnly(), [retained], false);
  assertEquals(first(retainedModel).kind, "OK");
});

Deno.test("LookThroughDataStatusTest.testSecurityClassifiedAsDirectEquityIsNotListed", () => {
  const direct = new Set([identifiersKey(FUND.identifiers)]);
  const unavailable = singleFundModel(null, "UNAVAILABLE", null);
  assertEquals(listed(unavailable, direct), []);

  const unknown = singleFundModel(null, null, null);
  assertEquals(listed(unknown, direct), []);

  // Other securities stay listed.
  assertEquals(listed(unknown, new Set([identifiersKey(instrument("SYNTH-B").identifiers)])).length, 1);
});

Deno.test("LookThroughDataStatusTest.testReceivedCompositionStaysListedWhateverTheClassification", () => {
  const facts = newFundFacts(FUND, ACCOUNT, null, "RECEIVED", null, false, weighted("1.1", "-0.1"));
  const m = present(CLOCK, sessionOnly(), [facts]);

  assertEquals(listed(m, new Set([identifiersKey(FUND.identifiers)])).length, 1);
});

function summaryOf(funds: FundFacts[]) {
  const m = present(CLOCK, sessionOnly(), funds);
  return summaryRow(listed(m, new Set()), CLOCK)!;
}

Deno.test("LookThroughDataStatusTest.testStatusRowCountsRunningAndAnsweredLookupsAndNamesTheFailure", () => {
  const running = newFundFacts(FUND, ACCOUNT, null, null, null, true);
  // Answered counts every arrived outcome, including no composition and a failure; neither counts as data.
  const withoutComposition = newFundFacts(instrument("SYNTH-B"), ACCOUNT, null, "UNAVAILABLE", null, false);
  const failed = newFundFacts(instrument("SYNTH-C"), ACCOUNT, null, "FAILED", at(45 * 60), false);

  const summary = summaryOf([running, withoutComposition, failed]);

  assert(summary.text.startsWith(format(Texts.LookThroughStatusRowRunning, 1, 0, 2, 3)));
  assert(summary.warning);
  assertStringIncludes(summary.text, "1 failed");
  assertStringIncludes(summary.text, "next attempt");
});

Deno.test("LookThroughDataStatusTest.testStatusRowNamesWaitingLookupsWithoutCallingThemData", () => {
  const retained = composition(RETRIEVAL, PROVIDER_REFRESHED, null, PARTIAL, NAV);
  const limited = newFundFacts(FUND, ACCOUNT, retained, "RATE_LIMITED", at(30 * 60), false);

  const summary = summaryOf([limited]);

  assert(summary.text.startsWith(format(Texts.LookThroughStatusRowRunning, 0, 1, 1, 1)));
  // Rate limiting is not a failure; the waiting count already names it.
  assertFalse(summary.warning);
});

Deno.test("LookThroughDataStatusTest.testStatusRowSummarizesSettledDataWithoutProgressWording", () => {
  const retained = composition(RETRIEVAL, PROVIDER_REFRESHED, null, PARTIAL, NAV);
  const withData = newFundFacts(FUND, ACCOUNT, retained, "RECEIVED", null, false);
  const withoutComposition = newFundFacts(instrument("SYNTH-B"), ACCOUNT, null, "UNAVAILABLE", null, false);

  const summary = summaryOf([withData, withoutComposition]);

  assertEquals(summary.text, format(Texts.LookThroughStatusRowSettled, 1, 1));
  assertFalse(summary.warning);
  assertFalse(summary.text.includes("Refresh running"));
});

Deno.test("LookThroughDataStatusTest.testStatusRowWithoutRowsIsEmpty", () => {
  assertEquals(summaryRow([], CLOCK), null);
});

Deno.test("LookThroughDataStatusTest.testSummaryLineJoinsAllFactsForPersistentStorage", () => {
  const m = model("PERSISTENT", "PERSISTENT", "PERMITTED", []);

  const line = summaryLine(m, "Unternehmensdaten: 4 249 von 4 251", "278 angenommen (3,33 %)");

  assertEquals(line.warningText, null);
  assertEquals(line.warningTooltip, null);
  assertStringIncludes(line.text, storageText(m));
  assertStringIncludes(line.text, "Unternehmensdaten: 4 249 von 4 251");
  assertStringIncludes(line.text, "278 angenommen (3,33 %)");
  assertStringIncludes(line.tooltip, m.modeText);
  assertStringIncludes(line.tooltip, "278 angenommen (3,33 %)");
});

Deno.test("LookThroughDataStatusTest.testSummaryLineKeepsALimitedPersistenceAsItsOwnWarning", () => {
  const m = model("SESSION_ONLY", "SESSION_ONLY", "POLICY_UNVERIFIED", []);

  const line = summaryLine(m, "Unternehmensdaten: 1 von 2", null);

  assertEquals(line.warningText, storageText(m));
  assertFalse(line.text.includes(storageText(m)));
  assertStringIncludes(line.text, "Unternehmensdaten: 1 von 2");
  assertStringIncludes(line.warningTooltip!, m.limitationText!);
});

Deno.test("LookThroughDataStatusTest.testSummaryLineWithoutCompanyDataKeepsTheStorageFact", () => {
  const m = model("PERSISTENT", "PERSISTENT", "PERMITTED", []);

  const line = summaryLine(m, null, null);

  assertEquals(line.text, storageText(m));
  assertEquals(line.warningText, null);
});
