import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { galleryFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const card = (data: any, id = 'gallery') => data.areas[0].cards.find((c: any) => c.id === id);
const editor = (page: Page) => page.locator('#editor');
async function open(page: Page, id = 'gallery') {
  const button = page
    .locator(`[data-react-gallery-body][data-card="${id}"] .profile-shot-edit`)
    .first();
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-gallery-dialog', 'edit');
}
const submit = (page: Page) => page.locator('#edit-form [type="submit"]');
const fakeFile = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('test') };
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript(
    ({ fixture, key }) => {
      if (localStorage.getItem(key)) return;
      const canvas = document.createElement('canvas');
      canvas.width = 200;
      canvas.height = 80;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#c75028';
      ctx.fillRect(0, 0, 100, 80);
      ctx.fillStyle = '#19817a';
      ctx.fillRect(100, 0, 100, 80);
      fixture.media = [
        { id: 'gallery-media', title: 'Synthetic photo', image: canvas.toDataURL('image/jpeg') },
      ];
      for (const c of fixture.areas[0].cards)
        if (c.type === 'photos') for (const item of c.items) item.mediaId = 'gallery-media';
      const first = fixture.areas[0].cards.find((c: any) => c.id === 'gallery').items[0];
      first.url = 'https://example.org/original';
      first.title = 'A <photo> & caption';
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: galleryFixture(), key },
  );
});
test('photo viewer escapes captions and retains original link, heading and return focus', async ({
  page,
}) => {
  await page.goto('/#home');
  const button = page.locator('[data-card="gallery"] .profile-shot-view').first();
  await button.click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-gallery-dialog', 'view');
  await expect(page.locator('#edit-title')).toHaveText('A <photo> & caption');
  await expect(editor(page).locator('img')).toHaveAttribute('alt', 'A <photo> & caption');
  await expect(editor(page).getByRole('link')).toHaveAttribute(
    'href',
    'https://example.org/original',
  );
  await expect(editor(page).getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(submit(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});
test('photo preview uses a grab cursor only when the image can be repositioned', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate((key) => {
    const fixture = JSON.parse(localStorage.getItem(key)!);
    const gallery = fixture.areas[0].cards.find((card: any) => card.id === 'gallery');
    gallery.galleryFrame = 'auto';
    gallery.items.splice(1);
    localStorage.setItem(key, JSON.stringify(fixture));
  }, key);
  await page.reload();
  await open(page);
  const image = page.locator('[data-photo-editor-preview]');
  await expect(image).toHaveAttribute('data-photo-frame', 'original');
  await image.hover();
  await expect(image).toHaveCSS('cursor', 'auto', { timeout: 1000 });
  await page.mouse.down();
  try {
    await expect(image).toHaveCSS('cursor', 'auto', { timeout: 1000 });
  } finally {
    await page.mouse.up();
  }

  await page.evaluate((key) => {
    const fixture = JSON.parse(localStorage.getItem(key)!);
    const gallery = fixture.areas[0].cards.find((card: any) => card.id === 'gallery');
    gallery.galleryFrame = 'landscape';
    const canvas = document.createElement('canvas');
    canvas.width = 180;
    canvas.height = 120;
    canvas.getContext('2d')!.fillRect(0, 0, 160, 90);
    fixture.media[0].image = canvas.toDataURL('image/jpeg');
    localStorage.setItem(key, JSON.stringify(fixture));
  }, key);
  await page.reload();
  await open(page);
  await expect(image).toHaveAttribute('data-photo-frame', 'landscape');
  await image.evaluate((element: HTMLImageElement) => element.decode());
  await image.hover();
  await expect(image).toHaveCSS('cursor', 'auto', { timeout: 1000 });
});
test('crop sliders and pointer dragging save only the selected crop and retain draft text', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.locator('[name="itemTitle"]').fill('  New caption  ');
  const x = page.locator('[name="photoX"]');
  await x.fill('40');
  await page.locator('[name="photoY"]').fill('60');
  const image = page.locator('[data-photo-editor-preview]');
  await expect(image).toHaveCSS('object-position', '40% 60%');
  await image.evaluate((img: HTMLImageElement) => img.decode());
  const box = (await image.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(image).toHaveCSS('cursor', 'grab');
  await page.mouse.down();
  await expect(image).toHaveCSS('cursor', 'grabbing');
  await page.mouse.move(box.x + box.width / 2 + 24, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  const after = Number(await x.inputValue());
  expect(after).toBeLessThan(40);
  await submit(page).click();
  await expect(editor(page)).toBeHidden();
  const item = card(await stored(page)).items[0];
  expect(item.title).toBe('New caption');
  expect(item.galleryCrop).toEqual({ x: after, y: 60 });
  expect(item.singleCrop).toEqual({ x: 81, y: 14 });
  await page.reload();
  await open(page);
  await expect(x).toHaveValue(String(after));
});
test('real uploads prepare JPEG previews without saving until submit and cancel leaves no media', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  const before = await stored(page);
  await open(page);
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 400;
    c.getContext('2d')!.fillRect(0, 0, 800, 400);
    return c.toDataURL('image/png').split(',')[1];
  });
  const upload = { name: 'large.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  await page.locator('[name="previewFile"]').setInputFiles(upload);
  await expect(page.locator('[data-preview-status]')).toHaveText('Photo ready.');
  expect(await stored(page)).toEqual(before);
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
  await open(page);
  await page.locator('[name="previewFile"]').setInputFiles(upload);
  await expect(page.locator('[data-preview-status]')).toHaveText('Photo ready.');
  await expect(page.locator('[name="mediaPhoto"]')).toHaveValue('');
  await submit(page).click();
  const data = await stored(page);
  expect(data.media).toHaveLength(before.media.length + 1);
  expect(card(data).items[0].mediaId).not.toBe('gallery-media');
  const media = data.media.find((m: any) => m.id === card(data).items[0].mediaId);
  expect(media.image).toMatch(/^data:image\/jpeg;base64,/);
  await open(page);
  await page
    .locator('[data-photo-editor-preview]')
    .evaluate((img: HTMLImageElement) => img.decode());
  expect(
    await page
      .locator('[data-photo-editor-preview]')
      .evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBe(560);
});
test('newer media choices and removal supersede pending uploads; closing ignores late completion', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#home');
  await open(page);
  await page.evaluate(
    'window.photoResolvers=[];headshotPreview=()=>new Promise((resolve,reject)=>window.photoResolvers.push({resolve,reject}));',
  );
  const input = page.locator('[name="previewFile"]'),
    status = page.locator('[data-preview-status]');
  await input.setInputFiles(fakeFile);
  await submit(page).click();
  await expect(editor(page)).toBeVisible();
  await expect(status).toHaveText('Preparing photo…');
  await page.locator('[name="mediaPhoto"]').selectOption('gallery-media');
  await page.evaluate("window.photoResolvers[0].resolve('data:image/jpeg;base64,AAAA')");
  await expect(status).toHaveText('Saved photo selected.');
  await input.setInputFiles(fakeFile);
  await page.locator('[data-clear-preview]').click();
  await page.evaluate("window.photoResolvers[1].resolve('data:image/jpeg;base64,BBBB')");
  await expect(status).toHaveText('Preview removed.');
  await expect(page.locator('[data-photo-editor-preview]')).toBeHidden();
  await input.setInputFiles({ ...fakeFile, name: 'other.png' });
  await page.locator('#cancel').click();
  await open(page);
  await page.evaluate("window.photoResolvers[2].reject(new Error('Old upload failed'))");
  await expect(status).toHaveText('');
  expect(errors).toEqual([]);
});
test('photo validation, media selection and preview removal preserve native field limits and original link', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await open(page);
  await expect(page.locator('[name="itemTitle"]')).toHaveAttribute('maxlength', '500');
  await expect(page.locator('[name="itemDetail"]')).toHaveAttribute('maxlength', '800');
  await page.locator('[data-clear-preview]').click();
  await page.locator('[name="itemURL"]').fill('');
  await submit(page).click();
  await expect(page.locator('[data-preview-status]')).toHaveText(
    'Add a photo or a link to the original.',
  );
  await page.locator('[name="itemURL"]').fill('javascript:alert(1)');
  await submit(page).click();
  await expect(editor(page)).toBeVisible();
  await page
    .locator('[name="previewFile"]')
    .setInputFiles({ name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('bad') });
  await expect(page.locator('[data-preview-status]')).toHaveText('Choose an image under 20 MB.');
  await page.locator('[name="itemURL"]').fill('https://example.org/new-original');
  await submit(page).click();
  const item = card(await stored(page)).items[0];
  expect(item.mediaId).toBeUndefined();
  expect(item.url).toBe('https://example.org/new-original');
  await open(page);
  await expect(page.locator('[data-clear-preview]')).toHaveCount(0);
  await expect(editor(page).getByRole('link')).toHaveAttribute(
    'href',
    'https://example.org/new-original',
  );
});
test('photo drafts survive board and cross-tab refreshes while restored or deleted sources reject saves', async ({
  context,
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  const title = page.locator('[name="itemTitle"]');
  await title.fill('Unsaved local draft');
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate("state.areas[0].name='Updated elsewhere';save();");
  await expect(title).toHaveValue('Unsaved local draft');
  await page.evaluate('render()');
  await expect(title).toHaveValue('Unsaved local draft');
  await page.evaluate((key) => {
    const replacement = JSON.parse(localStorage.getItem(key)!);
    replacement.restoreId = 'replacement-workspace';
    const raw = JSON.stringify(replacement);
    localStorage.setItem(key, raw);
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: raw }));
  }, key);
  await submit(page).click();
  await expect(editor(page)).toBeVisible();
  expect(card(await stored(page)).items[0].title).toBe('A <photo> & caption');
  await page.locator('#cancel').click();
  await page.evaluate('render()');
  await open(page);
  await page.evaluate(
    "state.areas[0].cards.find(c=>c.id==='gallery').items.shift();save();render();",
  );
  await submit(page).click();
  await expect(editor(page)).toBeVisible();
  expect(card(await stored(page)).items).toHaveLength(2);
});
test('keyboard photo removal and undo restore the same item, order, media and crops', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = card(await stored(page)).items;
  await open(page);
  const remove = page.locator('[data-remove-gallery-photo]');
  await remove.focus();
  await remove.press('Enter');
  await expect(editor(page)).toBeHidden();
  await expect(page.locator('#toast-undo')).toBeFocused();
  expect(card(await stored(page)).items).toHaveLength(2);
  await page.locator('#toast-undo').press('Enter');
  expect(card(await stored(page)).items).toEqual(before);
  await page.reload();
  expect(card(await stored(page)).items).toEqual(before);
});

