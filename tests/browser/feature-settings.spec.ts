import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const card = async (page: Page, id: string) =>
  (await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === id);
async function options(page: Page, id: string) {
  const button = page.locator(
    `[data-react-header][data-owner="sandbox-example"][data-card="${id}"] .card-options`,
  );
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  const fixture = linksFixture();
  for (const id of ['gallery', 'photo', 'upcoming'])
    fixture.dashboard.cards.push({
      id: `${id}-pin`,
      type: 'pinned',
      areaId: 'sandbox-example',
      cardId: id,
    });
  fixture.areas[0].cards.push({
    id: 'empty-gallery',
    type: 'photos',
    title: 'Empty Gallery',
    items: [],
    tabId: 'references',
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (localStorage.getItem(key)) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 4;
      canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
      fixture.media = [
        { id: 'settings-photo', title: 'Sample image', image: canvas.toDataURL('image/jpeg') },
      ];
      for (const card of fixture.areas[0].cards)
        if (card.type === 'photos')
          for (const item of card.items) {
            item.mediaId = 'settings-photo';
            item.singleCrop = { x: 25, y: 75 };
            item.galleryCrop = { x: 65, y: 35 };
          }
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('Routine settings validate windows and group note, schedule and pin changes into undo', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await card(page, 'routine');
  await options(page, 'routine');
  await expect(page.locator('#editor [data-card-dashboard-pin]')).toHaveCount(0);
  await page.locator('[name="routineNote"]').fill('  Practice slowly  ');
  await expect.poll(async () => (await card(page, 'routine')).note).toBe('Practice slowly');
  await page.locator('[data-routine-schedule] summary').click();
  await page.locator('[name="routineMode"]').selectOption('window');
  await expect(page.locator('[data-routine-window-error]')).toHaveText(
    'Choose two different times to apply this window.',
  );
  expect((await card(page, 'routine')).dashboardRoutine).toEqual(before.dashboardRoutine);
  await page.locator('[name="routineStart"]').fill('22:00');
  await page.locator('[name="routineEnd"]').fill('22:00');
  await page.locator('[name="routineEnd"]').press('Tab');
  await expect(page.locator('[data-routine-window-error]')).not.toBeEmpty();
  await page.locator('[name="routineEnd"]').fill('03:00');
  await page.locator('[name="routineEnd"]').press('Tab');
  await expect(page.locator('[data-routine-window-error]')).toBeEmpty();
  expect((await card(page, 'routine')).dashboardRoutine).toEqual({
    mode: 'window',
    start: '22:00',
    end: '03:00',
  });
  expect(
    (await stored(page)).dashboard.cards.some((c: { cardId: string }) => c.cardId === 'routine'),
  ).toBe(true);
  await expect(page.locator('[data-routine-schedule] details')).toHaveAttribute('open', '');
  await page.locator('#cancel').click();
  await page.locator('#toast-undo').click();
  expect(await card(page, 'routine')).toEqual(before);
  expect(
    (await stored(page)).dashboard.cards.some((c: { cardId: string }) => c.cardId === 'routine'),
  ).toBe(false);
  await options(page, 'routine');
  await page.locator('[data-routine-schedule] summary').click();
  await page.locator('[name="routineMode"]').selectOption('always');
  await page.locator('#cancel').click();
  await page.reload();
  expect((await card(page, 'routine')).dashboardRoutine).toEqual({ mode: 'always' });
});

test('Gallery settings preserve crops and pins while previewing frames and handing off Add photo', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await card(page, 'gallery');
  await options(page, 'gallery');
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#editor').getByText('Landscape', { exact: true }).click();
  await page.locator('#editor').getByText('Large', { exact: true }).click();
  await expect(
    page.locator('[data-gallery-settings-preview] [data-gallery-strip]'),
  ).toHaveAttribute('data-gallery-shape', 'landscape');
  await expect(page.locator('[data-gallery-settings-preview] .profile-gallery')).toHaveAttribute(
    'data-gallery-size',
    'large',
  );
  await expect(page.locator('[data-gallery-settings-preview] img').first()).toHaveCSS(
    'object-position',
    '65% 35%',
  );
  expect((await card(page, 'gallery')).items).toEqual(before.items);
  await page.locator('[data-add-compact-item]').click();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await page.locator('[name="mediaPhoto"]').selectOption('settings-photo');
  await page.locator('[name="itemTitle"]').fill('Added through settings');
  await page.locator('#edit-form [type="submit"]').click();
  expect((await card(page, 'gallery')).items.length).toBe(before.items.length + 1);
  await page.reload();
  await options(page, 'gallery');
  await expect(page.locator('[name="galleryFrame"][value="landscape"]')).toBeChecked();
  await expect(page.locator('[name="galleryThumbnailSize"][value="large"]')).toBeChecked();
  expect(
    (await stored(page)).dashboard.cards.find((c: { id: string }) => c.id === 'gallery-pin').cardId,
  ).toBe('gallery');
});

test('single and empty Galleries retain their distinct settings controls', async ({ page }) => {
  await page.goto('/#sandbox-example/tab/references');
  await options(page, 'photo');
  await expect(page.locator('[data-compact-card-actions]')).toHaveCount(0);
  await expect(page.locator('[name="galleryThumbnailSize"]')).toHaveCount(0);
  await page.locator('#editor').getByText('Portrait', { exact: true }).click();
  await expect(page.locator('[data-gallery-settings-preview] img')).toHaveAttribute(
    'data-photo-frame',
    'portrait',
  );
  await expect(page.locator('[data-gallery-settings-preview] img')).toHaveCSS(
    'object-position',
    '25% 75%',
  );
  await page.locator('#cancel').click();
  await page.locator('#toast-undo').click();
  expect((await card(page, 'photo')).galleryFrame).not.toBe('portrait');
  await options(page, 'empty-gallery');
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await expect(page.locator('[data-gallery-settings-preview]')).toHaveCount(0);
  await expect(page.locator('[data-add-compact-item]')).toHaveCount(0);
  await page.locator('[name="compactCardTitle"]').fill('Future photos');
  await page.locator('[name="compactCardTitle"]').press('Tab');
  await page.locator('#cancel').click();
  await expect(
    page.getByRole('button', { name: 'Add photo to Future photos', exact: true }),
  ).toBeVisible();
});

test('Upcoming settings preserve the final source and persist scopes, range and undo from a pin', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await card(page, 'upcoming');
  await options(page, 'upcoming');
  await page.locator('[data-upcoming-source-picker] > summary').click();
  const tasks = page.locator('[data-upcoming-source-kind="tasks"]');
  await tasks.locator('summary').click();
  await tasks.getByRole('button', { name: 'Remove from card' }).click();
  await expect(page.locator('[data-upcoming-error]')).toHaveText(
    'Add another source before removing this one.',
  );
  expect((await card(page, 'upcoming')).upcoming).toEqual(before.upcoming);
  await page
    .getByRole('combobox', { name: 'Add source' })
    .selectOption(JSON.stringify(['nyc', []]));
  await expect(page.locator('[data-upcoming-source-kind="nyc"] summary')).toBeFocused();
  await tasks.getByRole('button', { name: 'Remove from card' }).click();
  await expect(page.getByRole('combobox', { name: 'Add source' })).toBeFocused();
  await page.locator('[name="upcomingDays"][value="14"]').locator('..').click();
  expect((await card(page, 'upcoming')).upcoming).toEqual({
    days: 14,
    kinds: ['nyc'],
    taskScopes: [],
    nycCategories: [],
  });
  await page
    .getByRole('combobox', { name: 'Add source' })
    .selectOption(JSON.stringify(['tasks', [['spanish']]]));
  await expect(page.locator('[data-upcoming-source-kind="tasks"] summary')).toBeFocused();
  await page.locator('#cancel').click();
  await page.locator('#toast-undo').click();
  expect(await card(page, 'upcoming')).toEqual(before);
  await options(page, 'upcoming');
  await page.locator('[data-upcoming-source-picker] > summary').click();
  await page.locator('[name="upcomingDays"][value="30"]').locator('..').click();
  await page.locator('#cancel').click();
  await page.reload();
  expect((await card(page, 'upcoming')).upcoming.days).toBe(30);
});

