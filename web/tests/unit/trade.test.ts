import { describe, expect, it } from 'vitest';
import type { PageData } from '../../src/lib/data';
import type { Owned, Company, Group } from '../../src/lib/own';
import { factor, fifoGain, outcome, parseTrade, step, switchOf, tryHoldings, type TryHolding } from '../../src/lib/trade';

// A fund worth 20,000 holding A (12,000) and B (8,000), and a share of C worth 5,000: 25,000 in all.
const company = (key: string, label: string, contributions: [string, number][]): Company => {
  const total = contributions.reduce((a, [, v]) => a + v, 0);
  return { key, label, share: total / 25_000, total, direct: 0, contributions: contributions.map(([origin, value]) => ({ origin, direct: origin === 'Share C', share: value / 25_000, value })), benchmarkShare: null, sector: null, country: null };
};
const A = company('a', 'Alpha', [['Fund', 12_000]]);
const B = company('b', 'Beta', [['Fund', 8_000]]);
const C = company('c', 'Gamma', [['Share C', 5_000]]);
const group = (label: string, companies: Company[]): Group => ({ key: label, label, share: 0, companies });
const owned = { total: 25_000, companies: [A, B, C], sectors: [group('Tech', [A]), group('Banks', [B, C])] } as unknown as Owned;
const instrument = (uuid: string, name: string, kind: string, value: number) => ({ kind, performance: { uuid, name, valuation: { closingValue: value, openingValue: value }, timeWeighted: null } });
const data = {
  performance: {
    results: [{ period: { kind: 'SINCE_FIRST_TRADE' }, instruments: [instrument('f', 'Fund', 'FUND', 20_000), instrument('s', 'Share C', 'SHARE', 5_000), instrument('x', 'Sold', 'SHARE', 0)] }],
    taxRate: { rate: 0.25, set: true }
  },
  strategy: {
    cost: { ters: [{ uuid: 'f', name: 'Fund', ter: 0.005 }] },
    sales: [
      {
        uuid: 'f',
        lots: [
          { start: '2024-01-01', entry: 4_000, current: 6_000 },
          { start: '2023-01-01', entry: 10_000, current: 14_000 }
        ],
        offsets: [{ name: 'Other', gain: -300 }]
      }
    ],
    switches: [{ uuid: 'f', taxNow: 1500, costDifference: 0.003, breakEven: { '5': -0.002, '10': -0.001 } }]
  }
} as unknown as PageData;
const fund = tryHoldings(data)[0];

describe('the holdings to try', () => {
  it('lists the holdings with a value, largest first', () => {
    expect(tryHoldings(data).map((h) => h.name)).toEqual(['Fund', 'Share C']);
  });
  it('steps by 1,000, or 5% of a small holding', () => {
    expect(step(40_000)).toBe(1000);
    expect(step(5_000)).toBe(250);
  });
});

describe('a trade', () => {
  it('scales everything held through the fund', () => {
    expect(factor({ holding: fund, side: 'sell', amount: 5_000 })).toBeCloseTo(0.75);
    expect(factor({ holding: fund, side: 'buy', amount: 5_000 })).toBeCloseTo(1.25);
  });

  it('sells a quarter of the fund: shares are recomputed over the new total', () => {
    const o = outcome(data, owned, { holding: fund, side: 'sell', amount: 5_000 });
    expect(o.invested).toEqual({ now: 25_000, after: 20_000 });
    expect(o.company!.now).toEqual({ label: 'Alpha', share: 12_000 / 25_000 });
    expect(o.company!.after.share).toBeCloseTo(9_000 / 20_000);
    expect(o.business!.now).toEqual({ label: 'Banks', share: 13_000 / 25_000 });
    expect(o.business!.after.share).toBeCloseTo(11_000 / 20_000);
    expect(o.fees!.now).toBeCloseTo(100);
    expect(o.fees!.after).toBeCloseTo(75);
  });

  it('names a new biggest company when selling changes it', () => {
    const o = outcome(data, owned, { holding: fund, side: 'sell', amount: 16_000 });
    expect(o.company!.after.label).toBe('Gamma');
  });

  it('only buying the share leaves the fund fees and adds no tax', () => {
    const share = tryHoldings(data)[1];
    const o = outcome(data, owned, { holding: share, side: 'buy', amount: 5_000 });
    expect(o.company!.after).toEqual({ label: 'Alpha', share: 12_000 / 30_000 });
    expect(o.fees!.after).toBeCloseTo(100);
    expect(o.tax).toBeNull();
  });
});

describe('fund fees', () => {
  it('are unknown, not zero, without any known running cost', () => {
    const none = { ...data, strategy: { ...data.strategy, cost: { ters: [] } } } as unknown as PageData;
    expect(outcome(none, owned, { holding: fund, side: 'sell', amount: 1_000 }).fees).toBeNull();
  });
});

describe('the tax of a sale', () => {
  it('closes the oldest lots first, the last one in part', () => {
    // the scenario of the spec: 1,000 → 1,500, then 2,000 → 1,800; selling 2,000 realizes about 444
    const lots = [
      { start: '2023-01-01', entry: 1000, current: 1500 },
      { start: '2024-01-01', entry: 2000, current: 1800 }
    ];
    const gain = fifoGain(lots, 2000);
    expect(gain).toBeCloseTo(500 - (500 / 1800) * 200, 6);
    expect(gain * 0.25).toBeCloseTo(111.1, 1);
  });

  it('estimates the tax at the rate and names the losses that could offset it', () => {
    const o = outcome(data, owned, { holding: fund, side: 'sell', amount: 14_000 });
    const tax = o.tax as Exclude<typeof o.tax, 'no-lots' | null>;
    expect(tax.gain).toBeCloseTo(4_000);
    expect(tax.tax).toBeCloseTo(1_000);
    expect(tax.set).toBe(true);
    expect(tax.offsets).toEqual({ names: ['Other'], loss: 300 });
  });

  it('is never below zero, and asks for a rate without one', () => {
    const loss = { ...data, performance: { ...data.performance, taxRate: null } } as unknown as PageData;
    const o = outcome(loss, owned, { holding: fund, side: 'sell', amount: 1_000 });
    expect(o.tax).toMatchObject({ tax: null, rate: null });
    expect(fifoGain([{ start: '2023-01-01', entry: 1000, current: 800 }], 800)).toBeCloseTo(-200);
  });

  it('says when there are no lots', () => {
    const share = tryHoldings(data)[1];
    expect(outcome(data, owned, { holding: share, side: 'sell', amount: 1_000 }).tax).toBe('no-lots');
  });
});

describe('the address', () => {
  it('reads the holding, the side and the amount, within the holding', () => {
    const list: TryHolding[] = tryHoldings(data);
    expect(parseTrade(new URLSearchParams('h=s&do=buy&amount=2000'), list)).toMatchObject({ side: 'buy', amount: 2000, holding: { uuid: 's' } });
    expect(parseTrade(new URLSearchParams('h=f&amount=99999'), list)!.amount).toBe(20_000);
    expect(parseTrade(new URLSearchParams(''), list)).toMatchObject({ side: 'sell', amount: 5_000, holding: { uuid: 'f' } });
  });
  it('reads the switch to the benchmark', () => {
    expect(switchOf(data, 'f')).toEqual({ taxNow: 1500, costDifference: 0.003, breakEven: -0.001 });
    expect(switchOf(data, 's')).toBeNull();
  });
});
