// Port of io.portfoliolens.job.BenchmarkRefresher: brings the benchmark prices up to date and says what the run can use
// (design D5, D8). A failure of any kind never throws: the cached prices are used when there are some, otherwise the
// reason is returned.
//
// - at most one request series per calendar day;
// - incremental: quotes from the last cached day, the exchange rates for the shortest range that covers the missing days;
// - a full refetch of the history every FULL_REFETCH_DAYS days and after a day-to-day price change above 40 %, which
//   suggests an adjustment by the provider.
//
// Port notes: the source is asynchronous, so `refresh` is. The Java warnings about a price jump are not written: this
// port has no log, and the outcome says what the run can use.
import {
  BenchmarkFailure,
  type BenchmarkSource,
  type BenchmarkState,
  FX_RANGES,
  fxRangeCovering,
} from "../core/benchmark_source.ts";
import type { BenchmarkPrices } from "../core/benchmark_prices.ts";
import { type Clock, daysBetween } from "../core/dates.ts";
import { Dec } from "../core/decimal.ts";
import {
  type BenchmarkCache,
  converted,
  type Data,
  data,
  lastPriceDate,
  sortedSeries,
  toPrices,
} from "./benchmark_cache.ts";

/**
 * The start of a full request (change comparison-start, design D5): early enough for any history the provider has, which
 * returns what it has. Its history of the default benchmark starts on 2020-01-02, of the default gold on 2017-06-26.
 */
export const HISTORY_START = "2000-01-01";
export const FULL_REFETCH_DAYS = 30;
const MAX_DAILY_CHANGE = new Dec("0.40");
const DECIMAL64 = Dec.clone({ precision: 16, rounding: Dec.ROUND_HALF_EVEN });

/** `prices` are present for OK and STALE; `lastPriceDate` is the newest price day, for the page and the status. */
export interface Outcome {
  readonly state: BenchmarkState;
  readonly lastPriceDate: string | null;
  readonly prices: BenchmarkPrices | null;
  readonly name: string | null;
}

const without = (state: BenchmarkState): Outcome => ({ state, lastPriceDate: null, prices: null, name: null });

export const hasPrices = (outcome: Outcome) => outcome.prices != null;

/** The oldest price day, for the status (change comparison-start, D6). */
export const firstPriceDate = (outcome: Outcome) => outcome.prices?.firstPriceDate() ?? null;

function outcomeOf(state: BenchmarkState, d: Data): Outcome {
  return {
    state,
    lastPriceDate: lastPriceDate(d),
    prices: toPrices(d),
    name: d.name != null && d.name !== "" ? d.name : null,
  };
}

/** The reason of a failure as the state of the benchmark. */
function stateOf(e: BenchmarkFailure): BenchmarkState {
  switch (e.reason) {
    case "NO_KEY":
      return "NO_KEY";
    case "NOT_CONFIRMED":
      return "NOT_CONFIRMED";
    case "UNKNOWN_CURRENCY":
      return "UNKNOWN_CURRENCY";
    default:
      return "UNAVAILABLE";
  }
}

const todayOf = (clock: Clock) => clock().toISOString().substring(0, 10);

export class BenchmarkRefresher {
  readonly #source: BenchmarkSource;
  readonly #cache: BenchmarkCache;
  readonly #clock: Clock;

  constructor(source: BenchmarkSource, cache: BenchmarkCache, clock: Clock) {
    this.#source = source;
    this.#cache = cache;
    this.#clock = clock;
  }

