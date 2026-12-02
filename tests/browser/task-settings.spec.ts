import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const header = (page: Page, id: string, owner = 'sandbox-example') =>
  page.locator(`[data-react-header][data-owner="${owner}"][data-card="${id}"]`);
async function options(page: Page, id: string, owner = 'sandbox-example') {
  const button = header(page, id, owner).locator('.card-options');
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  const fixture = linksFixture();
  for (const id of ['tasks', 'favorites'])
    fixture.dashboard.cards.push({
      id: `${id}-pin`,
      type: 'pinned',
      areaId: 'sandbox-example',
      cardId: id,
    });
  fixture.areas[1].cards.push({
    id: 'favorites',
    type: 'music-favorites',
    title: 'Existing Spanish favorites',
    items: [],
  });
  fixture.dashboard.cards.push({
    id: 'dashboard-tasks',
    type: 'tasks',
    title: 'Dashboard tasks',
    items: [{ id: 'dashboard-task', text: 'Keep this task', taskKey: 'synthetic-dashboard-task' }],
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('Task settings save width and color with grouped undo that preserves later completion', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const original = (await stored(page)).areas[0].cards.find(
    (c: { id: string }) => c.id === 'tasks',
  );
  await options(page, 'tasks');
  await expect(
    page.locator('[name="cardView"], [name="linkLayout"], [name="cardDestination"]'),
  ).toHaveCount(0);
  await page.locator('#editor').getByText('Half', { exact: true }).click();
  await page.locator('#editor').getByText('Sage', { exact: true }).click();
  expect(
    (await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'tasks'),
  ).toMatchObject({ width: 'half', tint: 'sage' });
  await page.locator('#cancel').click();
  await expect(header(page, 'tasks').locator('.card-options')).toBeFocused();
  await header(page, 'tasks')
    .locator('..')
    .getByRole('checkbox', { name: 'Complete Call the rehearsal space', exact: true })
    .click();
  await page.locator('#toast-undo').click();
  expect((await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'tasks')).toEqual(
    original,
  );
  await expect(header(page, 'tasks').locator('small')).toHaveText('2/4 complete');
  await page.goto('/#home');
  await expect(header(page, 'tasks').locator('small')).toHaveText('2/4 complete');
  await page.reload();
  await expect(header(page, 'tasks').locator('small')).toHaveText('2/4 complete');
});

test('Favorites settings move a pinned source through an ID collision and restore pin focus', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = (await stored(page)).areas[0].cards.find(
    (c: { id: string }) => c.id === 'favorites',
  );
  await options(page, 'favorites');
  await expect(
    page.locator('#card-display-title, [name="cardWidth"], [name="cardView"], [data-delete-card]'),
  ).toHaveCount(0);
  await expect(
    page.locator('[name="cardDestination"] option[value="sandbox-example"]'),
  ).toHaveCount(0);
  await page.locator('#editor').getByText('Teal', { exact: true }).click();
  await page.locator('[name="cardDestination"]').selectOption('spanish');
  await page.locator('[data-move-card]').click();
  await expect(page.locator('#editor')).not.toBeVisible();
  const data = await stored(page);
  const pin = data.dashboard.cards.find((c: { id: string }) => c.id === 'favorites-pin');
  expect(pin.areaId).toBe('spanish');
  expect(pin.cardId).not.toBe('favorites');
  const moved = data.areas[1].cards.find((c: { id: string }) => c.id === pin.cardId);
  expect(moved.items).toEqual(before.items);
  expect(moved.tint).toBe('teal');
  expect(moved.tabId).toBeUndefined();
  await expect(header(page, pin.cardId, 'spanish').locator('.card-options')).toBeFocused();
  await expect(header(page, pin.cardId, 'spanish').locator('.dashboard-card-origin')).toHaveText(
    'Spanish ›',
  );
  await page.reload();
  await expect(header(page, pin.cardId, 'spanish')).toBeVisible();
  expect(
    (await stored(page)).areas[1].cards.find((c: { id: string }) => c.id === 'favorites').title,
  ).toBe('Existing Spanish favorites');
});

test('Dashboard Task settings move completed tasks with their saved history', async ({ page }) => {
  await page.goto('/#home');
  await header(page, 'dashboard-tasks', '#home')
    .locator('..')
    .getByRole('checkbox', { name: 'Complete Keep this task', exact: true })
    .click();
  await options(page, 'dashboard-tasks', '#home');
  await page.locator('[name="cardDestination"]').selectOption('sandbox-example');
  await page.locator('[data-move-card]').click();
  const data = await stored(page);
  const card = data.areas[0].cards.find((c: { id: string }) => c.id === 'dashboard-tasks');
  expect(card.items[0]).toMatchObject({
    text: 'Keep this task',
    done: true,
    taskKey: 'synthetic-dashboard-task',
  });
  expect(data.dashboard.cards.some((c: { id: string }) => c.id === 'dashboard-tasks')).toBe(false);
  const history = Object.values(data.dayHistory) as Array<{
    tasks: Array<{ text: string; area: string }>;
  }>;
  expect(
    history.flatMap((entry) => entry.tasks).find((item) => item.text === 'Keep this task')?.area,
  ).toBe('Creative practice');
  await page.goto('/#sandbox-example');
  await expect(header(page, 'dashboard-tasks').locator('small')).toHaveText('1/1 complete');
  await page.reload();
  await expect(header(page, 'dashboard-tasks').locator('small')).toHaveText('1/1 complete');
});

test('People and Pinboard task settings stay source-bound and removal preserves other lists', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await options(page, 'reminders', '#relationships/person/sample-person');
  await expect(
    page.locator('[name="cardTab"], [name="cardDestination"], [data-card-dashboard-pin]'),
  ).toHaveCount(0);
  await page.locator('#editor').getByText('Rose', { exact: true }).click();
  await page.locator('#cancel').click();
  await page.goto('/#pinboard');
  await options(page, 'groceries', '#pinboard');
  await page.locator('[data-delete-card]').click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
  await page.locator('[data-delete-card]').click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(header(page, 'groceries', '#pinboard')).toHaveCount(0);
  await page.reload();
  const data = await stored(page);
  expect(data.pinboard.cards.some((c: { id: string }) => c.id === 'groceries')).toBe(false);
  expect(data.areas[0].tasks).toHaveLength(4);
  expect(
    data.areas
      .find((a: { id: string }) => a.id === 'relationships')
      .people[0].cards.find((c: { id: string }) => c.id === 'reminders').tint,
  ).toBe('rose');
});

