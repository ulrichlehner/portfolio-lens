// Port of io.portfoliolens.page.LookThroughViewPresenter: converts the exact look-through result into rows for display.
// The presenter performs no retrieval and persists nothing, so all presentation rules stay testable.
//
// Shares are display values only. They never decide whether coverage is complete: even a single minor unit of
// unresolved value keeps the result partial although every displayed share may round to a full 100 percent.
//
// Unverified provider weights are shown as their own category with per-position detail rows. They are visible for
// transparency and never described as verified company exposure.
//
// Port notes. Java maps and sets keyed by records are keyed by text: `identifierKey` for an identifier,
// `identifiersKey` for the identifiers of an instrument (`decomposedShares`, `directlyClassified`), the uuid for a held
// instrument. A row key keeps its parts as the Java record does; `rowKeyText` is the text that stands for its equality.
// Rows carry their kind as a member, in place of the `instanceof` of the sealed interface.
import type { CompanyAttributes, Source } from "../core/company_attributes.ts";
import type { Snapshot } from "../core/company_enrichment_service.ts";
import { emptySnapshot } from "../core/company_enrichment_service.ts";
import { scaleOf, withScale } from "../core/big_scale.ts";
import { Dec } from "../core/decimal.ts";
import { asCompositionInstrument, type HeldInstrument } from "../core/held_instrument.ts";
import type { Identifier, InstrumentResolution } from "../core/instrument_evidence.ts";
import { indicatesNonCompany } from "../core/instrument_resolver.ts";
import {
  type Category,
  type Company,
  companyLabel,
  companyTotal,
  edgeProvenance,
  identifierKey,
  isDirect,
  listingLabel,
  type LookThroughContribution,
  type LookThroughResult,
} from "../core/look_through_result.ts";
import { type Money, money } from "../core/money.ts";
import { DECIMAL64 } from "../core/monthly_returns.ts";
import { incomplete as revenueIncomplete, memberKey, type RevenueSplit, type Share } from "../core/revenue_split.ts";
import type { Member } from "../core/revenue_split.ts";
import { member as makeMember } from "../core/revenue_split.ts";
import type { Reason as ExclusionReason, SecuritiesValuation } from "../core/securities_valuation.ts";
import { identifiersKey } from "../core/session_composition_store.ts";
import { type Group, type Grouping, LookThroughGrouping } from "./look_through_grouping.ts";
import { format } from "./message_format.ts";
import * as Texts from "./texts.ts";
import { type PercentFormat, Values } from "./values.ts";

/** Display precision of a share: one ten-thousandth of a percent. */
const SHARE_SCALE = 6;
const CONCENTRATION_THRESHOLD = new Dec("0.10");
const ZERO = new Dec(0);
const ONE = new Dec(1);

export type Completeness = "COMPLETE" | "PARTIAL";

export type RowKind = "COMPANY" | "CONTRIBUTION" | "CATEGORY" | "DETAIL" | "EXCLUDED" | "GROUP";

/** Whether a group collects regular values, unknown values or companies that still wait for enrichment. */
export type GroupKind = "REGULAR" | "UNKNOWN" | "PENDING";

/** A part of a row key: text, a number, an identifier, a list or the identifiers of an instrument. */
export type RowPart = string | number | Identifier | readonly RowPart[] | { readonly [name: string]: string };

/**
 * Stable identity of a row across recalculations. Equal results produce equal keys, and the key of a nested row starts
 * with the key of its parent, so the view can keep selection and expansion when it replaces the immutable rows.
 */
export interface RowKey {
  readonly parts: readonly RowPart[];
}

export const rowKeyOf = (...parts: readonly RowPart[]): RowKey => ({ parts: [...parts] });

export const childKey = (key: RowKey, ...more: readonly RowPart[]): RowKey => ({ parts: [...key.parts, ...more] });

function canonical(part: RowPart): string {
  if (typeof part === "string" || typeof part === "number") return JSON.stringify(part);
  if (Array.isArray(part)) return `[${(part as readonly RowPart[]).map(canonical).join(",")}]`;
  const record = part as { readonly [name: string]: string };
  return `{${
    Object.keys(record).sort().map((name) => `${JSON.stringify(name)}:${JSON.stringify(record[name])}`).join(",")
  }}`;
}

/** The text that stands for the equality of a row key. */
export const rowKeyText = (key: RowKey): string => canonical(key.parts);

/** Hands out keys within one presentation. A repeated key gets an occurrence number, so identical rows still have distinct keys. */
class Keys {
  readonly #occurrences = new Map<string, number>();

