// Port of io.portfoliolens.core.ComparisonDate: the day on which the portfolio and its yardsticks are compared (change
// comparison-date, design D2): the earliest of the valuation date and the newest usable price day of each yardstick. The
// benchmark counts however old its prices are, so a provider that stops answering does not end the comparison; gold
// more than MAX_STALENESS_DAYS days behind it does not count (change keep-comparison-with-old-prices, D1).
import { MAX_STALENESS_DAYS } from "./benchmark_prices.ts";
import { daysBetween, isBefore, minDate } from "./dates.ts";

export function comparisonDate(
  valuationDate: string,
  benchmarkLastPriceDay: string | null,
  goldLastPriceDay: string | null,
): string {
  if (benchmarkLastPriceDay == null) return valuationDate;
  const date = minDate(valuationDate, benchmarkLastPriceDay);
  const goldCounts = goldLastPriceDay != null && isBefore(goldLastPriceDay, date) &&
    daysBetween(goldLastPriceDay, date) <= MAX_STALENESS_DAYS;
  return goldCounts ? goldLastPriceDay : date;
}
