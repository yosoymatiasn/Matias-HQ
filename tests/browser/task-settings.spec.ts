import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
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
  await expect(page.locator('[name="cardView"], [name="linkLayout"]')).toHaveCount(0);
  await expect(page.locator('[name="cardDestination"]')).toBeVisible();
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

test('Area moves carry legacy tasks, Focus, completion history, Upcoming filters and pins', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.evaluate(`
    const area = state.areas[0];
    const item = area.tasks.find(({text}) => text === 'Call the rehearsal space');
    const yesterday = localDateOffset(day(), -1);
    item.dueDate = day();
    dailyEntry(yesterday).plan = {intention: '', priorities: [{
      id: 'move-focus', text: item.text, area: area.name, status: 'pending',
      source: {type: 'area-task', area: area.id, card: 'tasks', id: item.id}
    }]};
    setTaskDone('area-task', area.id, 'tasks', item, true);
    state.dashboard.upcoming = { ...defaultUpcomingSettings(DASHBOARD_PORTAL_ID), taskScopes: [[area.id, 'tasks', 'area-task']] };
    save();
    render();
  `);
  const before = await stored(page);
  await options(page, 'tasks');
  await page.getByRole('combobox', { name: 'Move to', exact: true }).selectOption('spanish');
  await page.getByRole('button', { name: 'Move card', exact: true }).click();
  await expect(page.locator('#toast-message')).toHaveText('Moved to Spanish.');
  const data = await stored(page);
  const pin = data.dashboard.cards.find((card: { id: string }) => card.id === 'tasks-pin');
  const moved = data.areas[1].cards.find((card: { id: string }) => card.id === pin.cardId);
  expect(pin.areaId).toBe('spanish');
  expect(moved.id).not.toBe('tasks');
  expect(moved.items).toEqual(before.areas[0].tasks);
  expect(data.areas[0].tasks).toEqual([]);
  expect(data.areas[0].cards.some((card: { id: string }) => card.id === 'tasks')).toBe(false);
  expect(data.dashboard.upcoming.taskScopes).toEqual([['spanish', moved.id, 'area-task']]);
  await page.goto('/#spanish');
  await page.reload();
  await expect(header(page, moved.id, 'spanish')).toBeVisible();
  expect(
    await page.evaluate(
      `resolveTodayTask(todayPlan(localDateOffset(day(), -1)).priorities[0].source).list.areaId`,
    ),
  ).toBe('spanish');
  expect(
    await page.evaluate(
      `dailyEntry(day()).tasks.find(item => item.text === 'Call the rehearsal space').area`,
    ),
  ).toBe('Spanish');
  const panel = header(page, moved.id, 'spanish').locator('..');
  await panel.getByText(/^Completed \(/).click();
  await panel
    .getByRole('checkbox', { name: 'Complete Call the rehearsal space', exact: true })
    .uncheck();
  expect(
    await page.evaluate(
      `dailyEntry(day()).tasks.some(item => item.text === 'Call the rehearsal space')`,
    ),
  ).toBe(false);
});

