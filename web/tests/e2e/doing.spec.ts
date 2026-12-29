import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';
import { money } from '../../src/lib/format';

const url = (name: string) => pathToFileURL(PAGES + name + '.html').href + '#doing';
const demo = JSON.parse(readFileSync(new URL('../../fixtures/demo.json', import.meta.url), 'utf8'));
const period = (kind: string) => demo.periods.find((p: { kind: string }) => p.kind === kind);
const bench = demo.comparisons.find((c: { role: string }) => c.role === 'benchmark').name as string;

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
        (window as unknown as { shift: number }).shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
const shift = (page: Page) => page.evaluate(() => (window as unknown as { shift: number }).shift);

test('opened from disk, it loads nothing from the internet', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => !r.url().startsWith('file:') && !r.url().startsWith('data:') && requests.push(r.url()));
  await page.goto(url('demo'));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You’re behind by');
  expect(requests).toEqual([]);
});

test('the headline is the gap to the benchmark, named', async ({ page }) => {
  await page.goto(url('demo'));
  const gap = period('SINCE_FIRST_TRADE').beforeTax.difference;
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`You’re behind by ${money(Math.abs(gap), 'EUR')}`);
  await expect(page.getByRole('region', { name: 'Summary' })).toContainText(bench);
});

test('both views open with all of it', async ({ page }) => {
  for (const hash of ['#doing', '#drove']) {
    await page.goto(url('demo').replace('#doing', hash));
    await expect(page.getByRole('button', { name: 'All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
});

test('a period change changes the figures and moves nothing', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: '3 yrs' }).click();
  const gap = period('THREE_YEARS').beforeTax.difference;
  await expect(page.getByRole('heading', { level: 1 })).toContainText(money(Math.abs(gap), 'EUR'));
  await page.getByRole('button', { name: 'Dark' }).click();
  await page.getByRole('button', { name: 'YTD' }).click();
  await page.waitForTimeout(300);
  expect(await shift(page)).toBe(0);
});

test('the theme choice stays after a reload', async ({ page }) => {
  await page.goto(url('demo'));
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
});

test('the growth chart reads a month with the keyboard', async ({ page }) => {
  await page.goto(url('demo'));
  const chart = page.getByRole('slider');
  await chart.focus();
  await page.keyboard.press('ArrowLeft');
  const growth = period('SINCE_FIRST_TRADE').compare.growth;
  const before = growth[growth.length - 2];
  await expect(chart).toHaveAttribute('aria-valuetext', new RegExp(`Your portfolio ${money(before.portfolio, 'EUR').replace('.', '\\.')}`));
  await expect(page.locator('.readout')).toContainText(money(before.portfolio, 'EUR'));
});

for (const theme of ['light', 'dark'] as const) {
  test(`no accessibility violations, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // the axe package types its page from its own playwright-core copy
    // skip-link: axe takes every same-page link that is scrolled out to the left for a skip link. The view tabs are
    // links to hash routes ("#drove"), and on a phone the tab row scrolls them out of view; the page has no skip link.
    const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).disableRules(['skip-link']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });

  test(`screenshot, ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: `test-results/screens/doing-${info.project.name}-${theme}.png`, fullPage: true });
  });
}

test('the synthetic run pages show without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const name of ['performance', 'standard']) {
    await page.goto(url(name));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
