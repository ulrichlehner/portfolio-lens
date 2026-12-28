import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { PageData } from '../../src/lib/data';
import { find, indexOf, likeWkn, type Entry, type Index } from '../../src/lib/find';
import { owned } from '../../src/lib/own';
import { holdSentence, notFoundWords, smallShare } from '../../src/lib/words';

const golden = () => JSON.parse(readFileSync(new URL('../../../job/test/data/golden/standard.json', import.meta.url), 'utf8'));
const index = (data: unknown) => indexOf(data as PageData, owned(data as PageData)!);
const labels = (i: Index, text: string) => find(i, text).map((e) => e.label);

const entry = (label: string, more: Partial<Entry> = {}): Entry => ({
  key: label,
  kind: 'company',
  label,
  share: 0.01,
  value: 100,
  parts: [{ name: 'Fund A', direct: false, share: 0.01, value: 100 }],
  names: [label],
  isins: [],
  symbols: [],
  wkns: [],
  ...more
});
const of = (entries: Entry[], open: Partial<Index['open']> = {}): Index => ({
  entries,
  open: { share: 0, names: [], unread: false, ...open },
  companies: entries.length,
  withoutSymbol: entries.filter((e) => !e.symbols.length).length
});

describe('company search in the synthetic run', () => {
  const i = index(golden());

  it('finds a company by name, symbol, ISIN and WKN', () => {
    for (const text of ['apple', 'AAPL', 'us0378331005', '865985', 'Synthetic US']) expect(labels(i, text)[0], text).toBe('Apple');
  });

  it('says that it is held directly and through funds, with each part', () => {
    const [apple] = find(i, 'apple');
    expect(apple.parts.map((p) => [p.name, p.direct, p.value])).toEqual([
      ['Synthetic World Equity ETF', false, 5460],
      ['Synthetic All-World ETF', false, 2000],
      ['Synthetic US Share', true, 1840]
    ]);
    expect(holdSentence(apple)).toBe('Yes. You hold Apple directly and through 2 funds.');
    expect(holdSentence(find(i, 'nvidia')[0])).toBe('Yes. You hold NVIDIA through one fund, not directly.');
  });

  it('finds a held fund by name, symbol without its exchange, and ISIN', () => {
    for (const text of ['world equity', 'eunl', 'EUNL.DE', 'IE00B4L5Y983']) {
      const [fund] = find(i, text);
      expect([fund.kind, fund.label], text).toEqual(['fund', 'Synthetic World Equity ETF']);
    }
    expect(holdSentence(find(i, 'eunl')[0])).toBe('Yes. Synthetic World Equity ETF is a fund you hold.');
  });

  it('finds a holding that is not tied to a company, once', () => {
    const hits = find(i, 'unlisted note');
    expect(hits.map((h) => [h.kind, h.label])).toEqual([['other', 'Synthetic Unlisted Note']]);
    expect(holdSentence(hits[0])).toBe('Yes. You hold Synthetic Unlisted Note directly. It is not tied to a company.');
  });

  it('names what sits inside a fund without a company', () => {
    expect(holdSentence(find(i, 'cash')[0])).toBe('Yes. You hold Cash through one fund. It is not tied to a company.');
    expect(find(i, 'cash')[0].parts[0].name).toBe('Synthetic World Equity ETF');
  });

  it('is not sure about a missing company while a part is open', () => {
    expect(find(i, 'fabrikam')).toEqual([]);
    expect(i.open.share).toBeCloseTo(0.067426);
    const words = notFoundWords(' fabrikam ', i);
    expect(words.answer).toBe('Lens did not find “fabrikam”.');
    expect(words.sure).toContain('It could still be in the 6.7% of your money');
    expect(words.sure).toContain('in Synthetic Unlisted Note and Synthetic World Equity ETF');
  });

  it('reads older page data by name and ISIN', () => {
    const old = golden();
    old.schemaVersion = '1.5.0';
    for (const r of old.lookThrough.COMPANY.rows) for (const k of ['isins', 'symbols', 'wkns']) delete r[k];
    for (const p of old.positions) for (const k of ['symbol', 'wkn']) delete p[k];
    const before = index(old);
    expect(labels(before, 'apple')).toEqual(['Apple']);
    expect(labels(before, 'US0378331005')).toEqual(['Apple']);
    delete old.positions;
    expect(labels(index(old), 'all-world')).toEqual(['Synthetic All-World ETF']);
  });

  it('finds a holding without a value and stays unsure', () => {
    const data = golden();
    data.lookThrough.COMPANY.rows.push({ key: 'EXCLUDED|x', label: 'Fabrikam', exclusion: 'MISSING_VALUATION' });
    const with_ = index(data);
    expect(holdSentence(find(with_, 'fabrikam')[0])).toBe('Yes. You hold Fabrikam, but Lens has no value for it.');
    expect(with_.open.unread).toBe(true);
  });
});

