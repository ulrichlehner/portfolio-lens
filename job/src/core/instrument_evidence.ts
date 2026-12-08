// Ports of io.portfoliolens.core.InstrumentEvidence and InstrumentResolution. Evidence: verified assertions supplied
// by an adapter, not inferred from labels. All alias identifiers refer to the same instrument; names are deliberately
// absent from matching and grouping keys. Each classification and company assertion keeps its own provenance.
import type { CompositionInstrument } from "./composition_instrument.ts";
import type { FundComposition, ProviderAccount } from "./composition.ts";
import type { AssetType } from "./instrument_kind.ts";

export const ISIN = "ISIN";

/** Namespaces must include the provider for provider-specific identifiers. */
export interface Identifier {
  readonly namespace: string;
  readonly value: string;
}

export function identifier(namespace: string, value: string): Identifier {
  if (namespace.trim() === "" || value.trim() === "") throw new RangeError("blank identifier");
  return { namespace, value };
}

export const sameIdentifier = (a: Identifier, b: Identifier) => a.namespace === b.namespace && a.value === b.value;

/** `reference` is an opaque source record reference, never credentials. */
export interface Provenance {
  readonly source: ProviderAccount;
  readonly reference: string;
  readonly retrievedAt: string;
}

export function provenance(source: ProviderAccount, reference: string, retrievedAt: string): Provenance {
  if (reference.trim() === "") throw new RangeError("blank reference");
  return { source, reference, retrievedAt };
}

export interface Assertion<T> {
  readonly value: T;
  readonly provenance: Provenance;
}

export interface InstrumentEvidence {
  readonly identifiers: Readonly<Record<string, string>>;
  readonly identity: Assertion<Identifier>;
  readonly classification: Assertion<AssetType> | null;
  readonly company: Assertion<Identifier> | null;
}

export function instrumentEvidence(
  identifiers: Readonly<Record<string, string>>,
  identity: Assertion<Identifier>,
  classification: Assertion<AssetType> | null,
  company: Assertion<Identifier> | null,
): InstrumentEvidence {
  const entries = Object.entries(identifiers);
  if (entries.length === 0 || entries.some(([k, v]) => k.trim() === "" || v.trim() === "")) {
    throw new RangeError("evidence needs identifiers");
  }
  return { identifiers: { ...identifiers }, identity, classification, company };
}

/**
 * Evidence from a provider that answered with an ETF holdings list for exactly this identifier: it classifies the
 * instrument as a fund. Nothing is inferred from its label; the rows' allocation semantics stay unverified here.
 */
export function fundFromComposition(composition: FundComposition): InstrumentEvidence {
  const identifiers = composition.provenance.fund.identifiers;
  let identity: Identifier | null = identifiers[ISIN] != null ? identifier(ISIN, identifiers[ISIN]) : null;
  if (identity == null) {
    const first = Object.entries(identifiers).filter(([, v]) => v.trim() !== "")
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))[0];
    if (first != null) identity = identifier(first[0], first[1]);
  }
  if (identity == null) throw new RangeError("a fund needs an identifier");
  const provenance: Provenance = {
    source: composition.provenance.source,
    reference: "etf/holdings",
    retrievedAt: composition.provenance.retrievedAt,
  };
  return instrumentEvidence(identifiers, { value: identity, provenance }, { value: "FUND", provenance }, null);
}

/**
 * UNGROUPED_EQUITY: identified, classified equity without verified company grouping. UNRESOLVED: identity or
 * classification missing or conflicting. FUND is a traversal candidate; the engine still checks its composition.
 */
export type ResolutionState = "GROUPED_EQUITY" | "UNGROUPED_EQUITY" | "CASH_OR_OTHER" | "FUND" | "UNRESOLVED";

export type ResolutionReason =
  | "VERIFIED"
  | "MISSING_IDENTIFIERS"
  | "MISSING_IDENTITY"
  | "AMBIGUOUS_IDENTITY"
  | "UNKNOWN_CLASSIFICATION"
  | "AMBIGUOUS_CLASSIFICATION"
  | "MISSING_COMPANY"
  | "AMBIGUOUS_COMPANY"
  /** Not verified: an ISIN the lookup found nothing for, whose name indicates no fund, cash, bond or derivative. */
  | "ASSUMED_COMPANY";

export type LookupStatus =
  | "NOT_NEEDED"
  | "NO_IDENTIFIERS"
  | "BUDGET_EXHAUSTED"
  | "ATTEMPTED"
  | "FAILED"
  /** The provider asked to pause, or recent failures put lookups on hold. */
  | "BACKOFF"
  /** The lookup cap of one refresh or the run time limit was reached. */
  | "LOOKUP_LIMIT"
  /** No stored answer exists yet; a later run looks it up. */
  | "NOT_RETRIEVED";

export interface InstrumentResolution {
  readonly source: CompositionInstrument;
  readonly state: ResolutionState;
  readonly reason: ResolutionReason;
  readonly instrument: Identifier | null;
  readonly classification: AssetType | null;
  readonly company: Identifier | null;
  readonly evidence: readonly InstrumentEvidence[];
  readonly lookupStatus: LookupStatus;
}

/** The same resolution with another lookup status, to name why no lookup was made. */
export const withLookupStatus = (r: InstrumentResolution, lookupStatus: LookupStatus): InstrumentResolution => ({
  ...r,
  lookupStatus,
});
