// Port of io.portfoliolens.core.BenchmarkSource and BenchmarkState: where benchmark prices come from. One call is one
// provider request. A call that cannot deliver throws a BenchmarkFailure; it never carries a payload, a key or an
// amount.
import type { Dec } from "./decimal.ts";

/** The state of the benchmark in a run, for the page and the status file. */
export type BenchmarkState =
  /** No LENS_BENCHMARK. */
  | "NOT_CONFIGURED"
  /** No provider key. */
  | "NO_KEY"
  /** A key, but no local storage confirmation. */
  | "NOT_CONFIRMED"
  /** The provider does not state the currency of the price series. */
  | "UNKNOWN_CURRENCY"
  /** The request failed, was refused or blocked by the budget, and no cache exists. */
  | "UNAVAILABLE"
  /** The request failed and the cached prices are used; they end on the last price date. */
  | "STALE"
  /** Prices are current for today. */
  | "OK";

/** Why a source could not deliver. */
export type BenchmarkFailureReason =
  | "NO_KEY"
  | "NOT_CONFIRMED"
  | "UNKNOWN_CURRENCY"
  | "BUDGET"
  | "AUTHENTICATION"
  | "RATE_LIMITED"
  | "HTTP"
  | "NETWORK"
  | "MALFORMED";

export class BenchmarkFailure extends Error {
  constructor(readonly reason: BenchmarkFailureReason) {
    super(reason);
    this.name = "BenchmarkFailure";
  }
}

/** Fx ranges the provider offers, shortest first. */
export const FX_RANGES = [
  { name: "ONE_MONTH", code: "1m", days: 31 },
  { name: "THREE_MONTHS", code: "3m", days: 92 },
  { name: "SIX_MONTHS", code: "6m", days: 183 },
  { name: "ONE_YEAR", code: "1y", days: 366 },
  { name: "TWO_YEARS", code: "2y", days: 731 },
  { name: "FIVE_YEARS", code: "5y", days: 1827 },
  { name: "MAX", code: "max", days: Number.MAX_SAFE_INTEGER },
] as const;

export type FxRange = (typeof FX_RANGES)[number];

/** The shortest range that covers the given number of days back from today. */
export function fxRangeCovering(daysBack: number): FxRange {
  return FX_RANGES.find((range) => daysBack <= range.days) ?? FX_RANGES[FX_RANGES.length - 1];
}

/** The currency of the benchmark's prices and, when the provider gives them, its name and running cost (TER). */
export interface Profile {
  readonly currency: string;
  readonly name: string | null;
  readonly ter: Dec | null;
}

export interface BenchmarkSource {
  /** The profile of the ISIN: its price currency and, when present, its name, cut to 120 characters. */
  profile(isin: string): Promise<Profile>;
  /** Daily prices from the first to the last day, both included, keyed by the UTC date of the price. */
  quotes(isin: string, from: string, to: string): Promise<Map<string, Dec>>;
  /** Daily rates that convert one unit of `from` into `to`, keyed by date. */
  fx(from: string, to: string, range: FxRange): Promise<Map<string, Dec>>;
}
