import { describe, expect, it } from 'vitest';
import { money, moneyShort, parts, percent, points, MINUS } from '../../src/lib/format';

describe('figures', () => {
  it('writes amounts with the currency symbol and a real minus', () => {
    expect(money(2065.594, 'EUR')).toBe('€2,065.59');
    expect(money(-12.3, 'EUR')).toBe(`${MINUS}€12.30`);
    expect(money(4.1, 'EUR', { signed: true })).toBe('+€4.10');
    expect(money(-0.001, 'EUR', { signed: true })).toBe('€0.00');
    expect(money(10, 'NOK')).toBe('NOK 10.00');
  });

  it('writes fractions as percentages and differences as points', () => {
    expect(percent(0.0182)).toBe('1.8%');
    expect(percent(0.0182, { signed: true })).toBe('+1.8%');
    expect(points(-0.0707)).toBe(`${MINUS}7.1 pp`);
  });

  it('keeps separators apart from digits', () => {
    expect(parts('€1,978.20')).toEqual([
      { text: '€1', sep: false },
      { text: ',', sep: true },
      { text: '978', sep: false },
      { text: '.', sep: true },
      { text: '20', sep: false }
    ]);
  });
});

describe('short amounts', () => {
  it('shorten thousands and millions for narrow axes', () => {
    expect(moneyShort(950, 'EUR')).toBe('€950');
    expect(moneyShort(50000, 'EUR', { signed: true })).toBe('+€50k');
    expect(moneyShort(-1500, 'EUR', { signed: true })).toBe('−€1.5k');
    expect(moneyShort(-2_400_000, 'EUR')).toBe('−€2.4m');
    expect(moneyShort(0, 'EUR', { signed: true })).toBe('€0');
  });
});
