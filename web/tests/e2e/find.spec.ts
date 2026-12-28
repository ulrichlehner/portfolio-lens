import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

// "Do I hold it?" in "What do I own?" (change add-company-search), on synthetic page data.
const url = (name: string, hash = '#own') => pathToFileURL(PAGES + name + '.html').href + hash;
const demo = JSON.parse(readFileSync(new URL('../../fixtures/demo.json', import.meta.url), 'utf8'));
type Row = { label: string; key: string; isins: string[]; symbols: string[]; contributions: { direct: boolean }[] };
const companies = (demo.lookThrough.COMPANY.rows as (Row & { category?: string })[]).filter((r) => !r.category);
const small = companies[companies.length - 1];
const both = companies.find((c) => c.contributions.some((p) => p.direct))!;
const field = (page: Page) => page.getByLabel('Company name, stock symbol, ISIN or WKN');
const answer = (page: Page) => page.getByRole('region', { name: 'Answer' });

test('finds the smallest company by name, symbol and ISIN', async ({ page }) => {
  await page.goto(url('demo'));
  for (const text of [small.label.toLowerCase(), small.isins[0], ...small.symbols]) {
    await field(page).fill(text);
    await expect(answer(page), text).toContainText(`You hold ${small.label} through`);
  }
});

test('says when a company is held directly and through funds, with each part', async ({ page }) => {
  await page.goto(url('demo'));
  await field(page).fill(both.label);
  await expect(answer(page)).toContainText(`Yes. You hold ${both.label} directly and through`);
  await expect(answer(page)).toContainText('Held directly');
  await expect(answer(page).locator('.rows li')).toHaveCount(both.contributions.length);
});

test('several matches can be picked with the keyboard, and the list comes back', async ({ page }) => {
  await page.goto(url('demo'));
  await field(page).fill('north');
  await expect(answer(page)).toContainText('matches. Which one do you mean?');
  const first = answer(page).locator('.picks button').first();
  const name = await first.locator('.rl').innerText();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(answer(page)).toContainText(`You hold ${name}`);
  await answer(page).getByRole('button', { name: /^← All|^All/ }).click();
  await expect(answer(page)).toContainText('Which one do you mean?');
  await field(page).focus();
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveValue('');
});

test('without a match it names the part Lens has not looked inside', async ({ page }) => {
  await page.goto(url('demo'));
  await field(page).fill('Fabrikam');
  await expect(answer(page)).toContainText('Lens did not find “Fabrikam”.');
  await expect(answer(page)).toContainText('It could still be in the');
  await expect(answer(page)).toContainText('Synthetic Small Cap Fund');
  await expect(page.getByRole('status')).toContainText('Lens did not find', { timeout: 3000 });
});

test('the text stays after a reload, next to the state of the treemap', async ({ page }) => {
  await page.goto(url('demo'));
  await field(page).fill(small.label);
  await page.getByRole('button', { name: 'Country' }).click();
  await page.reload();
  await expect(field(page)).toHaveValue(small.label);
  await expect(answer(page)).toContainText(small.label);
  await expect(page.getByRole('button', { name: 'Country' })).toHaveAttribute('aria-pressed', 'true');
});

test('typing moves nothing below and sends no request', async ({ page }) => {
  await page.goto(url('demo'));
  await page.evaluate(() => document.fonts.ready);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const below = page.locator('#made-title');
  const before = (await below.boundingBox())!.y;
  for (const text of ['n', 'north', 'Fabrikam', both.label, 'synthetic', '']) {
    await field(page).fill(text);
    expect((await below.boundingBox())!.y, text).toBe(before);
  }
  expect(requests).toEqual([]);
});

test('fits a small phone with long names', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(url('long-names'));
  for (const text of ['north', both.label, 'Fabrikam', 'world equity']) {
    await field(page).fill(text);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), text).toBe(0);
    expect(await answer(page).evaluate((e) => e.scrollWidth - e.clientWidth), text).toBe(0);
  }
});

for (const theme of ['light', 'dark'] as const) {
  test(`no accessibility violations in any answer, ${theme}`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    await page.evaluate(() => document.fonts.ready);
    for (const [name, text] of [['empty', ''], ['matches', 'north'], ['both', both.label], ['missing', 'Fabrikam']]) {
      await field(page).fill(text);
      // skip-link: see own.spec.ts
      const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).include('.hold').disableRules(['skip-link']).analyze();
      expect(result.violations.map((v) => `${name} ${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
      await page.locator('.hold').screenshot({ path: `test-results/screens/find-${name}-${info.project.name}-${theme}.png` });
    }
  });
}
