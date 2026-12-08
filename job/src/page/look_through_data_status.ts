// Port of io.portfoliolens.page.LookThroughDataStatus: the status model for the look-through data status. It converts
// provided facts into display rows: one row per fund with provenance dates, freshness, source declaration and the latest
// retrieval attempt, and one global row with the effective storage mode, the persistence reason and the restart
// limitation for session-only or failed disk storage. The model performs no retrieval, no file, network or persistence
// access of its own; callers obtain the facts from memory-only reads of the composition store, never through refresh.
//
// Freshness is a display fact, not a validity claim: a retrieval within STALE_AFTER of the supplied clock is shown as
// fresh, otherwise stale. A recent provider refresh or a recent retrieval never implies a recent holdings date, and the
// holdings effective date is never substituted when the provider does not report one; provider refresh and local
// retrieval stay visible and distinct instead.
//
// Excluded positions are deliberately not encoded again here. They stay with the view presenter, which renders every
// valuation exclusion as an excluded row from the same source of truth, so these values exist in one place only.
//
// The analysis is always shown without any upload or mapping step: the status model encodes that as
// `canShowWithoutUploadOrMapping`, a fixed fact of this display because the composition request carries fund identifiers
// only, never portfolio data, and no mapping flow exists.
//
// No text of this model contains secrets, tokens or key material. Provider and local account identifiers may appear as
// plain facts.
//
// Port notes. An instant is ISO text, a date ISO text, a duration (`age`) seconds as a number; Java's `Clock` is a
// `ZonedClock`. `FundFacts` has the constructors of the Java record as one function with defaults.
import type { Progress } from "../core/company_enrichment_service.ts";
import type { CompositionStatus, FundComposition, ProviderAccount } from "../core/composition.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import type { Refresh, Snapshot } from "../core/composition_refresh_coordinator.ts";
import type { EffectiveMode, PersistenceReason } from "../core/composition_persistence_policy.ts";
import type { State as StoreState } from "../core/composition_store.ts";
import {
  fatalDiagnostics,
  isUsable,
  NET_CASH_LIMIT,
  validate,
  validateArithmetic,
  type ValidationReason,
  type ValidationResult,
} from "../core/composition_validator.ts";
import { instantMillis, instantText } from "../core/dates.ts";
import type { FundRef } from "./look_through_refresh_controller.ts";
import { identifiersKey } from "../core/session_composition_store.ts";
import { localDateOf, localDateTimeOf, shortDateTime, shortTime, type ZonedClock } from "./local_time.ts";
import { format } from "./message_format.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";

/**
 * A retrieval at most this old (in seconds) relative to the clock is displayed as fresh; anything older is displayed as
 * stale. This is display wording only and never decides whether calculations may run. The stale text key
 * `LookThroughStatusStale` must stay consistent with this constant.
 */
export const STALE_AFTER = 24 * 3600;

/** Shown instead of a share that does not exist. */
export const NOT_AVAILABLE = "–";

export type Freshness = "FRESH" | "STALE";

export type StorageMode = "PERSISTENT" | "SESSION_ONLY" | "DISK_FAILURE";

/**
 * Condensed state of one fund row for the status icon. The details stay available in the row tooltip. OK: usable data
 * and no failed attempt since; WARNING: a refresh failed, but earlier usable data is still used; ERROR: access
 * suspended, or the received data cannot be used; PENDING: a refresh of this fund is running; NONE: nothing to report,
 * for example before the first attempt.
 */
export type Health = "OK" | "WARNING" | "ERROR" | "PENDING" | "NONE";

/**
 * What the short status text of a row says. Unlike `Health` it distinguishes the reasons, so the pane can name them
 * without the tooltip. NOT_CONFIGURED: no provider credentials are configured, so no attempt exists and none will
 * start, a terminal state, never progress.
 */
export type StatusKind =
  | "OK"
  | "RETAINED_AFTER_FAILURE"
  | "RATE_LIMITED"
  | "FAILED"
  | "REJECTED_NEGATIVE_WEIGHT"
  | "REJECTED_NET_CASH_BEYOND_LIMIT"
  | "REJECTED_TOTAL_ABOVE_ONE"
  | "REJECTED_INVALID_WEIGHT"
  | "REJECTED"
  | "MALFORMED"
  | "KEY_REJECTED"
  | "NO_ACCESS"
  | "NOT_CONFIGURED"
  | "FETCHING"
  | "CHECKING"
  | "NO_COMPOSITION";

