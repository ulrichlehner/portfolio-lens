// Port of io.portfoliolens.core.InstrumentResolver: deterministic identifier-based resolution with at most one
// injected lookup per call. No network, retries, guessed mappings or persistence; the only assumption is the marked
// company assumption after an answered lookup. Identifier namespaces and values are exact, not fuzzy.
import type { CompositionInstrument } from "./composition_instrument.ts";
import {
  type Identifier,
  type InstrumentEvidence,
  type InstrumentResolution,
  ISIN,
  type LookupStatus,
  type ResolutionReason,
  sameIdentifier,
} from "./instrument_evidence.ts";
import type { AssetType } from "./instrument_kind.ts";
import { IoError } from "../http/io_error.ts";

const ISIN_PATTERN = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/;
const NON_ALPHANUMERIC = /[^A-Z0-9]+/;
/** Whole words or phrases of upper case words, separated by single spaces. */
const NON_COMPANY_WORDS = [
  "UCITS",
  "ETF",
  "ETFS",
  "ETC",
  "ETN",
  "ETNS",
  "FUND",
  "FUNDS",
  "FONDS",
  "SICAV",
  "OEIC",
  "TRUST UNIT",
  "TRUST UNITS",
  "LIQ",
  "LIQUIDITY",
  "MONEY MARKET",
  "MMF",
  "CASH",
  "COLLATERAL",
  "TREASURIES",
  "US TREASURY",
  "U S TREASURY",
  "UNITED STATES TREASURY",
  "TREASURY BILL",
  "TREASURY BILLS",
  "TREASURY NOTE",
  "TREASURY NOTES",
  "TREASURY BOND",
  "TREASURY BONDS",
  "T BILL",
  "T BILLS",
  "TBILL",
  "TBILLS",
  "BOND",
  "BONDS",
  "NOTE",
  "NOTES",
  "FUTURES",
  "FUT",
  "SWAP",
  "SWAPS",
  "OPTIONS",
  "FX",
  "FORWARD",
  "FORWARDS",
  "INDEX",
]; // deno-fmt-ignore

/** Returns verified evidence only, no name-only equivalence; throws IoError when the lookup fails. */
export type EvidenceLookup = (instrument: CompositionInstrument) => Promise<readonly InstrumentEvidence[]>;

/**
 * Resolves one instrument from the available evidence and, when identity, classification or company is missing and
 * `acquirePermit` admits it, one lookup.
 */
export async function resolve(
  source: CompositionInstrument,
  available: readonly InstrumentEvidence[],
  lookup: EvidenceLookup,
  acquirePermit: () => boolean,
): Promise<InstrumentResolution> {
  const evidence = [...available];
  const initial = evaluate(source, evidence, "NOT_NEEDED");
  if (initial.reason === "MISSING_IDENTIFIERS") return evaluate(source, evidence, "NO_IDENTIFIERS");
  if (!["MISSING_IDENTITY", "UNKNOWN_CLASSIFICATION", "MISSING_COMPANY"].includes(initial.reason)) return initial;
  if (!acquirePermit()) return evaluate(source, evidence, "BUDGET_EXHAUSTED");
  try {
    evidence.push(...await lookup(source));
    return assumeCompany(evaluate(source, evidence, "ATTEMPTED"));
  } catch (e) {
    // keep usable evidence; provider payloads never go into errors
    if (e instanceof IoError) return evaluate(source, evidence, "FAILED");
    throw e;
  }
}

/**
 * The same as {@link resolve} for a lookup that answers at once, such as a classification answer already known: the
 * Java resolver is synchronous, the port's is a promise only because a lookup may take a request.
 */
export function resolveKnown(
  source: CompositionInstrument,
  available: readonly InstrumentEvidence[],
  lookup: EvidenceLookupSync,
  acquirePermit: () => boolean,
): InstrumentResolution {
  const evidence = [...available];
  const initial = evaluate(source, evidence, "NOT_NEEDED");
  if (initial.reason === "MISSING_IDENTIFIERS") return evaluate(source, evidence, "NO_IDENTIFIERS");
  if (!["MISSING_IDENTITY", "UNKNOWN_CLASSIFICATION", "MISSING_COMPANY"].includes(initial.reason)) return initial;
  if (!acquirePermit()) return evaluate(source, evidence, "BUDGET_EXHAUSTED");
  try {
    evidence.push(...lookup(source));
    return assumeCompany(evaluate(source, evidence, "ATTEMPTED"));
  } catch (e) {
    if (e instanceof IoError) return evaluate(source, evidence, "FAILED");
    throw e;
  }
}

/** A lookup that answers at once. */
export type EvidenceLookupSync = (instrument: CompositionInstrument) => readonly InstrumentEvidence[];

