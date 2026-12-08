import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { mediaLibraryFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const save = (page: Page) => page.locator('#edit-form [type=submit]').click();
const radio = (page: Page, value: number) => page.locator(`[name=avatarChoice][value="${value}"]`);
async function open(page: Page) {
  await page.evaluate('editProfileAvatar(state.profile)');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-avatar-editor', '');
}
async function crop(page: Page, x: number, y: number, zoom: number) {
  await page.getByRole('slider', { name: 'Zoom', exact: true }).fill(String(zoom));
  await page.getByRole('slider', { name: 'Horizontal position' }).fill(String(x));
  await page.getByRole('slider', { name: 'Vertical position' }).fill(String(y));
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  const fixture = mediaLibraryFixture();
  fixture.profile.avatar = { mediaId: 'avatar-media', x: 25, y: 75, zoom: 150 };
  await context.addInitScript(
    ({ fixture, key }) => {
      if (localStorage.getItem(key)) return;
      fixture.media.forEach((photo: any, index: number) => {
        const canvas = document.createElement('canvas');
        canvas.width = 80;
        canvas.height = 40;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = `hsl(${index * 50} 45% 50%)`;
        ctx.fillRect(0, 0, 80, 40);
        photo.image = canvas.toDataURL('image/jpeg');
      });
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});
test('Profile picture opens from the account menu with original labels, crop and keyboard focus', async ({
  page,
}) => {
  await page.goto('/#home');
  const menu = page.locator('#account-menu');
  await menu.locator('summary').click();
  await menu.getByRole('button', { name: 'Profile', exact: true }).click();
  await menu.getByRole('button', { name: 'Profile picture', exact: true }).click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-avatar-editor', '');
  await expect(page.locator('#edit-title')).toBeFocused();
  await expect(page.getByRole('radio', { name: 'Unused <photo> & more', exact: true })).toHaveCount(
    1,
  );
  await expect(page.getByRole('radio', { name: 'Photo 6', exact: true })).toHaveCount(1);
  await expect(radio(page, 1)).toBeChecked();
  await expect(page.locator('[name=avatarZoom]')).toHaveValue('150');
  await page.keyboard.press('Escape');
  await expect(menu.locator('summary')).toBeFocused();
});
test('Photo switching resets crops and returning to the opening photo restores its saved crop', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await crop(page, 10, 90, 210);
  await radio(page, 4).check();
  await expect(page.locator('[name=avatarZoom]')).toHaveValue('100');
  await crop(page, 30, 60, 180);
  await radio(page, -1).check();
  await expect(page.locator('[data-avatar-crop]')).toBeHidden();
  await expect(page.locator('[data-avatar-preview]')).toHaveText('HQ');
  await radio(page, 4).check();
  await expect(page.locator('[name=avatarX]')).toHaveValue('50');
  await radio(page, 1).check();
  await expect(page.locator('[name=avatarX]')).toHaveValue('25');
  await expect(page.locator('[name=avatarY]')).toHaveValue('75');
  await expect(page.locator('[name=avatarZoom]')).toHaveValue('150');
  await radio(page, 1).focus();
  await page.keyboard.press('ArrowRight');
  await expect(radio(page, 2)).toBeChecked();
  await page.locator('[name=avatarZoom]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[name=avatarZoom]')).toHaveValue('101');
  await page.locator('#cancel').click();
  expect((await stored(page)).profile.avatar.zoom).toBe(150);
});
test('Saving preserves media identity and crop across reload and updates reference protection', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  await radio(page, 4).check();
  await crop(page, 20, 80, 160);
  await expect(page.locator('[data-avatar-preview] img')).toHaveCSS('--avatar-x', '20%');
  await expect(page.locator('[data-avatar-preview] img')).toHaveCSS('--avatar-zoom', '1.6');
  await save(page);
  await expect(page.locator('#editor')).toBeHidden();
  expect((await stored(page)).profile.avatar).toEqual({
    mediaId: 'unused-media',
    x: 20,
    y: 80,
    zoom: 160,
  });
  expect((await stored(page)).media).toEqual(before.media);
  await page.reload();
  await open(page);
  await expect(radio(page, 4)).toBeChecked();
  await expect(page.locator('[name=avatarY]')).toHaveValue('80');
  await page.locator('#cancel').click();
  await page.evaluate('openMediaLibrary()');
  await expect(page.locator('[data-media-remove="unused-media"]')).toHaveCount(0);
  await expect(page.locator('[data-media-remove="avatar-media"]')).toBeVisible();
});
test('Use default avatar cancels without writes and saves without deleting library photos', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  await radio(page, -1).check();
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
  await open(page);
  await radio(page, -1).check();
  await save(page);
  expect((await stored(page)).profile.avatar).toBeUndefined();
  expect((await stored(page)).media).toEqual(before.media);
  await page.reload();
  await open(page);
  await expect(radio(page, -1)).toBeChecked();
  await expect(page.locator('[data-avatar-crop]')).toBeHidden();
  await page.locator('#cancel').click();
  await page.evaluate('state.media=[];render()');
  await open(page);
  await expect(page.locator('#fields .empty')).toHaveText(
    'Upload a photo to the Media Library to use it here.',
  );
  await expect(page.getByRole('radio')).toHaveCount(1);
  await save(page);
});
test('Draft survives board and cross-tab refresh; reorder saves the selected opening media ID', async ({
  context,
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await radio(page, 4).check();
  await crop(page, 18, 82, 175);
  await page.evaluate('render()');
  await expect(page.locator('[name=avatarZoom]')).toHaveValue('175');
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate("state.media.reverse();state.areas[0].name='Other tab';save()");
  await expect.poll(() => page.evaluate('state.areas[0].name')).toBe('Other tab');
  await expect(radio(page, 4)).toBeChecked();
  await expect(page.locator('[name=avatarZoom]')).toHaveValue('175');
  await save(page);
  expect((await stored(page)).profile.avatar).toEqual({
    mediaId: 'unused-media',
    x: 18,
    y: 82,
    zoom: 175,
  });
  expect((await stored(page)).areas[0].name).toBe('Other tab');
});
test('Unavailable selected photo rejects saving and lets the user choose another photo', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await radio(page, 4).check();
  await page.evaluate("state.media=state.media.filter(p=>p.id!=='unused-media');save();render()");
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('#toast')).toContainText(
    'This photo is no longer available. Choose another photo.',
  );
  expect((await stored(page)).profile.avatar.mediaId).toBe('avatar-media');
  await radio(page, 0).check();
  await save(page);
  expect((await stored(page)).profile.avatar.mediaId).toBe('gallery-media');
});
test('Failed storage keeps the avatar exportable and Sandbox changes stay isolated', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  await radio(page, 4).check();
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await save(page);
  expect(await stored(page)).toEqual(before);
  expect(await page.evaluate('state.profile.avatar.mediaId')).toBe('unused-media');
  const download = page.waitForEvent('download');
  await page.evaluate("document.querySelector('#export').click()");
  const file = await download;
  const stream = await file.createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString()).data.profile.avatar.mediaId).toBe(
    'unused-media',
  );
  await page.goto('/?sandbox-preview=gallery#home');
  await open(page);
  await radio(page, -1).check();
  await save(page);
  expect(await stored(page)).toEqual(before);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Avatar fallback parity at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#home');
    await open(page);
    const bounds = await page.locator('#editor').boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    const markup = await page.locator('#fields').innerText();
    await page.goto('/?hq-legacy=1#home');
    await page.evaluate('editProfileAvatar(state.profile)');
    expect(await page.locator('#fields').innerText()).toBe(markup);
    await radio(page, 4).check();
    await crop(page, 20, 80, 160);
    await save(page);
    expect((await stored(page)).profile.avatar).toEqual({
      mediaId: 'unused-media',
      x: 20,
      y: 80,
      zoom: 160,
    });
  });