/** Global facts: the composition store state and the policy-built mode. */
export interface GlobalFacts {
  readonly storeState: StoreState;
  readonly effectiveMode: EffectiveMode;
}

/**
 * Per-fund facts for one status row. The retained composition, when present, is the same retained valid source that
 * calculations use; its provenance dates are the displayed dates, never replaced by attempt dates. `retryAfter` comes
 * from the refresh coordination, not from a plain read.
 */
export interface FundFacts {
  readonly fund: CompositionInstrument;
  readonly account: ProviderAccount;
  readonly retained: FundComposition | null;
  readonly latestAttempt: CompositionStatus | null;
  readonly retryAfter: string | null;
  readonly refreshPending: boolean;
  readonly sourcePreview: FundComposition | null;
  readonly unverifiedComposition: FundComposition | null;
}

export function newFundFacts(
  fund: CompositionInstrument,
  account: ProviderAccount,
  retained: FundComposition | null,
  latestAttempt: CompositionStatus | null,
  retryAfter: string | null,
  refreshPending: boolean,
  sourcePreview: FundComposition | null = null,
  unverifiedComposition: FundComposition | null = null,
): FundFacts {
  return { fund, account, retained, latestAttempt, retryAfter, refreshPending, sourcePreview, unverifiedComposition };
}

/** One fund row: facts plus all display texts, ready for the view. The fund reference is the stable key of the row across updates. */
export interface FundStatus {
  readonly fundLabel: string;
  readonly providerAccountText: string;
  readonly retrieval: string | null;
  readonly retrievalText: string | null;
  readonly providerRefreshedAt: string | null;
  readonly providerRefreshedText: string | null;
  readonly holdingsEffectiveDate: string | null;
  readonly holdingsText: string | null;
  readonly freshness: Freshness | null;
  /** In seconds. */
  readonly age: number | null;
  readonly freshnessText: string | null;
  readonly sourceDataText: string | null;
  readonly denominatorText: string | null;
  readonly latestAttempt: CompositionStatus | null;
  readonly attemptText: string;
  readonly retryAfter: string | null;
  readonly retryText: string | null;
  readonly refreshPending: boolean;
  readonly reference: FundRef;
  readonly health: Health;
  readonly retrievedDateText: string | null;
  readonly kind: StatusKind;
  readonly statusText: string;
  readonly explanation: string | null;
  readonly usableData: boolean;
  readonly nettingText: string | null;
  readonly netCashText: string | null;
}

/**
 * All details of the row as one text, one fact per line: the pane shows only the fund, the status, the retrieval date
 * and the share, so the remaining facts must stay reachable here. A rejected or unreadable composition is explained
 * first.
 */
export function tooltipText(status: FundStatus): string {
  const lines: string[] = [];
  if (status.explanation != null) lines.push(status.explanation);
  lines.push(status.fundLabel);
  if (status.refreshPending) lines.push(Texts.LookThroughStatusPendingRefresh);
  lines.push(status.attemptText);
  for (
    const text of [
      status.retryText,
      status.retrievalText,
      status.freshnessText,
      status.providerRefreshedText,
      status.holdingsText,
      status.sourceDataText,
      status.denominatorText,
      status.nettingText,
      status.netCashText,
    ]
  ) {
    if (text != null) lines.push(text);
  }
  lines.push(status.providerAccountText);
  return lines.join("\n");
}

/** The complete status: global row, fund rows and the local-render fact. */
export interface Model {
  readonly mode: StorageMode;
  readonly modeText: string;
  readonly reason: PersistenceReason;
  readonly reasonText: string | null;
  readonly limitationText: string | null;
  readonly funds: readonly FundStatus[];
  readonly canShowWithoutUploadOrMapping: boolean;
}

/** The single storage line of the pane: the persistence reason when one applies, because it already names the mode, otherwise the mode. */
export const storageText = (model: Model): string => model.reasonText ?? model.modeText;

/** True when the provider rejected the key or its permission. */
export const isAccessSuspended = (model: Model): boolean =>
  model.funds.some((status) => status.latestAttempt != null && isSuspension(status.latestAttempt));

