// The figures of the "Today" view (change add-today-view): what the held funds and shares are worth without cash, what
// changed on the last price day and in the periods up to the valuation date, where the gain since the first trade comes
// from, the yearly return and the value over time. Pure calculation on what PP reported, in the reporting currency.
import { contribution } from "./performance_analysis.ts";
import { dateOf, daysBetween, minDate, minusYears, plusDays, plusMonths, yearOf } from "./dates.ts";
import { Dec } from "./decimal.ts";
import { type Holdings, type InstrumentPerformances, isInstrument, isLong, type Trades } from "../source/pp_model.ts";
import type { Dividend } from "./trade_mirror.ts";

export type TodayPeriodKind = "DAY" | "WEEK" | "MONTH" | "YEAR_TO_DATE" | "ONE_YEAR" | "ALL";

/** A period up to the valuation date; it opens at the end of `opening`. */
export interface TodayWindow {
  readonly kind: TodayPeriodKind;
  readonly opening: string;
}

/** The gain of a period; `added` is the money put in during it less the money taken out. */
export interface TodayPeriod extends TodayWindow {
  readonly gain: Dec;
  readonly openingValue: Dec;
  readonly added: Dec;
}

/** Where the gain since the first trade comes from; `costs` is negative, so the four add up to the gain. */
export interface GainParts {
  readonly held: Dec;
  readonly sold: Dec;
  readonly dividends: Dec;
  readonly costs: Dec;
}

/** Why there is no yearly return. */
export type NoYearlyReturn = "TOO_SHORT" | "INCOMPLETE_TRADES" | "NO_SOLUTION" | "NO_DATA";

export interface YearlyReturn {
  readonly rate: number | null;
  readonly missing: NoYearlyReturn | null;
}

/** The value at the end of a day and the money put in up to then, null where the flows are not all known. */
export interface ValuePoint {
  readonly date: string;
  readonly value: Dec;
  readonly putIn: Dec | null;
}

/**
 * A held instrument: its change on the last price day with the amount the percentage counts from, null when its own
 * price is older; and its gain since bought with the cost of the shares held, null when PP gives none.
 */
export interface TodayHolding {
  readonly uuid: string;
  readonly change: Dec | null;
  readonly changeBase: Dec | null;
  readonly gain: Dec | null;
  readonly cost: Dec | null;
}

export interface Today {
  readonly date: string;
  readonly value: Dec;
  readonly lastPriceDay: string | null;
  readonly firstTrade: string | null;
  readonly periods: readonly TodayPeriod[];
  readonly parts: GainParts | null;
  readonly yearly: YearlyReturn;
  readonly series: readonly ValuePoint[];
  readonly holdings: readonly TodayHolding[];
}

/** Money put in (positive) or taken out (negative) on a day. */
export interface MoneyFlow {
  readonly date: string;
  readonly amount: Dec;
}

const ZERO = new Dec(0);
const total = (values: readonly Dec[]) => values.reduce((sum, v) => sum.plus(v), ZERO);

/** The value of the funds and shares, without cash. */
export function securitiesValue(holdings: Holdings): Dec {
  return total(holdings.items.filter(isInstrument).map((h) => h.valuation.value));
}

/**
 * The newest day for which holdings that make up at least half of the value have a price of that day or later; null
 * when less than half of the value has a dated price (design D2).
 */
export function lastPriceDay(holdings: Holdings): string | null {
  const half = securitiesValue(holdings).div(2);
  if (!half.gt(0)) return null;
  const dated = holdings.items.filter((h) => isInstrument(h) && h.price?.date != null)
    .sort((a, b) => (a.price!.date! < b.price!.date! ? 1 : a.price!.date! > b.price!.date! ? -1 : 0));
  let sum = ZERO;
  for (const holding of dated) {
    sum = sum.plus(holding.valuation.value);
    // a price dated after the valuation date counts for that date
    if (!sum.lt(half)) return minDate(holding.price!.date!, holdings.date);
  }
  return null;
}

