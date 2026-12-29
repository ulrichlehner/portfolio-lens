import { describe, expect, it } from 'vitest';
import type { PageData } from '../../src/lib/data';
import { chartPeriods, dateTicks, movers, overall, percentOf, periodOf, pointsOf, priceDayName, rowsOf, sorted, thisYear, ticksOf, todayOf, type Today } from '../../src/lib/today';

const period = (kind: Today['periods'][number]['kind'], opening: string, openingValue: number, added: number, gain: number) => ({ kind, opening, openingValue, added, gain });
const today: Today = {
  date: '2026-12-29',
  value: 48250.4,
  lastPriceDay: '2026-12-29',
  firstTrade: '2021-01-04',
  periods: [period('DAY', '2026-12-28', 48064.1, 0, 186.3), period('MONTH', '2026-11-29', 47000, 800, 450.4), period('YEAR_TO_DATE', '2025-12-31', 40000, 3870.4, 4380), period('ALL', '2021-01-03', 0, 35900, 12350.4)],
  parts: { held: 10420.1, sold: 1960, dividends: 845.5, costs: -875.2 },
  yearly: { rate: 0.091, missing: null },
  series: ['2021-01-04', '2025-12-31', '2026-12-28', '2026-12-29'].map((date, i) => ({ date, value: 1000 * (i + 1), putIn: 900 * (i + 1) })),
  holdings: [
    { uuid: 'a', change: 96.66, changeBase: 21383.34, gain: 6980, cost: 14500 },
    { uuid: 'b', change: -28.1, changeBase: 2428.1, gain: -620, cost: 3020 },
    { uuid: 'c', change: null, changeBase: null, gain: null, cost: null }
  ]
};
const position = (uuid: string, value: number, date: string) => ({ uuid, name: 'Name ' + uuid, shares: 10, value, price: value / 10, quote: { value: value / 10, currency: 'USD', date } });
const data = {
  performance: { reportingCurrency: 'EUR' },
  positions: [position('b', 2400, '2026-12-29'), position('a', 21480, '2026-12-29'), position('c', 5000, '2026-12-23')],
  today
} as unknown as PageData;

describe('today', () => {
  it('gives the change of the day and the gain overall in percent', () => {
    expect(percentOf(periodOf(today, 'DAY')!)).toBeCloseTo(0.003876, 6);
    expect(overall(today)).toEqual({ gain: 12350.4, putIn: 35900, percent: 12350.4 / 35900 });
  });
  it('counts money added as money at work, never money taken out', () => {
    expect(percentOf(period('MONTH', '', 1000, 1000, 100))).toBe(0.05);
    expect(percentOf(period('MONTH', '', 1000, -500, 100))).toBe(0.1);
  });
  it('gives no percentage once more was taken out than put in', () => {
    expect(overall({ ...today, periods: [period('ALL', '', 0, -200, 900)] })!.percent).toBeNull();
  });
  it('names the last price day', () => {
    expect(priceDayName(today)).toBe('Today');
    // 2026-12-27 is a Sunday
    expect(priceDayName({ ...today, date: '2026-12-27', lastPriceDay: '2026-12-25' })).toBe('Friday');
    expect(priceDayName({ ...today, lastPriceDay: '2026-12-10' })).toBe('10 Dec 2026');
    expect(priceDayName({ ...today, lastPriceDay: null })).toBeNull();
  });
  it('shows the gain since the first trade as this year for someone who started this year', () => {
    const all = period('ALL', '2026-02-28', 0, 100, 5);
    expect(thisYear({ ...today, firstTrade: '2026-03-01', periods: [all] })).toBe(all);
    expect(thisYear({ ...today, periods: [all] })).toBeNull();
  });
  it('gives a row with an old price its date and no change', () => {
    const c = rowsOf(data, today).find((r) => r.uuid === 'c')!;
    expect([c.oldPrice, c.change, c.changePercent]).toEqual(['2026-12-23', null, null]);
  });
  it('shows the price in its own currency', () => {
    const a = rowsOf(data, today).find((r) => r.uuid === 'a')!;
    expect([a.price, a.currency, a.oldPrice]).toEqual([2148, 'USD', null]);
    expect(a.gainPercent).toBeCloseTo(6980 / 14500);
  });
  it('sorts by value, change and gain, rows without a figure last', () => {
    const rows = rowsOf(data, today);
    expect(sorted(rows, 'value').map((r) => r.uuid)).toEqual(['a', 'c', 'b']);
    expect(sorted(rows, 'change').map((r) => r.uuid)).toEqual(['a', 'b', 'c']);
    expect(sorted(rows, 'gain').map((r) => r.uuid)).toEqual(['a', 'b', 'c']);
  });
  it('counts the holdings that rose and fell and names the two that moved most', () => {
    const m = movers(rowsOf(data, today))!;
    expect([m.up, m.down, m.count, m.best?.uuid, m.worst?.uuid]).toEqual([1, 1, 2, 'a', 'b']);
    expect(movers([])).toBeNull();
  });
  it('names no worst holding on a day without a loss', () => {
    const rows = rowsOf(data, today).filter((r) => r.uuid === 'a');
    expect(movers(rows)!.worst).toBeNull();
  });
  it('charts a period from its opening on, and leaves out one with a single day', () => {
    expect(pointsOf(today, periodOf(today, 'YEAR_TO_DATE')!).map((p) => p.date)).toEqual(['2025-12-31', '2026-12-28', '2026-12-29']);
    expect(chartPeriods(today).map((p) => p.kind)).toEqual(['MONTH', 'YEAR_TO_DATE', 'ALL']);
    expect(chartPeriods({ ...today, series: today.series.slice(-1) })).toEqual([]);
  });
  it('is empty for page data without its figures', () => {
    expect(todayOf({} as PageData)).toBeNull();
    expect(todayOf(null)).toBeNull();
    expect(todayOf({ today: { ...today, holdings: [] } } as unknown as PageData)).toBeNull();
  });
  it('encloses the values with round ticks', () => {
    expect(ticksOf(0, 48250, 5)).toEqual([0, 10000, 20000, 30000, 40000, 50000]);
    expect(ticksOf(46800, 48600, 5)).toEqual([46500, 47000, 47500, 48000, 48500, 49000]);
    expect(ticksOf(0, 0, 6).length).toBeGreaterThan(1);
  });
  it('labels years, months or days, as many as fit', () => {
    expect(dateTicks('2021-01-04', '2026-12-29', 600).map((t) => t.text)).toEqual(['2022', '2023', '2024', '2025', '2026']);
    expect(dateTicks('2025-12-31', '2026-12-29', 500).map((t) => t.text)).toEqual(['Jan ’26', 'Mar ’26', 'May ’26', 'Jul ’26', 'Sep ’26', 'Nov ’26']);
    expect(dateTicks('2026-11-29', '2026-12-29', 400).map((t) => t.text)).toEqual(['1 Dec', '8 Dec', '15 Dec', '22 Dec', '29 Dec']);
    expect(dateTicks('2020-12-01', '2020-12-29', 100).length).toBeLessThan(4);
  });
});