  unique(key: RowKey): RowKey {
    const text = rowKeyText(key);
    const occurrence = (this.#occurrences.get(text) ?? 0) + 1;
    this.#occurrences.set(text, occurrence);
    return occurrence === 1 ? key : childKey(key, occurrence);
  }
}

/** Aggregated verified exposure of one company identity. */
export interface CompanyRow {
  readonly key: RowKey;
  readonly kind: "COMPANY";
  readonly label: string;
  readonly direct: Dec;
  readonly indirect: Dec;
  readonly total: Dec;
  readonly share: Dec | null;
  readonly shareText: string | null;
  readonly contributions: readonly ContributionRow[];
  readonly detail: string | null;
}

/**
 * The companies of one group of a grouping, with their summed values. The key is stable for the group, so selection and
 * expansion survive when enrichment moves companies between groups.
 */
export interface GroupRow {
  readonly key: RowKey;
  readonly kind: "GROUP";
  readonly grouping: Grouping;
  readonly groupKind: GroupKind;
  readonly label: string;
  readonly count: number;
  readonly direct: Dec;
  readonly indirect: Dec;
  readonly total: Dec;
  readonly share: Dec | null;
  readonly shareText: string | null;
  readonly companies: readonly CompanyRow[];
}

/** One traceable source of a company row: direct holding or fund path. */
export interface ContributionRow {
  readonly key: RowKey;
  readonly kind: "CONTRIBUTION";
  readonly label: string;
  readonly origin: string;
  readonly path: string;
  readonly sourceText: string;
  readonly direct: boolean;
  readonly value: Dec;
  readonly share: Dec | null;
  readonly shareText: string | null;
}

/** One position inside a non-company coverage category. The note states why the position is not verified company exposure. */
export interface DetailRow {
  readonly key: RowKey;
  readonly kind: "DETAIL";
  readonly label: string;
  readonly sourceText: string;
  readonly note: string;
  readonly direct: boolean;
  readonly value: Dec;
  readonly share: Dec | null;
  readonly shareText: string | null;
}

/** Always-present aggregate for a non-company coverage category. */
export interface CategoryRow {
  readonly key: RowKey;
  readonly kind: "CATEGORY";
  readonly category: Category;
  readonly label: string;
  readonly value: Dec;
  readonly share: Dec | null;
  readonly shareText: string | null;
  readonly details: readonly DetailRow[];
}

/** A selected position that the valuation excluded and therefore never valued. */
export interface ExcludedRow {
  readonly key: RowKey;
  readonly kind: "EXCLUDED";
  readonly label: string;
  readonly exclusion: ExclusionReason;
  readonly reasonText: string;
}

export type Row = CompanyRow | ContributionRow | CategoryRow | DetailRow | ExcludedRow | GroupRow;

/**
 * The concentration: one divided by the sum of the squared shares of the companies, each relative to the total company
 * exposure, shown as the approximate number of equally sized companies. Absent without company exposure.
 */
export interface Effective {
  readonly value: Dec;
  readonly companies: number;
  readonly text: string;
  readonly tooltip: string;
}

/** The largest company with its share of the portfolio value. */
export interface Largest {
  readonly name: string;
  readonly share: Dec;
  readonly shareText: string;
}

/**
 * Key figures shown above the table. Percentages are absent whenever the denominator is missing; the values stay
 * visible. The indicator text collects every notice of the result as paragraphs, so no disclosure needs a permanent
 * label above the table.
 */
export interface Summary {
  readonly asOfText: string;
  readonly valueText: string;
  readonly resolvedShare: Dec | null;
  readonly resolvedText: string | null;
  readonly topTenShare: Dec | null;
  readonly topTenText: string | null;
  readonly decomposedFunds: number;
  readonly heldFunds: number;
  readonly fundsText: string | null;
  readonly needsCompositions: boolean;
  readonly attention: boolean;
  readonly indicatorText: string;
  readonly largest: Largest | null;
  readonly effective: Effective | null;
  readonly largestDominant: boolean;
  readonly valuationProblem: boolean;
  readonly unresolvedValue: Dec;
  readonly unresolvedText: string | null;
}

export type SegmentKind = "COMPANIES" | "UNGROUPED_EQUITY" | "CASH_OR_OTHER" | "UNVERIFIED" | "UNRESOLVED";

/**
 * One part of the coverage bar. The fraction is the exact share of the denominator; `nonzero` tells the renderer to
 * keep the segment visible even when its proportional width rounds to nothing.
 */
export interface Segment {
  readonly kind: SegmentKind;
  readonly label: string;
  readonly value: Dec;
  readonly valueText: string;
  readonly fraction: Dec;
  readonly shareText: string;
  readonly nonzero: boolean;
}

/** Split of the securities value into the coverage categories. */
export interface Coverage {
  readonly segments: readonly Segment[];
}

/** The segments for the legend: categories without a value are left out. */
export const legend = (coverage: Coverage): Segment[] => coverage.segments.filter((s) => s.nonzero);

/**
 * Distributes the available width proportionally. A nonzero segment gets at least the minimum width, taken from the
 * widest segments, so a tiny unresolved remainder never disappears through rounding. Segments with a zero value get no
 * width.
 */
export function widths(coverage: Coverage, totalWidth: number, minimumWidth: number): number[] {
  const out: number[] = new Array(coverage.segments.length).fill(0);
  if (totalWidth <= 0) return out;

  // With net cash of funds the positive segments add up to more than the securities value; the bar shows them relative
  // to their own sum, so it never runs over. Shares in texts stay relative to the securities value.
  const sum = coverage.segments.filter((s) => s.nonzero).map((s) => s.fraction).reduce((a, b) => a.plus(b), ZERO);
  const scale = sum.gt(ONE) ? ONE.div(sum).toDecimalPlaces(SHARE_SCALE, Dec.ROUND_HALF_UP) : ONE;
  let used = 0;
  for (let ii = 0; ii < out.length; ii++) {
    const segment = coverage.segments[ii];
    if (!segment.nonzero) continue;
    const width = segment.fraction.mul(scale).mul(totalWidth).toDecimalPlaces(0, Dec.ROUND_HALF_UP).toNumber();
    out[ii] = Math.max(minimumWidth, width);
    used += out[ii];
  }

  // Give or take the rounding difference from the widest segment, without pushing any nonzero segment below the
  // minimum.
  let difference = totalWidth - used;
  while (difference !== 0) {
    let widest = -1;
    for (let ii = 0; ii < out.length; ii++) {
      if (out[ii] > 0 && (widest < 0 || out[ii] > out[widest])) widest = ii;
    }
    if (widest < 0) break;
    const change = difference > 0 ? difference : Math.max(difference, minimumWidth - out[widest]);
    if (change === 0) break;
    out[widest] += change;
    difference -= change;
  }
  return out;
}

export interface Model {
  readonly valuationDate: string;
  readonly currencyCode: string;
  readonly scopeText: string;
  readonly denominator: Money | null;
  readonly denominatorText: string | null;
  readonly completeness: Completeness;
  readonly completenessText: string;
  readonly unverifiedNotice: string | null;
  readonly empty: boolean;
  readonly rows: readonly Row[];
  readonly summary: Summary;
  readonly coverage: Coverage | null;
  /** The decomposed share text of each held fund, by `identifiersKey` of the fund. */
  readonly decomposedShares: ReadonlyMap<string, string>;
  /** The `identifiersKey` of the identifiers of every directly classified security. */
  readonly directlyClassified: ReadonlySet<string>;
  readonly grouping: Grouping;
  readonly assumedCompanies: string | null;
}

/** One company of the charts, with its direct and indirect part. The key is the key of the company row, so a chart element selects that row. */
export interface ChartCompany {
  readonly key: RowKey;
  readonly label: string;
  readonly direct: Dec;
  readonly indirect: Dec;
  readonly total: Dec;
  readonly shareText: string | null;
  readonly detail: string | null;
}

/** Part of the company exposure that is held directly, from 0 to 1. */
export function directFraction(company: ChartCompany): number {
  if (!company.total.gt(0)) return 0;
  return Math.max(
    0,
    Math.min(1, company.direct.div(company.total).toDecimalPlaces(SHARE_SCALE, Dec.ROUND_HALF_UP).toNumber()),
  );
}

/** One group of the charts with its companies, largest first. */
export interface ChartGroup {
  readonly group: ChartCompany;
  readonly companies: readonly ChartCompany[];
}

/** Companies for the charts, largest first. Coverage categories, unresolved value and excluded positions are not part of the charts. */
export interface ChartModel {
  readonly companies: readonly ChartCompany[];
  readonly groups: readonly ChartGroup[];
}

/** Number of companies in the bar chart. */
export const TOP_COMPANIES = 20;

/** Whether the charts show groups with their companies nested inside. */
export const isGrouped = (chart: ChartModel): boolean => chart.groups.length > 0;

export const isChartEmpty = (chart: ChartModel): boolean => chart.companies.length === 0;

/** The largest companies, or the largest groups, for the bar chart. */
export function top(chart: ChartModel): readonly ChartCompany[] {
  const shown = isGrouped(chart) ? chart.groups.map((g) => g.group) : chart.companies;
  return shown.slice(0, Math.min(TOP_COMPANIES, shown.length));
}

const byTotalDescending = <T extends { readonly total: Dec }>(a: T, b: T) => b.total.cmp(a.total);

function chartCompanies(companies: readonly CompanyRow[]): ChartCompany[] {
  return companies.filter((company) => company.total.gt(0)).sort(byTotalDescending).map((company) => ({
    key: company.key,
    label: company.label,
    direct: company.direct,
    indirect: company.indirect,
    total: company.total,
    shareText: percentText(company.share),
    detail: company.detail,
  }));
}

function chartOf(rows: readonly Row[]): ChartModel {
  const groupRows = rows.filter((row): row is GroupRow => row.kind === "GROUP").filter((group) => group.total.gt(0));
  if (groupRows.length > 0) {
    const groups: ChartGroup[] = [...groupRows].sort(byTotalDescending).map((group) => ({
      group: {
        key: group.key,
        label: group.label,
        direct: group.direct,
        indirect: group.indirect,
        total: group.total,
        shareText: group.shareText,
        detail: null,
      },
      companies: chartCompanies(group.companies),
    }));
    const all = groups.flatMap((group) => group.companies).sort(byTotalDescending);
    return { companies: all, groups };
  }
  return { companies: chartCompanies(rows.filter((row): row is CompanyRow => row.kind === "COMPANY")), groups: [] };
}

/** The company charts, derived from the company rows only. */
export const chart = (model: Model): ChartModel => chartOf(model.rows);

/**
 * What the view shows instead of a result. A calculation that is expected but has not delivered yet is distinct from
 * every empty state, so an empty message never appears before the first result. CALCULATING: the first result for the
 * open portfolio is still being calculated; CALCULATED: a result exists, empty messages refer to it; NONE: no result and
 * no calculation is expected, for example without a source.
 */
export type ContentState = "CALCULATING" | "CALCULATED" | "NONE";

export function contentState(hasResult: boolean, calculationExpected: boolean): ContentState {
  if (hasResult) return "CALCULATED";
  return calculationExpected ? "CALCULATING" : "NONE";
}

const signum = (value: Dec) => value.isZero() ? 0 : value.isNeg() ? -1 : 1;

/** A position counted as a company by assumption, not by a classification. */
export const isAssumedCompany = (contribution: LookThroughContribution): boolean =>
  contribution.category === "COMPANY" && contribution.resolution?.reason === "ASSUMED_COMPANY";

/**
 * Companies whose total is zero in the currency's minor unit are not listed, ranked or charted. Amounts are in minor
 * units.
 */
export const isShown = (company: Company): boolean =>
  !companyTotal(company).toDecimalPlaces(0, Dec.ROUND_HALF_UP).isZero();

/** The key of the row of a company; the table holds one row per company. */
export const companyKey = (identity: Identifier): RowKey => rowKeyOf("COMPANY", identity);

/** Formats an exact minor-unit value for display only, never for decisions. */
export function formatAmount(value: Dec, currencyCode: string): string {
  const minorUnits = value.toDecimalPlaces(0, Dec.ROUND_HALF_UP).toNumber();
  return Values.Money.format(money(currencyCode, minorUnits));
}

/** The decomposed share of each held fund, by the identifiers of the fund (`identifiersKey`): the fraction behind the page's "Looked through" column. */
export const decomposedFractions = (result: LookThroughResult): Map<string, Dec> => new FundCounts(result).fractions();

/**
 * Display text of a coverage share. While a remainder exists the share is rounded down, so it can never read as a full
 * 100 percent, and a nonzero value whose share rounds to zero is shown as below the smallest displayable share instead
 * of as zero.
 */
function boundedShareText(format: PercentFormat, fraction: Dec, nonzero: boolean, remainder: boolean): string {
  const value = remainder ? fraction.toDecimalPlaces(4, Dec.ROUND_DOWN) : fraction;
  const text = format.format(value.toNumber());
  if (nonzero && text === format.format(0)) return "< " + format.format(0.0001);
  return text;
}

/**
 * Held funds and how many of them were decomposed, counted per held security that the provider evidence classifies as
 * a fund. A fund is decomposed when at least one contribution passes through its composition. The decomposed share of a
 * fund is the part of its value that reached a category other than unresolved.
 */
class FundCounts {
  /** By uuid, in the order of first occurrence. */
  readonly #held = new Map<string, { security: HeldInstrument; value: Dec }>();
  readonly #decomposed = new Map<string, Dec>();
  #unclassified = false;

