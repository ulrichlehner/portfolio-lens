// Port of io.portfoliolens.core.ComparisonDate: the day on which the portfolio and its yardsticks are compared (change
// comparison-date, design D2): the earliest of the valuation date and the newest price day of each yardstick. A
// yardstick whose newest price is more than MAX_STALENESS_DAYS days before the valuation date does not count.
import { MAX_STALENESS_DAYS } from "./benchmark_prices.ts";
import { daysBetween, isBefore } from "./dates.ts";

export function comparisonDate(
  valuationDate: string,
  benchmarkLastPriceDay: string | null,
  goldLastPriceDay: string | null,
): string {
  if (benchmarkLastPriceDay == null) return valuationDate;
  const days = [benchmarkLastPriceDay, goldLastPriceDay]
    .filter((d): d is string => d != null)
    .filter((d) => daysBetween(d, valuationDate) <= MAX_STALENESS_DAYS)
    .filter((d) => isBefore(d, valuationDate))
    .sort();
  return days[0] ?? valuationDate;
}
