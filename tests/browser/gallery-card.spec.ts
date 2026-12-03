import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { galleryFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const body = (page: Page, id = 'gallery') =>
  page.locator(`[data-react-gallery-body][data-card="${id}"]`);
const source = (data: any, id = 'gallery') => data.areas[0].cards.find((c: any) => c.id === id);
async function edit(page: Page, id = 'gallery') {
  const button = body(page, id).locator('.profile-shot-edit').first();
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript(
    ({ fixture, key }) => {
      if (localStorage.getItem(key)) return;
      const canvas = document.createElement('canvas');
      canvas.width = 80;
      canvas.height = 40;
      canvas.getContext('2d')!.fillRect(0, 0, 40, 40);
      fixture.media = [
        { id: 'gallery-media', title: 'Synthetic photo', image: canvas.toDataURL('image/jpeg') },
      ];
      for (const card of fixture.areas[0].cards)
        if (card.type === 'photos') for (const item of card.items) item.mediaId = 'gallery-media';
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: galleryFixture(), key },
  );
});
test('Gallery tiles preserve frames, crops, captions, safe originals and native lightbox focus', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await expect(body(page).locator('.profile-gallery')).toHaveAttribute('data-gallery-strip', '');
  await expect(body(page).locator('img').first()).toHaveCSS('object-position', '22% 73%');
  await expect(body(page, 'photo').locator('img')).toHaveCSS('object-position', '81% 14%');
  await expect(body(page, 'photo').locator('.profile-shot-caption')).toHaveCount(0);
  await expect(body(page).locator('.profile-shot-caption p').first()).toHaveText(
    'A literal <caption> & note',
  );
  const view = body(page).locator('.profile-shot-view').first();
  await view.click();
  await expect(page.locator('#editor .gallery-photo-preview')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(view).toBeFocused();
  await page.goto('/#pinboard');
  const original = body(page, 'independent-gallery').getByRole('link');
  await expect(original).toHaveCount(1);
  await expect(original).toHaveAttribute('href', 'https://example.org/photo');
  await expect(original).toHaveAttribute('rel', 'noopener noreferrer');
});
test('photo editing from a pin saves once, preserves independent crops and restores its opener', async ({
  page,
}) => {
  await page.goto('/#home');
  await edit(page);
  await page.locator('[name="itemTitle"]').fill('Pinned caption');
  await page.locator('[name="itemDetail"]').fill('Pinned note');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(body(page).locator('.profile-shot-edit').first()).toBeFocused();
  const data = await stored(page);
  expect(source(data).items).toHaveLength(3);
  expect(source(data).items[0]).toMatchObject({
    title: 'Pinned caption',
    singleCrop: { x: 81, y: 14 },
    galleryCrop: { x: 22, y: 73 },
  });
  await page.goto('/#sandbox-example/tab/references');
  await expect(body(page).locator('strong').first()).toHaveText('Pinned caption');
  await page.reload();
  await expect(body(page).locator('strong').first()).toHaveText('Pinned caption');
});
test('linked Gallery edits resolve the original items and retain the displayed Gallery frame', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await edit(page, 'linked-gallery');
  await expect(page.locator('[data-photo-editor-preview]')).toHaveAttribute(
    'data-photo-frame',
    'square',
  );
  await page.locator('[name="itemTitle"]').fill('Linked caption');
  await page.locator('#edit-form [type="submit"]').click();
  const data = await stored(page);
  expect(source(data).items[0].title).toBe('Linked caption');
  expect(source(data, 'linked-gallery').items).toHaveLength(0);
  await expect(body(page).locator('strong').first()).toHaveText('Linked caption');
  await expect(body(page, 'linked-gallery').locator('strong').first()).toHaveText('Linked caption');
});
test('empty Gallery labels follow renaming and add through the shared native editor', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await page.evaluate(
    "renameSourceCard({ownerId:'sandbox-example',cardId:'empty-gallery'},'New title',state.restoreId)",
  );
  const add = body(page, 'empty-gallery').getByRole('button', {
    name: 'Add headshot to New title',
  });
  await add.click();
  await page.locator('[name="mediaPhoto"]').selectOption('gallery-media');
  await page.locator('[name="itemTitle"]').fill('New headshot');
  await page.locator('#edit-form [type="submit"]').click();
  expect(source(await stored(page), 'empty-gallery').items).toHaveLength(1);
  await expect(
    body(page, 'empty-gallery').getByRole('button', { name: 'View New headshot' }),
  ).toBeVisible();
});
test('Gallery updates from another tab and missing linked sources remain read only', async ({
  context,
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  const other = await context.newPage();
  await other.goto('/#home');
  await edit(other);
  await other.locator('[name="itemTitle"]').fill('Other tab caption');
  await other.locator('#edit-form [type="submit"]').click();
  await expect(body(page).locator('strong').first()).toHaveText('Other tab caption');
  await page.evaluate(
    "state.areas[0].cards.find(c=>c.id==='linked-gallery').sharedPhotoId='missing';render();",
  );
  await expect(body(page, 'linked-gallery')).toHaveText('Gallery unavailable.');
  await expect(body(page, 'linked-gallery').getByRole('button')).toHaveCount(0);
});
test('Gallery pointer reorder and Escape retain item order without opening the lightbox', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await page.evaluate(
    "state.areas[0].cards.find(c=>c.id==='gallery').galleryThumbnailSize='small';render();",
  );
  const before = source(await stored(page)).items.map((i: any) => i.id);
  const tiles = body(page).locator('.profile-shot-view');
  const begin = async () => {
    const a = (await tiles.nth(0).boundingBox())!,
      b = (await tiles.nth(1).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await expect(body(page).locator('.profile-shot').first()).toHaveClass(/reorder-dragging/);
    await page.mouse.move(b.x + b.width * 0.75, b.y + b.height / 2, { steps: 8 });
    await expect(body(page).locator('.profile-shot').nth(1)).toHaveAttribute('data-reorder-drop');
  };
  await tiles.first().scrollIntoViewIfNeeded();
  await begin();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(source(await stored(page)).items.map((i: any) => i.id)).toEqual(before);
  await begin();
  await page.mouse.up();
  await expect(page.locator('#editor')).toBeHidden();
  expect(source(await stored(page)).items.map((i: any) => i.id)).toEqual([
    before[1],
    before[0],
    before[2],
  ]);
  await page.reload();
  await expect(body(page).locator('.profile-shot').first()).toHaveAttribute(
    'data-reorder-item',
    before[1],
  );
});
test('People and Pinboard Gallery additions stay with their explicit owner', async ({ page }) => {
  await page.goto('/#home');
  const route = await page.evaluate(
    "personURL(state.areas.find(a=>a.id==='relationships').people[0].id)",
  );
  await page.goto('/' + route);
  await body(page, 'person-gallery').getByRole('button').click();
  await page.locator('[name="mediaPhoto"]').selectOption('gallery-media');
  await page.locator('[name="itemTitle"]').fill('Person photo');
  await page.locator('#edit-form [type="submit"]').click();
  await page.goto('/#pinboard');
  await edit(page, 'independent-gallery');
  await page.locator('[name="itemTitle"]').fill('Independent caption');
  await page.locator('#edit-form [type="submit"]').click();
  const data = await stored(page);
  expect(
    data.areas
      .find((a: any) => a.id === 'relationships')
      .people[0].cards.find((c: any) => c.id === 'person-gallery').items[0].title,
  ).toBe('Person photo');
  expect(data.pinboard.cards.find((c: any) => c.id === 'independent-gallery').items[0].title).toBe(
    'Independent caption',
  );
  expect(source(data).items[0].title).toBe('Sample photo 1');
});
test('Sandbox Gallery edits are isolated from saved data', async ({ page }) => {
  await page.goto('/?sandbox-preview=gallery#home');
  const before = await stored(page);
  await edit(page);
  await page.locator('[name="itemTitle"]').fill('Sandbox caption');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(body(page).locator('strong').first()).toHaveText('Sandbox caption');
  expect(await stored(page)).toEqual(before);
});

test('Gallery quota failures retain in-memory photo edits for export without overwriting saved data', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  const before = await stored(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await edit(page);
  await page.locator('[name="itemTitle"]').fill('Recoverable caption');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(body(page).locator('strong').first()).toHaveText('Recoverable caption');
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(source(JSON.parse(raw).data).items[0].title).toBe('Recoverable caption');
  expect(source(JSON.parse(raw).data).items[0].galleryCrop).toEqual({ x: 22, y: 73 });
});

for (const width of [1440, 1001, 1000, 390])
  test(`Gallery bodies match the native fallback at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      await page.goto('/#home');
      await page.evaluate(
        ({ key, pinned }) => {
          const data = JSON.parse(localStorage.getItem(key)!);
          data.preferences.sidebar = { pinned, open: pinned };
          localStorage.setItem(key, JSON.stringify(data));
        },
        { key, pinned },
      );
      const results: Array<Array<{ x: number; y: number; width: number; height: number }>> = [];
      for (const legacy of [true, false]) {
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#sandbox-example/tab/references`);
        if (!legacy) await expect(body(page)).toHaveCount(1);
        await page.evaluate(async () => {
          await Promise.all(
            [...document.querySelectorAll<HTMLImageElement>('.profile-gallery img')].map((i) =>
              i.decode().catch(() => {}),
            ),
          );
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
        });
        results.push(
          await page
            .locator(
              '.panel:has(.profile-gallery), .profile-gallery, .profile-shot, .profile-shot-frame, .profile-shot-caption, .profile-gallery button, .profile-gallery img, .card-add-item[data-edit="profile-item"]',
            )
            .evaluateAll((es) =>
              es.map((e) => {
                const { x, y, width, height } = e.getBoundingClientRect();
                return { x, y, width, height };
              }),
            ),
        );
      }
      expect(results[0]).toHaveLength(results[1].length);
      results[0].forEach((box, i) => {
        for (const axis of ['x', 'y', 'width', 'height'] as const)
          expect(
            Math.abs(box[axis] - results[1][i][axis]),
            `pinned=${pinned} item=${i} ${axis}`,
          ).toBeLessThanOrEqual(1);
      });
    }
  });
