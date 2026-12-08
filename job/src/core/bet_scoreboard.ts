// Port of io.portfoliolens.core.BetScoreboard: the scoreboard of the bets against the benchmark (change
// add-bet-scoreboard). One row for the core, one per bet and a total, each with its share of today's securities value,
// its money excess before taxes, its excess per year and a verdict on luck. It groups the result of the trade mirror,
// so the total is the money excess of the lead card by construction. Pure calculation, no I/O. Measurements only:
// nothing here rates an instrument.
import { earnings } from "./benchmark_account.ts";
import { taxesOf } from "./benchmark_comparison.ts";
import type { BenchmarkPrices } from "./benchmark_prices.ts";
import type { Assignment, Split } from "./bet_split.ts";
import { daysBetween, isAfter, isBefore } from "./dates.ts";
import { Dec } from "./decimal.ts";
import type { InstrumentReturns } from "./instrument_returns.ts";
import { DECIMAL64, distinguishable, grid, type Month, risk } from "./monthly_returns.ts";
import type { Period } from "./performance_periods.ts";
import type { Compared, Exclusion, Mirror } from "./trade_mirror.ts";

const ZERO = new Dec(0);
const sum = (values: Iterable<Dec>) => {
  let total = ZERO;
  for (const v of values) total = total.plus(v);
  return total;
};

/**
 * TOO_SHORT: fewer than MIN_MONTHS monthly intervals; LUCK: the mean excess cannot be told from zero at the 95%
 * level; DISTINGUISHABLE: it can.
 */
export type VerdictKind = "TOO_SHORT" | "LUCK" | "DISTINGUISHABLE";

/** `months` in which the row was held throughout; `yearsNeeded` to tell the mean excess from zero at 95%. */
export interface Verdict {
  readonly kind: VerdictKind;
  readonly months: number;
  readonly yearsNeeded: number | null;
}

/** An instrument of a row; `overlap` is its shared weight with the benchmark when it was measured. */
export interface Member {
  readonly name: string;
  readonly overlap: Dec | null;
}

/**
 * One row. `share` its part of today's securities value of the compared instruments; `firstHeld` the day its first
 * instrument was held in the period; `moneyExcess` what its instruments earned before taxes less what the same money
 * earned in the benchmark; `perYear` the money excess over the row's average capital and the years of the period, null
 * for a row held under a year; `sold` when all its instruments are sold; `verdict` null for the total row.
 */
export interface Row {
  readonly key: string;
  readonly label: string;
  readonly core: boolean;
  readonly members: readonly Member[];
  readonly share: Dec;
  readonly firstHeld: string;
  readonly moneyExcess: Dec;
  readonly perYear: Dec | null;
  readonly sold: boolean;
  readonly verdict: Verdict | null;
}

/**
 * The card. `rows` the core first, then the bets with the largest loss first; `period` the window from the comparison
 * start to its closing; `uncompared` the names of the funds that could not be compared with the benchmark's holdings;
 * `coverage` the compared share of the instruments' weight, from 0 to 1, and `leftOut` the instruments left out.
 */
export interface Scoreboard {
  readonly period: Period;
  readonly rows: readonly Row[];
  readonly total: Row;
  readonly betShare: Dec;
  readonly betExcess: Dec;
  readonly coreExcess: Dec;
  readonly uncompared: readonly string[];
  readonly benchmarkMissing: boolean;
  readonly coreNamed: boolean;
  readonly coverage: Dec;
  readonly leftOut: ReadonlyMap<Exclusion, number>;
}

export const hasBets = (s: Scoreboard) => s.rows.some((r) => !r.core);
export const hasCore = (s: Scoreboard) => s.rows.some((r) => r.core);

interface Item {
  readonly compared: Compared;
  readonly assignment: Assignment;
  readonly excess: Dec;
  readonly closing: Dec;
}

const uuidOf = (item: Item) => item.compared.instrument.performance.uuid;

/**
 * `window` is the period of the mirror, since the comparison start; `returns` the instruments' returns per interval,
 * for the verdicts (without them every verdict is too short). Null when the mirror compares no instrument.
 */
export function betScoreboard(
  mirror: Mirror,
  window: Period,
  split: Split,
  returns: InstrumentReturns | null,
  prices: BenchmarkPrices,
): Scoreboard | null {
  if (mirror.compared.length === 0) return null;
  const items: Item[] = [];
  let value = ZERO;
  for (const c of mirror.compared) {
    const i = c.instrument;
    const excess = i.contribution.plus(taxesOf(i)).minus(earnings(c.account));
    const closing = Dec.max(i.performance.valuation?.closingValue ?? ZERO, ZERO);
    const assignment = split.byUuid.get(i.performance.uuid) ??
      { side: "BET", key: "i:" + i.performance.uuid, label: i.performance.name, overlap: null, uncompared: false };
    items.push({ compared: c, assignment, excess, closing });
    value = value.plus(closing);
  }
  const years = Math.max(daysBetween(window.opening, window.closing) / 365.25, 1.0 / 365.25);
  const byKey = new Map<string, Item[]>();
  for (const item of items) {
    const list = byKey.get(item.assignment.key);
    if (list == null) byKey.set(item.assignment.key, [item]);
    else list.push(item);
  }
  const rows = [...byKey].map(([key, group]) => row(key, group, value, years, window, returns, prices));
  const core = rows.filter((r) => r.core);
  const bets = rows.filter((r) => !r.core).sort((a, b) => a.moneyExcess.cmp(b.moneyExcess));
  const ordered = [...core, ...bets];
  const coverage = mirror.totalWeight.isZero()
    ? new Dec(1)
    : new Dec(new DECIMAL64(Dec.min(mirror.comparedWeight, mirror.totalWeight)).div(mirror.totalWeight));
  return {
    period: window,
    rows: ordered,
    total: total(items, value, years, window),
    betShare: sum(bets.map((r) => r.share)),
    betExcess: sum(bets.map((r) => r.moneyExcess)),
    coreExcess: sum(core.map((r) => r.moneyExcess)),
    uncompared: items.filter((i) => i.assignment.uncompared).map((i) => i.compared.instrument.performance.name),
    benchmarkMissing: split.benchmarkMissing,
    coreNamed: split.coreNamed,
    coverage,
    leftOut: mirror.leftOut,
  };
}

