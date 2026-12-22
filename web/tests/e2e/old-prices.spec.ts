import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

// Missing prices (change keep-comparison-with-old-prices): old prices still compare and the page says up to which day;
// without any price the page names that as the reason.
const url = (name: string, hash: string) => pathToFileURL(PAGES + name + '.html').href + hash;
const VIEWS = ['#doing', '#drove', '#approach'];
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('old prices keep the comparison, with one line on the last day and the next request', async ({ page }) => {
  for (const hash of VIEWS) {
    await page.goto(url('old-prices', hash));
    await expect(page.locator('.old-prices')).toHaveText('Compared up to 20 Jul 2026, because newer prices are missing. Lens asks for new prices on 11 Aug 2026.');
    await expect(page.locator('.hero')).toBeVisible();
    await expect(page.locator('.empty-state')).toHaveCount(0);
  }
});

test('old prices keep gold in the growth chart', async ({ page }) => {
  await page.goto(url('old-prices', '#doing'));
  await expect(page.locator('.line.gold')).toHaveCount(1);
  await expect(page.locator('.legend .key.gold')).toHaveCount(1);
});

test('current prices show no such line', async ({ page }) => {
  for (const hash of VIEWS) {
    await page.goto(url('demo', hash));
    await expect(page.locator('.hero')).toBeVisible();
    await expect(page.locator('.old-prices')).toHaveCount(0);
  }
});

test('without prices each view says that prices are missing', async ({ page }) => {
  for (const hash of VIEWS) {
    await page.goto(url('no-prices', hash));
    await expect(page.locator('.empty-state')).toContainText(/Lens has no prices for .+, so it cannot compare/);
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test(`both states fit 320 px and pass axe in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 320, height: 760 });
    for (const name of ['old-prices', 'no-prices']) {
      for (const hash of VIEWS) {
        await page.goto(url(name, hash));
        await page.evaluate(() => document.fonts.ready);
        expect(await wide(page), name + hash).toBe(0);
        const found = await new AxeBuilder({ page }).disableRules(['skip-link']).analyze();
        expect(found.violations.map((v) => v.id), name + hash).toEqual([]);
      }
    }
  });
}
