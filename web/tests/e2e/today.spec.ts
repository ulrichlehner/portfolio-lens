import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { PAGES } from './setup';

// "Today" (change add-today-view): the opening view with the plain figures of the holdings.
const url = (name: string, hash = '') => pathToFileURL(PAGES + name + '.html').href + hash;
const demo = JSON.parse(readFileSync(new URL('../../fixtures/demo.json', import.meta.url), 'utf8'));
const eur = (v: number, signed = false) => (v < 0 ? '−' : signed ? '+' : '') + '€' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const all = demo.today.periods.find((p: { kind: string }) => p.kind === 'ALL');

/** A page with changed demo data; the name keeps tests that run at the same time apart. */
function page_(name: string, change: (data: typeof demo) => void): string {
  const data = structuredClone(demo);
  change(data);
  const file = `${PAGES}today-${name}-${process.pid}`;
  writeFileSync(file + '.json', JSON.stringify(data));
  execFileSync('node', ['scripts/embed.mjs', file + '.json', file + '.html']);
  return pathToFileURL(file + '.html').href;
}

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number }[]) (window as unknown as { shift: number }).shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

test('the page opens with today, and the old address still opens How am I doing?', async ({ page }) => {
  await page.goto(url('demo'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your portfolio is worth');
  await expect(page.locator('.worth')).toHaveText(eur(demo.today.value));
  await expect(page.locator('.hero')).toContainText(eur(all.gain, true));
  await expect(page.getByRole('link', { name: 'Today', exact: true })).toHaveAttribute('aria-current', 'page');
  await page.goto(url('demo', '#doing'));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You’re');
});

test('a period changes the gain and the chart, and moves nothing', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.waitForTimeout(300);
  const chart = page.getByRole('slider', { name: /^Value from/ });
  await expect(chart).toHaveAttribute('aria-valuetext', /money you put in/);
  const top = () => page.getByRole('heading', { name: 'What you hold' }).evaluate((e) => e.getBoundingClientRect().top + window.scrollY);
  const before = await top();
  for (const [label, kind] of [['1 week', 'WEEK'], ['1 month', 'MONTH'], ['This year', 'YEAR_TO_DATE'], ['1 yr', 'ONE_YEAR']]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    const gain = demo.today.periods.find((p: { kind: string }) => p.kind === kind).gain;
    await expect(page.locator('.gain > span:not(.ghost)')).toContainText(eur(gain, true));
    expect(await top()).toBe(before);
  }
  await page.getByRole('button', { name: '1 month', exact: true }).click();
  await expect(chart).not.toHaveAttribute('aria-valuetext', /money you put in/);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0);
});

test('the chart reads out a day with the keyboard', async ({ page }) => {
  await page.goto(url('demo'));
  const chart = page.getByRole('slider', { name: /^Value from/ });
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(chart).toHaveAttribute('aria-valuetext', /^6 Mar 2023: portfolio value €/);
  await expect(page.locator('.readout')).toContainText('6 Mar 2023');
  await page.keyboard.press('Escape');
  await expect(chart).toHaveAttribute('aria-valuetext', /^20 Jul 2026/);
});

test('the parts of the gain add up to the gain overall', async ({ page }) => {
  await page.goto(url('demo'));
  const card = page.locator('.sources');
  for (const v of Object.values(demo.today.parts) as number[]) await expect(card).toContainText(eur(v, true));
  await expect(card.getByRole('row', { name: /Gain overall/ })).toContainText(eur(all.gain, true));
});

test('the holdings sort by value, change and gain, and a long list opens', async ({ page }) => {
  await page.goto(url('demo'));
  const rows = page.locator('.held tbody tr');
  await expect(rows).toHaveCount(10);
  const largest = [...demo.positions].sort((a, b) => b.value - a.value)[0];
  await expect(rows.first()).toContainText(largest.name);
  const byGain = [...demo.today.holdings].sort((a, b) => b.gain - a.gain)[0];
  await page.locator('.held').getByRole('button', { name: 'Since bought' }).click();
  await expect(rows.first()).toContainText(eur(byGain.gain, true));
  await page.getByRole('button', { name: `Show all ${demo.positions.length} holdings` }).click();
  await expect(rows).toHaveCount(demo.positions.length);
  await expect(page.locator('.held')).toContainText('Price of 15 Jul 2026');
});

test('on a weekend the change carries the name of the last price day', async ({ page }) => {
  await page.goto(page_('weekend', (d) => {
    d.today.date = '2026-07-19';
    d.today.lastPriceDay = '2026-07-17';
  }));
  await expect(page.locator('.hero dt').first()).toHaveText('Friday');
  await expect(page.locator('.hero')).not.toContainText('today');
  await expect(page.locator('.held').getByRole('button', { name: 'Friday' })).toBeVisible();
});

test('missing figures say why, and the value and prices stay', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(page_('missing', (d) => {
    const { date, value, lastPriceDay, holdings } = d.today;
    d.today = { date, value, lastPriceDay, firstTrade: null, periods: [], parts: null, yearly: { rate: null, missing: 'NO_DATA' }, series: [{ date, value, putIn: null }], holdings: holdings.map((h: { uuid: string }) => ({ uuid: h.uuid, change: null, changeBase: null, gain: null, cost: null })) };
  }));
  await expect(page.locator('.worth')).toHaveText(eur(demo.today.value));
  await expect(page.locator('.tile').filter({ hasText: 'Return a year' })).toContainText('did not deliver');
  await expect(page.locator('.held tbody tr')).toHaveCount(10);
  expect(errors).toEqual([]);
});

test('a short history has no return a year and says so', async ({ page }) => {
  await page.goto(page_('short', (d) => (d.today.yearly = { rate: null, missing: 'TOO_SHORT' })));
  await expect(page.locator('.tile').filter({ hasText: 'Return a year' })).toContainText('needs at least one year');
});

test('page data without its figures opens How am I doing? without the tab, and six tabs fit a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(page_('older', (d) => {
    delete d.today;
    d.schemaVersion = '1.6.0';
  }));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You’re');
  await expect(page.getByRole('link', { name: 'Today', exact: true })).toHaveCount(0);
  await expect(page.locator('.tabs .arrow')).toHaveCount(0);
});

for (const theme of ['light', 'dark'] as const) {
  test(`the view passes axe in ${theme} and fits a 320 px screen`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
    for (const width of [320, 720, 1040]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    }
  });
}
