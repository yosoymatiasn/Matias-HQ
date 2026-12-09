import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const body = (page: Page, id = 'tasks', owner = 'sandbox-example') =>
  page.locator(`[data-react-task-body][data-owner="${owner}"][data-card="${id}"]`);
const row = (page: Page, id: string) => body(page).locator(`[data-task-row][data-id="${id}"]`);
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  fixture.dashboard.cards.push(
    { id: 'tasks-pin', type: 'pinned', areaId: 'sandbox-example', cardId: 'tasks' },
    { id: 'home-tasks', type: 'tasks', title: 'Home tasks', items: [] },
  );
  fixture.pinboard.cards.push({ id: 'board-tasks', type: 'tasks', title: 'Reminders', items: [] });
  const entry = Object.values(fixture.dayHistory).find((e: any) => e.plan);
  fixture.dayHistory['2026-12-02'] = structuredClone(entry);
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});
test('Task Add retains source/pin ownership, empty lists, trim and one submission with focus', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const input = body(page).getByRole('textbox', { name: 'Add an item…' });
  const before = (await stored(page)).areas[0].tasks.length;
  await input.fill('   ');
  await input.press('Enter');
  expect((await stored(page)).areas[0].tasks).toHaveLength(before);
  await input.fill('  Added in Area  ');
  await input.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  expect((await stored(page)).areas[0].tasks.at(-1).text).toBe('Added in Area');
  const empty = body(page, 'empty');
  await expect(empty.locator('.action-rows')).toHaveCount(0);
  await empty.locator('.add input').fill('Independent task');
  await empty.getByRole('button', { name: 'Add item', exact: true }).click();
  expect((await stored(page)).areas[0].cards.find((c: any) => c.id === 'empty').items).toHaveLength(
    1,
  );
  await page.goto('/#home');
  await expect(body(page).locator('[data-reorder-task-transfer]')).toHaveCount(0);
  await input.fill('Added from pin');
  await input.press('Enter');
  await expect(input).toBeFocused();
  expect((await stored(page)).areas[0].tasks).toHaveLength(before + 2);
  const home = body(page, 'home-tasks', '#home');
  await home.getByRole('textbox', { name: 'Add an item…' }).fill('Dashboard task');
  await home.locator('input').press('Enter');
  await page.reload();
  await expect(
    home.getByRole('button', { name: 'Edit title of Dashboard task', exact: true }),
  ).toBeVisible();
  await expect(
    body(page).getByRole('button', { name: 'Edit title of Added from pin', exact: true }),
  ).toBeVisible();
});
test('Completed groups retain keyboard focus, session expansion, source/pin state and History', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const summary = body(page).locator('.completed-tasks > summary');
  await expect(summary).toHaveText('Completed (1)');
  await row(page, 'submit').getByRole('checkbox').focus();
  await row(page, 'submit').getByRole('checkbox').press('Space');
  await expect(summary).toBeFocused();
  await expect(summary).toHaveText('Completed (2)');
  await summary.press('Enter');
  await expect(row(page, 'submit')).toBeVisible();
  await row(page, 'submit').getByRole('checkbox').click();
  await expect(row(page, 'submit').getByRole('checkbox')).toBeFocused();
  await expect(summary).toHaveText('Completed (1)');
  await expect(body(page).locator('.completed-tasks')).toHaveAttribute('open');
  await page.locator('#nav a[href="/"]').click();
  await expect(page).toHaveURL('/');
  await expect(body(page).locator('.completed-tasks')).toHaveAttribute('open');
  await row(page, 'submit').getByRole('checkbox').click();
  await expect(summary).toHaveText('Completed (2)');
  const data = await stored(page);
  expect(data.dayHistory['2026-12-02'].tasks.some((t: any) => t.text.includes('self-tape'))).toBe(
    true,
  );
  await expect(page.locator('[data-today-priority]').first()).toBeChecked();
  await page.reload();
  await expect(body(page).locator('.completed-tasks')).not.toHaveAttribute('open');
  await expect(summary).toHaveText('Completed (2)');
});
test('People and Pinboard Task containers retain reminder identities and details editing', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  const person = body(page, 'reminders', '#relationships/person/sample-person');
  await person.getByRole('textbox', { name: 'Add an item…' }).fill('Ask about the venue');
  await person.locator('.add input').press('Enter');
  const reminder = person.locator('[data-task-row]').last();
  await expect(reminder).toHaveAttribute('data-task-row', 'person-task');
  await expect(reminder.locator('[data-react-action-text]')).toHaveCount(0);
  await reminder.locator('.task-row-title').click();
  await expect(page.locator('#editor')).toBeVisible();
  await page.keyboard.press('Escape');
  await reminder.getByRole('checkbox').click();
  await person.locator('.completed-tasks > summary').click();
  await expect(person.locator('.completed-tasks')).toContainText('Ask about the venue');
  await page.goto('/#pinboard');
  const board = body(page, 'board-tasks', '#pinboard');
  await board.getByRole('textbox', { name: 'Add an item…' }).fill('Pick up coffee');
  await board.locator('.add input').press('Enter');
  await page.reload();
  await expect(board).toContainText('Pick up coffee');
  const data = await stored(page);
  expect(
    data.areas
      .find((a: any) => a.id === 'relationships')
      .people[0].cards.find((c: any) => c.id === 'reminders')
      .items.at(-1).done,
  ).toBe(true);
  expect(data.pinboard.cards.find((c: any) => c.id === 'board-tasks').items).toHaveLength(1);
});
test('keyboard reordering moves an active task and keeps its title focused', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const items = body(page).locator('[data-task-done-group="false"] > [data-reorder-item]');
  const id = (await items.first().getAttribute('data-reorder-item'))!;
  const title = row(page, id).locator('.task-row-title');
  await title.press('Alt+ArrowDown');
  await expect(items.nth(1)).toHaveAttribute('data-reorder-item', id);
  await expect(title).toBeFocused();
  await page.reload();
  await expect(items.nth(1)).toHaveAttribute('data-reorder-item', id);
});

