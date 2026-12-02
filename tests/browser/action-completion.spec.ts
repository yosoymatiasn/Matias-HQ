import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const taskCard = (page: Page) =>
  page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"]')
    .locator('..');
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
  fixture.areas[0].tasks.push(
    {
      id: 'daily-action',
      text: 'Daily action',
      taskKey: 'daily-key',
      schedule: { repeat: 'daily' },
    },
    {
      id: 'thursday-action',
      text: 'Thursday action',
      taskKey: 'thursday-key',
      schedule: { repeat: 'weekly', days: [4] },
    },
  );
  fixture.areas[0].cards.push({
    id: 'night-test',
    type: 'routine',
    title: 'Night practice',
    tabId: 'work',
    items: [{ id: 'night-step', text: 'Night step' }],
    dashboardRoutine: { mode: 'window', start: '21:00', end: '01:00' },
  });
  fixture.pinboard.cards.push({
    id: 'completion-reminder',
    type: 'tasks',
    title: 'Reminder',
    items: [{ id: 'pinboard-only', text: 'Pinboard only', done: false }],
  });
  const seededPlan = Object.values(fixture.dayHistory).find((entry: any) => entry.plan) as any;
  fixture.dayHistory['2026-12-02'] = {
    routines: [],
    tasks: [],
    inputs: {},
    plan: structuredClone(seededPlan.plan),
  };
  fixture.areas[0].tasks[0].dueDate = '2026-12-02';
  fixture.dayHistory['2026-12-02'].plan.priorities.push(
    { id: 'standalone-test', text: 'Standalone priority', area: '', status: 'pending' },
    {
      id: 'missing-test',
      text: 'Unavailable original',
      area: '',
      status: 'pending',
      source: { type: 'area-task', area: 'missing', card: 'tasks', id: 'lost' },
    },
  );
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('source keyboard completion preserves completed disclosure focus, History and reload', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const card = taskCard(page);
  const checkbox = card.getByRole('checkbox', {
    name: 'Complete Call the rehearsal space',
    exact: true,
  });
  await expect(checkbox.locator('..')).toHaveAttribute('data-react-completion', '');
  await checkbox.focus();
  await checkbox.press('Space');
  await expect(card.locator('.completed-tasks summary')).toBeFocused();
  await card.locator('.completed-tasks summary').click();
  await expect(checkbox).toBeChecked();
  const entries = (await stored(page)).dayHistory['2026-12-02'].tasks.filter(
    (entry: any) => entry.text === 'Call the rehearsal space',
  );
  expect(entries).toHaveLength(1);
  await page.reload();
  await card.locator('.completed-tasks summary').click();
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.some(
      (entry: any) => entry.text === 'Call the rehearsal space',
    ),
  ).toBe(false);
});

test('Focus linked and standalone completion preserve distinct source identity', async ({
  page,
}) => {
  await page.goto('/#home');
  const focus = page.locator('.focus-panel');
  const linked = focus.getByRole('checkbox', {
    name: 'Complete Review the self-tape and send the strongest take',
    exact: true,
  });
  await expect(linked.locator('..')).toHaveAttribute('data-react-completion', '');
  await linked.check();
  await expect(linked).toBeFocused();
  expect((await stored(page)).areas[0].tasks[0].done).toBe(true);
  const standalone = focus.getByRole('checkbox', {
    name: 'Complete Standalone priority',
    exact: true,
  });
  await standalone.check();
  await expect(standalone).toBeFocused();
  await expect(
    focus.getByRole('checkbox', { name: 'Complete Unavailable original', exact: true }),
  ).toBeDisabled();
  await page.locator('[data-open-daily-history]').click();
  await expect(page.locator('#daily-history-dialog')).toContainText('Review the self-tape');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(standalone).toBeChecked();
  await standalone.uncheck();
  expect((await stored(page)).areas[0].tasks[0].done).toBe(true);
});

