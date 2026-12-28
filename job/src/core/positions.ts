// The held positions as the plan of "What should I do?" needs them (change add-action-plan, design D5): per held
// instrument its ISIN, its shares, its price per share in the reporting currency and as PP quotes it, its price at the
// end of each interval linked back from today with PP's time-weighted returns, and the highest price Lens has seen
// since it holds it. No provider request; everything comes from what the run already read.
import type { Holdings, Instrument, Price } from "../source/pp_model.ts";
import { isInstrument } from "../source/pp_model.ts";
import type { InstrumentReturns } from "./instrument_returns.ts";
import { Dec } from "./decimal.ts";

/** A price per share in the reporting currency on a day. */
export interface PricePoint {
  readonly date: string;
  readonly price: number;
}

export interface Position {
  readonly uuid: string;
  readonly name: string;
  readonly isin: string | null;
  /** the stock symbol and the WKN that PP has for the instrument (change add-company-search) */
  readonly symbol: string | null;
  readonly wkn: string | null;
  readonly shares: Dec;
  /** the value in the reporting currency */
  readonly value: Dec;
  /** the value per share in the reporting currency */
  readonly price: number;
  /** the price as PP quotes it, in the instrument's currency */
  readonly quote: Price | null;
  /** the price at each interval's end, oldest first, ending today; a gap ends it */
  readonly history: readonly PricePoint[];
  /** the highest price seen in the history, today or in an earlier run */
  readonly high: PricePoint | null;
}

/** The highest price per instrument that earlier runs saw, by instrument id. */
export type Highs = ReadonlyMap<string, PricePoint>;

const round = (value: number) => Math.round(value * 10_000) / 10_000;

/**
 * The price at the end of each interval, linked back from today's price with each interval's time-weighted return
 * (dividends count as price, as in the replay of an exit rule they would have been kept). It stops at the first
 * interval in which the instrument was not held or has no return.
 */
export function historyOf(uuid: string, today: string, price: number, returns: InstrumentReturns | null): PricePoint[] {
  const points: PricePoint[] = [{ date: today, price: round(price) }];
  if (returns == null) return points;
  const intervals = returns.intervals();
  let at = price;
  let date = today;
  for (let i = intervals.length - 1; i >= 0; i--) {
    const interval = intervals[i];
    if (interval.closing > date) continue;
    if (interval.closing !== date) break;
    const held = interval.instruments.get(uuid);
    if (held == null || held.ttwror == null || !held.openingValue.gt(0) || !held.closingValue.gt(0)) break;
    const growth = 1 + held.ttwror.toNumber();
    if (!(growth > 0)) break;
    at = at / growth;
    date = interval.opening;
    points.push({ date, price: round(at) });
  }
  return points.reverse();
}

function higher(a: PricePoint | null, b: PricePoint | null): PricePoint | null {
  if (a == null) return b;
  if (b == null) return a;
  return b.price > a.price ? b : a;
}

/** The positions of the held instruments with shares, in the order PP lists them. */
export function positionsOf(
  holdings: Holdings,
  instruments: readonly Instrument[],
  returns: InstrumentReturns | null,
  highs: Highs,
): Position[] {
  const known = new Map(instruments.map((i) => [i.uuid, i]));
  const out: Position[] = [];
  for (const holding of holdings.items) {
    if (!isInstrument(holding) || holding.shares == null || !holding.shares.gt(0)) continue;
    const value = holding.valuation.value;
    const price = value.div(holding.shares).toNumber();
    const history = historyOf(holding.uuid, holdings.date, price, returns);
    let high: PricePoint | null = null;
    for (const point of history) high = higher(high, point);
    high = higher(high, highs.get(holding.uuid) ?? null);
    const instrument = known.get(holding.uuid);
    out.push({
      uuid: holding.uuid,
      name: holding.name,
      isin: instrument?.isin ?? null,
      symbol: instrument?.tickerSymbol ?? null,
      wkn: instrument?.wkn ?? null,
      shares: holding.shares,
      value,
      price: round(price),
      quote: holding.price,
      history,
      high,
    });
  }
  return out;
}

/** The highs to keep for the next run: one per position held today, so a sold position starts again. */
export function highsOf(positions: readonly Position[]): Map<string, PricePoint> {
  const out = new Map<string, PricePoint>();
  for (const p of positions) if (p.high != null) out.set(p.uuid, p.high);
  return out;
}
