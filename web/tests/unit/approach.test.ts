import { describe, expect, it } from 'vitest';
import type { BetRow } from '../../src/lib/data';
import { deepestDrop, percentTicks, verdictWords } from '../../src/lib/approach';
import { gapTicks } from '../../src/lib/drove';
import { approachHeadline, yearsLine } from '../../src/lib/words';

const row = (verdict: BetRow['verdict']): BetRow => ({ key: 'k', label: 'A', core: false, members: [], share: 0.1, moneyExcess: 0, perYear: null, sold: false, verdict });

describe('deepest drop', () => {
  it('is the largest fall from a running high', () => {
    expect(deepestDrop([100, 110, 99, 120, 90, 130])).toBeCloseTo(-0.25, 6);
  });
  it('is zero for a line that never falls', () => {
    expect(deepestDrop([100, 101, 105])).toBe(0);
  });
});

describe('verdicts in words', () => {
  it('says what can be told', () => {
    expect(verdictWords(row({ kind: 'TOO_SHORT', months: 20, yearsNeeded: null }))).toBe('Too early to tell');
    expect(verdictWords(row({ kind: 'LUCK', months: 40, yearsNeeded: 11.2 }))).toBe('Could be luck, 12 years to tell');
    expect(verdictWords(row({ kind: 'LUCK', months: 40, yearsNeeded: 400 }))).toBe('Could be luck');
    expect(verdictWords(row({ kind: 'DISTINGUISHABLE', months: 40, yearsNeeded: null }))).toBe('More than luck');
    expect(verdictWords(row(null))).toBe('Too early to tell');
  });
});

describe('ticks', () => {
  it('start at zero when nothing is negative', () => {
    expect(percentTicks([0.04, 0.11])[0]).toBe(0);
    expect(gapTicks([100, 400])[0]).toBe(0);
  });
  it('reach below the lowest value', () => {
    const t = percentTicks([-0.13, 0.2]);
    expect(t[0]).toBeLessThanOrEqual(-0.13);
    expect(t).toContain(0);
  });
});

describe('words', () => {
  it('heads the view with the money', () => {
    expect(approachHeadline('€6,024', false, 'B')).toBe('B alone would have left you €6,024 richer.');
    expect(approachHeadline('€10', true, 'B')).toBe('Your mix beat B alone by €10.');
  });
  it('counts the years ahead', () => {
    expect(yearsLine(1, [2024, 2025])).toBe('You were ahead in 1 of the 2 complete calendar years, 2024 to 2025.');
    expect(yearsLine(0, [])).toMatch(/needs a complete calendar year/);
  });
});
