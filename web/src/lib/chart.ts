// Scales and ticks of the growth chart, kept apart from the component so they can be tested.
import { scaleLinear } from 'd3-scale';
import type { GrowthPoint } from './data';

export interface Series {
  key: 'portfolio' | 'benchmark' | 'gold';
  values: number[];
}

/** Round y ticks around the values, always including 100, the start. */
export function yTicks(min: number, max: number): number[] {
  const lo = Math.min(min, 100);
  const hi = Math.max(max, 100);
  const span = hi - lo || 10;
  const raw = span / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 0.999; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

/** Month ticks, every 2, 3, 4, 6 or 12 months, as many as fit with about 64 pixels for each label. */
export function xTicks(points: GrowthPoint[], width = 800): number[] {
  const n = points.length;
  const room = Math.max(2, Math.floor(width / 64));
  const every = [2, 3, 4, 6, 12].find((e) => n / e <= room) ?? 12;
  const out: number[] = [];
  points.forEach((p, i) => {
    const m = Number(p.date.slice(5, 7)) - 1;
    if (i > 0 && i < n - 1 && m % every === 0) out.push(i);
  });
  return out;
}

export function scales(points: GrowthPoint[], width: number, height: number, pad: { l: number; r: number; t: number; b: number }) {
  const values = points.flatMap((p) => [p.portfolio, p.benchmark, ...(p.gold == null ? [] : [p.gold])]);
  const ticks = yTicks(Math.min(...values), Math.max(...values));
  const y = scaleLinear().domain([ticks[0], ticks[ticks.length - 1]]).range([height - pad.b, pad.t]);
  const x = scaleLinear().domain([0, Math.max(1, points.length - 1)]).range([pad.l, width - pad.r]);
  return { x, y, ticks };
}

