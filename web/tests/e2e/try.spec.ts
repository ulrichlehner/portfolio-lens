import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

const url = (name: string, hash = '#try') => pathToFileURL(PAGES + name + '.html').href + hash;

async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number }[]) (window as unknown as { shift: number }).shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
const shift = (page: Page) => page.evaluate(() => (window as unknown as { shift: number }).shift);
const row = (page: Page, label: string) => page.locator('.row').filter({ hasText: label });

test('the masthead opens the view', async ({ page }) => {
  await page.goto(url('demo', ''));
  await page.getByRole('link', { name: 'Try it' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Try a change');
  await expect(page.locator('.sentence')).toHaveText(/^Sell €[\d,]+ of Synthetic Technology ETF\.$/);
});

test('the slider moves by keyboard, nothing shifts, and a reload keeps the trade', async ({ page }) => {
  await watchShifts(page);
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: /Synthetic Quality Fund/ }).click();
  const slider = page.getByRole('slider', { name: /How much/ });
  await slider.focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', /^All of it, €2,205$/);
  await expect(row(page, 'Money invested')).toContainText('−€2,205');
  await page.waitForTimeout(200);
  // right-aligned figures start further left as they grow; no box may move
  expect(await shift(page)).toBeLessThan(0.001);
  await page.getByRole('button', { name: 'Buy more' }).click();
  await expect(page).toHaveURL(/#try\?h=.+&do=buy&amount=2205/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Buy more' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /Synthetic Quality Fund/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.sentence')).toHaveText('Buy €2,205 more of Synthetic Quality Fund.');
  await expect(row(page, 'Tax due')).toContainText('A purchase is not taxed');
});

test('a sale estimates the tax and names the losses that could offset it', async ({ page }) => {
  await page.goto(url('demo'));
  await expect(row(page, 'Tax due')).toContainText(/as set, on a gain of €[\d,]+, oldest purchases first/);
  await expect(row(page, 'Tax due')).toContainText('could offset it');
  await expect(page.locator('.swap')).toContainText('in tax now');
});

test('more holdings open the rest of the list', async ({ page }) => {
  await page.goto(url('demo'));
  const chips = page.getByRole('group', { name: /Which holding/ }).getByRole('button');
  await expect(chips).toHaveCount(8);
  await page.getByRole('button', { name: /More holdings/ }).click();
  expect(await chips.count()).toBeGreaterThan(8);
});

test('without a look-through or lots the view still works', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url('standard'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Try a change');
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
    await page.screenshot({ path: `test-results/screens/try-${info.project.name}-${theme}.png`, fullPage: true });
  });
}
