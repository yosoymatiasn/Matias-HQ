import { expect, test } from '@playwright/test';
import type { Page, Locator } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const fields = (page: Page) => page.locator('#fields');
const source = (page: Page, id = 'submit') =>
  page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"]')
    .locator('..')
    .locator(`[data-task-row][data-id="${id}"]`);
async function openDetails(page: Page, row: Locator) {
  const button = row.locator('[data-inline-task-details]');
  await button.focus();
  await button.press('Enter');
  await expect(fields(page)).toHaveAttribute('data-react-action-details', '');
  const focusTarget =
    (await row.getAttribute('data-task-row')) === 'routine'
      ? fields(page).locator('[name="taskText"]')
      : page.locator('#edit-title');
  await expect(focusTarget).toBeFocused();
}
async function save(page: Page) {
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
}
const disclosure = (page: Page, label: string) =>
  fields(page)
    .locator('summary')
    .filter({ hasText: new RegExp('^' + label) });
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  fixture.dashboard.cards.push({
    id: 'tasks-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'tasks',
  });
  fixture.areas[0].cards.push({
    id: 'destination',
    type: 'tasks',
    title: 'Destination',
    tabId: 'work',
    items: [{ id: 'submit', text: 'Existing destination task', done: false }],
  });
  fixture.pinboard.cards.push({
    id: 'details-reminder',
    type: 'tasks',
    title: 'Reminder',
    items: [{ id: 'pinboard-reminder', text: 'Pinboard reminder', done: false }],
  });
  fixture.areas[0].tasks[0].dueDate = '2026-12-02';
  const entry = Object.values(fixture.dayHistory).find((entry: any) => entry.plan) as any;
  fixture.dayHistory['2026-12-02'] = {
    routines: [],
    tasks: [],
    inputs: {},
    plan: structuredClone(entry.plan),
  };
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('details cancel drafts and validate links before saving source, Focus and reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await openDetails(page, source(page));
  await fields(page).locator('[name="taskText"]').fill('Discarded');
  await page.keyboard.press('Escape');
  expect((await stored(page)).areas[0].tasks[0].text).not.toBe('Discarded');
  await openDetails(page, source(page));
  await fields(page).locator('[name="taskText"]').fill('  Revised take  ');
  await fields(page).locator('[name="taskNotes"]').fill('First line\nSecond line');
  await disclosure(page, 'Additional actions').click();
  await fields(page).locator('[data-add-task-link]').click();
  const links = fields(page).locator('[data-task-link]');
  await expect(links.last().locator('[data-task-link-name]')).toBeFocused();
  await links.last().locator('[data-task-link-name]').fill('Scene');
  await links.last().locator('[data-task-link-url]').fill('javascript:alert(1)');
  await save(page);
  await expect(fields(page).locator('[data-task-links-error]')).toContainText('web or Obsidian');
  await expect(links.last().locator('[data-task-link-url]')).toBeFocused();
  expect((await stored(page)).areas[0].tasks[0].text).not.toBe('Revised take');
  await links
    .last()
    .locator('[data-task-link-url]')
    .fill('obsidian://open?vault=Example&file=Scene');
  await links.first().locator('[data-remove-task-link]').click();
  await expect(links.first().locator('[data-task-link-name]')).toBeFocused();
  await save(page);
  await expect(source(page).locator('[data-inline-task-details]')).toBeFocused();
  const task = (await stored(page)).areas[0].tasks[0];
  expect(task.text).toBe('Revised take');
  expect(task.notes).toBe('First line\nSecond line');
  expect(task.links).toEqual([{ name: 'Scene', url: 'obsidian://open?vault=Example&file=Scene' }]);
  await expect(page.locator('.focus-panel .task-row-title')).toHaveText('Revised take');
  await page.reload();
  await openDetails(page, source(page));
  await expect(fields(page).locator('[name="taskNotes"]')).toHaveValue('First line\nSecond line');
});

