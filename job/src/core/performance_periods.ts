// Port of io.portfoliolens.core.PerformancePeriods: the fixed periods of the performance view and their dates. Every
// period closes at the holdings valuation date and opens at the end of the day before it starts.
import { dateOf, isBefore, minusYears, plusDays, yearOf } from "./dates.ts";

export type PeriodKind =
  | "YEAR_TO_DATE"
  | "ONE_YEAR"
  | "TWO_YEARS"
  | "THREE_YEARS"
  | "FIVE_YEARS"
  | "TEN_YEARS"
  | "SINCE_FIRST_TRADE";

export const PERIOD_KINDS: readonly PeriodKind[] = [
  "YEAR_TO_DATE",
  "ONE_YEAR",
  "TWO_YEARS",
  "THREE_YEARS",
  "FIVE_YEARS",
  "TEN_YEARS",
  "SINCE_FIRST_TRADE",
];

/** A period; it opens at the end of `opening`; `available` is false when it would start before the first trade. */
export interface Period {
  readonly kind: PeriodKind;
  readonly opening: string;
  readonly closing: string;
  readonly available: boolean;
}

/** The seven periods in display order, or none for a file without trades (change more-periods, D1). */
export function periodsOf(valuationDate: string, firstTrade: string | null): Period[] {
  if (firstTrade == null) return [];
  const dayBeforeFirst = plusDays(firstTrade, -1);
  const period = (kind: PeriodKind, opening: string): Period => ({
    kind,
    opening,
    closing: valuationDate,
    // a period that opens before the day before the first trade would start before the first trade
    available: !isBefore(opening, dayBeforeFirst) && isBefore(opening, valuationDate),
  });
  return [
    period("YEAR_TO_DATE", dateOf(yearOf(valuationDate) - 1, 12, 31)),
    period("ONE_YEAR", minusYears(valuationDate, 1)),
    period("TWO_YEARS", minusYears(valuationDate, 2)),
    period("THREE_YEARS", minusYears(valuationDate, 3)),
    period("FIVE_YEARS", minusYears(valuationDate, 5)),
    period("TEN_YEARS", minusYears(valuationDate, 10)),
    period("SINCE_FIRST_TRADE", dayBeforeFirst),
  ];
}