  constructor(result: LookThroughResult) {
    for (const contribution of result.contributions) {
      const security = contribution.origin.security;
      const fund = contribution.originResolution?.state === "FUND";
      if (!fund) {
        // A held position without classification may still be a fund that needs a composition.
        if (isDirect(contribution) && contribution.category === "UNRESOLVED") this.#unclassified = true;
        continue;
      }
      if (!this.#held.has(security.uuid)) {
        this.#held.set(security.uuid, { security, value: new Dec(contribution.origin.value.amount) });
      }
      if (!isDirect(contribution)) {
        const value = contribution.category === "UNRESOLVED" || contribution.category === "UNVERIFIED_HOLDING"
          ? ZERO
          : contribution.value;
        this.#decomposed.set(security.uuid, (this.#decomposed.get(security.uuid) ?? ZERO).plus(value));
      }
    }
  }

  held(): number {
    return this.#held.size;
  }

  decomposed(): number {
    return this.#decomposed.size;
  }

  unclassified(): boolean {
    return this.#unclassified;
  }

  shares(): Map<string, string> {
    const shares = new Map<string, string>();
    for (const [uuid, { security, value }] of this.#held) {
      if (signum(value) <= 0) continue;
      const resolved = this.#decomposed.get(uuid) ?? ZERO;
      const text = boundedShareText(Values.Percent, this.#fraction(uuid), !resolved.isZero(), resolved.lt(value));
      const key = identifiersKey(asCompositionInstrument(security).identifiers);
      if (!shares.has(key)) shares.set(key, text);
    }
    return shares;
  }

  fractions(): Map<string, Dec> {
    const fractions = new Map<string, Dec>();
    for (const [uuid, { security, value }] of this.#held) {
      const key = identifiersKey(asCompositionInstrument(security).identifiers);
      if (signum(value) > 0 && !fractions.has(key)) fractions.set(key, this.#fraction(uuid));
    }
    return fractions;
  }

  #fraction(uuid: string): Dec {
    return (this.#decomposed.get(uuid) ?? ZERO).div(this.#held.get(uuid)!.value)
      .toDecimalPlaces(SHARE_SCALE, Dec.ROUND_DOWN);
  }
}

/** The issuer breakdown is shown from provider-classified constituents, but the underlying weights are only validated when every composition on a path declares total-fund-NAV semantics. */
const hasUnverifiedAllocationSemantics = (result: LookThroughResult): boolean =>
  result.contributions.flatMap((c) => c.path).some((edge) => !edge.composition.semanticsVerified);

/**
 * The validator rejects an unverified denominator and an unsupported exposure basis, but it treats completeness
 * metadata as unverified. Anything below an affirmative complete declaration therefore leaves coverage partial: neither
 * a reconciled sum nor an unknown or partial declaration proves that the breakdown covers the fund. Successfully
 * decomposed rows keep their validation on the path edges; only failed and shortfall rows carry it directly.
 */
const hasAffirmativelyCompleteCompositions = (result: LookThroughResult): boolean =>
  result.contributions.flatMap((c) => c.path).every((edge) => edge.composition.source.completeness === "COMPLETE");

function completenessOf(result: LookThroughResult, denominator: Money | null): Completeness {
  // A present denominator already implies a complete valuation with a positive valued subset. Complete coverage
  // additionally requires the entire selection to be supported, no unresolved or unverified value at all (checked
  // exactly, never through a rounded share), no unverified company grouping and an affirmative complete declaration for
  // every contributing composition. Display rounding is deliberately not consulted.
  const valuation = result.valuation;
  const complete = denominator != null &&
    valuation.isValuationComplete() &&
    valuation.isEntireSelectionSupported() &&
    result.value("UNRESOLVED").isZero() &&
    result.value("UNVERIFIED_HOLDING").isZero() &&
    result.value("UNGROUPED_EQUITY").isZero() &&
    !hasUnverifiedAllocationSemantics(result) &&
    hasAffirmativelyCompleteCompositions(result);
  return complete ? "COMPLETE" : "PARTIAL";
}

/** The share of a value, as a fraction of the denominator at the display precision. */
const share = (value: Dec, denominator: Dec | null): Dec | null =>
  denominator == null ? null : value.div(denominator).toDecimalPlaces(SHARE_SCALE, Dec.ROUND_HALF_UP);

/** Share with a percent sign, for texts without a percent column. */
const percentText = (value: Dec | null): string | null =>
  value == null ? null : Values.Percent2.format(value.toNumber());

const shareText = percentText;

const percentOf = (part: Dec, all: Dec): string =>
  Values.Percent2.format(part.div(all).toDecimalPlaces(SHARE_SCALE, Dec.ROUND_HALF_UP).toNumber());

function categoryText(category: Category): string {
  switch (category) {
    case "CASH_OR_OTHER":
      return Texts.LookThroughCategoryCashOrOther;
    case "UNGROUPED_EQUITY":
      return Texts.LookThroughCategoryUngroupedEquity;
    case "UNRESOLVED":
      return Texts.LookThroughCategoryUnresolved;
    case "UNVERIFIED_HOLDING":
      return Texts.LookThroughCategoryUnverified;
    case "NET_CASH":
      return Texts.LookThroughCategoryNetCash;
    default:
      throw new RangeError(category);
  }
}

function exclusionText(reason: ExclusionReason): string {
  switch (reason) {
    case "UNSUPPORTED_NEGATIVE_POSITION":
      return Texts.LookThroughReasonUnsupportedNegativePosition;
    case "MISSING_VALUATION":
      return Texts.LookThroughReasonMissingValuation;
    case "MISSING_CONVERSION":
      return Texts.LookThroughReasonMissingConversion;
  }
}

function sourceText(source: Source): string {
  switch (source) {
    case "REGISTER":
      return Texts.LookThroughAttributeSourceRegister;
    case "PROVIDER":
      return Texts.LookThroughAttributeSourceProvider;
    case "ISIN_PREFIX":
      return Texts.LookThroughAttributeSourceIsinPrefix;
  }
}

/** The outcome of the classification lookup for a constituent without any classification. */
export function lookupText(resolution: InstrumentResolution, notLookedUp: string): string {
  switch (resolution.lookupStatus) {
    case "FAILED":
      return Texts.LookThroughReasonLookupFailed;
    case "BUDGET_EXHAUSTED":
    case "BACKOFF":
    case "LOOKUP_LIMIT":
    case "NOT_RETRIEVED":
      return Texts.LookThroughReasonLookupPending;
    case "ATTEMPTED":
      return indicatesNonCompany(resolution.source.label)
        ? Texts.LookThroughReasonNameNotCompany
        : Texts.LookThroughReasonNoClassificationFound;
    case "NOT_NEEDED":
    case "NO_IDENTIFIERS":
      return notLookedUp;
  }
}

function unresolvedReason(contribution: LookThroughContribution): string {
  switch (contribution.reason) {
    case "MISSING_COMPOSITION":
      return Texts.LookThroughReasonMissingComposition;
    case "UNUSABLE_COMPOSITION":
      return Texts.LookThroughReasonUnusableComposition;
    case "NAV_SHORTFALL":
      return Texts.LookThroughReasonCompositionShortfall;
    case "CYCLE":
    case "DEPTH_LIMIT":
    case "COMPOSITION_IDENTITY_MISMATCH":
      return Texts.LookThroughReasonTraversalStopped;
  }
  const resolution = contribution.resolution;
  if (resolution == null) return Texts.LookThroughReasonMissingResolution;
  switch (resolution.reason) {
    case "MISSING_IDENTIFIERS":
      return Texts.LookThroughReasonMissingIdentifiers;
    case "MISSING_IDENTITY":
      return lookupText(resolution, Texts.LookThroughReasonMissingIdentity);
    case "AMBIGUOUS_IDENTITY":
      return Texts.LookThroughReasonAmbiguousIdentity;
    case "UNKNOWN_CLASSIFICATION":
      return lookupText(resolution, Texts.LookThroughReasonUnknownClassification);
    case "AMBIGUOUS_CLASSIFICATION":
      return Texts.LookThroughReasonAmbiguousClassification;
    case "MISSING_COMPANY":
      return Texts.LookThroughReasonMissingCompany;
    case "AMBIGUOUS_COMPANY":
      return Texts.LookThroughReasonAmbiguousCompany;
    case "VERIFIED":
    case "ASSUMED_COMPANY":
      return Texts.LookThroughReasonMissingResolution;
  }
}

function note(contribution: LookThroughContribution): string {
  switch (contribution.category) {
    case "UNVERIFIED_HOLDING":
      return Texts.LookThroughReasonProviderWeightUnverified;
    case "UNGROUPED_EQUITY":
      return Texts.LookThroughReasonMissingCompany;
    case "UNRESOLVED":
      return unresolvedReason(contribution);
    default:
      return "";
  }
}

const pathText = (contribution: LookThroughContribution): string =>
  contribution.path.map((edge) => edge.composition.source.provenance.fund.label).join(" / ");

/** Identifies one source below its parent row: the owned security, every fund on the path with the occurrence index of the row in its composition, and the instrument identifiers. */
function sourceKey(parent: RowKey, contribution: LookThroughContribution): RowKey {
  const path = contribution.path.map((edge): RowPart => [edgeProvenance(edge).fund.identifiers, edge.sourceIndex]);
  return childKey(parent, contribution.origin.security.uuid, path, contribution.instrument.identifiers);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const byTotalThenIdentifier = (a: Company, b: Company) =>
  companyTotal(b).cmp(companyTotal(a)) || compareText(a.identity.value, b.identity.value) ||
  compareText(a.identity.namespace, b.identity.namespace);

const byDetailValue = (a: DetailRow, b: DetailRow) => b.value.cmp(a.value) || compareText(a.label, b.label);

const minorUnitNonzero = (value: Dec) => !value.toDecimalPlaces(0, Dec.ROUND_HALF_UP).isZero();

export class LookThroughViewPresenter {
  /**
   * Presents the result grouped by an attribute of its companies. The attributes are the memory-only snapshot of the
   * enrichment; companies without the attribute form the unknown group and companies that still wait for enrichment
   * the pending group. Company grouping lists the companies without groups.
   */
  present(
    result: LookThroughResult,
    grouping: Grouping = "COMPANY",
    attributes: Snapshot = emptySnapshot(),
  ): Model {
    const denominator = result.denominator();
    const denominatorAmount = denominator == null ? null : new Dec(denominator.amount);
    const valuation = result.valuation;
    const empty = valuation.positions.length === 0 && valuation.diagnostics.length === 0;

    const keys = new Keys();
    const rows: Row[] = [];
    const classifier = new LookThroughGrouping();
    const companyRows = new Map<string, CompanyRow>();
    for (const company of result.companies.filter(isShown).sort(byTotalThenIdentifier)) {
      companyRows.set(
        identifierKey(company.identity),
        this.#companyRow(
          keys,
          company,
          denominatorAmount,
          this.#detail(classifier, grouping, attributes.attributes.get(identifierKey(company.identity)) ?? null),
        ),
      );
    }
    let revenueNotice: string | null = null;
    if (grouping === "COMPANY") rows.push(...companyRows.values());
    else if (grouping === "REVENUE_REGION") {
      rows.push(...this.#revenueRows(keys, classifier, companyRows, attributes, denominatorAmount));
      revenueNotice = this.#revenueNotice(companyRows, attributes);
    } else rows.push(...this.#groupRows(keys, classifier, grouping, companyRows, attributes, denominatorAmount));

    // The coverage categories are rendered even when zero: their absence would look like complete coverage of
    // everything that was not resolved. Unverified provider positions get their own category, and only when present,
    // so a portfolio without them stays uncluttered. An empty portfolio shows the explicit empty state instead of zero
    // rows.
    if (!empty) {
      rows.push(this.#categoryRow(keys, result, "UNGROUPED_EQUITY", denominatorAmount));
      rows.push(this.#categoryRow(keys, result, "CASH_OR_OTHER", denominatorAmount));
      // the negative net cash of funds, only when present: companies are shown at their real values, and this row
      // reconciles them with the securities value
      if (!result.value("NET_CASH").isZero()) rows.push(this.#categoryRow(keys, result, "NET_CASH", denominatorAmount));
      rows.push(this.#categoryRow(keys, result, "UNRESOLVED", denominatorAmount));
    }

    for (const diagnostic of valuation.diagnostics) {
      const label = diagnostic.security.name ?? "";
      rows.push({
        key: keys.unique(rowKeyOf("EXCLUDED", label, diagnostic.reason)),
        kind: "EXCLUDED",
        label,
        exclusion: diagnostic.reason,
        reasonText: exclusionText(diagnostic.reason),
      });
    }

    const completeness = completenessOf(result, denominator);
    const scopeText = format(Texts.LookThroughLabelScope, Values.Date.format(valuation.date));
    const denominatorText = denominator == null
      ? null
      : format(Texts.LookThroughLabelDenominator, Values.Money.format(denominator));
    const completenessText = completeness === "COMPLETE"
      ? Texts.LookThroughLabelComplete
      : Texts.LookThroughLabelPartial;
    const unverifiedNotice = hasUnverifiedAllocationSemantics(result) ? Texts.LookThroughLabelUnverifiedNotice : null;

    const funds = new FundCounts(result);
    const notices: string[] = [];
    notices.push(scopeText);
    notices.push(denominatorText ?? Texts.LookThroughLabelNoDenominator);
    const exclusion = this.#exclusionNotice(valuation);
    if (exclusion != null) notices.push(exclusion);
    if (unverifiedNotice != null) notices.push(unverifiedNotice);
    if (revenueNotice != null) notices.push(revenueNotice);
    // the coverage as a sentence, so the list has no line that is only a label (change page-clarity, task 4.7)
    notices.push(completeness === "COMPLETE" ? Texts.LookThroughNoticeComplete : Texts.LookThroughNoticePartial);

    const first = companyRows.values().next().value ?? null;
    const largest: Largest | null = first != null && first.share != null
      ? { name: first.label, share: first.share, shareText: Values.Percent2.format(first.share.toNumber()) }
      : null;
    const concentrated = largest != null && largest.share.gt(CONCENTRATION_THRESHOLD) ? largest : null;
    if (concentrated != null) {
      notices.push(format(Texts.LookThroughNoticeConcentration, concentrated.name, concentrated.shareText));
    }

    const open = result.value("UNRESOLVED").plus(result.value("UNVERIFIED_HOLDING"));
    const openShare = share(open, denominatorAmount);
    const resolvedShare = openShare == null ? null : ONE.minus(openShare);
    const topTen = this.#topTenShare(result, denominatorAmount);
    const summary: Summary = {
      asOfText: format(Texts.LookThroughSummaryAsOf, Values.Date.format(valuation.date)),
      valueText: this.#valueText(valuation),
      resolvedShare,
      resolvedText: resolvedShare == null
        ? null
        : boundedShareText(Values.Percent2, resolvedShare, signum(resolvedShare) > 0, !open.isZero()),
      topTenShare: topTen,
      topTenText: topTen == null ? null : Values.Percent2.format(topTen.toNumber()),
      decomposedFunds: funds.decomposed(),
      heldFunds: funds.held(),
      fundsText: funds.held() > 0 ? format(Texts.LookThroughSummaryOf, funds.decomposed(), funds.held()) : null,
      needsCompositions: funds.held() > 0 || funds.unclassified(),
      attention: denominator == null || valuation.diagnostics.length > 0 || unverifiedNotice != null ||
        concentrated != null,
      indicatorText: notices.join("\n\n"),
      largest,
      effective: denominator != null ? effective(result) : null,
      largestDominant: concentrated != null,
      valuationProblem: valuation.diagnostics.length > 0 || (denominator == null && !empty),
      unresolvedValue: result.value("UNRESOLVED"),
      unresolvedText: this.#unresolvedText(result, denominatorAmount),
    };

    return {
      valuationDate: valuation.date,
      currencyCode: valuation.valuedSubset.currencyCode,
      scopeText,
      denominator,
      denominatorText,
      completeness,
      completenessText,
      unverifiedNotice,
      empty,
      rows,
      summary,
      coverage: empty ? null : this.#coverage(result, denominatorAmount),
      decomposedShares: funds.shares(),
      directlyClassified: directlyClassified(result),
      grouping,
      assumedCompanies: this.#assumedCompanies(result, denominatorAmount),
    };
  }

  /** The share of the unresolved value, shown bounded; null when nothing is unresolved. */
  #unresolvedText(result: LookThroughResult, denominator: Dec | null): string | null {
    const value = result.value("UNRESOLVED");
    if (value.isZero()) return null;
    const currency = result.valuation.valuedSubset.currencyCode;
    const fraction = share(value, denominator);
    return fraction != null ? boundedShareText(Values.Percent2, fraction, true, true) : formatAmount(value, currency);
  }

  #groupRows(
    keys: Keys,
    classifier: LookThroughGrouping,
    grouping: Grouping,
    companies: ReadonlyMap<string, CompanyRow>,
    attributes: Snapshot,
    denominator: Dec | null,
  ): GroupRow[] {
    const regular = new Map<string, CompanyRow[]>();
    const groups = new Map<string, Group>();
    const unknown: CompanyRow[] = [];
    const pending: CompanyRow[] = [];
    for (const [identity, row] of companies) {
      const known = attributes.attributes.get(identity);
      const group = known == null ? null : classifier.groupOf(grouping, known);
      if (group != null) {
        if (!groups.has(group.code)) groups.set(group.code, group);
        const members = regular.get(group.code);
        if (members == null) regular.set(group.code, [row]);
        else members.push(row);
      } else if (attributes.waiting.has(identity)) {
        pending.push(row);
      } else {
        unknown.push(row);
      }
    }

    const rows: GroupRow[] = [];
    for (const [code, members] of regular) {
      rows.push(this.#groupRow(keys, grouping, "REGULAR", code, groups.get(code)!.label, members, denominator));
    }
    rows.sort((a, b) => b.total.cmp(a.total) || compareText(a.label, b.label));
    if (unknown.length > 0) {
      rows.push(this.#groupRow(
        keys,
        grouping,
        "UNKNOWN",
        "~unknown",
        format(Texts.LookThroughGroupUnknown, unknown.length),
        unknown,
        denominator,
      ));
    }
    if (pending.length > 0) {
      rows.push(this.#groupRow(
        keys,
        grouping,
        "PENDING",
        "~pending",
        format(Texts.LookThroughGroupPending, pending.length),
        pending,
        denominator,
      ));
    }
    return rows;
  }

  /**
   * Splits every company over the members of its revenue split. A company appears in each group with its allocated
   * part, with direct and indirect parts and contributions scaled by the same fraction, so the groups add up to the
   * company exposure. Companies without a split form the group "No revenue data", those still waiting for one the
   * pending group.
   */
  #revenueRows(
    keys: Keys,
    classifier: LookThroughGrouping,
    companies: ReadonlyMap<string, CompanyRow>,
    attributes: Snapshot,
    denominator: Dec | null,
  ): GroupRow[] {
    const regular = new Map<string, { member: Member; members: CompanyRow[] }>();
    const into = (member: Member, row: CompanyRow) => {
      const known = regular.get(memberKey(member));
      if (known == null) regular.set(memberKey(member), { member, members: [row] });
      else known.members.push(row);
    };
    const unknown: CompanyRow[] = [];
    const pending: CompanyRow[] = [];
    for (const [identity, row] of companies) {
      const split = attributes.revenue.get(identity);
      if (split != null) {
        for (const part of split.shares) into(part.member, this.#allocatedShare(keys, row, split, part, denominator));
      } else if (attributes.revenueWaiting.has(identity)) {
        pending.push(row);
      } else {
        // no revenue data: the headquarters country stands in for it
        const country = headquarters(attributes, identity);
        if (country != null) into(makeMember("COUNTRY", country), this.#fallback(keys, row, country, denominator));
        else unknown.push(row);
      }
    }

    const rows: GroupRow[] = [];
    for (const { member, members } of regular.values()) {
      members.sort((a, b) => b.total.cmp(a.total) || compareText(a.label, b.label));
      const group = classifier.revenueGroup(member);
      rows.push(this.#groupRow(keys, "REVENUE_REGION", "REGULAR", group.code, group.label, members, denominator));
    }
    rows.sort((a, b) => b.total.cmp(a.total) || compareText(a.label, b.label));
    if (unknown.length > 0) {
      rows.push(this.#groupRow(
        keys,
        "REVENUE_REGION",
        "UNKNOWN",
        "~unknown",
        format(Texts.LookThroughGroupNoRevenue, unknown.length),
        unknown,
        denominator,
      ));
    }
    if (pending.length > 0) {
      rows.push(this.#groupRow(
        keys,
        "REVENUE_REGION",
        "PENDING",
        "~pending",
        format(Texts.LookThroughGroupPending, pending.length),
        pending,
        denominator,
      ));
    }
    return rows;
  }

  /** The part of a company that one member of its revenue split gets; the key is unique per member. */
  #allocatedShare(keys: Keys, row: CompanyRow, split: RevenueSplit, part: Share, denominator: Dec | null): CompanyRow {
    const percent = Values.Percent2.format(part.percent.div(100).toNumber());
    const period = Values.Date.format(split.period);
    const detail = revenueIncomplete(split)
      ? format(
        Texts.LookThroughDetailRevenueScaled,
        percent,
        period,
        Values.Percent2.format(split.reportedSum.div(100).toNumber()),
      )
      : format(Texts.LookThroughDetailRevenue, percent, period);
    // movePointLeft(2): two more decimal places
    return this.#allocated(
      keys,
      row,
      part.member,
      withScale(part.percent.div(100), scaleOf(part.percent) + 2),
      detail,
      denominator,
    );
  }

  /** A company without revenue data, allocated completely to its headquarters country. */
  #fallback(keys: Keys, row: CompanyRow, country: string, denominator: Dec | null): CompanyRow {
    const detail = format(Texts.LookThroughDetailRevenueFallback, Values.Percent2.format(1));
    return this.#allocated(keys, row, makeMember("COUNTRY", country), ONE, detail, denominator);
  }

  #allocated(
    keys: Keys,
    row: CompanyRow,
    member: Member,
    fraction: Dec,
    detail: string,
    denominator: Dec | null,
  ): CompanyRow {
    // the fractions of a company add up to exactly 1, so the parts add up to the exact amount
    const key = keys.unique(childKey(row.key, "revenue", memberKey(member)));
    const direct = row.direct.mul(fraction);
    const indirect = row.indirect.mul(fraction);
    const total = direct.plus(indirect);
    const offset = row.key.parts.length;
    const contributions = row.contributions.map((contribution): ContributionRow => {
      const parts = contribution.key.parts;
      const value = contribution.value.mul(fraction);
      const contributionShare = share(value, denominator);
      return {
        key: keys.unique(childKey(key, ...parts.slice(offset))),
        kind: "CONTRIBUTION",
        label: contribution.label,
        origin: contribution.origin,
        path: contribution.path,
        sourceText: contribution.sourceText,
        direct: contribution.direct,
        value,
        share: contributionShare,
        shareText: shareText(contributionShare),
      };
    });
    const companyShare = share(total, denominator);
    return {
      key,
      kind: "COMPANY",
      label: row.label,
      direct,
      indirect,
      total,
      share: companyShare,
      shareText: shareText(companyShare),
      contributions,
      detail,
    };
  }

  /** The share of the company exposure that has revenue data, the range of reporting periods and the number of splits that had to be scaled. */
  #revenueNotice(companies: ReadonlyMap<string, CompanyRow>, attributes: Snapshot): string {
    let all = ZERO;
    let covered = ZERO;
    let fallback = ZERO;
    const splits: RevenueSplit[] = [];
    for (const [identity, row] of companies) {
      all = all.plus(row.total);
      const split = attributes.revenue.get(identity);
      if (split != null) {
        covered = covered.plus(row.total);
        splits.push(split);
      } else if (!attributes.revenueWaiting.has(identity) && headquarters(attributes, identity) != null) {
        fallback = fallback.plus(row.total);
      }
    }
    if ((splits.length === 0 && signum(fallback) <= 0) || signum(all) <= 0) {
      return Texts.LookThroughRevenueCoverageNone;
    }

    const rest = all.minus(covered).minus(fallback);
    const periodsSorted = splits.map((split) => split.period).sort(compareText);
    const first = periodsSorted[0] ?? null;
    const last = periodsSorted[periodsSorted.length - 1] ?? null;
    const periods = first == null
      ? "–"
      : first === last
      ? Values.Date.format(first)
      : Values.Date.format(first) + " – " + Values.Date.format(last!);
    const text = format(
      Texts.LookThroughRevenueCoverage,
      percentOf(covered, all),
      percentOf(fallback, all),
      percentOf(rest, all),
      periods,
    );
    const incompleteCount = splits.filter(revenueIncomplete).length;
    return incompleteCount === 0 ? text : text + " " + format(Texts.LookThroughRevenueIncomplete, incompleteCount);
  }

