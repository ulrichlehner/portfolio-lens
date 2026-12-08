// Port of io.portfoliolens.page.DataQuality: the data quality warning: whether something needs the reader's attention
// and the short text of the first problem. Compositions whose weights are not validated are always present and never
// raise attention by themselves; they are explained in the data quality section instead.
import { Dec } from "../core/decimal.ts";
import { type FundStatus, NOT_AVAILABLE, type StatusKind } from "./look_through_data_status.ts";
import type { Model } from "./look_through_view_presenter.ts";
import { format } from "./message_format.ts";
import * as Texts from "./texts.ts";

/**
 * `attention`: true when one of the problems exists. `problemText`: the first problem in this order: a failed lookup,
 * a rejected composition, a held fund without usable composition, a security without valuation, a value that stays
 * unresolved; an unresolved value below 1% of the securities value is a note with `attention` false.
 */
export interface DataQuality {
  readonly attention: boolean;
  readonly problemText: string | null;
}

/** An unresolved value below this share of the securities value is a note without the warning marker. */
export const NOTE_BELOW = new Dec("0.01");

const problem = (text: string): DataQuality => ({ attention: true, problemText: text });

const LOOKUP_FAILURES: readonly StatusKind[] = [
  "FAILED",
  "MALFORMED",
  "RETAINED_AFTER_FAILURE",
  "KEY_REJECTED",
  "NO_ACCESS",
];

const REJECTIONS: readonly StatusKind[] = [
  "REJECTED_NEGATIVE_WEIGHT",
  "REJECTED_NET_CASH_BEYOND_LIMIT",
  "REJECTED_TOTAL_ABOVE_ONE",
  "REJECTED_INVALID_WEIGHT",
  "REJECTED",
];

/**
 * `rows`: the listed status rows of the funds; empty when funds are not looked up, for example without a key or
 * without confirmed local storage. `company`: the company model, which tells how many held funds have no usable
 * composition, whether a security has no valuation and whether value stays unresolved.
 */
export function dataQualityOf(rows: readonly FundStatus[], company: Model): DataQuality {
  const failed = rows.filter((row) => LOOKUP_FAILURES.includes(row.kind)).length;
  if (failed > 0) return problem(format(Texts.LensQualityLookupFailed, failed));

  const rejected = rows.filter((row) => REJECTIONS.includes(row.kind)).length;
  if (rejected > 0) return problem(format(Texts.LensQualityRejected, rejected));

  const summary = company.summary;
  // a fund counts as decomposed when it has any usable composition, unvalidated weights included
  const withoutComposition = summary.heldFunds - summary.decomposedFunds;
  if (withoutComposition > 0) return problem(format(Texts.LensQualityNoComposition, withoutComposition));

  if (summary.valuationProblem) return problem(Texts.LensQualityNoValuation);

  if (!summary.unresolvedValue.isZero()) {
    const text = format(Texts.LensQualityUnresolved, summary.unresolvedText ?? NOT_AVAILABLE);
    // a small remainder is a note, not a warning (change page-clarity, design D13)
    const denominator = company.denominator;
    const share = denominator != null && denominator.amount > 0
      ? summary.unresolvedValue.div(denominator.amount).toDecimalPlaces(6, Dec.ROUND_HALF_UP)
      : null;
    return share != null && share.lt(NOTE_BELOW) ? { attention: false, problemText: text } : problem(text);
  }

  return { attention: false, problemText: null };
}