describe('matching', () => {
  it('puts an equal symbol before names, whatever the size', () => {
    const i = of([entry('Abcam Labs', { share: 0.2 }), entry('Zeta', { symbols: ['ABC.DE'], share: 0.001 })]);
    expect(labels(i, 'abc')).toEqual(['Zeta', 'Abcam Labs']);
  });

  it('keeps two listings of the same symbol apart', () => {
    const i = of([entry('One', { symbols: ['ABC.DE'] }), entry('Two', { symbols: ['ABC.L'] })]);
    expect(labels(i, 'ABC.L')).toEqual(['Two']);
    expect(labels(i, 'abc')).toHaveLength(2);
  });

  it('finds a symbol of one letter, but no names by one letter', () => {
    const i = of([entry('Vale Foods'), entry('Card Network', { symbols: ['V'] })]);
    expect(labels(i, 'v')).toEqual(['Card Network']);
  });

  it('ignores capitals, accents, dots and legal forms', () => {
    const i = of([entry("L'Oréal N.V."), entry('Fabrikam'), entry('Großbau AG'), entry('S&P Global Inc.')]);
    for (const text of ['loreal', "l'oreal", 'OREAL', 'oréal nv']) expect(labels(i, text), text).toEqual(["L'Oréal N.V."]);
    expect(labels(i, 'Fabrikam AG')).toEqual(['Fabrikam']);
    expect(labels(i, 'grossbau')).toEqual(['Großbau AG']);
    expect(labels(i, 's&p')).toEqual(['S&P Global Inc.']);
  });

  it('matches the start of words, not their middle, and needs every word', () => {
    const i = of([entry('Pineapple Foods'), entry('Apple'), entry('Blue River Bank')]);
    expect(labels(i, 'apple')).toEqual(['Apple']);
    expect(labels(i, 'river ba')).toEqual(['Blue River Bank']);
    expect(labels(i, 'river oil')).toEqual([]);
  });

  it('finds the start of an ISIN or WKN from four characters', () => {
    const i = of([entry('One', { isins: ['XC0000000010'], wkns: ['A1B2C3'] })]);
    expect(labels(i, 'XC00')).toEqual(['One']);
    expect(labels(i, 'a1b2')).toEqual(['One']);
    expect(labels(i, 'XC0')).toEqual([]);
  });

  it('finds the company ranked 3,500 of 4,000 quickly', () => {
    const i = of(Array.from({ length: 4000 }, (_, n) => entry(`Company${n} Works`, { share: 1 / (n + 2) })));
    const start = performance.now();
    expect(labels(i, 'company3499')).toEqual(['Company3499 Works']);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('answers', () => {
  it('says a plain no only when nothing is open', () => {
    const sure = of([entry('One', { symbols: ['ONE'] })]);
    expect(notFoundWords('x1', sure)).toEqual({ answer: 'No. Nothing you hold matches “x1”.', sure: 'Lens has looked inside everything you own.', tip: null });
    expect(notFoundWords('x1', of([], { unread: true })).answer).toBe('Lens did not find “x1”.');
  });

  it('names at most three open holdings and what else to try', () => {
    const i = of([entry('One')], { share: 0.07, names: ['A', 'B', 'C', 'D'] });
    expect(notFoundWords('xyz', i).sure).toContain('mostly in A, B, C.');
    expect(notFoundWords('xyz', i).tip).toBe('Try the full name too: 1 of 1 companies have no stock symbol here.');
    expect(notFoundWords('A1B2C3', i).tip).toBe('A WKN finds only what you hold directly. Try the name or the ISIN.');
    expect(likeWkn('Boeing')).toBe(false);
  });

  it('shows a tiny share as a share', () => {
    expect([smallShare(0.00001), smallShare(0.0004), smallShare(0.012)]).toEqual(['less than 0.01%', '0.04%', '1.2%']);
  });
});
