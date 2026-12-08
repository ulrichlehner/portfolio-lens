// Port of io.portfoliolens.core.ComparisonStart: the day on which the comparison since the first trade opens (change
// comparison-start, design D2): the first price day of the yardsticks when it is after the period's opening, so that
// the portfolio and every yardstick start from the same close.
import { isAfter, isBefore, maxDate } from "./dates.ts";

/**
 * The later opening, or null when the period opens on or after every first price day, or when no day is left to
 * compare. `goldFirstPriceDay` is null when gold is not compared or has no prices.
 */
export function comparisonStart(
  opening: string,
  closing: string,
  benchmarkFirstPriceDay: string | null,
  goldFirstPriceDay: string | null,
): string | null {
  if (benchmarkFirstPriceDay == null) return null;
  const start = goldFirstPriceDay == null ? benchmarkFirstPriceDay : maxDate(benchmarkFirstPriceDay, goldFirstPriceDay);
  return isAfter(start, opening) && isBefore(start, closing) ? start : null;
}
