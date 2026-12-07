import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { owned, topShare, treeGroups, COUNTRY_GROUPS } from '../../src/lib/own';
import { benchmarkSentence, concentrationHeadline, groupName, shareWords } from '../../src/lib/words';
import type { PageData } from '../../src/lib/data';

const golden = (name: string) => JSON.parse(readFileSync(new URL(`../../../src/test/resources/golden/${name}.json`, import.meta.url), 'utf8')) as PageData;

describe('what you own', () => {
  it('reads the companies, their groups and the benchmark weights of the synthetic run', () => {
    const o = owned(golden('performance'))!;
    expect(o.companies.map((c) => c.label)).toEqual(['Apple', 'Microsoft', 'Synthetic German Share', 'NVIDIA']);
    expect(o.companies[0].benchmarkShare).toBeCloseTo(0.4);
    expect(o.companies[3].benchmarkShare).toBe(0);
    expect(o.companies[0].sector?.label).toBe('Information Technology');
    expect(o.companies[2].country?.label).toBe('Germany');
    expect(o.others.map((x) => x.kind)).toEqual(['UNRESOLVED']);
    expect(o.companiesShare + o.others.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 4);
    expect(topShare(o, 10)).toBeCloseTo(o.companiesShare, 6);
  });

  it('has no benchmark weights without the benchmark composition', () => {
    const o = owned(golden('standard'))!;
    expect(o.companies.every((c) => c.benchmarkShare === null)).toBe(true);
    expect(o.benchmarkMix).toBeNull();
  });

  it('merges the countries after the largest into one group', () => {
    const o = owned(golden('performance'))!;
    const many = { ...o, countries: Array.from({ length: 12 }, (_, i) => ({ key: `group:country:${i}`, label: `Country ${i}`, share: 0.08 - i * 0.005, companies: [o.companies[i % 4]] })) };
    const groups = treeGroups(many, 'country');
    expect(groups).toHaveLength(COUNTRY_GROUPS + 1);
    expect(groupName(groups[COUNTRY_GROUPS].key, groups[COUNTRY_GROUPS].label, 'country')).toBe('Other countries');
  });
});

describe('wording of what you own', () => {
  it('says shares in everyday words when a fraction is close', () => {
    expect(shareWords(0.334)).toBe('a third');
    expect(shareWords(0.52)).toBe('about half');
    expect(shareWords(0.43)).toBe('about two fifths');
    expect(shareWords(0.46)).toBe('46%');
  });

  it('heads the view with the ten largest companies', () => {
    expect(concentrationHeadline(320, 0.33)).toBe('Ten companies are a third of your money.');
    expect(concentrationHeadline(4, 0.93)).toBe('Four companies are 93% of your money.');
  });

  it('compares a company with the benchmark by name', () => {
    expect(benchmarkSentence('Apple', 0.4, 0.04, 'Synthetic ETF')).toBe('Synthetic ETF has 4.0% in Apple. You hold more of it.');
    expect(benchmarkSentence('NVIDIA', 0.1, 0, 'Synthetic ETF')).toBe('Synthetic ETF does not hold NVIDIA.');
  });

  it('names lines of business in plain words', () => {
    expect(groupName('group:sector:40', 'Financials', 'sector')).toBe('Banks and insurers');
  });
});