/** Builds the status model from facts only. The clock is needed for the freshness display and for formatting the instant facts in the local zone of the clock. `keyConfigured` is the known credential state, passed in because reading the secure storage is not allowed on the user interface thread that builds the global facts; null means unknown, which never selects a terminal state. */
export function present(
  clock: ZonedClock,
  global: GlobalFacts,
  funds: readonly FundFacts[],
  keyConfigured: boolean | null = null,
): Model {
  const mode = storageMode(global.storeState);
  const reason = global.effectiveMode.reason;
  const fundStatuses = funds.map((fund) => status(clock, fund, keyConfigured));
  return {
    mode,
    modeText: modeText(mode),
    reason,
    reasonText: reasonText(reason),
    limitationText: limitationText(mode),
    funds: fundStatuses,
    canShowWithoutUploadOrMapping: true,
  };
}

/**
 * Converts a memory-only coordinator read, or a refresh outcome, into per-fund facts, keeping the retained valid
 * source and its dates visible alongside the attempt status; a failed refresh never replaces the retained dates with an
 * empty result. A plain read carries no retry instant; callers that own a refresh outcome pass it.
 */
export function fundFacts(
  source: Snapshot | Refresh,
  account: ProviderAccount,
  fund: CompositionInstrument,
  refreshPending: boolean,
): FundFacts {
  const refresh = "disposition" in source ? source : null;
  const snapshot = refresh == null ? source as Snapshot : refresh.snapshot;
  return newFundFacts(
    fund,
    account,
    snapshot.usableComposition,
    snapshot.latestAttempt?.status ?? null,
    refresh?.retryAt ?? null,
    refreshPending,
    snapshot.latestAttempt?.composition ?? null,
    snapshot.unverifiedComposition,
  );
}

function storageMode(storeState: StoreState): StorageMode {
  switch (storeState) {
    case "PERSISTENT":
      return "PERSISTENT";
    case "SESSION_ONLY":
      return "SESSION_ONLY";
    // A closed store retains nothing beyond what memory still keeps; the session-only limitation describes that display
    // state.
    case "CLOSED":
      return "SESSION_ONLY";
    case "DISK_FAILURE":
      return "DISK_FAILURE";
  }
}

function modeText(mode: StorageMode): string {
  switch (mode) {
    // The wording is shared with the persistence preference control so the same mode is never described differently in
    // two places.
    case "PERSISTENT":
      return Texts.PrefEulerpoolPersistenceModePersistent;
    case "SESSION_ONLY":
      return Texts.PrefEulerpoolPersistenceModeSessionOnly;
    case "DISK_FAILURE":
      return Texts.LookThroughStatusModeDiskFailure;
  }
}

function reasonText(reason: PersistenceReason): string | null {
  switch (reason) {
    case "USER_OPT_OUT":
      return Texts.PrefEulerpoolPersistenceReasonUserOptOut;
    case "POLICY_PROHIBITED":
      return Texts.PrefEulerpoolPersistenceReasonPolicyProhibited;
    case "POLICY_UNVERIFIED":
      return Texts.PrefEulerpoolPersistenceReasonPolicyUnverified;
    case "PERMITTED":
      return null;
  }
}

function limitationText(mode: StorageMode): string | null {
  switch (mode) {
    case "SESSION_ONLY":
      return Texts.LookThroughStatusLimitationSessionOnly;
    case "DISK_FAILURE":
      return Texts.LookThroughStatusLimitationDiskFailure;
    case "PERSISTENT":
      return null;
  }
}

const isoText = (millis: number) => instantText(new Date(millis));