const usable = ([k, v]: [string, string]) => k.trim() !== "" && v.trim() !== "";

/** Distinct values in the order first seen. */
function distinct<T>(values: readonly T[], same: (a: T, b: T) => boolean): T[] {
  const out: T[] = [];
  for (const v of values) if (!out.some((o) => same(o, v))) out.push(v);
  return out;
}

function evaluate(
  source: CompositionInstrument,
  available: readonly InstrumentEvidence[],
  status: LookupStatus,
): InstrumentResolution {
  const ids = source.identifiers;
  const matching = available.filter((item) =>
    Object.entries(item.identifiers).some((entry) =>
      usable(entry) && Object.hasOwn(ids, entry[0]) && entry[1] === ids[entry[0]]
    )
  );
  if (!Object.entries(ids).some(usable)) return unresolved(source, matching, "MISSING_IDENTIFIERS", status);
  if (matching.length === 0) return unresolved(source, matching, "MISSING_IDENTITY", status);
  const identities = distinct(matching.map((item) => item.identity.value), sameIdentifier);
  const conflictingAlias = matching.some((item) =>
    Object.entries(item.identifiers).some(([k, v]) => Object.hasOwn(ids, k) && v !== ids[k])
  );
  if (identities.length !== 1 || conflictingAlias) return unresolved(source, matching, "AMBIGUOUS_IDENTITY", status);
  const types = distinct(
    matching.flatMap((item) => (item.classification == null ? [] : [item.classification.value])),
    (a: AssetType, b: AssetType) => a === b,
  );
  if (types.length !== 1) {
    return {
      source,
      state: "UNRESOLVED",
      reason: types.length === 0 ? "UNKNOWN_CLASSIFICATION" : "AMBIGUOUS_CLASSIFICATION",
      instrument: identities[0],
      classification: null,
      company: null,
      evidence: matching,
      lookupStatus: status,
    };
  }
  const type = types[0];
  const companies = distinct(
    matching.flatMap((item) => (item.company == null ? [] : [item.company.value])),
    sameIdentifier,
  );
  const equity = type === "EQUITY" || type === "DEPOSITARY_RECEIPT";
  let state: InstrumentResolution["state"] = type === "FUND" ? "FUND" : "CASH_OR_OTHER";
  let reason: ResolutionReason = "VERIFIED";
  if (equity) {
    state = companies.length === 1 ? "GROUPED_EQUITY" : "UNGROUPED_EQUITY";
    reason = companies.length === 1 ? "VERIFIED" : companies.length === 0 ? "MISSING_COMPANY" : "AMBIGUOUS_COMPANY";
  }
  return {
    source,
    state,
    reason,
    instrument: identities[0],
    classification: type,
    company: equity && companies.length === 1 ? companies[0] : null,
    evidence: matching,
    lookupStatus: status,
  };
}

/**
 * Most constituents without any classification answer are ordinary listed shares. One with an ISIN whose lookup found
 * no classification is assumed to be a company, keyed by its ISIN, unless its name indicates a non-company
 * instrument. The assumption is marked by its reason and never counts as verified.
 */
function assumeCompany(resolution: InstrumentResolution): InstrumentResolution {
  if (
    resolution.state !== "UNRESOLVED" ||
    (resolution.reason !== "MISSING_IDENTITY" && resolution.reason !== "UNKNOWN_CLASSIFICATION")
  ) return resolution;
  const source = resolution.source;
  const isin = source.identifiers[ISIN];
  if (isin == null || !ISIN_PATTERN.test(isin.trim()) || indicatesNonCompany(source.label)) return resolution;
  const company: Identifier = { namespace: ISIN, value: isin.trim() };
  return {
    ...resolution,
    state: "GROUPED_EQUITY",
    reason: "ASSUMED_COMPANY",
    instrument: resolution.instrument ?? company,
    classification: "EQUITY",
    company,
  };
}

/**
 * True when the name contains a whole word or phrase of a fund, cash, money market, bond or derivative position. Words
 * that also occur in names of listed companies are left out or only matched as phrases.
 */
export function indicatesNonCompany(name: string | null): boolean {
  if (name == null || name.trim() === "") return false;
  const words = " " + name.toUpperCase().trim().split(NON_ALPHANUMERIC).join(" ") + " ";
  return NON_COMPANY_WORDS.some((word) => words.includes(" " + word + " "));
}

function unresolved(
  source: CompositionInstrument,
  evidence: readonly InstrumentEvidence[],
  reason: ResolutionReason,
  status: LookupStatus,
): InstrumentResolution {
  return {
    source,
    state: "UNRESOLVED",
    reason,
    instrument: null,
    classification: null,
    company: null,
    evidence,
    lookupStatus: status,
  };
}