  #groupRow(
    keys: Keys,
    grouping: Grouping,
    kind: GroupKind,
    code: string,
    label: string,
    members: readonly CompanyRow[],
    denominator: Dec | null,
  ): GroupRow {
    const direct = members.map((m) => m.direct).reduce((a, b) => a.plus(b), ZERO);
    const indirect = members.map((m) => m.indirect).reduce((a, b) => a.plus(b), ZERO);
    const total = direct.plus(indirect);
    const groupShare = share(total, denominator);
    const key = keys.unique(rowKeyOf("group:" + grouping.toLowerCase() + ":" + code));
    return {
      key,
      kind: "GROUP",
      grouping,
      groupKind: kind,
      label,
      count: members.length,
      direct,
      indirect,
      total,
      share: groupShare,
      shareText: shareText(groupShare),
      companies: [...members],
    };
  }

  /** The country with its source, for the groupings that derive from the country. */
  #detail(classifier: LookThroughGrouping, grouping: Grouping, attributes: CompanyAttributes | null): string | null {
    if (attributes == null || attributes.country == null || (grouping !== "COUNTRY" && grouping !== "REGION")) {
      return null;
    }
    const country = attributes.country;
    return format(
      Texts.LookThroughDetailCountry,
      classifier.country(country.value).label,
      sourceText(country.source),
    );
  }

  /** The number of positions assumed to be companies, counted once per instrument, and their share of the portfolio value. */
  #assumedCompanies(result: LookThroughResult, denominator: Dec | null): string | null {
    const instruments = new Set<string>();
    let value = ZERO;
    for (const contribution of result.contributions) {
      if (!isAssumedCompany(contribution)) continue;
      instruments.add(identifiersKey(contribution.instrument.identifiers));
      value = value.plus(contribution.value);
    }
    if (instruments.size === 0) return null;
    return format(
      Texts.LookThroughStatusAssumedCompanies,
      instruments.size,
      percentText(share(value, denominator)) ?? "–",
    );
  }

  /** The securities value is always shown. Without a denominator it is only the known part of the selection and labelled as incomplete. */
  #valueText(valuation: SecuritiesValuation): string {
    const text = Values.Money.format(valuation.valuedSubset);
    return valuation.denominator() != null ? text : format(Texts.LookThroughSummaryValueIncomplete, text);
  }

  /** Names every excluded position with its reason, or nothing. */
  #exclusionNotice(valuation: SecuritiesValuation): string | null {
    if (valuation.diagnostics.length === 0) return null;
    const names = valuation.diagnostics
      .map((diagnostic) => format("{0} ({1})", diagnostic.security.name ?? "", exclusionText(diagnostic.reason)))
      .join(", ");
    return format(Texts.LookThroughNoticeExcluded, names);
  }

  /** Combined share of the ten largest companies. */
  #topTenShare(result: LookThroughResult, denominator: Dec | null): Dec | null {
    if (!result.companies.some(isShown)) return null;
    const topTen = result.companies.filter(isShown).sort(byTotalThenIdentifier).slice(0, 10).map(companyTotal)
      .reduce((a, b) => a.plus(b), ZERO);
    return share(topTen, denominator);
  }

  #coverage(result: LookThroughResult, denominator: Dec | null): Coverage | null {
    if (denominator == null) return null;

    const segments: Segment[] = [];
    segments.push(
      this.#segment("COMPANIES", Texts.LookThroughCoverageCompanies, result.value("COMPANY"), denominator, result),
    );
    segments.push(this.#segment(
      "UNGROUPED_EQUITY",
      Texts.LookThroughCategoryUngroupedEquity,
      result.value("UNGROUPED_EQUITY"),
      denominator,
      result,
    ));
    segments.push(this.#segment(
      "CASH_OR_OTHER",
      Texts.LookThroughCategoryCashOrOther,
      result.value("CASH_OR_OTHER"),
      denominator,
      result,
    ));
    // Like the table, unverified provider positions only appear when present.
    const unverifiedValue = result.value("UNVERIFIED_HOLDING");
    if (!unverifiedValue.isZero()) {
      segments.push(
        this.#segment("UNVERIFIED", Texts.LookThroughCategoryUnverified, unverifiedValue, denominator, result),
      );
    }
    segments.push(
      this.#segment("UNRESOLVED", Texts.LookThroughCategoryUnresolved, result.value("UNRESOLVED"), denominator, result),
    );
    return { segments };
  }

  #segment(kind: SegmentKind, label: string, value: Dec, denominator: Dec, result: LookThroughResult): Segment {
    const fraction = value.div(denominator).toDecimalPlaces(SHARE_SCALE, Dec.ROUND_HALF_UP);
    const nonzero = !value.isZero();
    const currency = result.valuation.valuedSubset.currencyCode;
    return {
      kind,
      label,
      value,
      valueText: formatAmount(value, currency),
      fraction,
      shareText: boundedShareText(Values.Percent2, fraction, nonzero, value.lt(denominator)),
      nonzero,
    };
  }

  #companyRow(keys: Keys, company: Company, denominator: Dec | null, detail: string | null): CompanyRow {
    const key = keys.unique(companyKey(company.identity));
    const contributions = company.contributions.map((contribution) =>
      this.#contributionRow(keys, key, contribution, denominator)
    );
    const total = companyTotal(company);
    const companyShare = share(total, denominator);
    // The company group is keyed by issuer identifier; the issuer label is the instrument name supplied by the provider
    // or the owned security, of the largest listing where the register links several (change merge-share-classes).
    const label = companyLabel(company);
    const others = company.listings.slice(1).map((listing) =>
      format(Texts.LookThroughListing, listingLabel(company, listing), listing.value)
    );
    if (others.length > 0) {
      const listings = format(Texts.LookThroughDetailListings, others.join(", "));
      detail = detail != null ? detail + " · " + listings : listings;
    }
    return {
      key,
      kind: "COMPANY",
      label,
      direct: company.direct,
      indirect: company.indirect,
      total,
      share: companyShare,
      shareText: shareText(companyShare),
      contributions,
      detail,
    };
  }

  #contributionRow(
    keys: Keys,
    parent: RowKey,
    contribution: LookThroughContribution,
    denominator: Dec | null,
  ): ContributionRow {
    const path = pathText(contribution);
    const origin = contribution.origin.security.name ?? "";
    let source = isDirect(contribution)
      ? Texts.LookThroughSourceDirect
      : format(Texts.LookThroughSourceIndirect, path, origin);
    if (isAssumedCompany(contribution)) source = source + " · " + Texts.LookThroughSourceAssumed;

    const contributionShare = share(contribution.value, denominator);
    return {
      key: keys.unique(sourceKey(parent, contribution)),
      kind: "CONTRIBUTION",
      label: contribution.instrument.label ?? "",
      origin,
      path,
      sourceText: source,
      direct: isDirect(contribution),
      value: contribution.value,
      share: contributionShare,
      shareText: shareText(contributionShare),
    };
  }

  #categoryRow(keys: Keys, result: LookThroughResult, category: Category, denominator: Dec | null): CategoryRow {
    const key = keys.unique(rowKeyOf("CATEGORY", category));
    const value = result.value(category);
    const categoryShare = share(value, denominator);
    return {
      key,
      kind: "CATEGORY",
      category,
      label: categoryText(category),
      value,
      share: categoryShare,
      shareText: shareText(categoryShare),
      details: this.#details(keys, key, result, category, denominator),
    };
  }

  #details(
    keys: Keys,
    parent: RowKey,
    result: LookThroughResult,
    category: Category,
    denominator: Dec | null,
  ): DetailRow[] {
    return result.contributions
      .filter((contribution) => contribution.category === category)
      .filter((contribution) => minorUnitNonzero(contribution.value))
      .map((contribution) => this.#detailRow(keys, parent, contribution, denominator))
      .sort(byDetailValue);
  }

  #detailRow(
    keys: Keys,
    parent: RowKey,
    contribution: LookThroughContribution,
    denominator: Dec | null,
  ): DetailRow {
    const path = pathText(contribution);
    const origin = contribution.origin.security.name ?? "";
    const source = isDirect(contribution)
      ? Texts.LookThroughSourceDirect
      : format(Texts.LookThroughSourceIndirect, path, origin);
    const detailShare = share(contribution.value, denominator);
    return {
      key: keys.unique(sourceKey(parent, contribution)),
      kind: "DETAIL",
      label: contribution.instrument.label ?? "",
      sourceText: source,
      note: note(contribution),
      direct: isDirect(contribution),
      value: contribution.value,
      share: detailShare,
      shareText: shareText(detailShare),
    };
  }
}