/** The periods that do not open before the first trade, from short to long, each with its own opening (design D3). */
export function windowsOf(date: string, priceDay: string | null, firstTrade: string): TodayWindow[] {
  const before = plusDays(firstTrade, -1);
  const windows: TodayWindow[] = [
    ...(priceDay == null ? [] : [{ kind: "DAY" as const, opening: plusDays(priceDay, -1) }]),
    { kind: "WEEK", opening: plusDays(date, -7) },
    { kind: "MONTH", opening: plusMonths(date, -1) },
    { kind: "YEAR_TO_DATE", opening: dateOf(yearOf(date) - 1, 12, 31) },
    { kind: "ONE_YEAR", opening: minusYears(date, 1) },
    { kind: "ALL", opening: before },
  ];
  return windows.filter((w) => w.kind === "ALL" ? before < date : w.opening >= before);
}

export function periodOf(window: TodayWindow, performances: InstrumentPerformances): TodayPeriod {
  const gain = total(performances.items.map(contribution));
  const openingValue = total(performances.items.map((i) => i.valuation?.openingValue ?? ZERO));
  const closingValue = total(performances.items.map((i) => i.valuation?.closingValue ?? ZERO));
  return { ...window, gain, openingValue, added: closingValue.minus(openingValue).minus(gain) };
}

export function partsOf(since: InstrumentPerformances): GainParts {
  return {
    held: total(since.items.map((i) => i.gains?.unrealizedCapitalGains ?? ZERO)),
    sold: total(since.items.map((i) => i.gains?.realizedCapitalGains ?? ZERO)),
    dividends: total(since.items.map((i) => i.income?.dividends ?? ZERO)),
    costs: total(since.items.map((i) => i.expenses == null ? ZERO : i.expenses.fees.plus(i.expenses.taxes))).neg(),
  };
}

/**
 * The money put in and taken out since the first trade: purchases with their costs, sales after theirs and dividends.
 * Costs that no trade carries, such as the tax on a dividend, are spread over the dividends, or fall on the valuation
 * date without one, so that value less flows is the gain (design D4). Null when the flows are not all known: a trade
 * warning, a trade that is not a plain purchase, or a difference that the costs cannot explain.
 */
export function flowsOf(
  trades: Trades,
  dividends: readonly Dividend[],
  since: TodayPeriod,
  parts: GainParts,
  date: string,
): MoneyFlow[] | null {
  if (trades.warnings.length > 0) return null;
  const flows: MoneyFlow[] = [];
  for (const trade of trades.items) {
    if (!isLong(trade) || trade.entryValue == null) return null;
    if (trade.start.substring(0, 10) > date) continue;
    flows.push({ date: trade.start.substring(0, 10), amount: trade.entryValue });
    if (trade.end == null || trade.end.substring(0, 10) > date) continue;
    if (trade.exitValue == null) return null;
    flows.push({ date: trade.end.substring(0, 10), amount: trade.exitValue.neg() });
  }
  const paid = total(dividends.map((d) => d.amount));
  const putIn = since.openingValue.plus(since.added);
  const open = putIn.minus(total(flows.map((f) => f.amount)).minus(paid));
  const closing = putIn.plus(since.gain);
  if (open.abs().gt(parts.costs.abs().plus(closing.abs().div(100)))) return null;
  for (const d of dividends) {
    const share = paid.gt(0) ? open.mul(d.amount).div(paid) : ZERO;
    flows.push({ date: d.date, amount: d.amount.neg().plus(share) });
  }
  if (!paid.gt(0) && !open.isZero()) flows.push({ date, amount: open });
  return flows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Less history than this gives no yearly return. */
const YEAR_DAYS = 365;

/** The internal rate of return of the flows with today's value, by days of a 365-day year. */
export function yearlyReturn(flows: readonly MoneyFlow[] | null, value: Dec, date: string): YearlyReturn {
  const none = (missing: NoYearlyReturn): YearlyReturn => ({ rate: null, missing });
  if (flows == null) return none("INCOMPLETE_TRADES");
  if (flows.length === 0) return none("NO_DATA");
  if (daysBetween(flows[0].date, date) < YEAR_DAYS) return none("TOO_SHORT");
  const dated = flows.map((f) => ({ years: daysBetween(f.date, date) / 365, amount: f.amount.toNumber() }));
  const end = value.toNumber();
  // the money put in, grown at the rate up to today, less today's value: zero at the rate that explains the value
  const excess = (rate: number) => dated.reduce((sum, f) => sum + f.amount * Math.pow(1 + rate, f.years), 0) - end;
  // one crossing between -99% and +1,000% a year is the rate; none or several leave it undefined
  const grid: number[] = [];
  for (let r = -0.99; r < 1; r += 0.01) grid.push(r);
  for (let r = 1; r <= 10; r += 0.25) grid.push(r);
  const crossings: [number, number][] = [];
  for (let i = 1; i < grid.length; i++) {
    if ((excess(grid[i - 1]) < 0) !== (excess(grid[i]) < 0)) crossings.push([grid[i - 1], grid[i]]);
  }
  if (crossings.length !== 1) return none("NO_SOLUTION");
  let [low, high] = crossings[0];
  const below = excess(low) < 0;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if ((excess(middle) < 0) === below) low = middle;
    else high = middle;
  }
  return { rate: Math.round((low + high) / 2 * 1e6) / 1e6, missing: null };
}