test('Task drag preserves group order, Escape and transfer into an empty list with Focus identity', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1600 });
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  const destination = page.locator('[data-task-drop-card="empty"]');
  async function begin(id: string) {
    await destination.scrollIntoViewIfNeeded();
    const a = (await row(page, id).locator('.task-row-title').boundingBox())!;
    const b = (await destination.boundingBox())!;
    await page.mouse.move(a.x + 10, a.y + a.height / 2);
    await page.mouse.down();
    await expect(row(page, id)).toHaveClass(/reorder-dragging/);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 25, { steps: 6 });
    await expect(destination).toHaveAttribute('data-reorder-drop', 'append');
  }
  await begin('submit');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await stored(page)).areas[0].tasks).toEqual(before.areas[0].tasks);
  await begin('submit');
  await page.mouse.up();
  await expect(body(page, 'empty').locator('[data-task-row][data-id="submit"]')).toBeVisible();
  let data = await stored(page);
  expect(
    await page.evaluate('resolveTodayTask(todayPlan().priorities[0].source).list.cardId'),
  ).toBe('empty');
  expect(data.areas[0].cards.find((c: any) => c.id === 'empty').items[0].taskKey).toBe(
    before.areas[0].tasks[0].taskKey,
  );
  await body(page, 'empty')
    .locator('[data-task-row][data-id="submit"]')
    .getByRole('checkbox')
    .click();
  await expect(body(page, 'empty').locator('.completed-tasks')).not.toHaveAttribute('open');
  await body(page).locator('.completed-tasks > summary').click();
  await begin('print');
  await page.mouse.up();
  await expect(body(page).locator('.completed-tasks')).toHaveCount(0);
  await expect(body(page, 'empty').locator('.completed-tasks')).toHaveAttribute('open');
  await expect(body(page, 'empty').locator('[data-task-row][data-id="print"]')).toHaveClass(/done/);
  await page.reload();
  data = await stored(page);
  expect(
    data.areas[0].cards.find((c: any) => c.id === 'empty').items.map((i: any) => i.id),
  ).toEqual(['submit', 'print']);
});
test('Task containers reflect cross-tab additions and quota failures remain exportable', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await other.goto('/#home');
  await body(other).locator('.add input').fill('Remote addition');
  await body(other).locator('.add input').press('Enter');
  await expect(body(page)).toContainText('Remote addition');
  await other.close();
  const before = await stored(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await body(page).locator('.add input').fill('Exportable addition');
  await body(page).locator('.add input').press('Enter');
  await expect(body(page)).toContainText('Exportable addition');
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.areas[0].tasks.at(-1).text).toBe('Exportable addition');
});
test('Recurring task groups retain off-day disabling, dated completion and next-day reset', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.evaluate(
    "state.areas[0].tasks.push({id:'daily-card',text:'Daily card task',schedule:{repeat:'daily'}},{id:'thursday-card',text:'Thursday card task',schedule:{repeat:'weekly',days:[4]}});save();render();",
  );
  await expect(row(page, 'thursday-card').getByRole('checkbox')).toBeDisabled();
  await row(page, 'daily-card').getByRole('checkbox').click();
  await body(page).locator('.completed-tasks > summary').click();
  await expect(row(page, 'daily-card')).toHaveClass(/done/);
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.some(
      (t: any) => t.text === 'Daily card task',
    ),
  ).toBe(true);
  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(row(page, 'daily-card').getByRole('checkbox')).not.toBeChecked();
  await expect(row(page, 'thursday-card').getByRole('checkbox')).toBeEnabled();
});
test('Sandbox Task additions and completion remain isolated from saved data', async ({ page }) => {
  await page.goto('/?sandbox-preview=tasks#home');
  const before = await stored(page);
  const host = page.locator('[data-react-task-body]').first();
  await expect(host).toBeVisible();
  await host.locator('.add input').fill('Sandbox task');
  await host.locator('.add input').press('Enter');
  await expect(host).toContainText('Sandbox task');
  await host.getByRole('checkbox').first().click();
  expect(await stored(page)).toEqual(before);
  await page.reload();
  await expect(host).not.toContainText('Sandbox task');
});

