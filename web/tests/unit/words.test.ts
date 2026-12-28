import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { levelWords, noComparison, oldPricesLine, signalWords } from '../../src/lib/words';
import { defaultPeriod, oldPrices, signalsInOrder, shownPeriods, type PageData } from '../../src/lib/data';

const data = JSON.parse(readFileSync(new URL('../../../job/test/data/golden/performance.json', import.meta.url), 'utf8')) as PageData;

describe('wording', () => {
  it('reads a gap within the usual swing as luck and a larger one as clear', () => {
    expect(levelWords('BEHIND_WITHIN').clear).toBe(false);
    expect(levelWords('CLEARLY_AHEAD').tag).toBe('A clear gap.');
  });

  it('names the subject of every signal of the synthetic portfolio', () => {
    const signals = signalsInOrder(data);
    expect(signals.length).toBe(data.signalCount);
    for (const s of signals) {
      const w = signalWords(s, data, 'Synthetic All-World ETF');
      expect(w.title).not.toContain('undefined');
      expect(w.line).not.toContain('undefined');
      expect(w.title.length).toBeGreaterThan(5);
    }
  });

  it('shows only available periods', () => {
    expect(shownPeriods(data).map((p) => p.kind)).toContain('ONE_YEAR');
  });

  it('opens with all of it, else with the longest period that can be compared', () => {
    expect(defaultPeriod(['YEAR_TO_DATE', 'ONE_YEAR', 'THREE_YEARS', 'SINCE_FIRST_TRADE'])).toBe('SINCE_FIRST_TRADE');
    expect(defaultPeriod(['YEAR_TO_DATE', 'ONE_YEAR', 'THREE_YEARS'])).toBe('THREE_YEARS');
    expect(defaultPeriod(['YEAR_TO_DATE'])).toBe('YEAR_TO_DATE');
  });
});

describe('old prices', () => {
  const at = (closing: string, valuationDate: string | null, nextAttempt: string | null): PageData => ({
    ...data,
    generatedAt: '2026-12-22T18:06:00Z',
    run: { ...data.run, zone: 'Europe/Vienna', nextAttempt },
    performance: { ...data.performance, valuationDate, periods: data.performance.periods.map((p) => ({ ...p, closing })) }
  });
  it('says up to which day it compares and when it asks again, in the zone of the run', () => {
    const old = oldPrices(at('2026-12-11', '2026-12-22', '2026-12-31T23:30:00Z'))!;
    expect(oldPricesLine(old)).toBe('Compared up to 11 Dec 2026, because newer prices are missing. Lens asks for new prices on 1 Jan 2027.');
  });
  it('names no day when the next attempt is near or unknown', () => {
    expect(oldPrices(at('2026-12-11', '2026-12-22', '2026-12-22T19:00:00Z'))!.next).toBeNull();
    expect(oldPrices(at('2026-12-11', '2026-12-22', null))!.next).toBeNull();
  });
  it('says nothing for prices of the last seven days', () => {
    expect(oldPrices(at('2026-12-15', '2026-12-22', null))).toBeNull();
    expect(oldPrices(at('2026-12-14', '2026-12-22', null))).not.toBeNull();
    expect(oldPrices(at('2026-12-22', null, null))).toBeNull();
  });
  it('names missing prices when nothing is compared', () => {
    const none = { ...data, comparisons: data.comparisons.map((c) => ({ ...c, lastPriceDate: null })) };
    expect(noComparison(none, 'Fund A')).toContain('no prices for Fund A');
  });
});
