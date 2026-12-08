// Port of io.portfoliolens.core.LookThroughEngine: deterministic calculation over precomputed evidence, with no
// lookup, SWT or portfolio mutation. Supply one selected source/vintage per verified fund ID; snapshots are never
// blended. Resolutions must come from evidence-backed resolution, not name matching. A provenance fund must resolve to
// its map key. Eight composition edges are permitted on each path: a leaf at edge eight is usable, but a fund there
// cannot be expanded to edge nine. Cycles are path-local. Verified compositions are expanded recursively.
// Arithmetic-usable sources with unverified allocation semantics are expanded one level only and produce
// UNVERIFIED_HOLDING rows; they are displayed for transparency but never count as validated coverage and are never
// traversed further. The maps are keyed as the Java maps are by record equality: owned resolutions by the uuid of the
// held instrument, resolutions by `instrumentKey`, compositions by `identifierKey`.
import type { FundComposition } from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import {
  isUsable as isUsableResult,
  validate,
  validateArithmetic,
  type ValidationResult,
} from "./composition_validator.ts";
import { Dec } from "./decimal.ts";
import type { Identifier, InstrumentResolution } from "./instrument_evidence.ts";
import {
  type Category,
  type Edge,
  identifierKey,
  instrumentKey,
  type LookThroughContribution,
  LookThroughResult,
  type Reason,
} from "./look_through_result.ts";
import type { Position, SecuritiesValuation } from "./securities_valuation.ts";

export const MAX_COMPOSITION_EDGES = 8;

/** Label of the net cash contribution; never the label of a source row. */
export const NET_CASH_LABEL = "Net cash";

/**
 * `compositions` verified sources, expanded recursively; `unverifiedCompositions` arithmetic-usable sources without
 * verified semantics, expanded one level and labelled unverified.
 */
export function calculate(
  valuation: SecuritiesValuation,
  ownedResolutions: ReadonlyMap<string, InstrumentResolution>,
  resolutions: ReadonlyMap<string, InstrumentResolution>,
  compositions: ReadonlyMap<string, FundComposition>,
  unverifiedCompositions: ReadonlyMap<string, FundComposition> = new Map(),
): LookThroughResult {
  const traversal = new Traversal(resolutions, compositions, unverifiedCompositions);
  for (const position of valuation.positions) {
    const resolution = ownedResolutions.get(position.security.uuid) ?? null;
    const instrument = resolution?.source ?? { label: position.security.name, identifiers: {} };
    traversal.visit(position, resolution, instrument, resolution, new Dec(position.value.amount), [], new Set());
  }
  return new LookThroughResult(valuation, traversal.contributions);
}

const sameIdentifiers = (a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) => {
  const left = Object.entries(a);
  return left.length === Object.keys(b).length &&
    left.every(([key, value]) => Object.hasOwn(b, key) && b[key] === value);
};

class Traversal {
  readonly contributions: LookThroughContribution[] = [];
  readonly #validations = new Map<string, ValidationResult>();

  constructor(
    readonly resolutions: ReadonlyMap<string, InstrumentResolution>,
    readonly compositions: ReadonlyMap<string, FundComposition>,
    readonly unverifiedCompositions: ReadonlyMap<string, FundComposition>,
  ) {}

