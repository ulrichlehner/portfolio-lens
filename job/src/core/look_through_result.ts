// Ports of io.portfoliolens.core.LookThroughContribution and LookThroughResult: the exact allocations of the valued
// subset. Reconciliation is not proof of complete economic coverage. Valuation exclusions and composition/identity
// evidence stay inspectable; freshness is independent. No percentage is inferred when the selected positive-securities
// denominator is unknown or zero. Java maps keyed by records are keyed by text here: `identifierKey` for an
// identifier, `instrumentKey` for a source instrument.
import type { CompositionProvenance } from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import type { ValidationResult } from "./composition_validator.ts";
import { Dec } from "./decimal.ts";
import type { Identifier, InstrumentResolution } from "./instrument_evidence.ts";
import type { Money } from "./money.ts";
import type { Position, SecuritiesValuation } from "./securities_valuation.ts";

/** The key of an identifier in maps, standing for the record equality of the Java code. */
export const identifierKey = (identifier: Identifier) => JSON.stringify([identifier.namespace, identifier.value]);

/** The key of a source instrument in maps: its label and its identifiers, sorted by key. */
export const instrumentKey = (instrument: CompositionInstrument) =>
  JSON.stringify([
    instrument.label,
    Object.entries(instrument.identifiers).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  ]);

export type Category =
  | "COMPANY"
  | "UNGROUPED_EQUITY"
  | "CASH_OR_OTHER"
  | "UNRESOLVED"
  /** A provider-supplied fund position whose allocation semantics are not verified. Shown for transparency, never counted as validated coverage. */
  | "UNVERIFIED_HOLDING"
  /** The negative net cash of a fund's composition (its rows without an identifier). Always negative; never a company or cash or other assets. */
  | "NET_CASH";

/** The categories in the order of the Java enum. */
export const CATEGORIES: readonly Category[] = [
  "COMPANY",
  "UNGROUPED_EQUITY",
  "CASH_OR_OTHER",
  "UNRESOLVED",
  "UNVERIFIED_HOLDING",
  "NET_CASH",
];

export type Reason =
  | "CLASSIFIED"
  | "MISSING_RESOLUTION"
  | "UNRESOLVED_INSTRUMENT"
  | "MISSING_COMPOSITION"
  | "UNUSABLE_COMPOSITION"
  | "COMPOSITION_IDENTITY_MISMATCH"
  | "NAV_SHORTFALL"
  | "CYCLE"
  | "DEPTH_LIMIT"
  /** Arithmetic-usable provider weights without verified semantics. */
  | "PROVIDER_WEIGHT_UNVERIFIED"
  /** The fund's net cash from its rows without an identifier. */
  | "NET_CASH_OF_FUNDS";

/** Source occurrence indices preserve even identical legitimate rows. */
export interface Edge {
  readonly composition: ValidationResult;
  readonly sourceIndex: number;
  readonly weight: Dec;
  readonly resolution: InstrumentResolution | null;
}

export const edgeProvenance = (edge: Edge): CompositionProvenance => edge.composition.source.provenance;

/** A terminal allocation, in exact reporting-currency minor units, before display rounding. */
export interface LookThroughContribution {
  readonly origin: Position;
  readonly originResolution: InstrumentResolution | null;
  readonly instrument: CompositionInstrument;
  readonly resolution: InstrumentResolution | null;
  readonly path: readonly Edge[];
  readonly value: Dec;
  readonly category: Category;
  readonly reason: Reason;
  readonly composition: ValidationResult | null;
}

export const isDirect = (contribution: LookThroughContribution) => contribution.path.length === 0;

/**
 * `listings` the identifiers counted as this company, its own first: more than one where the register links several
 * listings to one legal entity (change merge-share-classes).
 */
export interface Company {
  readonly identity: Identifier;
  readonly direct: Dec;
  readonly indirect: Dec;
  readonly contributions: readonly LookThroughContribution[];
  readonly listings: readonly Identifier[];
}

/** A company; a RangeError (IllegalArgumentException) where the listings do not start with the identity. */
export function company(
  identity: Identifier,
  direct: Dec,
  indirect: Dec,
  contributions: readonly LookThroughContribution[],
  listings: readonly Identifier[] = [identity],
): Company {
  if (listings.length === 0 || identifierKey(listings[0]) !== identifierKey(identity)) {
    throw new RangeError("listings must start with the identity");
  }
  return { identity, direct, indirect, contributions: [...contributions], listings: [...listings] };
}

export const companyTotal = (c: Company) => c.direct.plus(c.indirect);

