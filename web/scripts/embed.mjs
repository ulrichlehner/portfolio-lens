// Writes a copy of the built page with page data inside, as Lens does: node scripts/embed.mjs <data.json> <out.html>
import { readFileSync, writeFileSync } from 'node:fs';

const [data, out] = process.argv.slice(2);
const page = readFileSync(new URL('../build/index.html', import.meta.url), 'utf8');
const slot = '<script type="application/json" id="lens-data"></script>';
if (!page.includes(slot)) throw new Error('the built page has no page data slot');
const json = readFileSync(data, 'utf8').trim().replaceAll('</', '<\\/');
writeFileSync(out, page.replace(slot, () => `<script type="application/json" id="lens-data">${json}</script>`));