test('photo position is a draft, saves with focus on the moved photo and persists after reload', async ({
  page,
}) => {
  await page.goto('/#home');
  const initial = card(await stored(page)).items;
  const [first, second, third] = initial;
  const gallery = page.locator('[data-react-gallery-body][data-card="gallery"]');
  const edit = gallery.locator(`[data-id="${first.id}"].profile-shot-edit`);
  const order = editor(page).getByRole('combobox', { name: 'Position in gallery', exact: true });
  const current = async () => card(await stored(page)).items.map((item: { id: string }) => item.id);

  await open(page);
  await expect(order).toHaveValue(first.id);
  await expect(order.getByRole('option')).toHaveText(['1 of 3', '2 of 3', '3 of 3']);
  await order.focus();
  await expect(order).toBeFocused();
  await order.selectOption(second.id);
  await page.keyboard.press('Escape');
  expect(await current()).toEqual([first.id, second.id, third.id]);
  await expect(edit).toBeFocused();

  await open(page);
  await order.focus();
  await expect(order).toBeFocused();
  await order.selectOption(third.id);
  await submit(page).press('Enter');
  await expect(editor(page)).toBeHidden();
  await expect(edit).toBeFocused();
  await expect(page.locator('#list-order-status')).toContainText('moved to position 3 of 3');
  expect(card(await stored(page)).items).toEqual([second, third, first]);

  await page.reload();
  await edit.press('Enter');
  await expect(order.locator('option:checked')).toHaveText('3 of 3');
  await page.keyboard.press('Escape');
  await open(page, 'photo');
  await expect(order).toHaveCount(0);
});