function status(clock: ZonedClock, facts: FundFacts, keyConfigured: boolean | null): FundStatus {
  const providerAccountText = format(
    Texts.LookThroughStatusProviderAccount,
    facts.account.providerId,
    facts.account.accountId,
  );

  // Show the composition that the calculation uses: the retained valid source, else the arithmetic-usable one without
  // verified semantics, which a run that reads only the cache has without any attempt. If none is usable yet, show the
  // received source's own provenance and declarations without admitting it to the exposure calculation.
  const displayed = facts.retained ?? facts.unverifiedComposition ?? facts.sourcePreview;
  const retrieval = displayed?.provenance.retrievedAt ?? null;
  const providerRefreshedAt = displayed?.provenance.providerRefreshedAt ?? null;
  const providerRefreshedText = optionalInstantText(
    clock,
    providerRefreshedAt,
    Texts.LookThroughStatusProviderRefreshedUnavailable,
    Texts.LookThroughStatusProviderRefreshedDate,
  );

  const holdingsEffectiveDate = displayed?.provenance.holdingsEffectiveDate ?? null;
  const holdingsText = holdingsEffectiveDate != null
    ? format(Texts.LookThroughStatusHoldingsDate, Values.Date.format(holdingsEffectiveDate))
    : Texts.LookThroughStatusHoldingsUnavailable;

  const freshness = freshnessOf(clock, retrieval);
  const age = ageOf(clock, retrieval);
  const freshnessText = freshness == null ? null : ageText(freshness, age ?? 0);

  const sourceDataText = displayed == null ? null : sourceDataTextOf(displayed.completeness);
  const denominatorText = displayed == null ? null : denominatorTextOf(displayed.denominator);

  const latestAttempt = facts.latestAttempt;
  const attemptText = latestAttempt != null ? attemptTextOf(latestAttempt) : Texts.LookThroughStatusNoAttempt;
  const retrievalText = retrieval == null ? null : format(
    Texts.LookThroughStatusRetrievalDate,
    Values.DateTime.format(localDateTimeOf(retrieval, clock.zone)),
  );
  const retryText = retryTextOf(clock, facts);
  const retrievedDateText = retrieval == null ? null : Values.DateTime.format(localDateTimeOf(retrieval, clock.zone));
  const kind = kindOf(facts, keyConfigured);

  return {
    fundLabel: facts.fund.label,
    providerAccountText,
    retrieval,
    retrievalText,
    providerRefreshedAt,
    providerRefreshedText,
    holdingsEffectiveDate,
    holdingsText,
    freshness,
    age,
    freshnessText,
    sourceDataText,
    denominatorText,
    latestAttempt,
    attemptText,
    retryAfter: facts.retryAfter,
    retryText,
    refreshPending: facts.refreshPending,
    reference: { account: facts.account, fund: facts.fund },
    health: healthOf(facts),
    retrievedDateText,
    kind,
    statusText: statusTextOf(clock, kind, facts.retryAfter),
    explanation: explanationOf(kind),
    usableData: hasUsableData(facts),
    nettingText: nettingText(facts),
    netCashText: netCashText(facts),
  };
}

/** The validation of the composition that the calculation uses, when it is usable. */
function used(facts: FundFacts): ValidationResult | null {
  const result = facts.retained != null
    ? validate(facts.retained)
    : facts.unverifiedComposition != null
    ? validateArithmetic(facts.unverifiedComposition)
    : null;
  return result != null && isUsable(result) ? result : null;
}

/** The fund's net cash share, for example "Includes net cash -3.00% of the fund". */
function netCashText(facts: FundFacts): string | null {
  const netCash = used(facts)?.netCash;
  return netCash == null
    ? null
    : format(Texts.LookThroughStatusNetCash, Values.Percent2.format(netCash.weight.toNumber()));
}

/**
 * Names the netting of rows without a security identifier when the composition that the calculation uses was netted.
 * The remainder stays unresolved, so this is a hint, not a rejection.
 */
function nettingText(facts: FundFacts): string | null {
  const result = used(facts);
  return result != null && result.diagnostics.some((d) => d.reason === "NETTED_IDENTIFIERLESS_ROWS")
    ? Texts.LookThroughStatusNettedIdentifierlessRows
    : null;
}

/** The net cash limit as a positive percentage, for example "10 %". */
const netCashLimitText = () => Values.Percent.format(NET_CASH_LIMIT.negated().toNumber());

/**
 * Rows of the pane: every fund and every security whose classification is still unknown. Securities that the current
 * result classifies as directly held shares or other non-fund assets are left out, unless the provider returned a
 * composition for them, which then needs explaining. `directlyClassified` holds the identifiers (as
 * `identifiersKey`) of the held securities that the result does not classify as a fund.
 */
export function listed(model: Model, directlyClassified: ReadonlySet<string>): FundStatus[] {
  return model.funds.filter((status) =>
    status.usableData || hasComposition(status.kind) ||
    !directlyClassified.has(identifiersKey(status.reference.fund.identifiers))
  );
}

