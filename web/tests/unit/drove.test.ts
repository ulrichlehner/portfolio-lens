import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { PageData, Stretch } from '../../src/lib/data';
import { addsUp, balance, gapTicks, holdings, sorted, top, stretchLabel, stretchName, whole } from '../../src/lib/drove';
import { droveLine } from '../../src/lib/words';

const data = JSON.parse(readFileSync(new URL('../../../job/test/data/golden/performance.json', import.meta.url), 'utf8')) as PageData;
const s = (kind: Stretch['kind'], opening: string, closing: string, difference = 0): Stretch => ({ kind, opening, closing, difference, partial: false });

describe('holdings', () => {
  const list = holdings(data, 'ONE_YEAR');
  it('joins every holding with its comparison by uuid', () => {
    expect(list.length).toBe(20);
    const first = list.find((h) => h.name === 'Synthetic World Equity ETF')!;
    expect(first.effect).toBeCloseTo(-148.4957, 3);
    expect(first.benchmarkMade).toBeCloseTo(0.1178, 3);
  });
  it('gives shares of the money that add up to one', () => {
    expect(list.reduce((a, h) => a + h.share, 0)).toBeCloseTo(1, 6);
  });
  it('lists a holding without a comparison without an effect, never as zero', () => {
    expect(list.some((h) => h.effect === null)).toBe(true);
    const byEffect = sorted(list, 'effect');
    expect(byEffect[byEffect.length - 1].effect).toBeNull();
    expect(byEffect[0].effect!).toBeGreaterThan(byEffect[1].effect!);
  });
  it('sorts by size', () => {
    const bySize = sorted(list, 'share');
    expect(bySize[0].share).toBeGreaterThanOrEqual(bySize[1].share);
  });
  it('keeps the biggest loser in a cut list, as the last row', () => {
    const base = { share: 0.05, made: 0, benchmarkMade: 0, partial: false };
    const many = [...Array.from({ length: 12 }, (_, i) => ({ ...base, uuid: `h${i}`, name: `H${i}`, effect: 10 + i })), { ...base, uuid: 'loser', name: 'Loser', effect: -500 }, { ...base, uuid: 'none', name: 'None', effect: null }];
    const cut = top(many, 'effect', 10);
    expect(cut.length).toBe(10);
    expect(cut[0].uuid).toBe('h11');
    expect(cut[9].uuid).toBe('loser');
    expect(top(many, 'effect', many.length)).toEqual(sorted(many, 'effect'));
    expect(top(many, 'share', 10)).toEqual(sorted(many, 'share').slice(0, 10));
  });
  it('balances helped, cost and the rest to the period gap', () => {
    const net = data.periods.find((p) => p.kind === 'ONE_YEAR')!.beforeTax!.difference;
    const b = balance(list, net);
    expect(b.helped.sum + b.cost.sum + b.rest).toBeCloseTo(net, 6);
    expect(b.helped.count + b.cost.count).toBeLessThanOrEqual(b.compared);
  });
});

describe('stretches', () => {
  it('labels quarters and years', () => {
    expect(stretchLabel(s('QUARTER', '2025-07-20', '2025-09-30'))).toBe('Q3 ’25');
    expect(stretchLabel(s('QUARTER', '2025-12-31', '2026-03-31'))).toBe('Q1 ’26');
    expect(stretchLabel(s('YEAR', '2023-03-05', '2023-12-31'))).toBe('2023');
    expect(stretchName(s('QUARTER', '2026-06-30', '2026-07-20'))).toBe('Jul to Sep 2026');
  });
  it('knows cut stretches', () => {
    expect(whole(s('QUARTER', '2025-12-31', '2026-03-31'))).toBe(true);
    expect(whole(s('QUARTER', '2026-06-30', '2026-07-20'))).toBe(false);
    expect(whole(s('YEAR', '2023-12-31', '2024-12-31'))).toBe(true);
  });
  it('makes round ticks with zero', () => {
    const t = gapTicks([561, -252, -1216]);
    expect(t).toContain(0);
    expect(t[0]).toBeLessThanOrEqual(-1216);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(561);
    expect(t.length).toBeLessThanOrEqual(7);
  });
  it('says when the stretches do not add up', () => {
    expect(addsUp([s('YEAR', 'a', 'b', 100), s('YEAR', 'b', 'c', -40)], 60)).toBe(true);
    expect(addsUp([s('YEAR', 'a', 'b', 100), s('YEAR', 'b', 'c', -40)], 90)).toBe(false);
  });
  it('the page data has stretches for each compared period', () => {
    const p = data.periods.find((x) => x.kind === 'ONE_YEAR')!;
    expect(p.compare.stretches!.length).toBe(5);
  });
});

describe('words', () => {
  it('counts holdings', () => {
    expect(droveLine(6, 13, 19, 'B')).toBe('6 of your 19 holdings beat the same money in B, 13 fell short.');
    expect(droveLine(3, 0, 3, 'B')).toBe('All of your 3 holdings beat the same money in B.');
  });
});