for (const width of [1440, 1001, 1000, 390])
  test(`feature settings match vanilla at ${width}px`, async ({ page }, info) => {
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
      for (const id of ['routine', 'upcoming', 'photo', 'gallery', 'empty-gallery']) {
        const boxes: Array<Array<{ x: number; y: number; width: number; height: number }>> = [];
        for (const legacy of [true, false]) {
          await page.goto(
            '/areas/creative-practice' +
              (['photo', 'gallery', 'empty-gallery'].includes(id) ? '/tab/references' : '') +
              (legacy ? '?hq-legacy=1' : ''),
          );
          const button = page.locator(`.card-options[data-card="${id}"]`);
          await button.focus();
          await button.press('Enter');
          if (!legacy)
            await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
          if (id === 'routine') await page.locator('[data-routine-schedule] summary').click();
          if (id === 'upcoming') {
            await page.locator('[data-upcoming-source-picker] > summary').click();
            await page.locator('[data-upcoming-source-kind="tasks"] summary').click();
          }
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          boxes.push(
            await page
              .locator(
                '#editor, #fields .card-settings-group, #fields fieldset, #fields select, #fields textarea, [data-gallery-settings-preview], #editor .card-settings-pin, #editor .card-settings-remove',
              )
              .evaluateAll((elements) =>
                elements.map((el) => {
                  const { x, y, width, height } = el.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          if (!legacy && !pinned && [1440, 390].includes(width))
            await page.screenshot({ path: info.outputPath(`${id}-${width}.png`), fullPage: true });
          await page.locator('#cancel').click();
        }
        expect(boxes[1], id).toHaveLength(boxes[0].length);
        boxes[0].forEach((box, i) => {
          for (const axis of ['x', 'y', 'width', 'height'] as const)
            expect(
              Math.abs(box[axis] - boxes[1][i][axis]),
              `${id} ${axis} item ${i}`,
            ).toBeLessThanOrEqual(1);
        });
      }
    }
  });

test('Gallery removal keeps linked sources safe and confirms removal of their dependents', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.profile.areaId = 'sandbox-example';
    data.areas[1].cards.push({
      id: 'linked-gallery',
      type: 'photos',
      title: 'Shared photos',
      sharedPhotoId: 'gallery',
      items: [],
    });
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await options(page, 'gallery');
  await page.getByRole('button', { name: 'Remove card', exact: true }).click();
  await expect(page.locator('#hq-confirm-title')).toContainText('linked cards in other portals');
  await page.locator('#hq-confirm').getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(
    (await stored(page)).areas[1].cards.some((c: { id: string }) => c.id === 'linked-gallery'),
  ).toBe(true);
  await page.getByRole('button', { name: 'Remove card', exact: true }).click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator('#editor')).not.toBeVisible();
  expect(await card(page, 'gallery')).toBeUndefined();
  expect(
    (await stored(page)).areas[1].cards.some((c: { id: string }) => c.id === 'linked-gallery'),
  ).toBe(false);
  await page.reload();
  expect(await card(page, 'gallery')).toBeUndefined();
});

test('Upcoming settings on Pinboard retain independent filters and support Dashboard pinning', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.pinboard.cards.push({
      id: 'local-upcoming',
      type: 'upcoming',
      title: 'Independent upcoming',
      items: [],
    });
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  const button = page.locator('[data-owner="#pinboard"][data-card="local-upcoming"] .card-options');
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
  const pin = page.getByRole('button', { name: 'Pin to Dashboard', exact: true });
  await expect(pin).toBeVisible();
  await pin.click();
  expect((await stored(page)).dashboard.cards).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ type: 'pinned', areaId: '#pinboard', cardId: 'local-upcoming' }),
    ]),
  );
  await page.locator('[data-upcoming-source-picker] > summary').click();
  await page.locator('[name="upcomingDays"][value="30"]').locator('..').click();
  await page.locator('#cancel').click();
  expect(
    (await stored(page)).pinboard.cards.find((c: { id: string }) => c.id === 'local-upcoming')
      .upcoming.days,
  ).toBe(30);
  expect((await card(page, 'upcoming')).upcoming?.days).not.toBe(30);
});