test.describe('touch photo ordering', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test('the photo editor changes order on a phone-width viewport', async ({ page }) => {
    await page.goto('/#sandbox-example/tab/references');
    const [first, second, third] = card(await stored(page)).items;
    const gallery = page.locator('[data-react-gallery-body][data-card="gallery"]');
    await gallery.locator('.profile-shot-edit').last().tap();
    const order = editor(page).getByRole('combobox', { name: 'Position in gallery', exact: true });
    await expect(order).toHaveValue(third.id);
    await order.selectOption(first.id);
    await submit(page).tap();
    expect(card(await stored(page)).items.map(({ id }: { id: string }) => id)).toEqual([
      third.id,
      first.id,
      second.id,
    ]);
  });
});

test('holding and dragging still reorders Gallery photos', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/#sandbox-example/tab/references');
  const [first, second, third] = card(await stored(page)).items;
  const gallery = page.locator('[data-react-gallery-body][data-card="gallery"]');
  const from = gallery.locator('.profile-shot-view').first();
  const to = gallery.locator('.profile-shot-view').nth(1);
  await from.scrollIntoViewIfNeeded();
  const start = (await from.boundingBox())!;
  const end = (await to.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await expect(gallery.locator('.profile-shot').first()).toHaveClass(/reorder-dragging/);
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 });
  await expect(gallery.locator('.profile-shot').nth(1)).toHaveAttribute(
    'data-reorder-drop',
    /^after/,
  );
  await page.mouse.up();
  expect(card(await stored(page)).items).toEqual([second, first, third]);
});

