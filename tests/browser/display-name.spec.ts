import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  timezoneId: 'America/New_York',
});

async function restore(page: Page, backup: unknown) {
  await page.locator('#file').setInputFiles({
    name: 'workspace.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('#hq-confirm')).toBeHidden();
}

test('Account edits the optional name, including keyboard save, reload and backup round trip', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.install({ time: new Date('2026-12-02T15:00:00Z') });
  await page.goto('/#home');

  const heading = page.locator('[data-dashboard-greeting]');
  const brand = page.locator('#sidebar .brand');
  const menu = page.locator('#account-menu summary');
  const editor = page.getByRole('dialog', { name: 'Display name' });
  const input = editor.getByRole('textbox', { name: 'Display name' });
  const open = async () => {
    await menu.press('Enter');
    await page.getByRole('button', { name: 'Profile', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Display name', exact: true }).press('Enter');
    await expect(input).toBeFocused();
  };

  await expect(page).toHaveTitle('Personal HQ');
  await expect(brand).toHaveText('Personal HQ');
  await expect(brand).toHaveAttribute('href', '/');
  await expect(heading).toHaveText('Good morning.');
  await open();
  await expect(input).toHaveValue('');
  await input.fill('  Élodie Rivera  ');
  await input.press('Enter');
  await expect(editor).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(heading).toHaveText('Good morning, Élodie Rivera.');
  await expect(brand).toHaveText('Élodie Rivera HQ');
  await menu.press('Enter');
  await expect(page.locator('.account-menu-identity strong')).toHaveText('Élodie Rivera');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(heading).toHaveText('Good morning, Élodie Rivera.');
  await expect(brand).toHaveText('Élodie Rivera HQ');
  await page.clock.setSystemTime(new Date('2026-12-02T18:00:00Z'));
  await page.clock.runFor(31000);
  await expect(heading).toHaveText('Good afternoon, Élodie Rivera.');

  const download = page.waitForEvent('download');
  await page.locator('#sidebar-toggle').click();
  await page.locator('#sidebar-backups summary').click();
  await page.locator('#export').click();
  const backup = JSON.parse(await readFile((await (await download).path())!, 'utf8'));
  expect(backup.format).toBe('matias-hq-backup');
  expect(backup.version).toBe(1);
  expect(backup.data.preferences.displayName).toBe('Élodie Rivera');
  await page.locator('#sidebar-toggle').click();

  await open();
  await input.fill('A draft');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect(menu).toBeFocused();
  await expect(heading).toHaveText('Good afternoon, Élodie Rivera.');
  await open();
  await input.fill('   ');
  await editor.getByRole('button', { name: 'Save', exact: true }).tap();
  await expect(heading).toHaveText('Good afternoon.');
  await expect(brand).toHaveText('Personal HQ');
  await page.reload();
  await expect(heading).toHaveText('Good afternoon.');
  await restore(page, backup);
  await expect(heading).toHaveText('Good afternoon, Élodie Rivera.');
  await expect(brand).toHaveText('Élodie Rivera HQ');

  const legacy = migrationFixture();
  delete legacy.preferences;
  await restore(page, legacy);
  await expect(heading).toHaveText('Good afternoon.');
  await expect(brand).toHaveText('Personal HQ');
  await page.goto('/#sandbox-example');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Creative practice');

  backup.data.preferences.displayName = { previousExtension: true };
  await restore(page, backup);
  await page.goto('/#home');
  await expect(heading).toHaveText('Good afternoon.');
  await expect(brand).toHaveText('Personal HQ');
  await expect
    .poll(() =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('personal-hq-v1')!).preferences.displayName,
      ),
    )
    .toEqual({ previousExtension: true });
});

test('the account disclosure closes even when its action precedes the native toggle event', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.goto('/#home');
  const menu = page.locator('#account-menu');
  const summary = menu.locator('summary');
  const editor = page.getByRole('dialog', { name: 'Display name' });

  // Activate the account action in the same task as the disclosure toggles.
  const wasOpen = await menu.evaluate((details: HTMLDetailsElement) => {
    details.querySelector('summary')!.click();
    const wasOpen = details.open;
    details.querySelector<HTMLButtonElement>('[data-account-section="profile"]')!.click();
    details.querySelector<HTMLButtonElement>('[data-open-display-name]')!.click();
    return wasOpen;
  });
  expect(wasOpen).toBe(true);
  await expect(editor).toBeVisible();
  await expect(menu).not.toHaveAttribute('open', '');

  await page.keyboard.press('Escape');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  const profile = menu.getByRole('button', { name: 'Profile', exact: true });
  await expect(profile).toHaveAttribute('aria-expanded', 'false');
  await profile.press('Enter');
  await expect(menu.getByRole('button', { name: 'Display name', exact: true })).toBeVisible();
});

