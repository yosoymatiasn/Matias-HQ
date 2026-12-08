import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const beta = process.env.VITE_HQ_BETA === 'true';
const { migrationFixture } = require('../helpers/fixtures.cjs');
for (const width of [1440, 390])
  test(`clean production startup and persistence at ${width}px`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: 900 });
    await context.route('https://**', (route) => route.abort());
    await context.addInitScript((f) => {
      if (window.top !== window) return;
      if (!localStorage.getItem('personal-hq-v1'))
        localStorage.setItem('personal-hq-v1', JSON.stringify(f));
    }, migrationFixture());
    const errors: string[] = [],
      requests: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => requests.push(request.url()));
    await page.goto('/#sandbox-example');
    await expect(page.locator('[data-react-note][data-react-owned]')).toHaveCount(1);
    expect(
      await page.evaluate(() =>
        ['state', 'save', 'render', 'KEY', 'musicSelection', 'appearance'].map((name) =>
          Reflect.has(window, name),
        ),
      ),
    ).toEqual([false, false, false, false, false, false]);
    const note = page.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
    await note.fill('Production module note');
    await expect
      .poll(() =>
        page.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!).areas[0].notes),
      )
      .toBe('Production module note');
    await page.reload();
    await expect(note).toHaveValue('Production module note');
    if (beta) {
      await expect(page.locator('#dev-open')).toBeHidden();
      await expect(page.locator('#sidebar-dev-open')).toHaveCount(0);
    } else {
      const sidebarToggle = page.locator('#sidebar-toggle');
      const dev = page.locator(width === 390 ? '#sidebar-dev-open' : '#dev-open');
      const openDev = async () => {
        if (width === 390) await sidebarToggle.click();
        await dev.click();
      };
      await openDev();
      await expect(page.locator('#dev-draft')).toBeFocused();
      await page.locator('#dev-draft').fill('Production Dev note');
      await page.locator('[data-dev-capture] button').click();
      await expect(page.locator('[data-dev-notes] textarea').first()).toHaveValue(
        'Production Dev note',
      );
      await page.keyboard.press('Escape');
      await expect(dev).toBeFocused();
      await page.reload();
      await openDev();
      await expect(page.locator('[data-dev-notes] textarea').first()).toHaveValue(
        'Production Dev note',
      );
      await page.keyboard.press('Escape');
      await expect(dev).toBeFocused();
      if (width === 390) await sidebarToggle.click();
    }
    await page.locator('[data-open-hq-search]').click();
    await expect(page.locator('#hq-search-input')).toBeFocused();
    await page.locator('#hq-search-input').fill('Production module note');
    await expect(page.locator('#hq-search-results')).toContainText('Rehearsal notes');
    await page.keyboard.press('Escape');
    // A fresh bookmarked page verifies the production initializer independently of test hooks.
    await page.goto('/?production-check=dashboard#home');
    await expect(page.locator('[data-react-dashboard-header]')).toHaveCount(1);
    await page.goto('/?production-check=sandbox#sandbox');
    await expect(page.locator('#main')).toContainText('Sandbox');
    expect(requests.some((url) => url.includes('/legacy/'))).toBe(false);
    expect(errors).toEqual([]);
  });

test('a missing production sync chunk opens a reload dialog', async ({ context, page }) => {
  test.skip(
    beta || !process.env.VITE_HQ_SUPABASE_URL || !process.env.VITE_HQ_SUPABASE_PUBLISHABLE_KEY,
    'Requires a sync-configured production build',
  );
  await context.route('**/assets/workspace-sync-*.js', (route) => route.abort());
  await page.goto('/#home');
  await expect(page.getByRole('heading', { name: 'Workspace sync could not start' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload HQ', exact: true })).toBeVisible();
});
