// Port of io.portfoliolens.page.FundRows: rows of the fund table: one per held fund with its value, its share of the
// securities value, the number of companies it contributes and the part that was looked through. A held fund is a
// security that the look-through result classifies as a fund. A listed security that is not one is still unclassified.
//
// Port notes. Java sets of positions and identifiers are sets by reference (positions) and by text (`identifierKey`);
// the maps are keyed by `identifiersKey` of the fund.
import { Dec } from "../core/decimal.ts";
import { asCompositionInstrument } from "../core/held_instrument.ts";
import type { InstrumentResolution } from "../core/instrument_evidence.ts";
import { identifierKey, isDirect, type LookThroughResult } from "../core/look_through_result.ts";
import type { Position } from "../core/securities_valuation.ts";
import { identifiersKey } from "../core/session_composition_store.ts";
import { type FundStatus, NOT_AVAILABLE, shareText } from "./look_through_data_status.ts";
import { formatAmount, type Model } from "./look_through_view_presenter.ts";
import { Values } from "./values.ts";

export interface Row {
  readonly status: FundStatus;
  readonly value: Dec | null;
  readonly valueText: string;
  readonly shareText: string;
  readonly companies: number;
  readonly companiesText: string;
  readonly lookedThroughText: string;
}

const isFund = (resolution: InstrumentResolution | null): boolean => resolution?.state === "FUND";

/** An amount of a table cell: the currency stands in the column head. */
function plain(value: Dec, currency: string): string {
  return formatAmount(value, currency).replaceAll(currency, "").trim();
}

/** Held funds, largest value first; equal values by label. */
export function funds(result: LookThroughResult, company: Model, rows: readonly FundStatus[]): Row[] {
  const values = new Map<string, Set<Position>>();
  const companies = new Map<string, Set<string>>();
  for (const contribution of result.contributions) {
    if (!isFund(contribution.originResolution)) continue;
    const key = identifiersKey(asCompositionInstrument(contribution.origin.security).identifiers);
    if (!values.has(key)) values.set(key, new Set());
    values.get(key)!.add(contribution.origin);
    if (!companies.has(key)) companies.set(key, new Set());
    if (!isDirect(contribution) && contribution.category === "COMPANY" && contribution.resolution?.company != null) {
      companies.get(key)!.add(identifierKey(contribution.resolution.company));
    }
  }

  const currency = company.currencyCode;
  const denominator = company.denominator != null && company.denominator.amount > 0
    ? new Dec(company.denominator.amount)
    : null;
  return rows.filter((row) => values.has(identifiersKey(row.reference.fund.identifiers))).map((row): Row => {
    const key = identifiersKey(row.reference.fund.identifiers);
    const value = [...values.get(key)!].map((position) => new Dec(position.value.amount))
      .reduce((a, b) => a.plus(b), new Dec(0));
    const share = denominator == null ? null : value.div(denominator).toDecimalPlaces(6, Dec.ROUND_HALF_UP);
    const count = companies.get(key)!.size;
    return {
      status: row,
      value,
      valueText: plain(value, currency),
      shareText: share == null ? NOT_AVAILABLE : Values.Percent2.format(share.toNumber()),
      companies: count,
      companiesText: row.usableData ? String(count) : NOT_AVAILABLE,
      lookedThroughText: shareText(row, company.decomposedShares),
    };
  }).sort((a, b) =>
    b.value!.cmp(a.value!) ||
    (a.status.fundLabel < b.status.fundLabel ? -1 : a.status.fundLabel > b.status.fundLabel ? 1 : 0)
  );
}

/** Listed securities that are not held funds: their classification is still unknown, so they may turn out to be funds. */
export function unclassified(result: LookThroughResult, rows: readonly FundStatus[]): FundStatus[] {
  const held = new Set<string>();
  for (const contribution of result.contributions) {
    if (isFund(contribution.originResolution)) {
      held.add(identifiersKey(asCompositionInstrument(contribution.origin.security).identifiers));
    }
  }
  return rows.filter((row) => !held.has(identifiersKey(row.reference.fund.identifiers)));
}