test('History visibility keeps dated checklist completions and Focus checked', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await page.evaluate(`
    const area = state.areas.find((entry) => entry.id === 'sandbox-example');
    area.tasks.push(
      { id: 'tracked', taskKey: 'tracked', text: 'Tracked rehearsal', schedule: { repeat: 'daily' } },
      { id: 'quiet', taskKey: 'quiet', text: 'Quiet rehearsal', schedule: { repeat: 'daily' } },
    );
    dailyEntry('2026-12-02').tasks = [];
    dailyEntry('2026-12-02').routines = [];
    dailyEntry('2026-12-01').tasks.push({
      id: taskLogId('area-task', area.id, 'tasks', 'earlier'),
      area: area.name,
      text: 'Earlier checkoff',
    });
    addTodayTask({ type: 'area-task', area: area.id, card: 'tasks', id: 'tracked', taskKey: 'tracked' });
    save();
    render();
  `);
  await row(page, 'tracked').getByRole('checkbox').click();
  const openHistory = () => page.locator('[data-open-daily-history]').click();
  const history = page.locator('#daily-history-dialog');
  const closeHistory = () => history.getByRole('button', { name: 'Close daily history' }).click();
  const tracked = history.getByRole('button', { name: 'Remove from History: Tracked rehearsal' });
  await openHistory();
  await history.locator('#history-activity-title').click();
  await expect(tracked).toBeVisible();
  const note = history.locator('[data-history-note]');
  await note.fill('A note for today');
  await tracked.click();
  await expect(tracked).toHaveCount(0);
  await expect(note).toHaveValue('A note for today');
  await expect(
    history.locator('.history-plan li').filter({ hasText: 'Tracked rehearsal' }),
  ).toContainText('Done');
  await history.locator('#toast-undo').click();
  if ((await history.locator('.history-completed-module').getAttribute('open')) === null)
    await history.locator('#history-activity-title').click();
  await expect(tracked).toBeVisible();
  await tracked.click();
  await closeHistory();

  await page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"] .card-options')
    .press('Enter');
  const preference = page.getByRole('checkbox', { name: 'Show new completions in History' });
  await expect(preference).toBeChecked();
  await preference.uncheck();
  await page.keyboard.press('Escape');
  await row(page, 'quiet').getByRole('checkbox').click();
  await openHistory();
  await expect(history.locator('#history-activity-title')).toHaveCount(0);
  await closeHistory();

  await page.reload();
  const data = await stored(page);
  expect(data.dayHistory['2026-12-02'].tasks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'repeat:tracked', hiddenFromHistory: true }),
      expect.objectContaining({ id: 'repeat:quiet', hiddenFromHistory: true }),
    ]),
  );
  const completed = body(page).locator('.completed-tasks');
  await completed.locator('summary').click();
  await expect(row(page, 'tracked').getByRole('checkbox')).toBeChecked();
  await expect(row(page, 'quiet').getByRole('checkbox')).toBeChecked();
  await openHistory();
  await expect(history.locator('#history-activity-title')).toHaveCount(0);
  await history.locator('[data-history-day="2026-12-01"]').click();
  await history.locator('#history-activity-title').click();
  await expect(
    history.getByRole('button', { name: 'Remove from History: Earlier checkoff' }),
  ).toBeVisible();
});
