// The figures of "Today" (change add-today-view), prepared for the page: percentages, the name of the last price day,
// the rows of the holdings, the days of the chart per period and the scales. Older page data has no such figures.
import type { PageData } from './data';
import { day } from './format';

export type TodayPeriodKind = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR_TO_DATE' | 'ONE_YEAR' | 'ALL';

export interface TodayPeriod {
  kind: TodayPeriodKind;
  opening: string;
  gain: number;
  openingValue: number;
  added: number;
}

export interface ValuePoint {
  date: string;
  value: number;
  putIn: number | null;
}

export interface Today {
  date: string;
  value: number;
  lastPriceDay: string | null;
  firstTrade: string | null;
  periods: TodayPeriod[];
  parts: { held: number; sold: number; dividends: number; costs: number } | null;
  yearly: { rate: number | null; missing: 'TOO_SHORT' | 'INCOMPLETE_TRADES' | 'NO_SOLUTION' | 'NO_DATA' | null };
  series: ValuePoint[];
  holdings: { uuid: string; change: number | null; changeBase: number | null; gain: number | null; cost: number | null }[];
}

/** The figures of the view, or null in page data before 1.7.0 or without a holding. */
export const todayOf = (data: PageData | null): Today | null => (data?.today && data.today.holdings.length > 0 ? data.today : null);

export const periodOf = (today: Today, kind: TodayPeriodKind) => today.periods.find((p) => p.kind === kind) ?? null;

/** a over b, or null where b is no base for a percentage. */
export const ratio = (a: number | null, b: number | null) => (a == null || b == null || b <= 0 ? null : a / b);

/** The gain of a period on the money at work in it: the opening value and what was added. */
export const percentOf = (p: TodayPeriod) => ratio(p.gain, p.openingValue + Math.max(0, p.added));

/** The gain since the first trade on the money put in. */
export const overall = (today: Today) => {
  const all = periodOf(today, 'ALL');
  return all && { gain: all.gain, putIn: all.openingValue + all.added, percent: ratio(all.gain, all.openingValue + all.added) };
};

/** The gain of this year; for someone who started this year, since the first trade. */
export const thisYear = (today: Today) =>
  periodOf(today, 'YEAR_TO_DATE') ?? (today.firstTrade?.slice(0, 4) === today.date.slice(0, 4) ? periodOf(today, 'ALL') : null);

const DAY_MS = 86_400_000;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The last price day in a word: "Today", a weekday of the last six days, or the date; null without one. */
export function priceDayName(today: Today): string | null {
  if (!today.lastPriceDay) return null;
  const days = (Date.parse(today.date) - Date.parse(today.lastPriceDay)) / DAY_MS;
  if (days <= 0) return 'Today';
  return days < 7 ? WEEKDAYS[new Date(today.lastPriceDay + 'T00:00:00Z').getUTCDay()] : day(today.lastPriceDay);
}

export interface Row {
  uuid: string;
  name: string;
  shares: number;
  price: number;
  currency: string;
  /** the date of the price when it is older than the last price day, so the row has no change */
  oldPrice: string | null;
  value: number;
  share: number;
  change: number | null;
  changePercent: number | null;
  gain: number | null;
  gainPercent: number | null;
}

export type SortBy = 'value' | 'change' | 'gain';

export function rowsOf(data: PageData, today: Today): Row[] {
  const figures = new Map(today.holdings.map((h) => [h.uuid, h]));
  return (data.positions ?? []).map((p) => {
    const f = figures.get(p.uuid);
    const old = p.quote?.date != null && today.lastPriceDay != null && p.quote.date < today.lastPriceDay;
    return {
      uuid: p.uuid,
      name: p.name,
      shares: p.shares,
      price: p.quote?.value ?? p.price,
      currency: p.quote?.currency ?? data.performance.reportingCurrency ?? 'EUR',
      oldPrice: old ? p.quote!.date : null,
      value: p.value,
      share: today.value > 0 ? p.value / today.value : 0,
      change: f?.change ?? null,
      changePercent: ratio(f?.change ?? null, f?.changeBase ?? null),
      gain: f?.gain ?? null,
      gainPercent: ratio(f?.gain ?? null, f?.cost ?? null)
    };
  });
}

/** Largest first; rows without the figure last. */
export function sorted(rows: Row[], by: SortBy): Row[] {
  return [...rows].sort((a, b) => (b[by] ?? -Infinity) - (a[by] ?? -Infinity) || b.value - a.value || a.name.localeCompare(b.name));
}

const cents = (v: number) => Math.round(v * 100);

/** How many holdings rose and fell, and the two that moved the money most; null when no holding has a change. */
export function movers(rows: Row[]) {
  const moved = sorted(rows.filter((r) => r.change != null), 'change');
  if (moved.length === 0) return null;
  const up = moved.filter((r) => cents(r.change!) > 0).length;
  const down = moved.filter((r) => cents(r.change!) < 0).length;
  return { up, down, count: moved.length, best: up > 0 ? moved[0] : null, worst: down > 0 ? moved[moved.length - 1] : null };
}

/** The points of a period, from the day it opens on. */
export function pointsOf(today: Today, period: TodayPeriod): ValuePoint[] {
  return today.series.filter((p) => p.date >= period.opening);
}

/** The periods the chart can show: at least two days. The last price day is not one of them. */
export const chartPeriods = (today: Today) => today.periods.filter((p) => p.kind !== 'DAY' && pointsOf(today, p).length > 1);

/** A round step for about `parts` parts of a span. */
export function stepOf(span: number, parts: number): number {
  const raw = (span || 1) / parts;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999999) ?? 10 * mag;
}

/** Round ticks that enclose the values. */
export function ticksOf(min: number, max: number, parts: number): number[] {
  const step = stepOf(max - min, parts);
  const lo = Math.floor(min / step + 1e-9);
  const hi = Math.max(lo + 1, Math.ceil(max / step - 1e-9));
  return Array.from({ length: hi - lo + 1 }, (_, i) => Math.round((lo + i) * step * 1e6) / 1e6);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Date ticks between two days, as many as fit: years, months or days. */
export function dateTicks(from: string, to: string, width: number): { date: string; text: string }[] {
  const room = Math.max(2, Math.floor(width / 64));
  const [a, b] = [Date.parse(from), Date.parse(to)];
  const span = (b - a) / DAY_MS;
  const out: { date: string; text: string }[] = [];
  if (span > 80) {
    const every = [1, 2, 3, 6, 12, 24, 60, 120].find((e) => span / 30.4 / e <= room) ?? 120;
    const first = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7));
    for (let m = first; ; m++) {
      const date = `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01`;
      if (date > to) return out;
      if (m % every === 0) out.push({ date, text: every >= 12 ? date.slice(0, 4) : `${MONTHS[m % 12]} ’${date.slice(2, 4)}` });
    }
  }
  const every = [1, 2, 7, 14].find((e) => span / e <= room) ?? 14;
  for (let t = b; t >= a; t -= every * DAY_MS) out.unshift({ date: iso(t), text: `${Number(iso(t).slice(8))} ${MONTHS[Number(iso(t).slice(5, 7)) - 1]}` });
  return out;
}
