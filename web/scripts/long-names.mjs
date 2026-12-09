// Writes a copy of synthetic page data with long names and large amounts, the worst case for narrow phones:
// node scripts/long-names.mjs <in.json> <out.json>. Fund names get a long share class, every third other name a long
// company suffix, and amounts grow 137 times. Every figure stays synthetic.
import { readFileSync, writeFileSync } from 'node:fs';

const [from, to] = process.argv.slice(2);
const data = JSON.parse(readFileSync(from, 'utf8'));
const names = /^(name|fundLabel|instrumentName|origin|benchmarkName)$/;
const money = /(value|amount|cost|gain|profit|tax|fee|invested|worth|price|total|sum|money|cash)/i;
let n = 0;
const longer = (s) =>
  s.startsWith('Synthetic')
    ? s.replace(/ETF|ETC|Share|Note/, (m) => m + ' UCITS (Acc) EUR Hedged Distributing Share Class')
    : n++ % 3 === 0
      ? s + ' Holdings International Incorporated'
      : s;
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk);
  if (!o || typeof o !== 'object') return;
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'string' && (names.test(k) || (k === 'label' && o.key && v.length > 3))) o[k] = longer(v);
    else if (typeof v === 'number' && money.test(k) && Math.abs(v) > 1) o[k] = v * 137;
    else walk(v);
  }
};
walk(data);
writeFileSync(to, JSON.stringify(data));
