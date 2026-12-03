import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { mediaLibraryFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const upload = (page: Page) => page.locator('[data-media-upload]');
const remove = (page: Page, id = 'unused-media') => page.locator(`[data-media-remove="${id}"]`);
const fakeFile = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('test') };
async function open(page: Page) {
  await page.evaluate('openMediaLibrary()');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-media-library', '');
}
async function imageFile(page: Page) {
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 300;
    c.getContext('2d')!.fillRect(0, 0, 800, 300);
    return c.toDataURL('image/png').split(',')[1];
  });
  return { name: 'A new.photo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript(
    ({ fixture, key }) => {
      if (localStorage.getItem(key)) return;
      fixture.media.forEach((photo: any, index: number) => {
        const c = document.createElement('canvas');
        c.width = 80;
        c.height = 40;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = `hsl(${index * 50} 45% 50%)`;
        ctx.fillRect(0, 0, 80, 40);
        photo.image = c.toDataURL('image/jpeg');
      });
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: mediaLibraryFixture(), key },
  );
});
test('Media Library opens from the account menu, escapes labels and protects every referenced photo', async ({
  page,
}) => {
  await page.goto('/#home');
  const menu = page.locator('[data-react-top-bar] .account-menu');
  await menu.locator('summary').click();
  const opener = menu.getByRole('button', { name: 'Media Library', exact: true });
  await opener.click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-media-library', '');
  await expect(page.locator('#edit-title')).toBeFocused();
  await expect(page.locator('.media-library-grid figure')).toHaveCount(6);
  await expect(page.locator('.media-library-grid small')).toHaveCount(4);
  await expect(page.getByRole('img', { name: 'Unused <photo> & more', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Photo 6', exact: true })).toBeVisible();
  await expect(page.locator('#edit-form [type="submit"]')).toBeHidden();
  await page.keyboard.press('Escape');
  // The original account menu closes before opening the dialog and returns focus to the page.
  await expect(page.locator('body')).toBeFocused();
});
test('upload prepares JPEG, retains its name, deduplicates and refreshes focus without changing references', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  const file = await imageFile(page);
  await upload(page).setInputFiles(file);
  await expect(page.locator('.media-library-grid figure')).toHaveCount(7);
  await expect(upload(page)).toBeFocused();
  let data = await stored(page);
  expect(data.media.at(-1).title).toBe('A new.photo');
  expect(data.media.at(-1).image).toMatch(/^data:image\/jpeg;base64,/);
  expect(data.profile.avatar).toEqual(before.profile.avatar);
  await upload(page).setInputFiles(file);
  await expect(upload(page)).toBeEnabled();
  await expect.poll(async () => (await stored(page)).media.length).toBe(7);
  await page.locator('#cancel').click();
  await page.reload();
  await open(page);
  data = await stored(page);
  expect(data.media).toHaveLength(7);
  await expect(page.getByRole('img', { name: 'A new.photo', exact: true })).toBeVisible();
});
test('cancelled removal keeps focus; confirmed removal saves and refreshes the library', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  const button = remove(page);
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#hq-confirm')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  expect((await stored(page)).media).toHaveLength(6);
  await button.click();
  await page.locator('[data-confirm-action]').click();
  await expect(remove(page)).toHaveCount(0);
  await expect(upload(page)).toBeFocused();
  expect((await stored(page)).media).toHaveLength(5);
  await page.locator('#cancel').click();
  await page.reload();
  await open(page);
  await expect(remove(page)).toHaveCount(0);
});
test('removal rechecks new references and rejects confirmation after another tab changes the workspace', async ({
  context,
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await remove(page).click();
  await page.evaluate("state.areas[0].links[1].visual={mediaId:'unused-media'};save();");
  await page.locator('[data-confirm-action]').click();
  await expect(remove(page)).toHaveCount(0);
  expect((await stored(page)).media).toHaveLength(6);
  await remove(page, 'unnamed-media').click();
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate("state.areas[0].name='Changed in another tab';save();");
  await expect.poll(() => page.evaluate('state.areas[0].name')).toBe('Changed in another tab');
  await page.locator('[data-confirm-action]').click();
  await expect(remove(page, 'unnamed-media')).toBeVisible();
  expect((await stored(page)).media).toHaveLength(6);
});
test('pending uploads disable input and are ignored after close, dialog replacement or cross-tab replacement', async ({
  context,
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#home');
  await page.evaluate(
    'window.mediaResolvers=[];headshotPreview=()=>new Promise((resolve,reject)=>window.mediaResolvers.push({resolve,reject}));',
  );
  for (const mode of ['close', 'replace', 'tab']) {
    await open(page);
    await upload(page).setInputFiles(fakeFile);
    await expect(upload(page)).toBeDisabled();
    if (mode === 'close') await page.locator('#cancel').click();
    if (mode === 'replace')
      await page.evaluate("portalEditor('Other editor','<p>Replacement</p>',null)");
    if (mode === 'tab') {
      const other = await context.newPage();
      await other.goto('/#home');
      await other.evaluate("state.areas[0].name='New state';save();");
      await expect.poll(() => page.evaluate('state.areas[0].name')).toBe('New state');
      await other.close();
    }
    await page.evaluate("window.mediaResolvers.at(-1).resolve('data:image/jpeg;base64,TkVX')");
    if (mode === 'tab') await expect(upload(page)).toBeEnabled();
    else await expect(page.locator('#fields')).not.toHaveAttribute('data-react-media-library');
    expect((await stored(page)).media).toHaveLength(6);
  }
  expect(errors).toEqual([]);
});
test('preview and capacity failures clear the input and leave media unchanged for retry', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  const before = await stored(page);
  await upload(page).setInputFiles({
    name: 'bad.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('bad'),
  });
  await expect(page.locator('[data-media-status]')).toHaveText('Choose an image under 20 MB.');
  await expect(upload(page)).toBeEnabled();
  await expect(upload(page)).toHaveValue('');
  expect(await stored(page)).toEqual(before);
  await page.evaluate(
    "window.realStore=storeHqPreview;storeHqPreview=()=>{throw new Error('Photo storage is full. Remove an unused photo from the Media Library to make room.')}",
  );
  const file = await imageFile(page);
  await upload(page).setInputFiles(file);
  await expect(page.locator('[data-media-status]')).toContainText('Photo storage is full.');
  await expect(upload(page)).toBeEnabled();
  expect(await stored(page)).toEqual(before);
  await page.evaluate('storeHqPreview=window.realStore');
  await upload(page).setInputFiles(file);
  await expect(page.locator('.media-library-grid figure')).toHaveCount(7);
});
test('failed storage keeps uploaded media exportable and Sandbox operations remain isolated', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  const file = await imageFile(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await upload(page).setInputFiles(file);
  await expect(page.locator('.media-library-grid figure')).toHaveCount(7);
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.media).toHaveLength(7);
  await page.goto('/?sandbox-preview=gallery#home');
  await open(page);
  await upload(page).setInputFiles(file);
  await expect(page.getByRole('img', { name: 'A new.photo', exact: true })).toBeVisible();
  expect(await stored(page)).toEqual(before);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Media Library geometry and focus match the fallback at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      await page.goto('/#home');
      await page.evaluate(
        ({ key, pinned }) => {
          const f = JSON.parse(localStorage.getItem(key)!);
          f.preferences.sidebar = { pinned, open: pinned };
          localStorage.setItem(key, JSON.stringify(f));
        },
        { key, pinned },
      );
      const results: Array<Array<Array<{ x: number; y: number; width: number; height: number }>>> =
          [],
        focus: string[][] = [];
      for (const legacy of [true, false]) {
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        const cases: Array<Array<{ x: number; y: number; width: number; height: number }>> = [],
          focused: string[] = [];
        for (const mode of ['filled', 'confirmation', 'cancel', 'empty']) {
          if (mode === 'filled') await page.evaluate('openMediaLibrary()');
          if (mode === 'confirmation') await remove(page).click();
          if (mode === 'cancel') await page.keyboard.press('Escape');
          if (mode === 'empty') await page.evaluate('state.media=[];openMediaLibrary()');
          await page.evaluate(async () => {
            await Promise.all(
              [...document.querySelectorAll<HTMLImageElement>('#editor img')].map((i) =>
                i.decode().catch(() => {}),
              ),
            );
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
          });
          cases.push(
            await page
              .locator(
                '#editor:visible, #editor input:visible, #editor button:visible, #editor figure:visible, #editor img:visible, #editor figcaption:visible, #hq-confirm:visible, #hq-confirm button:visible',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          focused.push(
            await page.evaluate(() => {
              const e = document.activeElement!;
              return JSON.stringify([
                e.tagName,
                e.id,
                e.hasAttribute('data-media-upload'),
                e.getAttribute('data-media-remove'),
              ]);
            }),
          );
        }
        results.push(cases);
        focus.push(focused);
      }
      expect(focus[0]).toEqual(focus[1]);
      results[0].forEach((boxes, j) => {
        expect(boxes).toHaveLength(results[1][j].length);
        boxes.forEach((box, i) => {
          for (const axis of ['x', 'y', 'width', 'height'] as const)
            expect(
              Math.abs(box[axis] - results[1][j][i][axis]),
              `${pinned}/${j}/${i}/${axis}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
