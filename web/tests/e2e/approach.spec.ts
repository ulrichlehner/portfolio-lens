import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

const url = (name: string, hash = '#approach') => pathToFileURL(PAGES + name + '.html').href + hash;
const demo = JSON.parse(readFileSync(new URL('../../fixtures/demo.json', import.meta.url), 'utf8'));
const bench = demo.comparisons.find((c: { role: string }) => c.role === 'benchmark').name as string;

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number }[]) (window as unknown as { shift: number }).shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}

test('the masthead opens the view with the money since the first trade', async ({ page }) => {
  await page.goto(url('demo', ''));
  await page.getByRole('link', { name: 'Is my approach worth it?' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(bench);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/richer|beat/);
});

test('the yearly chart reads out a year with the keyboard', async ({ page }) => {
  await page.goto(url('demo'));
  const chart = page.getByRole('slider', { name: /yearly returns/ });
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(chart).toHaveAttribute('aria-valuetext', /^2024: your mix [+−]\d+%/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.readout')).toContainText('2025');
});

test('the bets say whether a result can be told from luck', async ({ page }) => {
  await page.goto(url('demo'));
  const bets = page.locator('.bets');
  await expect(bets.getByRole('cell', { name: /Your core funds/ })).toBeVisible();
  await expect(bets).toContainText(/Could be luck|More than luck|Too early to tell/);
});

test('the view loads without a layout shift', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBe(0);
});

test('a missing figure is named, not shown as zero', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url('performance'));
  await expect(page.getByRole('heading', { name: 'Fund fees a year' })).toBeVisible();
  await expect(page.locator('.cmp').filter({ hasText: 'Fund fees a year' })).toContainText('does not know the running costs');
  expect(errors).toEqual([]);
});

test('without the benchmark the view explains what it needs', async ({ page }) => {
  await page.goto(url('standard'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Is my approach worth it?');
});

for (const theme of ['light', 'dark'] as const) {
  test(`no accessibility violations, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // skip-link: axe takes every same-page link that is scrolled out to the left for a skip link. The view tabs are
    // links to hash routes ("#drove"), and on a phone the tab row scrolls them out of view; the page has no skip link.
    const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).disableRules(['skip-link']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });

  test(`screenshot, ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `test-results/screens/approach-${info.project.name}-${theme}.png`, fullPage: true });
  });
}

test('a long list of bets shows its top ten and opens the rest', async ({ page }) => {
  await page.goto(url('demo'));
  const rows = page.locator('.bets tbody tr');
  await expect(rows).toHaveCount(10);
  await expect(rows.first()).toContainText('Your core funds');
  await page.getByRole('button', { name: `Show all ${demo.strategy.bets.rows.length} parts` }).click();
  await expect(rows).toHaveCount(demo.strategy.bets.rows.length);
  await page.getByRole('button', { name: 'Show the top 10' }).click();
  await expect(rows).toHaveCount(10);
});
