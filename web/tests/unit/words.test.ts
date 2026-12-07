import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { levelWords, signalWords } from '../../src/lib/words';
import { signalsInOrder, shownPeriods, type PageData } from '../../src/lib/data';

const data = JSON.parse(readFileSync(new URL('../../../src/test/resources/golden/performance.json', import.meta.url), 'utf8')) as PageData;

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
});