test('recurring controls retain dated History and omit future Upcoming checkboxes', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const card = taskCard(page);
  const daily = card.getByRole('checkbox', { name: 'Complete Daily action', exact: true });
  await expect(
    card.getByRole('checkbox', { name: 'Complete Thursday action', exact: true }),
  ).toBeDisabled();
  const future = page.locator('.upcoming-task-list [data-id="thursday-action"]');
  await expect(future.first()).toBeVisible();
  await expect(future.getByRole('checkbox')).toHaveCount(0);
  await daily.click();
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.filter(
      (entry: any) => entry.id === 'repeat:daily-key',
    ),
  ).toHaveLength(1);
  expect(
    (await stored(page)).areas[0].tasks.find((item: any) => item.id === 'daily-action').done,
  ).not.toBe(true);
  await card.locator('.completed-tasks summary').click();
  await daily.uncheck();
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.some(
      (entry: any) => entry.id === 'repeat:daily-key',
    ),
  ).toBe(false);
});

test('overnight routine completion retains its day and resets at the next start', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-03T05:05:00Z'));
  await page.goto('/#sandbox-example');
  const checkbox = page.getByRole('checkbox', { name: 'Complete Night step', exact: true });
  await expect(checkbox).toHaveAttribute('data-action-date', '2026-12-02');
  await checkbox.check();
  expect((await stored(page)).completions['2026-12-02']).toContain('night-step');
  expect(
    (await stored(page)).dayHistory['2026-12-02'].routines.some(
      (entry: any) => entry.id === 'night-step',
    ),
  ).toBe(true);
  await page.clock.setFixedTime(new Date('2026-12-04T02:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(checkbox).toHaveAttribute('data-action-date', '2026-12-03');
  await expect(checkbox).not.toBeChecked();
  expect((await stored(page)).completions['2026-12-02']).toContain('night-step');
});

test('People and Pinboard completion stay with their own source', async ({ page }) => {
  await page.goto('/#relationships/person/sample-person');
  const person = page.getByRole('checkbox', {
    name: 'Complete Confirm next week’s rehearsal',
    exact: true,
  });
  await expect(person.locator('..')).toHaveAttribute('data-react-completion', '');
  await person.click();
  await page.goto('/#pinboard');
  const reminder = page.getByRole('checkbox', { name: 'Complete Pinboard only', exact: true });
  await expect(reminder.locator('..')).toHaveAttribute('data-react-completion', '');
  await reminder.click();
  await page.reload();
  await page
    .locator('[data-react-header][data-card="completion-reminder"]')
    .locator('..')
    .locator('.completed-tasks summary')
    .click();
  await expect(reminder).toBeChecked();
  await page.goto('/#relationships/person/sample-person');
  await page.locator('.completed-tasks summary').click();
  await expect(person).toBeChecked();
  expect((await stored(page)).areas[0].tasks[0].done).toBe(false);
});

test('completion updates another tab and remains exportable after quota failure', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await other.goto('/#home');
  const source = taskCard(page).getByRole('checkbox', {
    name: 'Complete Call the rehearsal space',
    exact: true,
  });
  await source.click();
  const pin = taskCard(other);
  await pin.locator('.completed-tasks summary').click();
  await expect(
    pin.getByRole('checkbox', { name: 'Complete Call the rehearsal space', exact: true }),
  ).toBeChecked();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Synthetic quota', 'QuotaExceededError');
    };
  });
  await taskCard(page).locator('.completed-tasks summary').click();
  await source.uncheck();
  await expect(source).not.toBeChecked();
  expect(
    (await stored(page)).areas[0].tasks.find(
      (task: any) => task.text === 'Call the rehearsal space',
    ).done,
  ).toBe(true);
  const download = page.waitForEvent('download');
  await page.locator('#sidebar-backups summary').click();
  await page.locator('#export').click();
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk.toString();
  expect(
    JSON.parse(text).data.areas[0].tasks.find(
      (task: any) => task.text === 'Call the rehearsal space',
    ).done,
  ).toBe(false);
});

test('Sandbox completion stays isolated from the saved workspace', async ({ page }) => {
  await page.goto('/?sandbox-preview=tasks#sandbox-example');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  const checkbox = page.getByRole('checkbox', {
    name: 'Complete Call the rehearsal space',
    exact: true,
  });
  await expect(checkbox.locator('..')).toHaveAttribute('data-react-completion', '');
  await checkbox.click();
  await page.locator('.completed-tasks summary').click();
  await expect(checkbox).toBeChecked();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await page.reload();
  await expect(checkbox).not.toBeChecked();
});