function row(
  key: string,
  items: readonly Item[],
  value: Dec,
  years: number,
  window: Period,
  returns: InstrumentReturns | null,
  prices: BenchmarkPrices,
): Row {
  const first = items[0].assignment;
  const excess = sum(items.map((i) => i.excess));
  const closing = sum(items.map((i) => i.closing));
  const capital = sum(items.map((i) => i.compared.account.averageCapital));
  return {
    key,
    label: first.label,
    core: first.side === "CORE",
    members: items.map((i) => ({ name: i.compared.instrument.performance.name, overlap: i.assignment.overlap })),
    share: value.gt(0) ? new Dec(new DECIMAL64(closing).div(value)) : ZERO,
    firstHeld: firstHeld(items, window.opening),
    moneyExcess: excess,
    perYear: perYear(excess, capital, years, heldYears(items, window)),
    sold: closing.isZero(),
    verdict: verdict(months(new Set(items.map(uuidOf)), window, returns, prices)),
  };
}

function total(items: readonly Item[], value: Dec, years: number, window: Period): Row {
  const excess = sum(items.map((i) => i.excess));
  const capital = sum(items.map((i) => i.compared.account.averageCapital));
  const closing = sum(items.map((i) => i.closing));
  return {
    key: "total",
    label: "",
    core: false,
    members: [],
    share: value.gt(0) ? new Dec(1) : ZERO,
    firstHeld: firstHeld(items, window.opening),
    moneyExcess: excess,
    perYear: perYear(excess, capital, years, heldYears(items, window)),
    sold: closing.isZero(),
    verdict: null,
  };
}

/** The earliest start of a lot of the items inside the period; the opening for a lot carried into it. */
function firstHeld(items: readonly Item[], opening: string): string {
  let first: string | null = null;
  for (const item of items) {
    for (const trade of item.compared.instrument.trades) {
      const start = trade.start.substring(0, 10);
      const day = isBefore(start, opening) ? opening : start;
      if (first == null || isBefore(day, first)) first = day;
    }
  }
  return first ?? opening;
}

/** The years from the first lot of the items in the period to the last sale, or to the closing while one is open. */
function heldYears(items: readonly Item[], window: Period): number {
  const first = firstHeld(items, window.opening);
  let last = first;
  for (const item of items) {
    for (const trade of item.compared.instrument.trades) {
      let end = trade.end == null ? window.closing : trade.end.substring(0, 10);
      if (isAfter(end, window.closing)) end = window.closing;
      if (isAfter(end, last)) last = end;
    }
  }
  return daysBetween(first, last) / 365.25;
}

/**
 * The excess over the average capital and the years of the period; none for a row held for less than a year, which a
 * yearly figure would overstate, and none without capital. The capital is averaged over the period, so dividing by the
 * years of the period is the same as dividing the capital averaged over the time held by the years held.
 */
function perYear(excess: Dec, capital: Dec, years: number, held: number): Dec | null {
  if (capital.lte(0) || held < 1.0) return null;
  return new Dec(new DECIMAL64(new DECIMAL64(excess).div(capital)).div(String(years)));
}

/**
 * The monthly returns of a group before taxes and of the benchmark, for every month of the grid in which the group was
 * held throughout (spec "Luck verdict per row").
 */
export function months(
  uuids: ReadonlySet<string>,
  window: Period,
  returns: InstrumentReturns | null,
  prices: BenchmarkPrices,
): Month[] {
  const out: Month[] = [];
  if (returns == null) return out;
  const g = grid(window.opening, window.closing);
  for (let i = 1; i < g.length; i++) {
    const r = returns.groupReturn(uuids, g[i - 1], g[i]);
    const b = prices.returnBetween(g[i - 1], g[i]);
    if (r != null && b != null) out.push({ opening: g[i - 1], closing: g[i], portfolio: r, benchmark: b.toNumber() });
  }
  return out;
}

/**
 * The verdict from the monthly returns of a row against the benchmark's: from MIN_MONTHS months, the risk-adjusted
 * calculation; fewer months say so.
 */
export function verdict(ms: readonly Month[]): Verdict {
  const r = risk(ms);
  if (r == null) return { kind: "TOO_SHORT", months: ms.length, yearsNeeded: null };
  return { kind: distinguishable(r) ? "DISTINGUISHABLE" : "LUCK", months: ms.length, yearsNeeded: r.yearsNeeded };
}