  visit(
    origin: Position,
    originResolution: InstrumentResolution | null,
    instrument: CompositionInstrument,
    resolution: InstrumentResolution | null,
    value: Dec,
    path: readonly Edge[],
    ancestors: ReadonlySet<string>,
  ): void {
    if (resolution == null) {
      this.#add(
        origin,
        originResolution,
        instrument,
        resolution,
        value,
        path,
        "UNRESOLVED",
        "MISSING_RESOLUTION",
        null,
      );
      return;
    }
    if (resolution.state !== "FUND") {
      let category: Category;
      switch (resolution.state) {
        case "GROUPED_EQUITY":
          category = "COMPANY";
          break;
        case "UNGROUPED_EQUITY":
          category = "UNGROUPED_EQUITY";
          break;
        case "CASH_OR_OTHER":
          category = "CASH_OR_OTHER";
          break;
        default:
          category = "UNRESOLVED";
      }
      this.#add(
        origin,
        originResolution,
        instrument,
        resolution,
        value,
        path,
        category,
        category === "UNRESOLVED" ? "UNRESOLVED_INSTRUMENT" : "CLASSIFIED",
        null,
      );
      return;
    }

    const identity = resolution.instrument!;
    const key = identifierKey(identity);
    let failure: Reason | null = null;
    let validation: ValidationResult | null = null;
    let verified = false;
    if (ancestors.has(key)) failure = "CYCLE";
    else if (path.length >= MAX_COMPOSITION_EDGES) failure = "DEPTH_LIMIT";
    else if (this.compositions.has(key) || this.unverifiedCompositions.has(key)) {
      verified = this.compositions.has(key);
      const composition = (verified ? this.compositions.get(key) : this.unverifiedCompositions.get(key))!;
      if (
        !verified &&
        (composition.exposureBasis === "SYNTHETIC_COLLATERAL" || composition.exposureBasis === "DERIVATIVE_EXPOSURE")
      ) {
        // Synthetic or derivative exposure is never expanded as if it
        // were physical holdings, even when weights are arithmetic.
        failure = "UNUSABLE_COMPOSITION";
      } else {
        let cached = this.#validations.get(key);
        if (cached == null) {
          cached = verified ? validate(composition) : validateArithmetic(composition);
          this.#validations.set(key, cached);
        }
        validation = cached;
        if (!this.#provenanceMatches(composition, verified, instrument, identity)) {
          failure = "COMPOSITION_IDENTITY_MISMATCH";
        } else if (!isUsableResult(validation)) failure = "UNUSABLE_COMPOSITION";
      }
    } else failure = "MISSING_COMPOSITION";

    if (failure != null) {
      this.#add(origin, originResolution, instrument, resolution, value, path, "UNRESOLVED", failure, validation);
      return;
    }

    const validated = validation!;
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(key);
    for (const row of validated.rows) {
      const child = row.source.instrument;
      const childResolution = this.resolutions.get(instrumentKey(child)) ?? null;
      const nextPath = [...path, {
        composition: validated,
        sourceIndex: row.sourceIndex,
        weight: row.weight,
        resolution: childResolution,
      }];
      this.visit(origin, originResolution, child, childResolution, value.mul(row.weight), nextPath, nextAncestors);
    }
    // The fund's negative net cash keeps the holding reconciled: the
    // identified rows sum to more than one by exactly this amount.
    if (validated.netCash != null) {
      const netCash = validated.netCash;
      const nextPath = [...path, {
        composition: validated,
        sourceIndex: netCash.sourceIndex,
        weight: netCash.weight,
        resolution: null,
      }];
      this.#add(
        origin,
        originResolution,
        { label: NET_CASH_LABEL, identifiers: {} },
        null,
        value.mul(netCash.weight),
        nextPath,
        "NET_CASH",
        "NET_CASH_OF_FUNDS",
        null,
      );
    }
    const shortfall = validated.shortfall!;
    if (shortfall.gt(0)) {
      this.#add(
        origin,
        originResolution,
        instrument,
        resolution,
        value.mul(shortfall),
        path,
        "UNRESOLVED",
        "NAV_SHORTFALL",
        validation,
      );
    }
  }

  /**
   * A verified source must resolve through its provenance fund to the same instrument. An unverified source is
   * matched by its own fund identifiers: it is the identifier that the provider answered.
   */
  #provenanceMatches(
    composition: FundComposition,
    verified: boolean,
    instrument: CompositionInstrument,
    identity: Identifier,
  ): boolean {
    if (!verified) return sameIdentifiers(composition.provenance.fund.identifiers, instrument.identifiers);
    const fund = this.resolutions.get(instrumentKey(composition.provenance.fund));
    return fund != null && fund.state === "FUND" && fund.instrument != null &&
      identifierKey(fund.instrument) === identifierKey(identity);
  }

  #add(
    origin: Position,
    originResolution: InstrumentResolution | null,
    instrument: CompositionInstrument,
    resolution: InstrumentResolution | null,
    value: Dec,
    path: readonly Edge[],
    category: Category,
    reason: Reason,
    composition: ValidationResult | null,
  ): void {
    this.contributions.push({
      origin,
      originResolution,
      instrument,
      resolution,
      path: [...path],
      value,
      category,
      reason,
      composition,
    });
  }
}
