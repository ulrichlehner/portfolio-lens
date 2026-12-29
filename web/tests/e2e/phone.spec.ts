import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { PAGES } from './setup';

// Phones (change fix-phone-overflow-and-tabs): no view is wider than the screen, even with long names, and the view
// tabs show that they scroll with buttons that are disabled at their end.
const url = (hash: string) => pathToFileURL(PAGES + 'long-names.html').href + hash;
const VIEWS = ['#today', '#doing', '#drove', '#own', '#approach', '#try', '#do'];

const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const row = (page: Page) => page.evaluate(() => document.querySelector('nav[aria-label="Views"]')!.scrollLeft);

for (const width of [320, 375]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`no view scrolls sideways at ${width} px in ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 760 });
      for (const hash of VIEWS) {
        await page.goto(url(hash));
        await page.evaluate(() => document.fonts.ready);
        expect(await wide(page), hash).toBe(0);
        // a chart point read out, the widest state of the growth readout
        if (hash === '#doing') {
          await page.locator('.plot').first().hover({ position: { x: 40, y: 40 } });
          expect(await wide(page), 'readout').toBe(0);
        }
      }
    });
  }
}

test('row names show at most two lines on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  for (const [hash, sel] of [['#drove', '.every .nm'], ['#approach', 'td.name .nm']]) {
    await page.goto(url(hash));
    const lines = await page.locator(sel).evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))
    );
    expect(lines.length, hash).toBeGreaterThan(0);
    expect(Math.max(...lines), hash).toBeLessThanOrEqual(2);
  }
});

test.describe('view tabs on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 760 } });

  test('show buttons, disabled at their end, and fade only where more tabs follow', async ({ page }) => {
    await page.goto(url('#doing'));
    const prev = page.locator('.tabs .arrow').first();
    const next = page.locator('.tabs .arrow').last();
    await expect(prev).toBeDisabled();
    await expect(next).toBeEnabled();
    await expect(page.locator('.tabs')).toHaveClass(/at-start/);
    await expect(page.locator('.tabs')).not.toHaveClass(/at-end/);
    for (let i = 0; i < 8 && (await next.isEnabled()); i++) {
      await next.click();
      await page.waitForTimeout(450);
    }
    await expect(next).toBeDisabled();
    await expect(prev).toBeEnabled();
    await expect(page.locator('.tabs')).toHaveClass(/at-end/);
    // one more tap at the end lands on the disabled button: the row and the view stay
    const before = await row(page);
    await next.click({ force: true });
    await page.waitForTimeout(300);
    expect(await row(page)).toBe(before);
    await expect(page).toHaveURL(/#doing$/);
  });

  test('bring the open view into view, moving only the row', async ({ page }) => {
    for (const hash of ['#approach', '#try']) {
      await page.goto(url(hash));
      await page.evaluate(() => document.fonts.ready);
      const tab = page.locator('nav[aria-label="Views"] [aria-current="page"]');
      // a switch of view moves the row smoothly: wait for it to settle
      await expect(async () => {
        const [t, n] = await Promise.all([tab.boundingBox(), page.locator('nav[aria-label="Views"]').boundingBox()]);
        expect(t!.x, hash).toBeGreaterThanOrEqual(n!.x);
        expect(t!.x + t!.width, hash).toBeLessThanOrEqual(n!.x + n!.width + 1);
      }).toPass({ timeout: 3000 });
      expect(await page.evaluate(() => window.scrollY), hash).toBe(0);
    }
  });

  test('keep the buttons out of the tab order', async ({ page }) => {
    await page.goto(url('#doing'));
    for (const b of await page.locator('.tabs .arrow').all()) {
      await expect(b).toHaveAttribute('tabindex', '-1');
      await expect(b).toHaveAttribute('aria-hidden', 'true');
    }
  });
});

test('the seven tabs scroll with buttons on a laptop, starting at Today', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(url('#today'));
  await expect(page.locator('.tabs .arrow')).toHaveCount(2);
  await expect(page.locator('.tabs')).toHaveClass(/at-start/);
  await expect(page.getByRole('link', { name: 'Today', exact: true })).toBeInViewport({ ratio: 1 });
});