test('a 60-character display name wraps at 320px', async ({ page, context }) => {
  await context.route('https://**', (route) => route.abort());
  await page.setViewportSize({ width: 320, height: 700 });
  await page.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));
  await page.goto('/#home');

  await page.locator('#account-menu summary').tap();
  await page.getByRole('button', { name: 'Profile', exact: true }).tap();
  await page.getByRole('button', { name: 'Display name', exact: true }).tap();
  const editor = page.getByRole('dialog', { name: 'Display name' });
  const displayName = 'W'.repeat(60);
  await editor.getByRole('textbox', { name: 'Display name' }).fill(displayName);
  await editor.getByRole('button', { name: 'Save', exact: true }).tap();

  const heading = page.locator('[data-dashboard-greeting]');
  await expect(heading).toHaveText(`Good morning, ${displayName}.`);
  expect(await heading.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
    await heading.evaluate((element) => element.clientWidth),
  );

  await page.getByRole('button', { name: 'Show sidebar', exact: true }).tap();
  const brand = page.getByRole('link', { name: displayName + ' HQ', exact: true });
  await expect(brand).toBeVisible();
  await expect(brand).toHaveCSS('text-overflow', 'ellipsis');
  const brandBox = (await brand.boundingBox())!;
  const sidebarBox = (await page.locator('#sidebar').boundingBox())!;
  expect(brandBox.x + brandBox.width).toBeLessThanOrEqual(sidebarBox.x + sidebarBox.width);
  await expect
    .poll(() => brand.evaluate((element) => element.scrollWidth > element.clientWidth))
    .toBe(true);
});

test('desktop and comparison sidebars show literal display names and link home', async ({
  browser,
}) => {
  for (const legacy of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      isMobile: false,
      hasTouch: false,
    });
    try {
      await context.route('https://**', (route) => route.abort());
      const page = await context.newPage();
      await page.goto(legacy ? '/?hq-legacy=1#pinboard' : '/#pinboard');
      const brand = page.locator('#sidebar .brand');
      const menu = page.locator('#account-menu summary');
      const editor = page.getByRole('dialog', { name: 'Display name' });

      await expect(brand).toHaveText('Personal HQ');
      await menu.press('Enter');
      await page.getByRole('button', { name: 'Profile', exact: true }).press('Enter');
      await page.getByRole('button', { name: 'Display name', exact: true }).press('Enter');
      await editor.getByRole('textbox', { name: 'Display name' }).fill('<Jordan> & Friends');
      await editor.getByRole('button', { name: 'Save', exact: true }).click();

      await expect(brand).toHaveText('<Jordan> & Friends HQ');
      await expect(brand.locator('*')).toHaveCount(0);
      const brandBox = (await brand.boundingBox())!;
      const pinBox = (await page.locator('#sidebar-pin').boundingBox())!;
      expect(brandBox.x + brandBox.width).toBeLessThanOrEqual(pinBox.x);
      await brand.click();
      await expect(page).toHaveURL(legacy ? '/?hq-legacy=1' : '/');
      await page.reload();
      await expect(brand).toHaveText('<Jordan> & Friends HQ');
    } finally {
      await context.close();
    }
  }
});
