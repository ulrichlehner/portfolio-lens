// "What drove it?": each holding against the same money in the benchmark, and the gap per stretch, from the page data.
import type { PageData, PeriodKind, Stretch } from './data';

export interface Holding {
  uuid: string;
  name: string;
  /** share of the money at the period's close, of all holdings */
  share: number;
  /** what the holding made in the period; null when Portfolio Performance gives no return */
  made: number | null;
  /** what the same money made in the benchmark; null without a comparison */
  benchmarkMade: number | null;
  /** euros it earned more (positive) or less than the same money in the benchmark; null without a comparison */
  effect: number | null;
  partial: boolean;
}

/** The holdings of a period, joined by uuid with their comparison, largest effect first. */
export function holdings(data: PageData, kind: PeriodKind): Holding[] {
  const result = data.performance.results.find((r) => r.period.kind === kind);
  if (!result?.instruments) return [];
  const compared = new Map((data.performance.benchmarks?.find((b) => b.period.kind === kind)?.instruments ?? []).map((i) => [i.uuid, i]));
  const total = result.instruments.reduce((a, i) => a + Math.max(0, i.performance.valuation?.closingValue ?? 0), 0) || 1;
  return result.instruments.map((i) => {
    const p = i.performance;
    const c = compared.get(p.uuid);
    const effect = c && c.capital > 0 && c.moneyExcess != null ? c.moneyExcess : null;
    return {
      uuid: p.uuid,
      name: p.name,
      share: Math.max(0, p.valuation?.closingValue ?? 0) / total,
      made: p.timeWeighted?.ttwror ?? null,
      benchmarkMade: effect != null ? (c!.benchmarkReturn ?? null) : null,
      effect,
      partial: c?.partial ?? false
    };
  });
}

export type SortKey = 'effect' | 'share';

/** Holdings by effect, helped most first and cost most last, or by share; those without a comparison at the end. */
export function sorted(list: Holding[], by: SortKey): Holding[] {
  const out = [...list];
  if (by === 'share') return out.sort((a, b) => b.share - a.share || a.name.localeCompare(b.name));
  return out.sort((a, b) => {
    if (a.effect == null || b.effect == null) return (a.effect == null ? 1 : 0) - (b.effect == null ? 1 : 0) || b.share - a.share;
    return b.effect - a.effect;
  });
}

/**
 * The rows of a list cut to n: the first by size, or the n largest effects in either direction, shown from helped most
 * to cost most, so the holdings that cost the most stay in view (change keep-comparison-with-old-prices, D3).
 */
export function top(list: Holding[], by: SortKey, n: number): Holding[] {
  if (by === 'share' || n >= list.length) return sorted(list, by).slice(0, n);
  const size = (h: Holding) => (h.effect == null ? -1 : Math.abs(h.effect));
  return sorted([...list].sort((a, b) => size(b) - size(a) || b.share - a.share).slice(0, n), by);
}

export interface Balance {
  helped: { count: number; sum: number };
  cost: { count: number; sum: number };
  compared: number;
  /** what the holdings' effects leave out of the period's gap: cash, fees and taxes */
  rest: number;
}

export function balance(list: Holding[], net: number): Balance {
  const helped = list.filter((h) => h.effect != null && h.effect > 0.005);
  const cost = list.filter((h) => h.effect != null && h.effect < -0.005);
  const sum = (l: Holding[]) => l.reduce((a, h) => a + (h.effect ?? 0), 0);
  const all = sum(list);
  return {
    helped: { count: helped.length, sum: sum(helped) },
    cost: { count: cost.length, sum: sum(cost) },
    compared: list.filter((h) => h.effect != null).length,
    rest: net - all
  };
}

const QUARTER = ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec'];
const Q_SHORT = ['Q1', 'Q2', 'Q3', 'Q4'];

/** Whether a stretch covers its whole quarter or year, or was cut to the period. */
export function whole(s: Stretch): boolean {
  const o = s.opening.slice(5);
  const c = s.closing.slice(5);
  if (s.kind === 'YEAR') return o === '12-31' && c === '12-31';
  const ends = ['03-31', '06-30', '09-30', '12-31'];
  return ends.includes(o) && ends.includes(c);
}

/** The label under a bar: the quarter with its year ("Q3 ’25") or the calendar year ("2024"). */
export function stretchLabel(s: Stretch): string {
  const [y, m] = s.closing.split('-').map(Number);
  // a stretch closes inside its quarter or year, or on its last day
  if (s.kind === 'YEAR') return String(y);
  return `${Q_SHORT[Math.floor((m - 1) / 3)]} ’${String(y).slice(2)}`;
}

/** The stretch in words for the readout: "Jul to Sep 2025" or "2024". */
export function stretchName(s: Stretch): string {
  const [y, m] = s.closing.split('-').map(Number);
  if (s.kind === 'YEAR') return String(y);
  return `${QUARTER[Math.floor((m - 1) / 3)]} ${y}`;
}

/** Round ticks from below the smallest to above the largest value, always with zero, at most six. */
export function gapTicks(values: number[]): number[] {
  const hi0 = Math.max(0, ...values);
  const lo0 = Math.min(0, ...values);
  const span = hi0 - lo0 || 1;
  const mag = Math.pow(10, Math.floor(Math.log10(span)));
  const step = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10].map((f) => f * mag).find((st) => span / st <= 5) ?? 10 * mag;
  const lo = Math.floor(lo0 / step + 1e-9) * step;
  const hi = Math.ceil(hi0 / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/** Whether the stretches add up to the period's gap within 5 %; a gap carries over and grows, so they often do not. */
export function addsUp(stretches: Stretch[], net: number): boolean {
  const sum = stretches.reduce((a, s) => a + s.difference, 0);
  return Math.abs(sum - net) <= Math.max(Math.abs(net) * 0.05, 1);
}
