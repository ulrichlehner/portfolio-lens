import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

const url = (name: string, hash = '#drove') => pathToFileURL(PAGES + name + '.html').href + hash;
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
const shift = (page: Page) => page.evaluate(() => (window as unknown as { shift: number }).shift);
const rows = (page: Page) => page.locator('.every tbody tr:not(.pad)');

test('the masthead opens the view and keeps the period', async ({ page }) => {
  await page.goto(url('demo', '#doing'));
  await page.getByRole('button', { name: '3 yrs' }).click();
  await page.getByRole('link', { name: 'What drove it?' }).click();
  await expect(page.getByRole('button', { name: '3 yrs' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/did the most for you|cost you the most/);
  await expect(page.locator('.hero')).toContainText(bench);
});

test('"See all holdings" opens the view for the same period', async ({ page }) => {
  await page.goto(url('demo', '#doing'));
  await page.getByRole('button', { name: 'YTD' }).click();
  await page.getByRole('link', { name: 'See all holdings' }).click();
  await expect(page).toHaveURL(/#drove\?period=YEAR_TO_DATE/);
  await expect(page.getByRole('button', { name: 'YTD' })).toHaveAttribute('aria-pressed', 'true');
});

test('a period change moves nothing, and the period stays after a reload', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  for (const name of ['YTD', '3 yrs', 'All', '1 yr']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(100);
  }
  await page.getByRole('button', { name: '2 yrs' }).click();
  await page.waitForTimeout(200);
  expect(await shift(page)).toBe(0);
  await page.reload();
  await expect(page.getByRole('button', { name: '2 yrs' })).toHaveAttribute('aria-pressed', 'true');
});

test('the chart reads out a stretch with the keyboard', async ({ page }) => {
  await page.goto(url('demo', '#drove?period=THREE_YEARS'));
  const chart = page.getByRole('slider', { name: /gap per stretch/ });
  await chart.focus();
  await page.keyboard.press('Home');
  await expect(chart).toHaveAttribute('aria-valuetext', /^2023: [+−]€/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.readout')).toContainText('2024');
});

test('holdings sort by effect or by size, and the sort stays after a reload', async ({ page }) => {
  await page.goto(url('demo'));
  // the cut list holds the largest effects in either direction, from helped most to cost most
  const values = async () => (await rows(page).locator('td.val').allInnerTexts()).filter((t) => t.includes('€')).map((t) => Number(t.replace('−', '-').replace(/[€,+]/g, '')));
  const cut = await values();
  expect(cut).toEqual([...cut].sort((a, b) => b - a));
  await page.getByRole('button', { name: /^Show all \d+ holdings$/ }).click();
  const every = await values();
  expect(cut[cut.length - 1]).toBe(Math.min(...every));
  expect(cut).toContain(every.reduce((a, v) => (Math.abs(v) > Math.abs(a) ? v : a), 0));
  await page.getByRole('button', { name: 'Show the top 10' }).click();
  await page.getByRole('button', { name: 'Biggest holdings' }).click();
  await expect(page.getByRole('button', { name: 'Biggest holdings' })).toHaveAttribute('aria-pressed', 'true');
  const first = await rows(page).first().locator('.nm').innerText();
  await page.reload();
  await expect(rows(page).first().locator('.nm')).toHaveText(first);
});

test('without the benchmark the view explains what it needs', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url('standard'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What drove it?');
  expect(errors).toEqual([]);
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
    await page.screenshot({ path: `test-results/screens/drove-${info.project.name}-${theme}.png`, fullPage: true });
  });
}

test('a long list shows its top ten, opens and closes, and the choice stays after a reload', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  await expect(rows(page)).toHaveCount(10);
  const more = page.getByRole('button', { name: /^Show all \d+ holdings$/ });
  const total = Number((await more.innerText()).match(/\d+/)![0]);
  await more.click();
  await expect(rows(page)).toHaveCount(total);
  await expect(page).toHaveURL(/all=1/);
  await page.reload();
  await expect(rows(page)).toHaveCount(total);
  await page.getByRole('button', { name: 'Show the top 10' }).click();
  await expect(rows(page)).toHaveCount(10);
  // opening and closing move what is below by design; a period change afterwards moves nothing
  await page.waitForTimeout(200);
  await page.evaluate(() => ((window as unknown as { shift: number }).shift = 0));
  for (const name of ['YTD', '3 yrs', 'All']) {
    await page.getByRole('button', { name, exact: true }).click();
    await page.waitForTimeout(100);
  }
  expect(await shift(page)).toBe(0);
});