test('Task pin toggle retains undo and Sandbox Favorites settings never persist', async ({
  page,
}) => {
  await page.goto('/#home');
  await options(page, 'tasks');
  await page.getByRole('button', { name: 'Pin to Dashboard', exact: true }).click();
  await expect(page.locator('#editor')).not.toBeVisible();
  await expect(header(page, 'tasks')).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(header(page, 'tasks')).toBeVisible();
  const before = await stored(page);
  await page.goto('/?sandbox-preview=favorites#sandbox-example');
  await options(page, 'favorites');
  await page.locator('#editor').getByText('Rose', { exact: true }).click();
  await page.keyboard.press('Escape');
  expect(await stored(page)).toEqual(before);
});

for (const width of [1440, 1001, 1000, 390])
  test(`Task and Favorites settings match vanilla at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      await page.goto('/#sandbox-example');
      await page.evaluate(
        ({ key, pinned }) => {
          const data = JSON.parse(localStorage.getItem(key)!);
          data.preferences.sidebar = { pinned, open: pinned };
          localStorage.setItem(key, JSON.stringify(data));
        },
        { key, pinned },
      );
      for (const id of ['tasks', 'favorites']) {
        const measurements: Array<Array<{ x: number; y: number; width: number; height: number }>> =
          [];
        for (const legacy of [true, false]) {
          await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#sandbox-example`);
          const button = header(page, id).locator('.card-options');
          await button.focus();
          await button.press('Enter');
          if (!legacy)
            await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          measurements.push(
            await page
              .locator(
                '#editor, #fields .card-settings-group, #fields fieldset, #fields select, #editor .card-settings-pin, #editor .card-settings-remove',
              )
              .evaluateAll((elements) =>
                elements.map((el) => {
                  const { x, y, width, height } = el.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          if (!legacy && !pinned && [1440, 390].includes(width))
            await page.screenshot({
              path: info.outputPath(`${id}-settings-${width}.png`),
              fullPage: true,
            });
        }
        expect(measurements[1]).toHaveLength(measurements[0].length);
        measurements[0].forEach((box, i) => {
          for (const key of ['x', 'y', 'width', 'height'] as const)
            expect(Math.abs(box[key] - measurements[1][i][key])).toBeLessThanOrEqual(1);
        });
      }
    }
  });