  /**
   * `isin` is the configured benchmark, null when none; `hasKey` says that a provider key is configured; `confirmed`
   * that the local storage confirmation is set; without it the cached data is deleted.
   */
  async refresh(isin: string | null, reportingCurrency: string, hasKey: boolean, confirmed: boolean): Promise<Outcome> {
    if (isin == null) return without("NOT_CONFIGURED");
    if (!confirmed) {
      this.#cache.delete();
      return without(hasKey ? "NOT_CONFIRMED" : "NO_KEY");
    }
    const cached = this.#cache.load(isin, reportingCurrency);
    const today = todayOf(this.#clock);
    if (cached != null && cached.lastFetch >= today) return outcomeOf("OK", cached);

    let reason: BenchmarkState;
    try {
      if (!hasKey) throw new BenchmarkFailure("NO_KEY");
      const fetched = await this.#fetch(isin, reportingCurrency, cached, today);
      this.#cache.store(fetched);
      return outcomeOf("OK", fetched);
    } catch (e) {
      // the cache could not be written, or a bug: the fetched data is dropped, the next run asks again
      reason = e instanceof BenchmarkFailure ? stateOf(e) : "UNAVAILABLE";
    }
    return cached != null ? outcomeOf("STALE", cached) : without(reason);
  }

  async #fetch(isin: string, reportingCurrency: string, cached: Data | null, today: string): Promise<Data> {
    const full = cached == null || daysBetween(cached.fullFetch, today) >= FULL_REFETCH_DAYS;
    if (!full) {
      const updated = await this.#incremental(cached, today);
      if (updated != null) return updated;
    }
    return await this.#full(isin, reportingCurrency, today);
  }

  async #full(isin: string, reportingCurrency: string, today: string): Promise<Data> {
    const profile = await this.#source.profile(isin);
    const priceCurrency = profile.currency;
    const prices = sortedSeries(await this.#source.quotes(isin, HISTORY_START, today));
    if (prices.size === 0) throw new BenchmarkFailure("MALFORMED");
    const rates = new Map<string, Dec>();
    if (priceCurrency !== reportingCurrency) {
      for (
        const [date, rate] of await this.#source.fx(priceCurrency, reportingCurrency, FX_RANGES[FX_RANGES.length - 1])
      ) {
        rates.set(date, rate);
      }
    }
    // an empty name records that the profile was asked and gave none, so it is not asked again daily
    return data(isin, reportingCurrency, priceCurrency, prices, rates, today, today, profile.name ?? "");
  }

  /** The updated data, or null when a price jump asks for a full refetch. */
  async #incremental(cached: Data, today: string): Promise<Data | null> {
    const from = [...cached.prices.keys()].at(-1)!;
    const prices = new Map(cached.prices);
    for (const [date, price] of await this.#source.quotes(cached.isin, from, today)) prices.set(date, price);
    const sorted = sortedSeries(prices);
    if (jumpAfter(sorted, from)) return null;
    const rates = new Map(cached.rates);
    const lastRate = [...rates.keys()].sort().at(-1);
    if (converted(cached) && (rates.size === 0 || [...sorted.keys()].at(-1)! > lastRate!)) {
      const missing = rates.size === 0 ? Infinity : daysBetween(lastRate!, today);
      for (
        const [date, rate] of await this.#source.fx(
          cached.priceCurrency,
          cached.reportingCurrency,
          fxRangeCovering(missing),
        )
      ) rates.set(date, rate);
    }
    // a cache of an earlier release has no name, or the profile had none: one profile request with the daily update
    // until a name arrives (change more-periods, design D7; change overview-lead-focus, D4)
    let name = cached.name;
    if (name == null || name === "") {
      try {
        name = (await this.#source.profile(cached.isin)).name ?? "";
      } catch (e) {
        if (!(e instanceof BenchmarkFailure)) throw e;
        name = null;
      }
    }
    return data(
      cached.isin,
      cached.reportingCurrency,
      cached.priceCurrency,
      sorted,
      rates,
      cached.fullFetch,
      today,
      name,
    );
  }
}

/** A change of more than 40 % between two neighbouring prices on or after the given day. */
export function jumpAfter(prices: ReadonlyMap<string, Dec>, since: string | null): boolean {
  let previous: Dec | null = null;
  for (const [date, price] of prices) {
    if (previous != null && (since == null || date >= since)) {
      const change = new DECIMAL64(price).div(previous).minus(1).abs();
      if (change.gt(MAX_DAILY_CHANGE)) return true;
    }
    previous = price;
  }
  return false;
}