function hasComposition(kind: StatusKind): boolean {
  switch (kind) {
    case "REJECTED_NEGATIVE_WEIGHT":
    case "REJECTED_NET_CASH_BEYOND_LIMIT":
    case "REJECTED_TOTAL_ABOVE_ONE":
    case "REJECTED_INVALID_WEIGHT":
    case "REJECTED":
    case "MALFORMED":
      return true;
    default:
      return false;
  }
}

/**
 * One compact line on the company data of the result: how many companies with an ISIN have provider data, and why the
 * rest is missing. Null when no company has an ISIN. A retry time of today shows as a time, a later one with its date.
 */
export function companyText(progress: Progress, now: string, zone: string): string | null {
  if (progress.total === 0) return null;
  const retry = progress.retryAt == null ? null : (() => {
    const local = localDateTimeOf(progress.retryAt, zone);
    return local.substring(0, 10) === localDateOf(now, zone) ? shortTime(local) : shortDateTime(local);
  })();
  let pattern: string;
  switch (progress.state) {
    case "LOADING":
      pattern = Texts.LookThroughCompanyDataLoading;
      break;
    case "NO_KEY":
      pattern = Texts.LookThroughCompanyDataNoKey;
      break;
    case "NO_ACCESS":
      pattern = Texts.LookThroughCompanyDataNoAccess;
      break;
    case "PAUSED":
      pattern = retry != null ? Texts.LookThroughCompanyDataPaused : Texts.LookThroughCompanyDataPausedOpen;
      break;
    case "UNAVAILABLE":
      pattern = retry != null ? Texts.LookThroughCompanyDataUnavailable : Texts.LookThroughCompanyDataComplete;
      break;
    default:
      pattern = Texts.LookThroughCompanyDataComplete;
  }
  return format(pattern, progress.loaded, progress.total, retry ?? "");
}

/**
 * The compact line of the view's status row: what a lookup is doing right now or, when nothing runs, how many funds
 * have data and how many have no composition. Failures and rejections make the line a warning.
 */
export interface SummaryRow {
  readonly text: string;
  readonly tooltip: string;
  readonly warning: boolean;
}

/**
 * Builds the status row from the same rows that the pane lists, so both never disagree. Running and waiting lookups are
 * counted apart from answered ones, and an answered lookup is never reported as data. Null when no row is listed.
 */
export function summaryRow(rows: readonly FundStatus[], clock: ZonedClock): SummaryRow | null {
  if (rows.length === 0) return null;

  let running = 0;
  let waiting = 0;
  let answered = 0;
  let failures = 0;
  let withData = 0;
  let withoutComposition = 0;
  let nextAttempt: number | null = null;
  const now = clock.now().getTime();

  for (const row of rows) {
    if (row.refreshPending) running++;
    else answered++;

    if (row.usableData) withData++;
    if (row.kind === "NO_COMPOSITION") withoutComposition++;
    if (isFailure(row.kind)) failures++;

    const retry = row.retryAfter != null && instantMillis(row.retryAfter) > now ? instantMillis(row.retryAfter) : null;
    if (retry != null && (isWaiting(row.kind) || isFailure(row.kind))) {
      if (isWaiting(row.kind)) waiting++;
      if (nextAttempt == null || retry < nextAttempt) nextAttempt = retry;
    }
  }

  const detail = running > 0 || waiting > 0
    ? format(Texts.LookThroughStatusRowRunning, running, waiting, answered, rows.length)
    : format(Texts.LookThroughStatusRowSettled, withData, withoutComposition);

  let problem: string | null = null;
  if (failures > 0) {
    problem = nextAttempt == null
      ? format(Texts.LookThroughStatusRowFailed, failures)
      : format(Texts.LookThroughStatusRowFailedRetry, failures, retryTimeText(clock, isoText(nextAttempt)));
  }

  const text = problem != null ? `${detail} · ${problem}` : detail;
  return { text, tooltip: text, warning: failures > 0 };
}

/** A lookup that failed or a composition that was not used. */
function isFailure(kind: StatusKind): boolean {
  switch (kind) {
    case "FAILED":
    case "MALFORMED":
    case "RETAINED_AFTER_FAILURE":
    case "REJECTED_NEGATIVE_WEIGHT":
    case "REJECTED_NET_CASH_BEYOND_LIMIT":
    case "REJECTED_TOTAL_ABOVE_ONE":
    case "REJECTED_INVALID_WEIGHT":
    case "REJECTED":
      return true;
    default:
      return false;
  }
}

