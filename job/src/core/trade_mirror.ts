// Port of io.portfoliolens.core.TradeMirror: the instruments' cash flows of a period mirrored into one benchmark
// account (change trade-mirror, design D1, D5). Positions held at the opening enter with their value then, each buy
// adds its amount, each sale and each dividend takes its amount out. An instrument whose flows are not all known is
// left out of both sides, with a reason. Pure calculation, no I/O.
import { type AccountResult, benchmarkAccount, EMPTY_ACCOUNT, type Flow, plusAccount } from "./benchmark_account.ts";
import type { BenchmarkPrices } from "./benchmark_prices.ts";
import { isAfter } from "./dates.ts";
import { Dec } from "./decimal.ts";
import type { InstrumentResult, PeriodResult } from "./performance_analysis.ts";
import type { Period } from "./performance_periods.ts";
import { type InstrumentPerformances, isLong, isShort, type Trade } from "../source/pp_model.ts";

/** Why an instrument is left out of the mirror, in the order of the Java enum. */
export const EXCLUSIONS = [
  /** PP reported a trade warning, so its trades are incomplete. */
  "INCOMPLETE_TRADES",
  /** A trade in the window is a short position. */
  "SHORT",
  /** A trade in the window has a direction Lens does not know. */
  "UNKNOWN_DIRECTION",
  /** A buy or sale in the window has no value. */
  "NO_VALUE",
  /** Lots are carried into the window but PP reports no opening value. */
  "NO_OPENING_VALUE",
  /** A day with a flow, or the closing date, has no yardstick price. */
  "NO_PRICE",
] as const;

export type Exclusion = (typeof EXCLUSIONS)[number];

/** A dividend of an instrument on a day, in the reporting currency, gross as PP reports it. */
export interface Dividend {
  readonly date: string;
  readonly amount: Dec;
}

/** An instrument's flows in a window, or why they are not all known. */
export interface Flows {
  readonly flows: readonly Flow[];
  readonly exclusion: Exclusion | null;
}

const excluded = (reason: Exclusion): Flows => ({ flows: [], exclusion: reason });

/** A compared instrument with its account. */
export interface Compared {
  readonly instrument: InstrumentResult;
  readonly account: AccountResult;
}

/**
 * The mirror of a period. `comparedWeight` is the weight of the compared instruments, each the larger of its opening
 * and closing value; `totalWeight` the weight of every instrument; `leftOut` the number of instruments per reason.
 */
export interface Mirror {
  readonly compared: readonly Compared[];
  readonly comparedWeight: Dec;
  readonly totalWeight: Dec;
  readonly leftOut: ReadonlyMap<Exclusion, number>;
}

/** The account of all compared instruments together. */
export function mirrorAccount(mirror: Mirror): AccountResult {
  return mirror.compared.reduce((sum, c) => plusAccount(sum, c.account), EMPTY_ACCOUNT);
}

/** `dividends` holds the dated dividends per instrument uuid; an instrument without an entry has none. */
export function tradeMirror(
  result: PeriodResult,
  dividends: ReadonlyMap<string, readonly Dividend[]>,
  prices: BenchmarkPrices,
): Mirror {
  const period = result.period;
  const compared: Compared[] = [];
  const counts = new Map<Exclusion, number>();
  const leave = (reason: Exclusion) => counts.set(reason, (counts.get(reason) ?? 0) + 1);
  let comparedWeight = new Dec(0);
  let totalWeight = new Dec(0);
  for (const instrument of result.instruments) {
    const w = weight(instrument);
    totalWeight = totalWeight.plus(w);
    const f = flows(period, instrument, dividends.get(instrument.performance.uuid) ?? []);
    if (f.exclusion != null) {
      leave(f.exclusion);
      continue;
    }
    const account = benchmarkAccount(period.opening, period.closing, f.flows, prices);
    if (account == null) {
      leave("NO_PRICE");
      continue;
    }
    compared.push({ instrument, account });
    comparedWeight = comparedWeight.plus(w);
  }
  // in enum order, like EnumMap
  const leftOut = new Map<Exclusion, number>();
  for (const reason of EXCLUSIONS) if (counts.has(reason)) leftOut.set(reason, counts.get(reason)!);
  return { compared, comparedWeight, totalWeight, leftOut };
}

/**
 * The dividends of one interval per instrument uuid (design D4): a single dividend on the date PP reports for it,
 * several together on the interval's closing date, since PP reports only their sum.
 */
export function dividendsOf(income: InstrumentPerformances, closing: string): Map<string, Dividend> {
  const out = new Map<string, Dividend>();
  for (const item of income.items) {
    const i = item.income;
    if (i == null || i.dividends.isZero()) continue;
    const date = i.dividendCount === 1 ? (i.lastDividend ?? closing) : closing;
    out.set(item.uuid, { date, amount: i.dividends });
  }
  return out;
}

/** The larger of the instrument's opening and closing value, which PP reports for every instrument (design D5). */
export function weight(instrument: InstrumentResult): Dec {
  const v = instrument.performance.valuation;
  const w = v == null ? new Dec(0) : Dec.max(v.openingValue, v.closingValue);
  return Dec.max(w, 0);
}

const day = (dateTime: string) => dateTime.substring(0, 10);

/**
 * The instrument's flows in the period (design D1): its opening value on the opening date, each long lot that starts
 * after the opening with its entry value on its start, each lot that ends within the period with its exit value taken
 * out on its end, and its dividends taken out on their dates. PP books an activity on the opening date into the
 * opening balance, so only days after the opening are flows of their own.
 */
export function flows(period: Period, instrument: InstrumentResult, dividends: readonly Dividend[]): Flows {
  if (instrument.incomplete) return excluded("INCOMPLETE_TRADES");
  const { opening, closing } = period;
  const trades = instrument.trades.filter((t) => overlaps(t, opening, closing));
  const openingValue = instrument.performance.valuation?.openingValue ?? null;
  const carried = trades.some((t) => !isAfter(day(t.start), opening));
  if (carried && openingValue == null) return excluded("NO_OPENING_VALUE");
  const out: Flow[] = [];
  if (openingValue != null && !openingValue.isZero()) out.push({ date: opening, amount: openingValue });
  for (const trade of trades) {
    if (isShort(trade)) return excluded("SHORT");
    if (!isLong(trade)) return excluded("UNKNOWN_DIRECTION");
    const start = day(trade.start);
    if (isAfter(start, opening)) {
      if (trade.entryValue == null) return excluded("NO_VALUE");
      out.push({ date: start, amount: trade.entryValue });
    }
    const end = trade.end == null ? null : day(trade.end);
    if (end != null && isAfter(end, opening) && !isAfter(end, closing)) {
      if (trade.exitValue == null) return excluded("NO_VALUE");
      out.push({ date: end, amount: trade.exitValue.neg() });
    }
  }
  for (const dividend of dividends) {
    if (isAfter(dividend.date, opening) && !isAfter(dividend.date, closing)) {
      out.push({ date: dividend.date, amount: dividend.amount.neg() });
    }
  }
  return { flows: out, exclusion: null };
}

/** A lot is in the period when it started on or before the closing and did not end on or before the opening. */
function overlaps(trade: Trade, opening: string, closing: string): boolean {
  if (isAfter(day(trade.start), closing)) return false;
  return trade.end == null || isAfter(day(trade.end), opening);
}