function headquarters(attributes: Snapshot, identity: string): string | null {
  return attributes.attributes.get(identity)?.country?.value ?? null;
}

/**
 * One divided by the sum of the squared shares of the companies, each relative to the total company exposure. Null
 * without company exposure.
 */
export function effective(result: LookThroughResult): Effective | null {
  let total = ZERO;
  let count = 0;
  for (const company of result.companies) {
    if (isShown(company) && signum(companyTotal(company)) > 0) {
      total = total.plus(companyTotal(company));
      count++;
    }
  }
  if (count === 0) return null;
  let squares = ZERO;
  for (const company of result.companies) {
    if (!isShown(company) || signum(companyTotal(company)) <= 0) continue;
    const weight = new Dec(new DECIMAL64(companyTotal(company)).div(total));
    squares = squares.plus(weight.mul(weight));
  }
  if (signum(squares) <= 0) return null;
  const value = new Dec(new DECIMAL64(ONE).div(squares));
  // Rounding can not exceed the number of companies.
  const rounded = Math.min(count, Math.max(1, value.toDecimalPlaces(0, Dec.ROUND_HALF_UP).toNumber()));
  return {
    value,
    companies: count,
    text: format(Texts.LookThroughSummaryConcentrationValue, rounded, count),
    tooltip: format(Texts.LookThroughSummaryConcentrationTooltip, rounded, count),
  };
}

/**
 * The `identifiersKey` of the identifiers of the held securities that the result classifies as something other than a
 * fund, for example a directly held share. A security without classification is not included: it may still turn out to
 * be a fund.
 */
function directlyClassified(result: LookThroughResult): Set<string> {
  const identifiers = new Set<string>();
  for (const contribution of result.contributions) {
    const state = contribution.originResolution?.state;
    if (state == null || state === "FUND" || state === "UNRESOLVED") continue;
    const instrument = asCompositionInstrument(contribution.origin.security);
    if (Object.keys(instrument.identifiers).length > 0) identifiers.add(identifiersKey(instrument.identifiers));
  }
  return identifiers;
}
