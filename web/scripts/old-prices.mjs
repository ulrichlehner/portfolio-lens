// Writes copies of synthetic page data for the states of missing prices: node scripts/old-prices.mjs <in.json>
// <old.json> <none.json>. "old" ends the comparison eleven days before the valuation date while the provider asks Lens
// to wait; "none" has a benchmark without any price.
import { readFileSync, writeFileSync } from 'node:fs';

const [from, old, none] = process.argv.slice(2);
const data = JSON.parse(readFileSync(from, 'utf8'));
const closing = data.performance.periods[0].closing;
const day = (days) => new Date(Date.parse(closing) + days * 86_400_000).toISOString();
data.performance.valuationDate = day(11).slice(0, 10);
data.generatedAt = day(11);
data.run.nextAttempt = day(22);
// a run that could not refresh the prices marks both as stale
for (const c of data.comparisons) c.state = 'STALE';
writeFileSync(old, JSON.stringify(data));

data.performance.valuationDate = null;
data.performance.benchmarks = [];
for (const c of data.comparisons) Object.assign(c, { state: 'UNAVAILABLE', lastPriceDate: null });
for (const p of data.periods) Object.assign(p, { beforeTax: null, gold: null });
writeFileSync(none, JSON.stringify(data));
