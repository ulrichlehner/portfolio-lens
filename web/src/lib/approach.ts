// "Is my approach worth it?": the mix against the benchmark alone, since the first trade.
import type { BetRow, GrowthPoint, PageData } from './data';

/** The largest fall from a running high, as a negative fraction; 0 when the line never falls. */
export function deepestDrop(values: number[]): number {
  let high = -Infinity;
  let worst = 0;
  for (const v of values) {
    if (v > high) high = v;
    else if (high > 0) worst = Math.min(worst, v / high - 1);
  }
  return worst;
}

/** The deepest drop of the portfolio and the benchmark in the monthly growth line; null without one. */
export function drops(points: GrowthPoint[]): { you: number; benchmark: number } | null {
  if (points.length < 3) return null;
  return { you: deepestDrop(points.map((p) => p.portfolio)), benchmark: deepestDrop(points.map((p) => p.benchmark)) };
}

/** Holdings with money in them at the close of the history. */
export function holdingCount(data: PageData): number {
  const since = data.performance.results.find((r) => r.period.kind === 'SINCE_FIRST_TRADE') ?? data.performance.results[data.performance.results.length - 1];
  return (since?.instruments ?? []).filter((i) => (i.performance.valuation?.closingValue ?? 0) > 0).length;
}

/** The bets in the order of the list: the core first, then by what they earned more or less, best first. */
export function bets(data: PageData): BetRow[] {
  const rows = data.strategy?.bets?.rows ?? [];
  return [...rows].sort((a, b) => Number(b.core) - Number(a.core) || b.moneyExcess - a.moneyExcess);
}

/** A bet's verdict in plain words. */
export function verdictWords(row: BetRow): string {
  const v = row.verdict;
  if (!v || v.kind === 'TOO_SHORT') return 'Too early to tell';
  if (v.kind === 'DISTINGUISHABLE') return 'More than luck';
  if (v.yearsNeeded != null && Number.isFinite(v.yearsNeeded)) {
    const y = Math.ceil(v.yearsNeeded);
    return y > 50 ? 'Could be luck' : `Could be luck, ${y} years to tell`;
  }
  return 'Could be luck';
}

/** Round percent ticks around the yearly returns, always with zero. */
export function percentTicks(values: number[]): number[] {
  const hi0 = Math.max(0, ...values);
  const lo0 = Math.min(0, ...values);
  const span = hi0 - lo0 || 0.1;
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5].find((st) => span / st <= 5) ?? 1;
  const lo = Math.floor(lo0 / step + 1e-9) * step;
  const hi = Math.ceil(hi0 / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}