/** A lookup that is answered but only deferred, for example by the limit. */
const isWaiting = (kind: StatusKind) => kind === "RATE_LIMITED" || kind === "CHECKING";

/**
 * The one-line header of the data status pane. Persistent storage keeps all facts in `text`; a limited persistence puts
 * the storage fact into `warningText` and keeps the rest in the summary.
 */
export interface SummaryLine {
  readonly text: string;
  readonly tooltip: string;
  readonly warningText: string | null;
  readonly warningTooltip: string | null;
}

/**
 * Builds the compact pane header from the storage mode, the company data line and the assumed-company line. Every fact
 * stays available in the tooltip; a limited persistence becomes its own warning.
 */
export function summaryLine(model: Model, companyData: string | null, assumedCompanies: string | null): SummaryLine {
  const facts: string[] = [];
  if (model.mode === "PERSISTENT") facts.push(storageText(model));
  if (companyData != null) facts.push(companyData);
  if (assumedCompanies != null) facts.push(assumedCompanies);

  const tooltip: string[] = [model.modeText];
  if (model.reasonText != null) tooltip.push(model.reasonText);
  if (companyData != null) tooltip.push(companyData);
  if (assumedCompanies != null) tooltip.push(assumedCompanies);
  if (model.limitationText != null) tooltip.push(model.limitationText);

  let warningText: string | null = null;
  let warningTooltip: string | null = null;
  if (model.mode !== "PERSISTENT") {
    warningText = storageText(model);
    const lines = [storageText(model)];
    if (model.limitationText != null) lines.push(model.limitationText);
    warningTooltip = lines.join("\n\n");
  }

  return { text: facts.join(" · "), tooltip: tooltip.join("\n\n"), warningText, warningTooltip };
}

/**
 * The decomposed share of a row. Without usable data no share exists, so a dash is shown instead of a zero percentage.
 * `decomposedShares` is keyed by the identifiers of the fund (`identifiersKey`).
 */
export function shareText(status: FundStatus, decomposedShares: ReadonlyMap<string, string>): string {
  if (!status.usableData) return NOT_AVAILABLE;
  return decomposedShares.get(identifiersKey(status.reference.fund.identifiers)) ?? NOT_AVAILABLE;
}

/** Arithmetic-usable data without verified semantics is still used by the calculation, so it counts as data here. */
const hasUsableData = (facts: FundFacts): boolean => (facts.retained ?? facts.unverifiedComposition) != null;

/** Follows the same order as `healthOf`. */
function kindOf(facts: FundFacts, keyConfigured: boolean | null): StatusKind {
  if (facts.refreshPending) return "FETCHING";

  const attempt: CompositionStatus = facts.latestAttempt ?? "CANCELLED";
  if (attempt === "AUTHENTICATION_FAILED") return "KEY_REJECTED";
  if (attempt === "ENTITLEMENT_FAILED") return "NO_ACCESS";

  if (hasUsableData(facts)) {
    if (attempt === "RATE_LIMITED") return "RATE_LIMITED";
    const failed = attempt !== "RECEIVED" && attempt !== "CANCELLED";
    return failed ? "RETAINED_AFTER_FAILURE" : "OK";
  }

  if (facts.sourcePreview != null) return rejection(facts.sourcePreview);

  // Without credentials nothing is attempted, so the row must not claim progress. An existing attempt keeps its own
  // state.
  if (facts.latestAttempt == null && keyConfigured === false) return "NOT_CONFIGURED";

  switch (attempt) {
    case "MALFORMED_RESPONSE":
      return "MALFORMED";
    case "RATE_LIMITED":
      return "RATE_LIMITED";
    case "FAILED":
      return "FAILED";
    case "RECEIVED":
    case "UNAVAILABLE":
    case "UNSUPPORTED":
      return "NO_COMPOSITION";
    default:
      return "CHECKING";
  }
}

/**
 * Validates the received composition again to name why it is not used. The first reason by a fixed priority wins. Only
 * fatal diagnostics count, so netted rows without identifier are no rejection. Missing semantics alone do not reject a
 * composition, because it is then used as unverified data, so they have no text of their own.
 */