test('schedule validation preserves drafts and recurrence changes retain completion History', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await source(page, 'call').getByRole('checkbox').click();
  await source(page, 'call').locator('xpath=ancestor::details').locator('summary').click();
  await openDetails(page, source(page, 'call'));
  await disclosure(page, 'Schedule').click();
  await fields(page).locator('[name="actionRepeat"]').selectOption('weekly');
  await save(page);
  await expect(fields(page).locator('[data-action-schedule-error]')).not.toBeEmpty();
  await fields(page).getByRole('checkbox', { name: 'Wednesday', exact: true }).check();
  await disclosure(page, 'Date range').click();
  await fields(page).locator('[name="actionSince"]').fill('2026-12-03');
  await fields(page).locator('[name="actionUntil"]').fill('2026-12-01');
  await save(page);
  await expect(fields(page).locator('[data-action-schedule-error]')).not.toBeEmpty();
  await fields(page).locator('[name="actionSince"]').fill('2026-12-01');
  await fields(page).locator('[name="actionUntil"]').fill('2026-12-31');
  await save(page);
  const task = (await stored(page)).areas[0].tasks.find((t: any) => t.id === 'call');
  expect(task.schedule).toEqual({
    repeat: 'weekly',
    days: [3],
    since: '2026-12-01',
    until: '2026-12-31',
  });
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.some(
      (t: any) => t.id === 'repeat:' + task.taskKey,
    ),
  ).toBe(true);
  await openDetails(page, source(page, 'call'));
  await disclosure(page, 'Schedule').click();
  await fields(page).locator('[name="actionRepeat"]').selectOption('monthly');
  await fields(page).locator('[name="actionMonthPattern"]').selectOption('date');
  await fields(page).locator('[name="actionMonthDay"]').selectOption('last');
  await save(page);
  expect(
    (await stored(page)).areas[0].tasks.find((t: any) => t.id === 'call').schedule.monthDay,
  ).toBe('last');
});

test('moving a completed pinned action repairs ID collisions and preserves its Focus link', async ({
  page,
}) => {
  await page.goto('/#home');
  await source(page).getByRole('checkbox').click();
  await source(page).locator('xpath=ancestor::details').locator('summary').click();
  await openDetails(page, source(page));
  await disclosure(page, 'Additional actions').click();
  await fields(page).locator('[name="taskDestination"]').selectOption('destination');
  await save(page);
  const data = await stored(page),
    target = data.areas[0].cards.find((c: any) => c.id === 'destination');
  expect(target.items).toHaveLength(2);
  const moved = target.items.find((t: any) => t.text.startsWith('Review the self-tape'));
  expect(moved.id).not.toBe('submit');
  expect(moved.done).toBe(true);
  expect(data.areas[0].tasks.some((t: any) => t.taskKey === moved.taskKey)).toBe(false);
  await expect(page.locator('.focus-panel').getByRole('checkbox').first()).toBeChecked();
  await page.locator('.focus-panel').getByRole('checkbox').first().uncheck();
  expect(
    (await stored(page)).areas[0].cards
      .find((c: any) => c.id === 'destination')
      .items.find((t: any) => t.id === moved.id).done,
  ).toBe(false);
  await page.reload();
  await page.locator('.focus-panel [data-inline-task-details]').focus();
  await page.locator('.focus-panel [data-inline-task-details]').press('Enter');
  await expect(fields(page).locator('[name="taskText"]')).toHaveValue(moved.text);
});

test('routine details retain Reading selection and Spotify attachment and album rules', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const row = page.locator('[data-task-row="routine"]').first();
  await openDetails(page, row);
  await disclosure(page, 'Additional actions').click();
  await fields(page)
    .locator('[name="readingRotation"]')
    .selectOption(JSON.stringify(['sandbox-example', 'reading']));
  await disclosure(page, 'Add Spotify link').click();
  await fields(page)
    .locator('[name="taskMusic"]')
    .fill('https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO');
  await save(page);
  await expect(fields(page).locator('[name="taskMusic"]')).toBeFocused();
  await fields(page)
    .locator('[name="taskMusic"]')
    .fill('https://open.spotify.com/album/4LH4d3cOWNNsVw41Gqt2kv');
  await save(page);
  await openDetails(page, row);
  await disclosure(page, 'Spotify album attached').click();
  await fields(page).locator('[name="albumFinished"]').check();
  await save(page);
  const step = (await stored(page)).areas[0].routine[0];
  expect(step.readingRotation).toEqual({ areaId: 'sandbox-example', cardId: 'reading' });
  expect(step.spotifyProgress.finished).toBe(true);
  await row.getByRole('checkbox').check();
  const data = await stored(page);
  expect(data.areas[0].routine[0].routineReadingPick).toBeTruthy();
  expect(
    data.areas[0].cards.find((c: any) => c.id === 'reading').items.some((i: any) => i.read),
  ).toBe(true);
});

