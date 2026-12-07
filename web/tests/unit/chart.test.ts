import { describe, expect, it } from 'vitest';
import { xTicks, yTicks } from '../../src/lib/chart';

const months = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2023, 6 + i, 20));
    return { date: d.toISOString().slice(0, 10), portfolio: 100, benchmark: 100, gold: null };
  });

describe('growth chart axes', () => {
  it('has round y ticks that include the start at 100', () => {
    const t = yTicks(96.2, 114.8);
    expect(t).toContain(100);
    expect(t[0]).toBeLessThanOrEqual(96.2);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(114.8);
    const step = t[1] - t[0];
    t.forEach((v, i) => i && expect(v - t[i - 1]).toBeCloseTo(step));
  });

  it('labels fewer months when the chart is narrow', () => {
    expect(xTicks(months(13), 800).length).toBeGreaterThan(xTicks(months(13), 260).length);
    expect(xTicks(months(13), 260).length).toBeLessThanOrEqual(4);
    expect(xTicks(months(40), 800).length).toBeLessThanOrEqual(12);
  });
});
