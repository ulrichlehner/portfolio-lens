import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

const url = (name: string, hash = '#own') => pathToFileURL(PAGES + name + '.html').href + hash;
const demo = JSON.parse(readFileSync(new URL('../../fixtures/demo.json', import.meta.url), 'utf8'));
const bench = demo.comparisons.find((c: { role: string }) => c.role === 'benchmark').name as string;
const companies = demo.lookThrough.COMPANY.rows.filter((r: { category?: string }) => !r.category) as { label: string; key: string }[];

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number }[]) (window as unknown as { shift: number }).shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
const shift = (page: Page) => page.evaluate(() => (window as unknown as { shift: number }).shift);
const panel = (page: Page) => page.locator('.panel');
const box = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name} ?, `) });

test('the masthead opens the view', async ({ page }) => {
  await page.goto(url('demo', ''));
  await page.getByRole('link', { name: 'What do I own?' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ten companies are');
});

test('the biggest company is selected first and compared with the benchmark by name', async ({ page }) => {
  await page.goto(url('demo'));
  await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(companies[0].label);
  await expect(panel(page)).toContainText(`${bench} has`);
  await expect(panel(page)).toContainText('Your own shares');
});

test('a selection stays after a reload, and a change of grouping moves nothing', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  await box(page, companies[1].label).click();
  await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(companies[1].label);
  await page.getByRole('button', { name: 'Country' }).click();
  await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(companies[1].label);
  await page.waitForTimeout(200);
  expect(await shift(page)).toBe(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Country' })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText(companies[1].label);
});

test('a group shows alone and Escape returns', async ({ page }) => {
  await page.goto(url('demo'));
  const label = page.getByRole('button', { name: /^Show alone: Technology/ });
  await label.click();
  await expect(page.getByRole('button', { name: 'Everything', exact: true })).toBeVisible();
  await expect(page.locator('.crumbs')).toContainText('Technology');
  await page.locator('.frame button').first().focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Everything', exact: true })).toHaveCount(0);
});

test('the boxes work with the keyboard', async ({ page }) => {
  await page.goto(url('demo'));
  const first = box(page, companies[0].label);
  await first.focus();
  await page.keyboard.press('ArrowRight');
  const focused = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.key ?? '');
  expect(focused).not.toBe('');
  expect(focused).not.toBe(companies[0].key);
  await page.keyboard.press('Enter');
  await expect(page.locator('.frame [aria-pressed="true"]')).toHaveAttribute('data-key', focused);
});

test('without the benchmark composition the view leaves the benchmark out', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url('standard'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(panel(page)).not.toContainText(' has ');
  await expect(page.getByRole('columnheader', { name: 'Benchmark' })).toHaveCount(0);
  expect(errors).toEqual([]);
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
    await page.screenshot({ path: `test-results/screens/own-${info.project.name}-${theme}.png`, fullPage: true });
  });
}
