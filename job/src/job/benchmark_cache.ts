// Port of io.portfoliolens.job.BenchmarkCache: the benchmark's daily prices and exchange rates in the cache directory:
// one versioned JSON file for the configured ISIN and reporting currency. A file for another ISIN or currency, with an
// unknown version or unreadable is discarded. It holds prices and dates only, no key and no portfolio data.
//
// The file is the Java file: compact JSON in the order version, isin, reportingCurrency, priceCurrency, fullFetch,
// lastFetch, name (where there is one), prices, rates; each price or rate is a `["date","value"]` pair, the value as
// plain text. Parity: a decimal does not remember trailing zeros, so a value of the Java file such as "100.50" is
// written back as "100.5".
import { join } from "node:path";
import { BenchmarkPrices } from "../core/benchmark_prices.ts";
import { type Dec, parseBigDecimal } from "../core/decimal.ts";
import { asArray, asDate, asInt, asString, get, parseObject, quote } from "./gson.ts";
import { isFile } from "../core/file_io.ts";
import * as AtomicFiles from "./atomic_files.ts";
import { Num } from "../provider/provider_json.ts";

export const FILE = "benchmark.json";
const VERSION = 1;

/**
 * `prices` are in the price currency, `rates` from the price currency to the reporting currency (empty when they are the
 * same), `fullFetch` is the day of the last request of the whole history, `lastFetch` the day of the last successful
 * request. Both series are in the order of their dates.
 */
export interface Data {
  readonly isin: string;
  readonly reportingCurrency: string;
  readonly priceCurrency: string;
  readonly prices: ReadonlyMap<string, Dec>;
  readonly rates: ReadonlyMap<string, Dec>;
  readonly fullFetch: string;
  readonly lastFetch: string;
  readonly name: string | null;
}

/** The series in the order of its dates (a TreeMap). */
export function sortedSeries(series: ReadonlyMap<string, Dec>): Map<string, Dec> {
  return new Map([...series].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Data; the series are copied in the order of their dates. */
export function data(
  isin: string,
  reportingCurrency: string,
  priceCurrency: string,
  prices: ReadonlyMap<string, Dec>,
  rates: ReadonlyMap<string, Dec>,
  fullFetch: string,
  lastFetch: string,
  name: string | null = null,
): Data {
  return {
    isin,
    reportingCurrency,
    priceCurrency,
    prices: sortedSeries(prices),
    rates: sortedSeries(rates),
    fullFetch,
    lastFetch,
    name,
  };
}

export const converted = (d: Data) => d.priceCurrency !== d.reportingCurrency;

export const toPrices = (d: Data) => new BenchmarkPrices(d.prices, d.priceCurrency, d.reportingCurrency, d.rates);

/** The newest price day, null without prices. */
export const lastPriceDate = (d: Data): string | null => [...d.prices.keys()].at(-1) ?? null;

export class BenchmarkCache {
  readonly #file: string;

  /** A cache in its own file, so gold and the benchmark keep their prices apart (lead-chart-and-gold, D2). */
  constructor(directory: string, fileName: string = FILE) {
    this.#file = join(directory, fileName);
  }

  /** The cached data for exactly this ISIN and reporting currency; anything else is deleted. */
  load(isin: string, reportingCurrency: string): Data | null {
    if (!isFile(this.#file)) return null;
    try {
      const root = parseObject(new TextDecoder("utf-8", { ignoreBOM: true }).decode(Deno.readFileSync(this.#file)));
      if (
        asInt(get(root, "version")) !== VERSION || isin !== asString(get(root, "isin")) ||
        reportingCurrency !== asString(get(root, "reportingCurrency"))
      ) {
        this.delete();
        return null;
      }
      // optional since the benchmark name; a file of an earlier release has none
      const name = get(root, "name");
      const loaded = data(
        isin,
        reportingCurrency,
        asString(get(root, "priceCurrency")),
        series(get(root, "prices")),
        series(get(root, "rates")),
        asDate(get(root, "fullFetch")),
        asDate(get(root, "lastFetch")),
        typeof name === "string" || name instanceof Num || typeof name === "boolean" ? asString(name) : null,
      );
      if (loaded.prices.size === 0) throw new RangeError("no prices");
      return loaded;
    } catch {
      this.delete();
      return null;
    }
  }

  /** The newest cached price day of this ISIN and currency, for the input fingerprint. */
  latestDay(isin: string, reportingCurrency: string): string | null {
    const loaded = this.load(isin, reportingCurrency);
    return loaded == null ? null : lastPriceDate(loaded);
  }

  /** An IoError where the file cannot be written. */
  store(d: Data): void {
    const name = d.name == null ? "" : `,"name":${quote(d.name)}`;
    const text = `{"version":${VERSION},"isin":${quote(d.isin)},"reportingCurrency":${quote(d.reportingCurrency)},` +
      `"priceCurrency":${quote(d.priceCurrency)},"fullFetch":${quote(d.fullFetch)},"lastFetch":${quote(d.lastFetch)}` +
      `${name},"prices":${array(d.prices)},"rates":${array(d.rates)}}`;
    AtomicFiles.write(this.#file, new TextEncoder().encode(text));
  }

  /** Deletes the cached data, for example when the local storage confirmation is off. */
  delete(): void {
    try {
      Deno.removeSync(this.#file);
    } catch {
      // an undeletable file is read as unusable again and replaced by the next store
    }
  }
}

function array(values: ReadonlyMap<string, Dec>): string {
  return "[" + [...values].map(([date, value]) => `[${quote(date)},${quote(value.toFixed())}]`).join(",") + "]";
}

function series(value: unknown): Map<string, Dec> {
  const result = new Map<string, Dec>();
  for (const row of asArray(value as never)) {
    const pair = asArray(row);
    const parsed = parseBigDecimal(asString(pair[1]));
    if (parsed == null) throw new TypeError("not a decimal");
    result.set(asDate(pair[0]), parsed);
  }
  return sortedSeries(result);
}
