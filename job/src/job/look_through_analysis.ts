// Port of io.portfoliolens.job.LookThroughAnalysis: connects the valuation from PP's holdings and retained provider
// evidence to the pure calculator. A provider answer is itself fund-classification evidence: it returned an ETF holdings
// list for exactly this identifier. Arithmetic-usable answers without verified semantics are passed separately and stay
// labelled unverified.
//
// Port notes. Java maps keyed by records are keyed by text: the uuid of a held instrument (owned), `instrumentKey`
// (resolutions), `identifierKey` (compositions) and `identifiersKey` (lookups by the identifiers of an instrument). The
// resolver looks up asynchronously, so `calculate` is a promise.
import type { CompositionResult, FundComposition } from "../core/composition.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import type { Snapshot } from "../core/composition_refresh_coordinator.ts";
import { asCompositionInstrument } from "../core/held_instrument.ts";
import {
  fundFromComposition,
  type InstrumentEvidence,
  type InstrumentResolution,
  type LookupStatus,
  type ResolutionReason,
  withLookupStatus,
} from "../core/instrument_evidence.ts";
import { resolveKnown } from "../core/instrument_resolver.ts";
import { calculate as calculateLookThrough } from "../core/look_through_engine.ts";
import { identifierKey, instrumentKey, type LookThroughResult } from "../core/look_through_result.ts";
import type { SecuritiesValuation } from "../core/securities_valuation.ts";
import { identifiersKey } from "../core/session_composition_store.ts";

/** The reasons and lookup statuses in the order of the Java enums (a `TreeMap` of them is in this order). */
const REASONS: readonly ResolutionReason[] = [
  "VERIFIED",
  "MISSING_IDENTIFIERS",
  "MISSING_IDENTITY",
  "AMBIGUOUS_IDENTITY",
  "UNKNOWN_CLASSIFICATION",
  "AMBIGUOUS_CLASSIFICATION",
  "MISSING_COMPANY",
  "AMBIGUOUS_COMPANY",
  "ASSUMED_COMPANY",
];
const STATUSES: readonly LookupStatus[] = [
  "NOT_NEEDED",
  "NO_IDENTIFIERS",
  "BUDGET_EXHAUSTED",
  "ATTEMPTED",
  "FAILED",
  "BACKOFF",
  "LOOKUP_LIMIT",
  "NOT_RETRIEVED",
];

/**
 * @param answered whether the classification lookup of a held instrument was answered, also without evidence; such an
 *   instrument shows as looked up, not as not retrieved
 */
export function calculate(
  valuation: SecuritiesValuation,
  retained: readonly Snapshot[],
  heldClassifications: readonly InstrumentEvidence[],
  answered: (instrument: CompositionInstrument) => boolean = () => false,
): LookThroughResult {
  const evidence: InstrumentEvidence[] = [...heldClassifications];
  for (const value of retained) for (const resolution of value.resolutions) evidence.push(...resolution.evidence);
  for (const value of retained) {
    const composition = source(value);
    if (composition != null) evidence.push(fundFromComposition(composition));
  }

  const lookups = lookupsOf(retained);
  const resolutions = new Map<string, InstrumentResolution>();
  const owned = new Map<string, InstrumentResolution>();
  for (const position of valuation.positions) {
    const instrument = asCompositionInstrument(position.security);
    const resolved = notRetrieved(
      resolveKnown(instrument, evidence, () => [], () => answered(instrument)),
    );
    resolutions.set(instrumentKey(instrument), resolved);
    owned.set(position.security.uuid, resolved);
  }

  const compositions = new Map<string, FundComposition>();
  const unverifiedCompositions = new Map<string, FundComposition>();
  for (const data of retained) {
    const verified = data.usableComposition;
    const composition = source(data);
    if (composition == null) continue;
    const fund = composition.provenance.fund;
    const resolved = notRetrieved(resolveKnown(fund, evidence, () => [], () => false));
    resolutions.set(instrumentKey(fund), resolved);
    if (resolved.state === "FUND") {
      const identity = resolved.instrument!;
      if (verified != null) compositions.set(identifierKey(identity), composition);
      else unverifiedCompositions.set(identifierKey(identity), composition);
    }
    for (const row of composition.constituents) {
      const resolution = notRetrieved(resolveKnown(row.instrument, evidence, () => [], () => false));
      const lookup = lookups.get(identifiersKey(row.instrument.identifiers));
      resolutions.set(instrumentKey(row.instrument), lookup != null && isOpen(resolution) ? lookup : resolution);
    }
  }
  return calculateLookThrough(valuation, owned, resolutions, compositions, unverifiedCompositions);
}