test('deleting from Focus removes the source once and keyboard undo restores both', async ({
  page,
}) => {
  await page.goto('/#home');
  await openDetails(page, page.locator('.focus-panel [data-task-row]').first());
  const remove = page.locator('[data-delete-edited-task]');
  await remove.focus();
  await remove.press('Enter');
  await expect(page.locator('#editor')).not.toBeVisible();
  await expect(page.locator('#toast-undo')).toBeFocused();
  expect((await stored(page)).areas[0].tasks.some((t: any) => t.id === 'submit')).toBe(false);
  expect((await stored(page)).dayHistory['2026-12-02'].plan.priorities).toHaveLength(0);
  await page.locator('#toast-undo').click();
  await expect(source(page)).toBeVisible();
  await expect(page.locator('.focus-panel [data-task-row]')).toHaveCount(1);
});

test('details draft survives another tab and failed saves remain exportable', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  await openDetails(page, source(page));
  await fields(page).locator('[name="taskText"]').fill('Pending title');
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await other.goto('/#sandbox-example');
  await openDetails(other, source(other));
  await fields(other).locator('[name="taskNotes"]').fill('Other tab note');
  await save(other);
  await expect(fields(page).locator('[name="taskText"]')).toHaveValue('Pending title');
  await save(page);
  expect((await stored(page)).areas[0].tasks[0].notes).toBe('Other tab note');
  await openDetails(page, source(page));
  await fields(page).locator('[name="taskText"]').fill('In-memory title');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Synthetic quota', 'QuotaExceededError');
    };
  });
  await save(page);
  await expect(source(page).locator('.task-row-title')).toHaveText('In-memory title');
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Pending title');
  const download = page.waitForEvent('download');
  await page.locator('#sidebar-backups summary').click();
  await page.locator('#export').click();
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk.toString();
  expect(JSON.parse(text).data.areas[0].tasks[0].text).toBe('In-memory title');
});

test.describe('checklist settings on touch', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const prefix of ['/', '/?hq-legacy=1'])
    test(`opening a checklist item leaves its text input idle on ${prefix}`, async ({ page }) => {
      await page.goto(prefix + '#pinboard');
      const item = page.locator('[data-task-row][data-id="pinboard-reminder"]');
      await item.locator('[data-inline-task-details]').tap();
      await expect(page.locator('#edit-title')).toBeFocused();
      const text = fields(page).locator('[name="taskText"]');
      await expect(text).toHaveValue('Pinboard reminder');
      await text.tap();
      await expect(text).toBeFocused();
    });
});

test('Sandbox details edits remain isolated', async ({ page }) => {
  await page.goto('/?sandbox-preview=tasks#sandbox-example');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await openDetails(page, source(page));
  await fields(page).locator('[name="taskText"]').fill('Sandbox title');
  await save(page);
  await expect(source(page).locator('.task-row-title')).toHaveText('Sandbox title');
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await page.reload();
  await expect(source(page).locator('.task-row-title')).not.toHaveText('Sandbox title');
});

test('Upcoming, People and Pinboard details write to their own sources', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await openDetails(page, page.locator('.upcoming-task-list [data-id="submit"]').first());
  await fields(page).locator('[name="taskText"]').fill('Edited through Upcoming');
  await save(page);
  await expect(source(page).locator('.task-row-title')).toHaveText('Edited through Upcoming');
  await page.goto('/#relationships/person/sample-person');
  await openDetails(page, page.locator('[data-task-row]').first());
  await expect(page.locator('#edit-title')).toHaveText('Edit reminder');
  await fields(page).locator('[name="taskText"]').fill('Person reminder');
  await save(page);
  await page.goto('/#pinboard');
  const reminder = page.locator('[data-task-row][data-id="pinboard-reminder"]');
  await openDetails(page, reminder);
  await expect(
    fields(page).locator('[name="taskDestination"] option[value="destination"]'),
  ).toHaveCount(0);
  await fields(page).locator('[name="taskText"]').fill('Only on Pinboard');
  await save(page);
  await page.reload();
  await expect(reminder.locator('.task-row-title')).toHaveText('Only on Pinboard');
  await page.goto('/#relationships/person/sample-person');
  await expect(page.locator('[data-task-row] .task-row-title').first()).toHaveText(
    'Person reminder',
  );
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Edited through Upcoming');
});
