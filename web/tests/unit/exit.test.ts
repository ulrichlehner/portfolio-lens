import { describe, expect, it } from 'vitest';
import type { PageData } from '../../src/lib/data';
import { betOf, choices, exitStatus, gainsThisYear, monthlySwing, replay, whipsaw, type Position } from '../../src/lib/exit';
import { csv, ordersOf, text } from '../../src/lib/orders';

// Synthetic single share "Chip Co": bought at 100, rose to 148, fell to 80. 25 shares.
const history = [
  ['2025-01-31', 100],
  ['2025-02-28', 112],
  ['2025-03-31', 130],
  ['2025-04-30', 148],
  ['2025-05-31', 125],
  ['2025-06-30', 110],
  ['2025-07-31', 95],
  ['2025-08-31', 80]
].map(([date, price]) => ({ date: date as string, price: price as number }));
const position = (over: Partial<Position> = {}): Position => ({
  uuid: 'c',
  name: 'Chip Co',
  isin: 'XS0000000001',
  shares: 25,
  value: 2_000,
  price: 80,
  quote: { value: 80, currency: 'EUR', date: '2025-08-29' },
  history,
  high: { date: '2025-04-30', price: 148 },
  ...over
});
const data = (current = 2_000, extra: Record<string, unknown> = {}) =>
  ({
    generatedAt: '2025-08-31T10:00:00Z',
    performance: {
      valuationDate: '2025-08-31',
      taxRate: { rate: 0.275, set: true },
      benchmarks: [{ period: { kind: 'SINCE_FIRST_TRADE' }, instruments: [{ uuid: 'c', excessReturn: -0.3 }] }],
      results: [{ period: { kind: 'SINCE_FIRST_TRADE' }, instruments: [{ trades: [{ status: 'closed', end: { date: '2025-03-01', time: { hour: 0, minute: 0, nano: 0, second: 0 } }, profitLoss: 3_000 }, { status: 'closed', end: '2024-03-01T00:00', profitLoss: 900 }] }] }]
    },
    strategy: { sales: [{ uuid: 'c', lots: [{ start: '2025-01-31T00:00', entry: 2_500, current }], offsets: [] }] },
    ...extra
  }) as unknown as PageData;

describe('a bet', () => {
  it('knows the price paid, the first lot and the high since then', () => {
    const bet = betOf(data(), position());
    expect(bet.paid).toBe(100);
    expect(bet.since).toBe('2025-01-31');
    expect(bet.high).toEqual({ date: '2025-04-30', price: 148 });
    expect(bet.excess).toBe(-0.3);
  });

  it('ignores a high from before the first open lot', () => {
    const bet = betOf(data(), position({ high: { date: '2024-06-30', price: 300 } }));
    expect(bet.high.price).toBe(148);
  });
});

describe('exit rules today', () => {
  it('turns a trailing stop into the stop price to keep, and sells when it is hit', () => {
    const bet = betOf(data(3_250), position({ price: 130, value: 3_250 }));
    const status = exitStatus(bet, { trailing: 0.2 }, '2025-08-31', 'EUR');
    expect(status.stop).toBeCloseTo(118.4, 5);
    expect(status.instructions[0].text).toBe('Keep a stop order at €118.40');
    expect(status.step).toBeNull();
    const hit = exitStatus(betOf(data(), position()), { trailing: 0.2 }, '2025-08-31', 'EUR');
    expect(hit.step).toMatchObject({ side: 'sell', amount: 2_000 });
    expect(hit.step!.reasons[0].text).toBe('Chip Co fell 45.9% from its high, your rule sells at 20%');
  });

  it('sells at the stop loss below the price paid', () => {
    const status = exitStatus(betOf(data(2_100), position({ price: 84, value: 2_100 })), { stopLoss: 0.15 }, '2025-08-31', 'EUR');
    expect(status.stop).toBeCloseTo(85, 5);
    expect(status.step).toMatchObject({ side: 'sell', amount: 2_100 });
  });

  it('keeps a limit order for the part a take profit sells', () => {
    const status = exitStatus(betOf(data(3_250), position({ price: 130, value: 3_250 })), { takeProfit: { gain: 0.5, part: 0.5 } }, '2025-08-31', 'EUR');
    expect(status.instructions[0]).toMatchObject({ kind: 'limit', price: 150, shares: 12, fired: false });
  });

  it('sells after the time limit only when behind the benchmark', () => {
    const bet = betOf(data(), position());
    expect(exitStatus(bet, { timeLimit: 6 }, '2025-08-31', 'EUR').step).toMatchObject({ side: 'sell' });
    expect(exitStatus(bet, { timeLimit: 24 }, '2025-08-31', 'EUR').instructions[0].text).toBe('Due on 2027-01-31; it is 30% behind so far');
  });
});

describe('what a rule would have done', () => {
  it('sells a 20% trailing stop near the high and compares it with holding', () => {
    const r = replay(betOf(data(), position()), { trailing: 0.2 });
    expect(r.sold).toEqual({ date: '2025-06-30', price: 110 });
    expect(r.againstHold).toBe(750);
    expect(r.gain).toBe(250);
  });

  it('takes half the profit at +30%', () => {
    const r = replay(betOf(data(), position()), { takeProfit: { gain: 0.3, part: 0.5 } });
    expect(r.sold).toEqual({ date: '2025-03-31', price: 130 });
    expect(r.againstHold).toBe(625);
  });

  it('counts how often a tight stop was hit and the price came back', () => {
    const bet = betOf(data(), position({ history: [100, 92, 105, 96, 110, 70].map((price, i) => ({ date: `2025-0${i + 2}-28`, price })), price: 70 }));
    const w = whipsaw(bet, 0.05);
    expect(w.hits).toBe(3);
    expect(w.recovered).toBe(2);
    expect(monthlySwing(bet)).toBeGreaterThan(0.1);
  });
});

describe('a bet without a rule', () => {
  it('shows the loss a sale realizes and the tax it could save against this year\'s gains', () => {
    const c = choices(data(), betOf(data(), position()));
    expect(c.gain).toBe(-500);
    expect(c.tax).toBe(0);
    expect(c.offset).toEqual({ gains: 3_000, saves: 137.5 });
    expect(gainsThisYear(data(), '2024')).toBe(900);
  });
});

describe('the order list', () => {
  it('lists steps and standing orders, with shares rounded down and no account number', () => {
    const bet = betOf(data(3_250), position({ price: 130, value: 3_250 }));
    const exits = [exitStatus(bet, { trailing: 0.2 }, '2025-08-31', 'EUR')];
    const steps = [{ uuid: 'c', name: 'Chip Co', side: 'sell' as const, amount: 1_000, reasons: [{ rule: 'band' as const, text: 'Satellite is 31%' }] }];
    const orders = ordersOf(steps, exits, [position({ price: 130 })], new Map([['c', 'SHARE']]));
    expect(orders.map((o) => [o.side, o.type, o.shares, o.price])).toEqual([
      ['Sell', 'Market or limit', 7, 130],
      ['Sell', 'Stop', 25, 118.4]
    ]);
    expect(orders[0].limit).toBe(128.7);
    const file = csv(orders, 'EUR');
    expect(file.split('\n').filter(Boolean)).toHaveLength(3);
    expect(file.startsWith('ISIN,Name,Side,Type,Amount (EUR)')).toBe(true);
    expect(text(orders, 'EUR').split('\n')[1]).toBe('Sell 25 shares of Chip Co (XS0000000001) stop at €118.40');
  });
});