function rejection(preview: FundComposition): StatusKind {
  const reasons = new Set<ValidationReason>(fatalDiagnostics(validate(preview)).map((d) => d.reason));
  if (reasons.has("NEGATIVE_WEIGHT")) return "REJECTED_NEGATIVE_WEIGHT";
  if (reasons.has("NET_CASH_BEYOND_LIMIT")) return "REJECTED_NET_CASH_BEYOND_LIMIT";
  if (reasons.has("TOTAL_EXCEEDS_ONE")) return "REJECTED_TOTAL_ABOVE_ONE";
  if (reasons.has("MISSING_WEIGHT") || reasons.has("INVALID_WEIGHT")) return "REJECTED_INVALID_WEIGHT";
  return "REJECTED";
}

function statusTextOf(clock: ZonedClock, kind: StatusKind, retryAfter: string | null): string {
  switch (kind) {
    case "OK":
      return Texts.LookThroughStatusOk;
    case "RETAINED_AFTER_FAILURE":
      return Texts.LookThroughStatusRetainedAfterFailure;
    case "RATE_LIMITED":
      return retryAfter != null
        ? format(Texts.LookThroughStatusRateLimitedRetry, retryTimeText(clock, retryAfter))
        : Texts.LookThroughStatusRateLimited;
    case "FAILED":
      return Texts.LookThroughStatusFailed;
    case "REJECTED_NEGATIVE_WEIGHT":
      return Texts.LookThroughStatusRejectedNegativeWeight;
    case "REJECTED_NET_CASH_BEYOND_LIMIT":
      return format(Texts.LookThroughStatusRejectedNetCash, netCashLimitText());
    case "REJECTED_TOTAL_ABOVE_ONE":
      return Texts.LookThroughStatusRejectedTotalAboveOne;
    case "REJECTED_INVALID_WEIGHT":
      return Texts.LookThroughStatusRejectedInvalidWeight;
    case "REJECTED":
      return Texts.LookThroughStatusRejected;
    case "MALFORMED":
      return Texts.LookThroughStatusMalformed;
    case "KEY_REJECTED":
      return Texts.LookThroughStatusKeyRejected;
    case "NO_ACCESS":
      return Texts.LookThroughStatusNoAccess;
    case "NOT_CONFIGURED":
      return Texts.LookThroughStatusNotConfigured;
    case "FETCHING":
      return Texts.LookThroughStatusFetching;
    case "CHECKING":
      return Texts.LookThroughStatusChecking;
    case "NO_COMPOSITION":
      return Texts.LookThroughStatusNoComposition;
  }
}

/** Only the time on the same day, otherwise date and time. */
function retryTimeText(clock: ZonedClock, at: string): string {
  const dateTime = localDateTimeOf(at, clock.zone);
  if (dateTime.substring(0, 10) === localDateOf(instantText(clock.now()), clock.zone)) return shortTime(dateTime);
  return Values.DateTime.format(dateTime);
}

function explanationOf(kind: StatusKind): string | null {
  switch (kind) {
    case "REJECTED_NEGATIVE_WEIGHT":
      return Texts.LookThroughStatusExplainNegativeWeight;
    case "REJECTED_NET_CASH_BEYOND_LIMIT":
      return format(Texts.LookThroughStatusExplainNetCash, netCashLimitText());
    case "REJECTED_TOTAL_ABOVE_ONE":
      return Texts.LookThroughStatusExplainTotalAboveOne;
    case "REJECTED_INVALID_WEIGHT":
      return Texts.LookThroughStatusExplainInvalidWeight;
    case "REJECTED":
      return Texts.LookThroughStatusExplainRejected;
    case "MALFORMED":
      return Texts.LookThroughStatusExplainMalformed;
    case "NOT_CONFIGURED":
      return Texts.LookThroughStatusExplainNotConfigured;
    default:
      return null;
  }
}

const isSuspension = (status: CompositionStatus) =>
  status === "AUTHENTICATION_FAILED" || status === "ENTITLEMENT_FAILED";

/**
 * A provider answer without composition (for example for a directly held share) is not a problem and gets no icon.
 * Failures that a later retry may fix are warnings; unusable data and suspended access are errors.
 */