test.describe('touch card moves', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('moving a Gallery on a narrow screen keeps the original on disk after a failed save and restores the moved copy from backup', async ({
    page,
  }) => {
    await page.goto('/#sandbox-example/tab/references');
    await page.evaluate(`
    state.areas[1].tabs = [{id:'start',title:'Start'}, {id:'extras',title:'Extras'}];
    state.areas[0].cards.find(card => card.id === 'gallery').items[0].galleryCrop = {x:22,y:73};
    save();
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'personal-hq-v1') throw new DOMException('Synthetic quota error', 'QuotaExceededError');
      return originalSetItem.call(this, key, value);
    };
  `);
    const before = await stored(page);
    const gallery = before.areas[0].cards.find((card: { id: string }) => card.id === 'gallery');
    await header(page, 'gallery').locator('.card-options').tap();
    await page.getByRole('combobox', { name: 'Move to', exact: true }).selectOption('spanish');
    await page.getByRole('button', { name: 'Move card', exact: true }).click();
    await expect(page.locator('#toast-message')).toContainText('Browser storage is unavailable');
    expect(await stored(page)).toEqual(before);
    await expect(header(page, 'gallery')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show sidebar', exact: true }).click();
    await page.locator('#sidebar-backups summary').click();
    const downloading = page.waitForEvent('download');
    await page.locator('#export').click();
    const download = await downloading;
    const path = (await download.path())!;
    const backup = JSON.parse(readFileSync(path, 'utf8'));
    expect(backup.data.areas[0].cards.some((card: { id: string }) => card.id === 'gallery')).toBe(
      false,
    );
    expect(
      backup.data.areas[1].cards.find((card: { id: string }) => card.id === 'gallery'),
    ).toEqual({
      ...gallery,
      tabId: 'start',
    });
    await page.goto('/#spanish');
    await page.reload();
    await page.locator('#file').setInputFiles({
      name: 'moved-workspace.json',
      mimeType: 'application/json',
      buffer: readFileSync(path),
    });
    await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
    await expect(header(page, 'gallery', 'spanish')).toBeVisible();
    await page.reload();
    await expect(header(page, 'gallery', 'spanish')).toBeVisible();
    await page.getByRole('link', { name: 'Extras', exact: true }).click();
    await expect(header(page, 'gallery', 'spanish')).toHaveCount(0);
  });
});

test('Pinboard reminders move through an Area and Dashboard without duplicating their pin', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  await options(page, 'groceries', '#pinboard');
  const move = page.getByRole('combobox', { name: 'Move to', exact: true });
  await expect(move.getByRole('option', { name: 'Around Town' })).toHaveCount(0);
  await expect(move.getByRole('option', { name: 'Pinboard' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Pin to Dashboard', exact: true }).click();
  const before = await stored(page);
  const original = before.pinboard.cards.find((card: { id: string }) => card.id === 'groceries');
  const pin = before.dashboard.cards.find(
    (card: { cardId?: string }) => card.cardId === 'groceries',
  );
  expect(pin.areaId).toBe('#pinboard');

  await move.selectOption('spanish');
  await page.getByRole('button', { name: 'Move card', exact: true }).click();
  await expect(header(page, 'groceries', '#pinboard')).toHaveCount(0);
  await page.goto('/#home');
  await expect(header(page, 'groceries', 'spanish').locator('.dashboard-card-origin')).toHaveText(
    'Spanish ›',
  );
  await options(page, 'groceries', 'spanish');
  await move.selectOption('#home');
  await page.getByRole('button', { name: 'Move card', exact: true }).click();
  await expect(header(page, 'groceries', '#home')).toBeVisible();
  const dashboard = (await stored(page)).dashboard.cards;
  expect(dashboard.some((card: { id: string }) => card.id === pin.id)).toBe(false);
  expect(dashboard.find((card: { id: string }) => card.id === 'groceries').items).toEqual(
    original.items,
  );
  await page.reload();
  await options(page, 'groceries', '#home');
  await move.selectOption('#pinboard');
  await page.getByRole('button', { name: 'Move card', exact: true }).click();
  await page.goto('/#pinboard');
  await page.reload();
  await expect(header(page, 'groceries', '#pinboard')).toBeVisible();
  expect(
    (await stored(page)).pinboard.cards.find((card: { id: string }) => card.id === 'groceries')
      .items,
  ).toEqual(original.items);
});

test('the built-in Coming up card has filters instead of a Move control', async ({ page }) => {
  await page.goto('/#home');
  const filters = page.getByRole('button', { name: 'Coming up filters', exact: true });
  await filters.focus();
  await filters.press('Enter');
  await expect(page.locator('[data-react-upcoming-filters]')).toBeVisible();
  await expect(page.locator('[name="cardDestination"]')).toHaveCount(0);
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
