import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { nycFixture } = require('../helpers/fixtures.cjs');
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript((fixture) => {
    if (window.top !== window) return;
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, nycFixture());
});
test('NYC refreshes directly in React and retains archive disclosure and command focus', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#around-nyc');
  await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
  await expect(page.locator('[data-react-nyc-view]')).toHaveCount(7);
  await page.evaluate(
    `for (const name of ['renderNyc', 'renderNycResults', 'nycSection']) globalThis[name] = () => { throw new Error('Unexpected legacy renderer: ' + name); }`,
  );
  const header = await page.locator('.app-top-bar').elementHandle();
  await page.locator('[data-nyc-archive] summary').click();
  await page.locator('[data-nyc-range=tonight]').click();
  await expect(page.locator('[data-nyc-range=tonight]')).toBeFocused();
  await page.locator('[data-nyc-star=show]').click();
  await expect(page.locator('[data-nyc-star=show]')).toBeFocused();
  expect(await header!.evaluate((element) => element.isConnected)).toBe(true);
  await expect(page.locator('[data-nyc-archive]')).toHaveAttribute('open');
  await page.locator('[data-nyc-filter=free]').click();
  await expect(page.locator('[data-nyc-filter=free]')).toBeFocused();
  await expect(page.locator('[data-nyc-archive]')).toHaveAttribute('open');
  await page.evaluate(() => {
    location.hash = 'sandbox';
  });
  await expect(page.locator('.sandbox-workspace')).toBeVisible();
  await page.evaluate(() => {
    location.hash = 'around-nyc';
  });
  await expect(page.locator('[data-react-nyc-page]')).toHaveCount(1);
  await expect(page.locator('[data-nyc-archive]')).not.toHaveAttribute('open');
  expect(errors).toEqual([]);
});
test('NYC page Add controls share existing editors and reject stale page commands', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const before = await page.evaluate("localStorage.getItem('personal-hq-v1')");
  for (const label of ['Add link', 'Add category']) {
    const button = page.getByRole('button', { name: label, exact: true });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#editor')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
  }
  expect(await page.evaluate("localStorage.getItem('personal-hq-v1')")).toBe(before);
  await page.evaluate(
    'globalThis.oldNycTarget = { route: location.hash, restoreId: state.restoreId }',
  );
  await page.locator('#nav a[href="#home"]').click();
  await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
  await page.evaluate(
    "window.hqBridge.openPageEditor(globalThis.oldNycTarget, 'nyc', document.querySelector('h1'))",
  );
  await expect(page.locator('#editor')).not.toBeVisible();
});
