// Builds fixtures/demo.json: the synthetic golden page data with performance, plus invented month-by-month growth,
// gold and gap levels, which the synthetic Java run cannot produce, and an invented look-through of a few hundred
// companies (demo-own.mjs). Every figure is synthetic; nothing comes from a
// real portfolio.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inventLookThrough } from './demo-own.mjs';

const source = new URL('../../src/test/resources/golden/performance.json', import.meta.url);
const data = JSON.parse(readFileSync(source, 'utf8'));
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const months = (opening, closing) => {
  const out = [];
  const d = new Date(opening + 'T00:00:00Z');
  const end = new Date(closing + 'T00:00:00Z');
  while (d <= end) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  if (out[out.length - 1] !== closing) out.push(closing);
  return out;
};

const walk = (n, total, wobble) => {
  // a path of n points from 100 to 100 * (1 + total), with monthly noise that cancels out at the end
  const steps = Array.from({ length: n - 1 }, () => (random() - 0.5) * wobble);
  const drift = steps.reduce((a, b) => a + b, 0) / (n - 1);
  const target = Math.log(1 + total) / (n - 1);
  const out = [100];
  for (const s of steps) out.push(out[out.length - 1] * Math.exp(target + s - drift));
  return out;
};

data.comparisons = data.comparisons.filter((c) => c.role !== 'gold');
data.comparisons.push({ isin: 'DE000A0S9GB0', lastPriceDate: '2026-07-20', name: 'Synthetic Gold ETC', returnKind: 'price', role: 'gold', state: 'OK' });

for (const period of data.periods) {
  const result = data.performance.periods.find((p) => p.kind === period.kind);
  const c = period.compare;
  const before = period.beforeTax;
  if (!result || !before) continue;
  const dates = months(result.opening, result.closing);
  const goldTotal = 0.06 + random() * 0.12;
  const you = walk(dates.length, before.portfolioReturn, 0.05);
  const bench = walk(dates.length, before.benchmarkReturn, 0.035);
  const gold = walk(dates.length, goldTotal, 0.04);
  c.growth = dates.map((date, i) => ({ date, portfolio: you[i], benchmark: bench[i], gold: gold[i] }));
  const years = (new Date(result.closing) - new Date(result.opening)) / 31557600000;
  const swing = 0.045 * Math.sqrt(years);
  const ratio = Math.abs(before.points) / swing;
  const behind = before.points < 0;
  const level = ratio <= 1 ? 'ABOUT_LEVEL' : ratio <= 1.96 ? (behind ? 'BEHIND_WITHIN' : 'AHEAD_WITHIN') : behind ? 'CLEARLY_BEHIND' : 'CLEARLY_AHEAD';
  c.reading = { difference: before.points, level, swing };
  // the synthetic run marks every stretch partial (its holdings miss trades); the demo shows complete ones
  for (const s of c.stretches ?? []) s.partial = false;
  period.gold = { benchmarkReturn: goldTotal, difference: before.difference * 0.6, portfolioReturn: before.portfolioReturn, points: before.portfolioReturn - goldTotal, coverage: before.coverage, afterTax: null };
}
inventLookThrough(data, random);
mkdirSync(new URL('../fixtures/', import.meta.url), { recursive: true });
writeFileSync(new URL('../fixtures/demo.json', import.meta.url), JSON.stringify(data));
console.log('fixtures/demo.json written');
