// Port of io.portfoliolens.core.InstrumentReturns: the instruments' returns per short interval, as PP reports them
// (change add-bet-scoreboard, design D4, D5): for each interval and instrument the value at its opening and closing and
// PP's time-weighted return before taxes. A group of instruments is linked from these.
import { isAfter, isBefore } from "./dates.ts";
import type { Dec } from "./decimal.ts";
import type { InstrumentPerformances } from "../source/pp_model.ts";

/** One instrument in one interval; `ttwror` is PP's time-weighted return over the interval. */
export interface Held {
  readonly openingValue: Dec;
  readonly closingValue: Dec;
  readonly ttwror: Dec | null;
}

/** Held from the opening to the closing: a value at both ends. */
export const heldThroughout = (held: Held) => held.openingValue.gt(0) && held.closingValue.gt(0);

export interface ReturnsInterval {
  readonly opening: string;
  readonly closing: string;
  readonly instruments: ReadonlyMap<string, Held>;
}

/** The interval as PP reports it: the valuation and the time-weighted return of each instrument. */
export function intervalOf(performances: InstrumentPerformances): ReturnsInterval {
  const out = new Map<string, Held>();
  for (const item of performances.items) {
    if (item.valuation == null) continue;
    out.set(item.uuid, {
      openingValue: item.valuation.openingValue,
      closingValue: item.valuation.closingValue,
      ttwror: item.timeWeighted?.ttwror ?? null,
    });
  }
  return { opening: performances.openingDate, closing: performances.closingDate, instruments: out };
}

/**
 * The return of a group over the interval: the returns of its instruments held from the opening to the closing,
 * weighted by their value at the opening. Null when none of them was held throughout or none has a return.
 */
export function intervalGroupReturn(interval: ReturnsInterval, uuids: Iterable<string>): number | null {
  let weights = 0;
  let sum = 0;
  for (const uuid of uuids) {
    const held = interval.instruments.get(uuid);
    if (held == null || !heldThroughout(held) || held.ttwror == null) continue;
    const weight = held.openingValue.toNumber();
    weights += weight;
    sum += weight * held.ttwror.toNumber();
  }
  return weights > 0 ? sum / weights : null;
}

export class InstrumentReturns {
  readonly #byOpening = new Map<string, ReturnsInterval>();

  constructor(intervals: readonly ReturnsInterval[]) {
    for (const interval of intervals) this.#byOpening.set(interval.opening, interval);
  }

  size(): number {
    return this.#byOpening.size;
  }

  /** The intervals, oldest first (change add-action-plan). */
  intervals(): readonly ReturnsInterval[] {
    return [...this.#byOpening.values()].sort((a, b) => a.opening < b.opening ? -1 : a.opening > b.opening ? 1 : 0);
  }

  /**
   * The linked return of a group from one boundary to another over whole intervals; null when an interval is missing
   * or the group was not held throughout one of them.
   */
  groupReturn(uuids: Iterable<string>, from: string, to: string): number | null {
    if (!isBefore(from, to)) return null;
    let growth = 1.0;
    let at = from;
    while (isBefore(at, to)) {
      const interval = this.#byOpening.get(at);
      if (interval == null || isAfter(interval.closing, to)) return null;
      const r = intervalGroupReturn(interval, uuids);
      if (r == null) return null;
      growth *= 1 + r;
      at = interval.closing;
    }
    return growth - 1;
  }
}
