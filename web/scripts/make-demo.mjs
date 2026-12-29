// Builds fixtures/demo.json: the synthetic golden page data with performance, plus invented month-by-month growth,
// gold and gap levels, which the synthetic Java run cannot produce, and an invented look-through of a few hundred
// companies (demo-own.mjs). Every figure is synthetic; nothing comes from a
// real portfolio.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { inventLookThrough } from './demo-own.mjs';
import { inventToday } from './demo-today.mjs';

const source = new URL('../../job/test/data/golden/performance.json', import.meta.url);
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
// the approach view: complete calendar years, the fund fees and the verdicts of the bets, invented
if (data.strategy) {
  const since = data.periods.find((p) => p.kind === 'SINCE_FIRST_TRADE');
  const growth = since?.compare.growth ?? [];
  const yearly = (key, year) => {
    const at = (y) => growth.filter((g) => g.date <= `${y}-12-31`).at(-1)?.[key];
    const a = at(year - 1);
    const b = at(year);
    return a && b ? b / a - 1 : null;
  };
  data.strategy.evidence = {
    months: 40,
    risk: { months: 40, meanExcess: -0.012, trackingError: 0.041, informationRatio: -0.29 },
    years: [2024, 2025].map((year) => ({ year, portfolio: yearly('portfolio', year) ?? 0.08, benchmark: yearly('benchmark', year) ?? 0.1 }))
  };
  const securities = data.performance.results.at(-1).instruments.reduce((a, i) => a + (i.performance.valuation?.closingValue ?? 0), 0);
  data.strategy.cost.funds = { portfolio: Math.round(securities * 0.0029), benchmark: Math.round(securities * 0.002), unknown: [] };
  data.strategy.bets.leftOut = {};
  data.strategy.bets.rows.forEach((r, i) => {
    r.verdict = i % 7 === 3 ? { kind: 'DISTINGUISHABLE', months: 40, yearsNeeded: null } : i % 5 === 4 ? { kind: 'TOO_SHORT', months: 20, yearsNeeded: null } : { kind: 'LUCK', months: 40, yearsNeeded: 6 + (i * 7) % 30 };
  });
}
// the demo holdings: the synthetic run names most of them "Synthetic Holding N"; give them fund names, so that the
// look-through, the holdings and the trades in "Try it" tell one story
const NAMES = ['Synthetic Technology ETF', 'Synthetic Quality Fund', 'Synthetic Emerging Markets ETF', 'Synthetic Small Cap Fund', 'Synthetic Europe ETF', 'Synthetic US Large Cap ETF', 'Synthetic Dividend Fund', 'Synthetic Health Care ETF', 'Synthetic Japan ETF', 'Synthetic Clean Energy ETF', 'Synthetic Financials ETF', 'Synthetic Industrials ETF', 'Synthetic Consumer Fund'];
{
  const since = data.performance.results.find((r) => r.period.kind === 'SINCE_FIRST_TRADE');
  const others = since.instruments
    .filter((i) => /^Synthetic Holding \d+$/.test(i.performance.name))
    .sort((a, b) => (b.performance.valuation?.closingValue ?? 0) - (a.performance.valuation?.closingValue ?? 0));
  const renamed = new Map(others.slice(0, NAMES.length).map((i, n) => [i.performance.name, NAMES[n]]));
  let text = JSON.stringify(data);
  for (const [from, to] of renamed) text = text.replace(new RegExp(`${from}(?!\\d)`, 'g'), to);
  Object.assign(data, JSON.parse(text));
  const funds = new Set(NAMES);
  for (const r of data.performance.results) for (const i of r.instruments ?? []) if (funds.has(i.performance.name)) i.kind = 'FUND';
}
if (data.strategy) {
  // running costs of the funds, a tax rate set in the configuration, and a second lot for the largest fund
  const TER = { 'Synthetic World Equity ETF': 0.002, 'Synthetic All-World ETF': 0.0022, 'Synthetic Technology ETF': 0.0035, 'Synthetic Quality Fund': 0.0065, 'Synthetic Emerging Markets ETF': 0.0018, 'Synthetic Small Cap Fund': 0.0045, 'Synthetic Europe ETF': 0.0012, 'Synthetic US Large Cap ETF': 0.0007, 'Synthetic Dividend Fund': 0.0038, 'Synthetic Health Care ETF': 0.0025, 'Synthetic Japan ETF': 0.0015, 'Synthetic Clean Energy ETF': 0.0065, 'Synthetic Financials ETF': 0.0018, 'Synthetic Industrials ETF': 0.0018, 'Synthetic Consumer Fund': 0.0045 };
  const since = data.performance.results.find((r) => r.period.kind === 'SINCE_FIRST_TRADE');
  data.strategy.cost.ters = since.instruments
    .filter((i) => TER[i.performance.name] && (i.performance.valuation?.closingValue ?? 0) > 0)
    .map((i) => ({ uuid: i.performance.uuid, name: i.performance.name, ter: TER[i.performance.name] }));
  data.performance.taxRate = { rate: 0.26375, set: true };
  const tech = since.instruments.find((i) => i.performance.name === 'Synthetic Technology ETF');
  const sale = data.strategy.sales.find((s) => s.uuid === tech?.performance.uuid);
  if (tech && sale) {
    const value = tech.performance.valuation.closingValue;
    const lot = (start, entry, current) => ({ current, entry, gain: Math.round((current - entry) * 100) / 100, name: tech.performance.name, shares: Math.round(current / 80), start, uuid: tech.performance.uuid });
    const first = Math.round(value * 0.4 * 100) / 100;
    sale.lots = [lot('2023-03-20', Math.round(first * 0.62), first), lot('2024-09-02', Math.round((value - first) * 0.93), Math.round((value - first) * 100) / 100)];
    sale.gain = sale.lots.reduce((a, l) => a + l.gain, 0);
    // switching it to the benchmark: the tax now, the fee difference and the break-even at a 7% benchmark return
    const taxNow = Math.max(0, sale.gain) * data.performance.taxRate.rate;
    const breakEven = (h) => {
      const g = Math.pow(1.07, h);
      return Math.pow(g - (taxNow / value) * (g - 1), 1 / h) - 1.07;
    };
    data.strategy.switches.unshift({ breakEven: { 5: breakEven(5), 10: breakEven(10) }, costDifference: 0.0015, name: tech.performance.name, taxNow, uuid: tech.performance.uuid, value });
  }
}
// "What should I do?": a position with month-end prices for every holding, invented. The German share is a bet that
// rose far above its price and fell back below it, so the exit rules and the hindsight replay have a story to tell.
{
  const since = data.performance.results.find((r) => r.period.kind === 'SINCE_FIRST_TRADE');
  const valuation = data.performance.valuationDate ?? '2026-07-20';
  const sales = new Map((data.strategy?.sales ?? []).map((s) => [s.uuid, s]));
  data.positions = since.instruments
    .filter((i) => (i.performance.valuation?.closingValue ?? 0) > 0)
    .map((i, n) => {
      const value = i.performance.valuation.closingValue;
      const sale = sales.get(i.performance.uuid);
      const opening = sale?.lots?.map((l) => l.start.slice(0, 10)).sort()[0] ?? '2023-06-01';
      const dates = months(opening, valuation);
      const bet = i.performance.name === 'Synthetic German Share';
      const price = bet ? 82.4 : Math.round((20 + random() * 280) * 100) / 100;
      let path;
      if (bet) {
        // up from 100 to about 165 within the first half, then down to 82.40
        const peak = Math.floor(dates.length * 0.55);
        path = dates.map((_, k) => (k <= peak ? 100 + (65 * k) / peak : 165 - ((165 - 82.4) * (k - peak)) / (dates.length - 1 - peak)) * (1 + (random() - 0.5) * 0.04));
        path[path.length - 1] = price;
        // the bet trails the benchmark since it was bought
        for (const b of data.performance.benchmarks ?? []) for (const x of b.instruments ?? []) if (x.uuid === i.performance.uuid) x.excessReturn = -0.21;
        if (sale) {
          const current = value;
          sale.lots = [{ current, entry: Math.round((current / price) * 100 * 100) / 100, gain: Math.round((current - (current / price) * 100) * 100) / 100, name: i.performance.name, shares: Math.round(current / price), start: dates[0], uuid: i.performance.uuid }];
          sale.gain = sale.lots[0].gain;
        }
      } else {
        const w = walk(dates.length, 0.1 + random() * 0.4, 0.08);
        path = w.map((x) => (x / w.at(-1)) * price);
      }
      const history = dates.map((date, k) => ({ date, price: Math.round(path[k] * 10000) / 10000 }));
      const high = history.reduce((a, p) => (p.price > a.price ? p : a), history[0]);
      return { uuid: i.performance.uuid, name: i.performance.name, isin: `XS${String(1000000000 + n * 7919).padStart(10, '0')}`, symbol: `HOLD${n + 1}.XX`, wkn: `Y${String(n).padStart(5, '0')}`, shares: Math.round((value / price) * 1000) / 1000, value, price, quote: { value: price, currency: 'EUR', date: valuation }, history, high };
    });
}
inventLookThrough(data, random);
inventToday(data);
mkdirSync(new URL('../fixtures/', import.meta.url), { recursive: true });
writeFileSync(new URL('../fixtures/demo.json', import.meta.url), JSON.stringify(data));
console.log('fixtures/demo.json written');