/**
 * One line of counts for the log: distinct constituents resolved, assumed to be companies and unresolved by reason, and
 * by lookup status. Never names, identifiers or amounts.
 */
export function diagnostics(result: LookThroughResult): string {
  const distinct = new Map<string, InstrumentResolution>();
  for (const contribution of result.contributions) {
    const key = identifiersKey(contribution.instrument.identifiers);
    if (contribution.resolution != null && !distinct.has(key)) distinct.set(key, contribution.resolution);
  }
  let resolved = 0;
  let assumed = 0;
  const reasons = new Map<ResolutionReason, number>();
  const statuses = new Map<LookupStatus, number>();
  for (const value of distinct.values()) {
    if (value.reason === "ASSUMED_COMPANY") assumed++;
    else if (value.state === "UNRESOLVED") reasons.set(value.reason, (reasons.get(value.reason) ?? 0) + 1);
    else resolved++;
    statuses.set(value.lookupStatus, (statuses.get(value.lookupStatus) ?? 0) + 1);
  }
  return `Breakdown classification: resolved=${resolved}, assumed=${assumed}, unresolved by reason ${
    treeMap(REASONS, reasons)
  }, lookup status ${treeMap(STATUSES, statuses)}`;
}

/** A `TreeMap` of an enum as text: `{A=1, B=2}`, in the order of the enum. */
function treeMap<K extends string>(order: readonly K[], counts: ReadonlyMap<K, number>): string {
  return `{${order.filter((k) => counts.has(k)).map((k) => `${k}=${counts.get(k)}`).join(", ")}}`;
}

/**
 * The outcome of the classification lookup of each constituent, kept by the refresh. Evidence alone cannot tell an
 * answered lookup from one that failed or was not made, nor carries the assumption of a company.
 */
function lookupsOf(retained: readonly Snapshot[]): Map<string, InstrumentResolution> {
  const result = new Map<string, InstrumentResolution>();
  for (const value of retained) {
    for (const resolution of value.resolutions) {
      const key = identifiersKey(resolution.source.identifiers);
      const previous = result.get(key);
      if (previous == null || rank(resolution) > rank(previous)) result.set(key, resolution);
    }
  }
  return result;
}

function rank(resolution: InstrumentResolution): number {
  if (resolution.reason === "ASSUMED_COMPANY") return 3;
  switch (resolution.lookupStatus) {
    case "ATTEMPTED":
      return 2;
    case "FAILED":
      return 1;
    default:
      return 0;
  }
}

/** The calculation never looks anything up; an instrument without evidence here has no answer yet, which is not the same as an exhausted budget. */
const notRetrieved = (resolution: InstrumentResolution): InstrumentResolution =>
  resolution.lookupStatus === "BUDGET_EXHAUSTED" ? withLookupStatus(resolution, "NOT_RETRIEVED") : resolution;

/** Without evidence of its own, only the outcome of the lookup tells why. */
const isOpen = (resolution: InstrumentResolution): boolean =>
  resolution.state === "UNRESOLVED" &&
  (resolution.reason === "MISSING_IDENTITY" || resolution.reason === "UNKNOWN_CLASSIFICATION");

/**
 * Preserve invalid source metadata too: the engine must distinguish an unusable composition from one the provider never
 * supplied. An older retained usable source still takes precedence over a failed refresh.
 */
function source(data: Snapshot): FundComposition | null {
  return data.usableComposition ?? data.unverifiedComposition ??
    (data.latestAttempt as CompositionResult | null)?.composition ?? null;
}