/** The name of a listing: the first instrument label of its contributions, else its identifier. */
export function listingLabel(c: Company, listing: Identifier): string {
  const key = identifierKey(listing);
  for (const row of c.contributions) {
    if (
      row.resolution?.company != null && identifierKey(row.resolution.company) === key &&
      row.instrument.label.trim() !== ""
    ) {
      return row.instrument.label;
    }
  }
  return listing.value;
}

/** The company's name, from its own listing (the largest of a merged company). */
export const companyLabel = (c: Company) => listingLabel(c, c.identity);

/** The company a contribution counts for in its own listing; throws where it is not a company contribution. */
function ownCompany(contribution: LookThroughContribution): Identifier {
  return contribution.resolution!.company!;
}

export class LookThroughResult {
  readonly #valuation: SecuritiesValuation;
  readonly #contributions: readonly LookThroughContribution[];
  readonly #companies: readonly Company[];
  /** The identity each listing counts under, where it is not its own, by identifier key. */
  readonly #canonical: ReadonlyMap<string, Identifier>;

  constructor(
    valuation: SecuritiesValuation,
    contributions: readonly LookThroughContribution[],
    canonical: ReadonlyMap<string, Identifier> = new Map(),
  ) {
    this.#valuation = valuation;
    this.#contributions = [...contributions];
    this.#canonical = new Map(canonical);
    const grouped = new Map<
      string,
      { identity: Identifier; rows: LookThroughContribution[]; listings: Identifier[] }
    >();
    for (const contribution of contributions) {
      if (contribution.category === "COMPANY") {
        const own = ownCompany(contribution);
        const identity = canonical.get(identifierKey(own)) ?? own;
        const key = identifierKey(identity);
        let group = grouped.get(key);
        if (group == null) {
          group = { identity, rows: [], listings: [identity] };
          grouped.set(key, group);
        }
        group.rows.push(contribution);
        if (!group.listings.some((l) => identifierKey(l) === identifierKey(own))) group.listings.push(own);
      }
    }
    this.#companies = [...grouped.values()].map((group) => {
      let direct = new Dec(0);
      let indirect = new Dec(0);
      for (const row of group.rows) {
        if (isDirect(row)) direct = direct.plus(row.value);
        else indirect = indirect.plus(row.value);
      }
      return company(group.identity, direct, indirect, group.rows, group.listings);
    });
    if (!this.total().eq(new Dec(valuation.valuedSubset.amount))) throw new RangeError("does not reconcile");
  }

  /**
   * This result with the companies whose identities share a legal entity identifier counted as one, under the member
   * with the largest total, ties by identifier (change merge-share-classes, design D1, D3). Only the grouping changes:
   * the contributions, totals and denominator stay the same. Without a shared identifier the result is returned as it
   * is. `entities` holds the legal entity identifier of each identity the register knows, by identifier key.
   */
  merged(entities: ReadonlyMap<string, string>): LookThroughResult {
    const byEntity = new Map<string, Company[]>();
    for (const c of this.#companies) {
      const entity = entities.get(identifierKey(c.identity));
      if (entity != null) {
        const members = byEntity.get(entity);
        if (members == null) byEntity.set(entity, [c]);
        else members.push(c);
      }
    }
    const canonical = new Map<string, Identifier>();
    for (const members of byEntity.values()) {
      if (members.length < 2) continue;
      const lead = [...members].sort((a, b) =>
        companyTotal(b).cmp(companyTotal(a)) ||
        compareText(a.identity.value, b.identity.value) ||
        compareText(a.identity.namespace, b.identity.namespace)
      )[0];
      for (const member of members) {
        if (member !== lead) canonical.set(identifierKey(member.identity), lead.identity);
      }
    }
    return canonical.size === 0 ? this : new LookThroughResult(this.#valuation, this.#contributions, canonical);
  }

  /** The company a company contribution counts for: its own identity, or the lead of its merged company. */
  companyOf(contribution: LookThroughContribution): Identifier {
    const own = ownCompany(contribution);
    return this.#canonical.get(identifierKey(own)) ?? own;
  }

  get valuation(): SecuritiesValuation {
    return this.#valuation;
  }

  denominator(): Money | null {
    return this.#valuation.denominator();
  }

  /** Depth-first source order, with each snapshot's residual following its rows. */
  get contributions(): readonly LookThroughContribution[] {
    return this.#contributions;
  }

  /** First occurrence order; identifiers, never labels, define company groups. */
  get companies(): readonly Company[] {
    return this.#companies;
  }

  value(category: Category): Dec {
    return this.#contributions.filter((row) => row.category === category)
      .reduce((sum, row) => sum.plus(row.value), new Dec(0));
  }

  total(): Dec {
    return this.#contributions.reduce((sum, row) => sum.plus(row.value), new Dec(0));
  }
}

/** String.compareTo: by UTF-16 code unit. */
const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
