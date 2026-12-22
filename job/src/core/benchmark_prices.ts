// Port of io.portfoliolens.core.BenchmarkPrices: daily benchmark prices in the reporting currency. The prices are
// stored in the price currency; when that is another currency, each price is converted with the rate of the same price
// day (the last rate on or before it).
import { Dec } from "./decimal.ts";
import { daysBetween } from "./dates.ts";

/** A price older than this many days before the date it stands for is not used. */
export const MAX_STALENESS_DAYS = 7;

const DECIMAL64 = Dec.clone({ precision: 16, rounding: Dec.ROUND_HALF_EVEN });

/** Sorted dates and their values, with the last entry on or before a date. */
class DateSeries {
  readonly days: string[];
  readonly #values: Map<string, Dec>;

  constructor(entries: ReadonlyMap<string, Dec> | Readonly<Record<string, Dec>>) {
    this.#values = new Map(entries instanceof Map ? entries : Object.entries(entries));
    this.days = [...this.#values.keys()].sort();
  }

  /** The last day on or before date, or null. */
  floor(date: string): string | null {
    let low = 0;
    let high = this.days.length - 1;
    let found: string | null = null;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (this.days[mid] <= date) {
        found = this.days[mid];
        low = mid + 1;
      } else high = mid - 1;
    }
    return found;
  }

  value(day: string): Dec {
    return this.#values.get(day)!;
  }
}

export class BenchmarkPrices {
  readonly #prices: DateSeries;
  readonly #rates: DateSeries;
  readonly #converted: boolean;

  /** `rates` convert the price currency into the reporting currency; ignored when the currencies are equal. */
  constructor(
    prices: ReadonlyMap<string, Dec> | Readonly<Record<string, Dec>>,
    priceCurrency: string,
    reportingCurrency: string,
    rates: ReadonlyMap<string, Dec> | Readonly<Record<string, Dec>>,
  ) {
    this.#prices = new DateSeries(prices);
    this.#rates = new DateSeries(rates);
    this.#converted = priceCurrency !== reportingCurrency;
  }

  /** The oldest price day, null without prices. */
  firstPriceDate(): string | null {
    return this.#prices.days[0] ?? null;
  }

  /** The newest price day, null without prices. */
  lastPriceDate(): string | null {
    return this.#prices.days.at(-1) ?? null;
  }

  /**
   * The newest price day with a price in the reporting currency, null without one. Older than the newest price day when
   * the exchange rates end earlier (change keep-comparison-with-old-prices, D1).
   */
  lastUsableDate(): string | null {
    return this.#prices.days.findLast((day) => this.priceOn(day) != null) ?? null;
  }

  /** The price in the reporting currency standing for the date: the last one on or before it. */
  priceOn(date: string): Dec | null {
    const day = this.#prices.floor(date);
    if (day == null || daysBetween(day, date) > MAX_STALENESS_DAYS) return null;
    if (!this.#converted) return this.#prices.value(day);
    const rateDay = this.#rates.floor(day);
    if (rateDay == null || daysBetween(rateDay, day) > MAX_STALENESS_DAYS) return null;
    return this.#prices.value(day).mul(this.#rates.value(rateDay));
  }

  /** The return between two dates, closing price over opening price less one; null when either price is. */
  returnBetween(opening: string, closing: string): Dec | null {
    const from = this.priceOn(opening);
    const to = this.priceOn(closing);
    if (from == null || to == null || from.lte(0)) return null;
    return new Dec(new DECIMAL64(to).div(from)).minus(1);
  }

  /**
   * The maximum drawdown between two dates as a positive fraction: the largest fall of a price from the highest price
   * before it, over the price days in the window. The price standing for the opening date counts as the first price.
   */
  maxDrawdown(opening: string, closing: string): Dec | null {
    const first = this.priceOn(opening);
    if (first == null || first.lte(0) || this.priceOn(closing) == null) return null;
    let peak = first;
    let worst = new Dec(0);
    for (const day of this.#prices.days) {
      if (day <= opening || day > closing) continue;
      const price = this.priceOn(day);
      if (price == null) continue;
      if (price.gt(peak)) peak = price;
      else {
        const fall = new Dec(new DECIMAL64(peak.minus(price)).div(peak));
        if (fall.gt(worst)) worst = fall;
      }
    }
    return worst;
  }
}
