import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The built page with each synthetic fixture inside, as Lens writes it.
export const PAGES = fileURLToPath(new URL('../../test-results/pages/', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const golden = fileURLToPath(new URL('../../../job/test/data/golden/', import.meta.url));

export default function setup() {
  if (!existsSync(root + 'build/index.html')) throw new Error('build the page first: npm run build');
  mkdirSync(PAGES, { recursive: true });
  execFileSync('node', ['scripts/make-demo.mjs'], { cwd: root });
  execFileSync('node', ['scripts/embed.mjs', 'fixtures/demo.json', PAGES + 'demo.html'], { cwd: root });
  execFileSync('node', ['scripts/long-names.mjs', 'fixtures/demo.json', 'fixtures/long-names.json'], { cwd: root });
  execFileSync('node', ['scripts/embed.mjs', 'fixtures/long-names.json', PAGES + 'long-names.html'], { cwd: root });
  execFileSync('node', ['scripts/old-prices.mjs', 'fixtures/long-names.json', 'fixtures/old-prices.json', 'fixtures/no-prices.json'], { cwd: root });
  for (const name of ['old-prices', 'no-prices']) execFileSync('node', ['scripts/embed.mjs', `fixtures/${name}.json`, `${PAGES}${name}.html`], { cwd: root });
  execFileSync('node', ['scripts/embed.mjs', golden + 'performance.json', PAGES + 'performance.html'], { cwd: root });
  execFileSync('node', ['scripts/embed.mjs', golden + 'standard.json', PAGES + 'standard.html'], { cwd: root });
}