for (const width of [1440, 1001, 1000, 390])
  test(`Gallery dialogs preserve native geometry and focus at ${width}px`, async ({ page }) => {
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
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#sandbox-example/tab/references`);
        const cases: Array<Array<{ x: number; y: number; width: number; height: number }>> = [],
          focused: string[] = [];
        for (const mode of ['view', 'edit', 'removed', 'single', 'headshot-add']) {
          if (mode === 'view')
            await page.evaluate(
              "const g=state.areas[0].cards.find(c=>c.id==='gallery');viewGalleryPhoto(g,g.items[0],'sandbox-example')",
            );
          if (mode === 'edit')
            await page.evaluate(
              "const g=state.areas[0].cards.find(c=>c.id==='gallery');editProfileItem('sandbox-example',g,g.items[0])",
            );
          if (mode === 'removed') await page.locator('[data-clear-preview]').click();
          if (mode === 'single')
            await page.evaluate(
              "const g=state.areas[0].cards.find(c=>c.id==='photo');editProfileItem('sandbox-example',g,g.items[0])",
            );
          if (mode === 'headshot-add')
            await page.evaluate(
              "editProfileItem('sandbox-example',state.areas[0].cards.find(c=>c.id==='empty-gallery'))",
            );
          if (!legacy)
            await expect(page.locator('#fields')).toHaveAttribute(
              'data-react-gallery-dialog',
              mode === 'view' ? 'view' : 'edit',
            );
          await page.evaluate(async () => {
            await Promise.all(
              [...document.querySelectorAll<HTMLImageElement>('#editor img[src]')].map((i) =>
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
                '#editor:visible, #editor img:visible, #editor input:visible, #editor textarea:visible, #editor select:visible, #editor button:visible, #editor label:visible, #editor fieldset:visible, #editor a:visible',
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
                e.getAttribute('name'),
                e.hasAttribute('data-clear-preview'),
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