const weekday = (date: string) => new Date(date + "T00:00:00Z").getUTCDay();

/**
 * The days of the value series before the valuation date: every weekday of the last month, every Friday of the last
 * year, every month end before, the first trade day and the opening of each period (design D5).
 */
export function seriesDays(date: string, firstTrade: string, windows: readonly TodayWindow[]): string[] {
  const days = new Set<string>([firstTrade]);
  for (const w of windows) if (w.kind !== "ALL" && w.kind !== "DAY") days.add(w.opening);
  const month = plusMonths(date, -1);
  const year = minusYears(date, 1);
  for (let d = month; d < date; d = plusDays(d, 1)) if (weekday(d) !== 0 && weekday(d) !== 6) days.add(d);
  for (let d = year; d < month; d = plusDays(d, 1)) if (weekday(d) === 5) days.add(d);
  for (let m = firstTrade.substring(0, 8) + "01"; m < year; m = plusMonths(m, 1)) {
    const end = plusDays(plusMonths(m, 1), -1);
    if (end < year) days.add(end);
  }
  return [...days].filter((d) => d >= firstTrade && d < date).sort();
}

export function seriesOf(
  values: readonly { readonly date: string; readonly value: Dec }[],
  flows: readonly MoneyFlow[] | null,
): ValuePoint[] {
  return values.map(({ date, value }) => ({
    date,
    value,
    putIn: flows == null ? null : total(flows.filter((f) => f.date <= date).map((f) => f.amount)),
  }));
}

/** The change and the gain of each held instrument with shares; the rows add up to the value change and to `held`. */
export function holdingsOf(
  holdings: Holdings,
  priceDay: string | null,
  day: InstrumentPerformances | null,
  since: InstrumentPerformances | null,
): TodayHolding[] {
  const byId = (p: InstrumentPerformances | null) => new Map((p?.items ?? []).map((i) => [i.uuid, i]));
  const days = byId(day);
  const all = byId(since);
  return holdings.items.filter((h) => isInstrument(h) && h.shares != null && h.shares.gt(0)).map((h) => {
    const d = days.get(h.uuid);
    const a = all.get(h.uuid);
    const fresh = priceDay != null && h.price?.date != null && h.price.date >= priceDay && d?.valuation != null;
    const change = fresh ? contribution(d!) : null;
    const opening = d?.valuation?.openingValue ?? ZERO;
    return {
      uuid: h.uuid,
      change,
      changeBase: change == null
        ? null
        : opening.plus(Dec.max(d!.valuation!.closingValue.minus(opening).minus(change), ZERO)),
      gain: a?.gains?.unrealizedCapitalGains ?? null,
      cost: a?.valuation?.periodCostBasis ?? null,
    };
  });
}
