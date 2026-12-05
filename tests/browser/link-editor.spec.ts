import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const fields = (page: Page) => page.locator('[data-react-link-editor]');
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
async function open(page: Page, edit = false) {
  if (edit) {
    const button = page.getByRole('button', { name: 'Edit Rehearsal calendar', exact: true });
    await button.locator('..').hover();
    await button.click();
  } else {
    const button = page.getByRole('button', { name: 'Add link to Quick launch', exact: true });
    await button.focus();
    await button.press('Enter');
  }
  await expect(fields(page)).toBeVisible();
  await expect(page.locator('#edit-title')).toBeFocused();
}
async function appearance(page: Page) {
  await fields(page).locator('summary').click();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  const fixture = linksFixture();
  fixture.media = [
    { id: 'editor-media', title: 'Library picture', image: 'data:image/jpeg;base64,AA==' },
  ];
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});
test('Link creation retains required fields, invalid-address drafts and custom appearance across reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(fields(page).locator('[name="url"]')).toHaveValue('https://');
  await expect(fields(page).locator('[name="name"]')).toHaveAttribute('maxlength', '250');
  await expect(fields(page).locator('[name="url"]')).toHaveAttribute('maxlength', '250');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(fields(page).locator('[name="name"]')).toBeFocused();
  await fields(page).locator('[name="name"]').fill('  A resource  ');
  await fields(page).locator('[name="url"]').fill('javascript:alert(1)');
  await appearance(page);
  await fields(page).locator('[name="linkIcon"]').fill('  ★  ');
  await fields(page).locator('[name="linkMedia"]').selectOption('editor-media');
  await fields(page).getByLabel('Site icon').selectOption('hidden');
  const before = await stored(page);
  await page.locator('#edit-form [type="submit"]').click();
  await expect(fields(page)).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await expect(fields(page).locator('[name="linkIcon"]')).toHaveValue('  ★  ');
  await fields(page).locator('[name="url"]').fill('  obsidian://open?vault=Example&file=Scene  ');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(
    page.getByRole('button', { name: 'Add link to Quick launch', exact: true }),
  ).toBeFocused();
  const saved = (await stored(page)).areas[0].links.at(-1);
  expect(saved).toMatchObject({
    name: 'A resource',
    url: 'obsidian://open?vault=Example&file=Scene',
    visual: { icon: '★', mediaId: 'editor-media', hideFavicon: true },
  });
  await page.reload();
  expect((await stored(page)).areas[0].links.at(-1)).toEqual(saved);
  await page.getByRole('button', { name: 'Edit A resource', exact: true }).locator('..').hover();
  await page.getByRole('button', { name: 'Edit A resource', exact: true }).click();
  await expect(fields(page).locator('summary')).toHaveText('AppearanceCustom');
  await appearance(page);
  await fields(page).locator('[name="linkIcon"]').fill('');
  await fields(page).locator('[name="linkMedia"]').selectOption('');
  await fields(page).getByLabel('Site icon').selectOption('initial');
  await page.locator('#edit-form [type="submit"]').click();
  expect((await stored(page)).areas[0].links.at(-1).visual).toBeUndefined();
});
test('Link drafts survive board and cross-tab updates, then deletion and keyboard undo preserve later edits', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await open(page, true);
  await fields(page).locator('[name="name"]').fill('Draft name');
  await appearance(page);
  await page.evaluate((key) => {
    const next = JSON.parse(localStorage.getItem(key)!);
    next.areas[0].links[1].name = 'Other tab edit';
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(next) }));
  }, key);
  await expect(fields(page).locator('[name="name"]')).toHaveValue('Draft name');
  await expect(fields(page).locator('details')).toHaveAttribute('open', '');
  await page.locator('#edit-form [type="submit"]').click();
  expect((await stored(page)).areas[0].links[1].name).toBe('Other tab edit');
  await page.getByRole('button', { name: 'Edit Draft name', exact: true }).locator('..').hover();
  await page.getByRole('button', { name: 'Edit Draft name', exact: true }).click();
  const remove = page.getByRole('button', { name: 'Delete link', exact: true });
  await remove.focus();
  await remove.press('Enter');
  await expect(fields(page)).toHaveCount(0);
  await expect(page.locator('#toast-undo')).toBeFocused();
  await page.evaluate("state.areas[0].links[0].name='Later edit';save();render()");
  await page.locator('#toast-undo').click();
  expect((await stored(page)).areas[0].links.map((l: { name: string }) => l.name)).toEqual([
    'Draft name',
    'Later edit',
  ]);
});
test('Link editor resolves removed images at submission and omits the media picker for an empty library', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await open(page, true);
  await appearance(page);
  await fields(page).locator('[name="linkMedia"]').selectOption('editor-media');
  await fields(page).locator('[name="linkIcon"]').fill('OK');
  await page.evaluate('state.media=[];save();render()');
  await page.locator('#edit-form [type="submit"]').click();
  expect((await stored(page)).areas[0].links[0].visual).toEqual({ icon: 'OK' });
  await open(page, true);
  await appearance(page);
  await expect(fields(page).locator('[name="linkMedia"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(fields(page)).toHaveCount(0);
});
test('Link editor cancels cleanly, relinquishes native replacements and rejects restored or deleted targets', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  await open(page, true);
  await fields(page).locator('[name="name"]').fill('Cancelled');
  await page.keyboard.press('Escape');
  expect(await stored(page)).toEqual(before);
  await open(page, true);
  await page.evaluate("portalEditor('Native replacement','<p>Other controls</p>',null)");
  await expect(fields(page)).toHaveCount(0);
  await expect(page.locator('#edit-secondary-action')).toBeEmpty();
  await page.evaluate("editPortalLink('sandbox-example','links',state.areas[0].links[0].id)");
  await expect(fields(page).locator('[name="name"]')).toBeFocused();
  await page.evaluate("state.restoreId='replacement'");
  await fields(page).locator('[name="name"]').fill('Stale');
  await page.locator('#edit-form [type="submit"]').click();
  await page.getByRole('button', { name: 'Delete link' }).click();
  await expect(fields(page)).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await open(page, true);
  await page.evaluate('state.areas[0].links.shift()');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(fields(page)).toBeVisible();
  expect(await stored(page)).toEqual(before);
});
