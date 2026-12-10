import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

// "What should I do?" (change add-action-plan) on the synthetic demo data.
const url = (name: string, hash = '#do') => pathToFileURL(PAGES + name + '.html').href + hash;
const bet = (page: import('@playwright/test').Page, name: string) => page.locator('article.bet').filter({ hasText: name });

test('the masthead opens the view with a verdict, the steps and their reasons', async ({ page }) => {
  await page.goto(url('demo', ''));
  await page.getByRole('link', { name: 'What should I do?' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What should I do?');
  await expect(page.locator('.big')).toHaveText(/steps? brings? you back to your plan|Nothing to do/);
  const first = page.locator('.steps li').first();
  await expect(first).toContainText(/your plan (allows|says|keeps)/);
  await expect(first.getByRole('link', { name: 'Try it' })).toHaveAttribute('href', /#try\?h=.+&do=(sell|buy)&amount=\d+/);
});

test('a bet without a rule shows the choices and asks for a rule', async ({ page }) => {
  await page.goto(url('demo'));
  const card = bet(page, 'Synthetic German Share');
  await expect(card).toContainText('Realizes a loss of');
  await expect(card).toContainText('Lens does not choose between these for you');
});

test('picking a trailing stop gives the stop price to keep, an order, and survives a reload', async ({ page }) => {
  await page.goto(url('demo'));
  const card = bet(page, 'Synthetic German Share');
  await card.getByLabel('Exit rule').selectOption({ label: 'Protect gains: sell after a 25% fall from the high' });
  // the share fell from its high far below the stop: the rule fires and the step sells it
  await expect(card.locator('.instr')).toContainText('Your rule fires');
  await expect(page.locator('.steps li').filter({ hasText: 'Synthetic German Share' })).toContainText('your rule sells at 25%');
  await card.getByLabel('Exit rule').selectOption({ label: 'Time limit: after 24 months, sell if behind the benchmark' });
  // held for more than 24 months and behind the benchmark: this rule fires too
  await expect(page.locator('.steps li').filter({ hasText: 'Synthetic German Share' })).toContainText('behind the benchmark after 24 months');
  await page.reload();
  await expect(bet(page, 'Synthetic German Share').getByLabel('Exit rule')).toHaveValue('5');
});

test('the hindsight replay is marked as hindsight', async ({ page }) => {
  await page.goto(url('demo'));
  const card = bet(page, 'Synthetic German Share');
  await card.getByText('What each rule would have done (hindsight)').click();
  await expect(card.locator('details table tbody tr')).toHaveCount(5);
  await expect(card.locator('details')).toContainText('may not work on the next one');
});

test('the order list downloads as CSV with a header row', async ({ page }) => {
  await page.goto(url('demo'));
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  expect(text.split('\n')[0]).toBe('ISIN,Name,Side,Type,Amount (EUR),Shares,Price (EUR),Limit (EUR),Price date,Why');
  expect(text.split('\n').filter(Boolean).length).toBeGreaterThan(1);
});

test('a second plan is compared side by side and kept', async ({ page }) => {
  await page.goto(url('demo'));
  await page.getByRole('button', { name: 'New plan from this one' }).click();
  const picker = page.getByRole('combobox', { name: 'Plan', exact: true });
  await expect(picker).toHaveValue('As today 2');
  await expect(page.locator('.plan table tbody tr')).toHaveCount(2);
  await page.reload();
  await expect(picker).toHaveValue('As today 2');
});

for (const theme of ['light', 'dark'] as const) {
  test(`no accessibility violations, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(url('demo'));
    await page.evaluate(() => document.fonts.ready);
    const result = await new AxeBuilder({ page } as unknown as ConstructorParameters<typeof AxeBuilder>[0]).disableRules(['skip-link']).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([]);
  });
}
