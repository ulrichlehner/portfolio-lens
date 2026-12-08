// Port of io.portfoliolens.core.FundOverlap: the pairwise overlap of the decomposed funds of a result: the sum, over
// the companies held by both funds, of the smaller of the two fund weights. The weight of a company in a fund is the
// value that the company receives through that held fund, nested funds included, divided by the value of the held
// fund. The contributions are exact products of the validated weights, so this equals the sum of the validated weights
// along all paths. Value that stays unresolved (shortfall, unclassified rows) is not a company and does not count, so
// every weight is a share of the whole fund. A held fund without usable composition is excluded.
import { Dec, DECIMAL128 } from "./decimal.ts";
import type { HeldInstrument } from "./held_instrument.ts";
import type { Identifier } from "./instrument_evidence.ts";
import { identifierKey, isDirect, type LookThroughResult } from "./look_through_result.ts";
import type { Position } from "./securities_valuation.ts";

/** A decomposed fund as held; the value is its share of the valued subset. */
export interface Fund {
  readonly security: HeldInstrument;
  readonly name: string;
  readonly value: Dec;
}

/** A company held by both funds, with its weight in each and the smaller of the two. */
export interface SharedCompany {
  readonly identity: Identifier;
  readonly label: string;
  readonly firstWeight: Dec;
  readonly secondWeight: Dec;
  readonly overlap: Dec;
}

/** The overlap of two funds; shared companies are ordered by overlap, largest first. */
export interface Pair {
  readonly first: Fund;
  readonly second: Fund;
  readonly overlap: Dec;
  readonly shared: readonly SharedCompany[];
}

export const sharedCount = (pair: Pair) => pair.shared.length;

interface Holding {
  readonly security: HeldInstrument;
  readonly positions: Set<Position>;
  /** The weight of each company, by identifier key, in the order of first occurrence. */
  readonly weights: Map<string, { identity: Identifier; amount: Dec }>;
  readonly labels: Map<string, string>;
  decomposed: boolean;
  fund: boolean;
}

const pairKey = (first: number, second: number) => `${Math.min(first, second)}:${Math.max(first, second)}`;

export class FundOverlap {
  readonly #funds: readonly Fund[];
  readonly #excluded: readonly HeldInstrument[];
  readonly #pairs: ReadonlyMap<string, Pair>;
  /** The uuids of the held funds without companies. */
  readonly #withoutCompanies: ReadonlySet<string>;

  private constructor(
    funds: readonly Fund[],
    excluded: readonly HeldInstrument[],
    pairs: ReadonlyMap<string, Pair>,
    withoutCompanies: ReadonlySet<string>,
  ) {
    this.#funds = [...funds];
    this.#excluded = [...excluded];
    this.#pairs = pairs;
    this.#withoutCompanies = new Set(withoutCompanies);
  }

  /**
   * Whether no company of the fund could be identified, so that its overlap with any other fund is not a measure but
   * the absence of one.
   */
  withoutCompanies(fund: HeldInstrument): boolean {
    return this.#withoutCompanies.has(fund.uuid);
  }

  static of(result: LookThroughResult): FundOverlap {
    const holdings = new Map<string, Holding>();
    for (const contribution of result.contributions) {
      const security = contribution.origin.security;
      let holding = holdings.get(security.uuid);
      if (holding == null) {
        holding = {
          security,
          positions: new Set(),
          weights: new Map(),
          labels: new Map(),
          decomposed: false,
          fund: false,
        };
        holdings.set(security.uuid, holding);
      }
      holding.positions.add(contribution.origin);
      holding.fund ||= contribution.originResolution?.state === "FUND";
      if (isDirect(contribution)) continue;
      holding.decomposed = true;
      if (contribution.category === "COMPANY") {
        // listings of one legal entity overlap as one company (change merge-share-classes)
        const company = result.companyOf(contribution);
        const key = identifierKey(company);
        const known = holding.weights.get(key);
        if (known == null) holding.weights.set(key, { identity: company, amount: contribution.value });
        else known.amount = known.amount.plus(contribution.value);
        const own = contribution.resolution!.company!;
        if (contribution.instrument.label.trim() !== "") {
          if (identifierKey(own) === key) holding.labels.set(key, contribution.instrument.label);
          else if (!holding.labels.has(key)) holding.labels.set(key, contribution.instrument.label);
        }
      }
    }

    const funds: Fund[] = [];
    const weights: Map<string, { identity: Identifier; amount: Dec }>[] = [];
    const labels: Map<string, string>[] = [];
    const excluded: HeldInstrument[] = [];
    const noCompanies = new Set<string>();
    for (const [uuid, holding] of holdings) {
      if (!holding.decomposed) {
        if (holding.fund) excluded.push(holding.security);
        continue;
      }
      const value = [...holding.positions].reduce((sum, position) => sum.plus(position.value.amount), new Dec(0));
      if (value.lte(0)) continue;
      const fractions = new Map<string, { identity: Identifier; amount: Dec }>();
      for (const [key, company] of holding.weights) {
        fractions.set(key, { identity: company.identity, amount: new Dec(new DECIMAL128(company.amount).div(value)) });
      }
      if (fractions.size === 0) noCompanies.add(uuid);
      funds.push({ security: holding.security, name: holding.security.name, value });
      weights.push(fractions);
      labels.push(holding.labels);
    }

    // largest held fund first
    const order = funds.map((_, index) => index).sort((a, b) => funds[b].value.cmp(funds[a].value));
    const sortedFunds = order.map((index) => funds[index]);
    const sortedWeights = order.map((index) => weights[index]);
    const sortedLabels = order.map((index) => labels[index]);

    const pairs = new Map<string, Pair>();
    for (let ii = 0; ii < sortedFunds.length; ii++) {
      for (let jj = ii + 1; jj < sortedFunds.length; jj++) {
        const shared: SharedCompany[] = [];
        let total = new Dec(0);
        for (const [key, entry] of sortedWeights[ii]) {
          const other = sortedWeights[jj].get(key);
          if (other == null) continue;
          const overlap = Dec.min(entry.amount, other.amount);
          const label = sortedLabels[ii].get(key) ?? sortedLabels[jj].get(key) ?? entry.identity.value;
          shared.push({
            identity: entry.identity,
            label,
            firstWeight: entry.amount,
            secondWeight: other.amount,
            overlap,
          });
          total = total.plus(overlap);
        }
        // stable: equal overlaps keep the order of the first fund's composition
        shared.sort((a, b) => b.overlap.cmp(a.overlap));
        pairs.set(pairKey(ii, jj), { first: sortedFunds[ii], second: sortedFunds[jj], overlap: total, shared });
      }
    }
    return new FundOverlap(sortedFunds, excluded, pairs, noCompanies);
  }

  /** The decomposed funds, the largest held fund first. */
  get funds(): readonly Fund[] {
    return this.#funds;
  }

  /** Held funds without usable composition; they are not part of the overlap. */
  get excluded(): readonly HeldInstrument[] {
    return this.#excluded;
  }

  /** The overlap of two different funds by their index in `funds`; symmetric. */
  pair(first: number, second: number): Pair {
    if (first === second) throw new RangeError("a fund has no overlap with itself");
    return this.#pairs.get(pairKey(first, second))!;
  }
}
