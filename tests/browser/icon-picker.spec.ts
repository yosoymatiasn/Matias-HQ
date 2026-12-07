import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const editor = (page: Page) => page.locator('#editor');
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const option = (page: Page, name: string) =>
  editor(page)
    .getByRole('group', { name: 'Suggested icons' })
    .locator('label')
    .filter({ has: page.getByRole('radio', { name, exact: true }) });
const save = (page: Page) => editor(page).locator('[type=submit]').click();

async function openSidebar(page: Page) {
  const toggle = page.locator('#sidebar-toggle');
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.click();
}

async function roundTrip(page: Page, browser: Browser) {
  await openSidebar(page);
  await page.locator('#sidebar-backups summary').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#export').click();
  const file = await (await downloading).path();
  const context = await browser.newContext();
  await context.route('https://**', (route) => route.abort());
  const restored = await context.newPage();
  try {
    await restored.goto(new URL('/#home', page.url()).href);
    await restored.locator('#file').setInputFiles(file!);
    await restored.getByRole('button', { name: 'Restore backup', exact: true }).click();
    await expect.poll(async () => (await stored(restored))?.areas.length).toBeGreaterThan(0);
    return await stored(restored);
  } finally {
    await context.close();
  }
}

test.use({ hasTouch: true });

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  const fixture = linksFixture();
  fixture.areas[0].icon = '🎭';
  fixture.media = [
    { id: 'picker-image', title: 'Library picture', image: 'data:image/jpeg;base64,AA==' },
  ];
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('Area icons can be picked, changed or cleared by touch and travel with a v1 backup', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#home');
  await openSidebar(page);
  await page.getByRole('button', { name: 'Add area', exact: true }).tap();
  await editor(page).getByLabel('Name', { exact: true }).fill('Picker Area');
  await editor(page).getByText('More options', { exact: true }).tap();
  await editor(page).getByRole('button', { name: 'Choose icon' }).tap();
  await option(page, 'Work').tap();
  await expect(editor(page).getByLabel('Symbol')).toHaveValue('💼');
  await expect(editor(page).getByRole('radio', { name: 'Work', exact: true })).toBeChecked();
  await save(page);
  await expect(page.getByRole('heading', { name: 'Picker Area', exact: true })).toBeVisible();
  await page.reload();
  const area = (await stored(page)).areas.find(
    ({ name }: { name: string }) => name === 'Picker Area',
  );
  expect(area.icon).toBe('💼');
  await page.getByRole('button', { name: 'Portal details', exact: true }).tap();
  await editor(page).getByRole('button', { name: 'Choose icon' }).tap();
  await option(page, 'Music').tap();
  await page.locator('#cancel').tap();
  expect((await stored(page)).areas.find(({ id }: { id: string }) => id === area.id).icon).toBe(
    '💼',
  );

  await page.getByRole('button', { name: 'Portal details', exact: true }).tap();
  await editor(page).getByRole('button', { name: 'Choose icon' }).tap();
  await option(page, 'Notes').tap();
  await save(page);
  await openSidebar(page);
  await expect(
    page
      .locator('#nav')
      .getByRole('link', { name: 'Picker Area', exact: true })
      .locator('.nav-icon'),
  ).toHaveText('📝');
  const backup = await roundTrip(page, browser);
  expect(backup.areas.find(({ id }: { id: string }) => id === area.id).icon).toBe('📝');
  expect(backup.areas.find(({ id }: { id: string }) => id === 'sandbox-example').icon).toBe('🎭');
  await page.getByRole('button', { name: 'Hide sidebar' }).tap();
  await page.getByRole('button', { name: 'Portal details', exact: true }).tap();
  await editor(page).getByRole('button', { name: 'Choose icon' }).tap();
  await editor(page).getByRole('button', { name: 'Clear icon' }).tap();
  await expect(editor(page).getByLabel('Symbol')).toHaveValue('');
  await save(page);
  expect((await stored(page)).areas.find(({ id }: { id: string }) => id === area.id).icon).toBe(
    '○',
  );
});

test('Saved links share the keyboard picker and clearing an icon preserves image and site settings', async ({
  page,
  browser,
}) => {
  await page.goto('/#home');
  await page.getByRole('button', { name: 'Add link to Quick launch', exact: true }).press('Enter');
  await editor(page).getByLabel('Name', { exact: true }).fill('Picker resource');
  await editor(page).getByLabel('Address', { exact: true }).fill('https://example.com/picker');
  await editor(page).getByText('Appearance', { exact: true }).click();
  const choose = editor(page).getByRole('button', { name: 'Choose icon' });
  await choose.press('Enter');
  await page.keyboard.press('Tab');
  await expect(editor(page).getByRole('radio', { name: 'Home', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(editor(page).getByRole('radio', { name: 'Work', exact: true })).toBeChecked();
  await expect(editor(page).getByLabel('Icon', { exact: true })).toHaveValue('💼');
  await page.keyboard.press('Escape');
  await expect(choose).toBeFocused();
  await editor(page).getByLabel('Image from Media Library').selectOption('picker-image');
  await editor(page).getByLabel('Site icon').selectOption('hidden');
  await save(page);
  await page.reload();
  const edit = page.getByRole('button', { name: 'Edit Picker resource', exact: true });
  const photo = edit.locator('..').locator('.link-visual-photo img');
  await expect(photo).toHaveAttribute('src', 'data:image/jpeg;base64,AA==');
  await edit.locator('..').hover();
  await edit.click();
  await editor(page).locator('.editor-disclosure > summary').click();
  await choose.click();
  await expect(editor(page).getByRole('radio', { name: 'Work', exact: true })).toBeChecked();

  await option(page, 'Calendar').click();
  await save(page);
  const backup = await roundTrip(page, browser);
  expect(backup.areas[0].links.at(-1).visual).toEqual({
    icon: '📅',
    mediaId: 'picker-image',
    hideFavicon: true,
  });
  expect(
    backup.pinboard.cards.find(({ id }: { id: string }) => id === 'resources').items[0].visual,
  ).toEqual({ icon: '★' });
  await edit.locator('..').hover();
  await edit.click();
  await editor(page).locator('.editor-disclosure > summary').click();
  await choose.click();
  await editor(page).getByRole('button', { name: 'Clear icon' }).click();
  await save(page);
  expect((await stored(page)).areas[0].links.at(-1).visual).toEqual({
    mediaId: 'picker-image',
    hideFavicon: true,
  });
  await expect(photo).toHaveAttribute('src', 'data:image/jpeg;base64,AA==');
});