function healthOf(facts: FundFacts): Health {
  if (facts.refreshPending) return "PENDING";

  const attempt = facts.latestAttempt;
  if (attempt != null && isSuspension(attempt)) return "ERROR";

  // Arithmetic-usable data without verified semantics is still used by the calculation, so it counts as data here.
  if ((facts.retained ?? facts.unverifiedComposition) != null) {
    const failed = attempt != null && attempt !== "RECEIVED" && attempt !== "CANCELLED";
    return failed ? "WARNING" : "OK";
  }

  if (facts.sourcePreview != null) return "ERROR";

  switch (attempt ?? "CANCELLED") {
    case "MALFORMED_RESPONSE":
      return "ERROR";
    case "FAILED":
    case "RATE_LIMITED":
      return "WARNING";
    default:
      return "NONE";
  }
}

/**
 * The age is a display duration, in seconds, measured from the local retrieval to now; a negative comparison result
 * from clock skew is treated as an age of zero and stays fresh.
 */
function ageOf(clock: ZonedClock, retrieval: string | null): number | null {
  if (retrieval == null) return null;
  return Math.max(0, clock.now().getTime() - instantMillis(retrieval)) / 1000;
}

function freshnessOf(clock: ZonedClock, retrieval: string | null): Freshness | null {
  const age = ageOf(clock, retrieval);
  return age == null ? null : age <= STALE_AFTER ? "FRESH" : "STALE";
}

function ageText(freshness: Freshness, age: number): string {
  const hours = format(Texts.LookThroughStatusAgeFormatter, Math.trunc(age / 3600));
  return freshness === "FRESH"
    ? format(Texts.LookThroughStatusFresh, hours)
    : format(Texts.LookThroughStatusStale, hours);
}

/** Formats the date-time fact, or reports the fact as unavailable. */
function optionalInstantText(
  clock: ZonedClock,
  value: string | null,
  emptyText: string,
  presentPattern: string,
): string {
  if (value == null) return emptyText;
  return format(presentPattern, Values.DateTime.format(localDateTimeOf(value, clock.zone)));
}

/**
 * The retry hint is shown whenever the coordination knows the next possible attempt, for example after a rate limit, a
 * deferred quota or the automatic cadence. It does not depend on the last attempt having produced a status.
 */
function retryTextOf(clock: ZonedClock, facts: FundFacts): string | null {
  return facts.retryAfter == null ? null : format(
    Texts.LookThroughStatusRetryHint,
    Values.DateTime.format(localDateTimeOf(facts.retryAfter, clock.zone)),
  );
}

function attemptTextOf(status: CompositionStatus): string {
  switch (status) {
    case "RECEIVED":
      return Texts.LookThroughStatusAttemptReceived;
    case "UNAVAILABLE":
      return Texts.LookThroughStatusAttemptUnavailable;
    case "UNSUPPORTED":
      return Texts.LookThroughStatusAttemptUnsupported;
    case "MALFORMED_RESPONSE":
      return Texts.LookThroughStatusAttemptMalformedResponse;
    case "RATE_LIMITED":
      return Texts.LookThroughStatusAttemptRateLimited;
    case "AUTHENTICATION_FAILED":
      return Texts.LookThroughStatusAttemptAuthenticationFailed;
    case "ENTITLEMENT_FAILED":
      return Texts.LookThroughStatusAttemptEntitlementFailed;
    case "FAILED":
      return Texts.LookThroughStatusAttemptFailed;
    case "CANCELLED":
      return Texts.LookThroughStatusAttemptCancelled;
  }
}

function sourceDataTextOf(completeness: FundComposition["completeness"]): string {
  switch (completeness) {
    case "COMPLETE":
      return Texts.LookThroughStatusSourceDataComplete;
    case "PARTIAL":
      return Texts.LookThroughStatusSourceDataPartial;
    case "UNKNOWN":
      return Texts.LookThroughStatusSourceDataUnknown;
  }
}

function denominatorTextOf(denominator: FundComposition["denominator"]): string {
  switch (denominator) {
    case "TOTAL_FUND_NAV":
      return Texts.LookThroughStatusSourceDenominatorTotalFundNav;
    case "REPORTED_HOLDINGS":
      return Texts.LookThroughStatusSourceDenominatorReportedHoldings;
    case "UNKNOWN":
      return Texts.LookThroughStatusSourceDenominatorUnknown;
  }
}
