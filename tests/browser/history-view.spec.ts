import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { historyFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const history = (page: Page) => page.locator('#daily-history-dialog');
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
async function open(page: Page) {
  await page.goto('/#home');
  await page.locator('[data-open-daily-history]').click();
  await expect(history(page).locator('[data-react-history-region="calendar"]')).toBeVisible();
}
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: historyFixture(), key },
  );
});
test('History calendar navigates Monday weeks, keyboard dates and explicit jumps', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  await expect(d.locator('[data-history-day]').first()).toHaveAttribute(
    'data-history-day',
    '2026-11-30',
  );
  await d.locator('[data-history-week="1"]').click();
  await expect(d.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-12-09',
  );
  await expect(d.locator('[data-history-week="1"]')).toBeFocused();
  await d.locator('[data-history-today]').click();
  await d.locator('[data-history-day="2026-12-02"]').press('ArrowLeft');
  await expect(d.locator('[data-history-day="2026-12-01"]')).toBeFocused();
  await expect(d.locator('.history-day-heading h3')).toHaveText('Yesterday');
  await d.locator('[data-history-week="-1"]').click();
  await expect(d.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-11-24',
  );
  await expect(d.locator('[data-history-week="-1"]')).toBeFocused();
  await d.locator('[data-history-today]').click();
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2025-12-31');
  await expect(d.locator('.history-day-heading h3')).toHaveText('Today');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(d.locator('.history-week-range')).toContainText('2025');
  await expect(d.locator('.history-week-range')).toContainText('2026');
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-12-03');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(d.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-12-03',
  );
  await expect(d.getByRole('heading', { name: 'Plan your focus' })).toBeVisible();
});

test('Future Focus saves only the selected day, reloads and becomes Today’s Focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#home');
  const original = await page.evaluate((key) => {
    const fixture = JSON.parse(localStorage.getItem(key)!);
    fixture.areas[0].tasks.push(
      { id: 'open-plan-task', text: 'Open planning task', done: false },
      {
        id: 'thursday-plan-task',
        text: 'Thursday planning task',
        taskKey: 'thursday-plan-key',
        schedule: { repeat: 'weekly', days: [4] },
      },
      {
        id: 'friday-plan-task',
        text: 'Friday planning task',
        schedule: { repeat: 'weekly', days: [5] },
      },
      { id: 'closed-plan-task', text: 'Completed planning task', done: true },
    );
    localStorage.setItem(key, JSON.stringify(fixture));
    return fixture.dayHistory['2026-12-02'];
  }, key);
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  const d = history(page);
  const thursday = d.locator('[data-history-day="2026-12-03"]');
  await d.locator('[data-history-day="2026-12-02"]').press('ArrowRight');
  await expect(thursday).toBeFocused();
  await expect(d.locator('[data-react-history-region="log"]')).toHaveCount(0);
  await expect(d.getByRole('checkbox')).toHaveCount(0);
  const intention = d.getByRole('textbox', { name: 'Intention' });
  await intention.fill('  Work ahead\nKeep it simple.  ');
  await expect(thursday).toHaveAccessibleName(/has a saved entry/);

  const picker = d.getByRole('combobox', { name: 'Task to add to Focus' });
  await expect(picker.locator('option').filter({ hasText: 'Friday planning task' })).toHaveCount(0);
  await expect(picker.locator('option').filter({ hasText: 'Completed planning task' })).toHaveCount(
    0,
  );
  const add = d.getByRole('button', { name: 'Add priority', exact: true });
  await expect(add).toBeDisabled();
  await expect(add).toHaveCSS('cursor', 'default', { timeout: 1000 });
  for (const task of ['Open', 'Thursday']) {
    await picker.selectOption({ label: task + ' planning task · Creative practice' });
    await add.click();
    await expect(picker.locator('option').filter({ hasText: task + ' planning task' })).toHaveCount(
      0,
    );
  }
  const priorities = d.getByRole('list', { name: 'Planned priorities' }).locator('li > span');
  await d.getByRole('button', { name: 'Move up: Thursday planning task' }).click();
  await expect(priorities).toHaveText(['Thursday planning task', 'Open planning task']);
  await d.getByRole('button', { name: 'Remove priority: Open planning task' }).click();
  await expect(priorities).toHaveText(['Thursday planning task']);
  await expect(picker).toBeFocused();
  await picker.selectOption({ label: 'Open planning task · Creative practice' });
  await add.click();

  const before = (await stored(page)).dayHistory;
  expect(before['2026-12-02']).toEqual(original);
  expect(before['2026-12-03'].tasks).toEqual([]);
  expect(before['2026-12-03'].plan.priorities[0].source.occurrence).toBe('2026-12-03');

  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await thursday.click();
  await expect(intention).toHaveValue('  Work ahead\nKeep it simple.  ');
  await expect(priorities).toHaveText(['Thursday planning task', 'Open planning task']);
  await expect(d.getByRole('heading', { name: 'Plan your focus' })).toBeVisible();

  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(d.getByRole('heading', { name: 'Plan your focus' })).toHaveCount(0);
  await expect(d.locator('[data-react-history-region="log"]')).toBeVisible();
  await d.getByRole('button', { name: 'Close daily history' }).click();
  const focus = page.locator('[data-focus-panel]');
  await expect(focus.getByRole('textbox', { name: 'Today’s intention' })).toHaveValue(
    '  Work ahead\nKeep it simple.  ',
  );
  await focus.getByRole('checkbox', { name: 'Complete Thursday planning task' }).check();
  const after = (await stored(page)).dayHistory;
  expect(after['2026-12-03'].tasks).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: 'repeat:thursday-plan-key' })]),
  );
  expect(after['2026-12-02']).toEqual(original);
});

test('History keeps grouped activity, historical snapshots, intention and legacy Focus presentation', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  await expect(d.locator('#history-activity-title')).toHaveText('What you did');
  await expect(d.locator('.history-completions').first().locator('.history-count')).toHaveText('2');
  await expect(d.locator('h5').filter({ hasText: /^Practice$/ })).toHaveCount(1);
  await expect(d.locator('.history-completed-list li')).toHaveText([
    '✓First routine',
    '✓Second routine',
    '✓Print the sides',
    '✓Other task',
  ]);
  await d.locator('[data-history-day="2026-12-01"]').click();
  await expect(d.locator('[data-history-task="past-linked"]')).toHaveText('Original saved title');
  await expect(d.locator('.history-intention')).toContainText('Saved intention');
  await expect(d.locator('.history-status[data-status="short"]')).toHaveText('Short version done');
  await expect(d.locator('[data-history-task="past-missing"]')).toHaveCount(0);
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-11-29');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(d.locator('.history-legacy-focus')).toHaveText('Legacy FocusDone');
});
test('Unfinished review deduplicates sources and carries one standalone priority with focus', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  const review = d.locator('.history-week-review');
  await review.locator('summary').click();
  await expect(review.locator('[data-history-review-entry]')).toHaveCount(3);
  await expect(
    review.locator('[data-history-review-entry="past-linked"] [data-in-focus]'),
  ).toBeVisible();
  await expect(review.locator('[data-history-review-entry="past-missing"]')).toContainText(
    'Source unavailable',
  );
  await expect(review.locator('[data-history-carry="past-missing"]')).toHaveCount(0);
  const before = (await stored(page)).dayHistory['2026-12-02'].plan.priorities.length;
  await review.locator('[data-history-carry="past-standalone"]').click();
  await expect(review).toHaveAttribute('open', '');
  await expect(review.locator('[data-history-review-entry="past-standalone"]')).toBeFocused();
  await expect(
    review.locator('[data-history-review-entry="past-standalone"] [data-in-focus]'),
  ).toBeVisible();
  expect((await stored(page)).dayHistory['2026-12-02'].plan.priorities).toHaveLength(before + 1);
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(d.locator('.history-plan')).toContainText('An unfinished idea');
});
test('History task editing returns to the same saved date and opener', async ({ page }) => {
  await open(page);
  const d = history(page);
  await d.locator('[data-history-day="2026-12-01"]').click();
  await d.locator('[data-history-task="past-linked"]').click();
  const editor = page.locator('#editor');
  await expect(editor).toBeVisible();
  const title = editor.locator('[name="taskText"]');
  await title.fill('Edited current source');
  await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(d).toBeVisible();
  await expect(d.locator('[data-history-task="past-linked"]')).toBeFocused();
  await expect(d.locator('[data-history-task="past-linked"]')).toHaveText('Original saved title');
  await d.locator('[data-history-today]').click();
  await expect(d.locator('.history-plan [data-history-task]')).toHaveText('Edited current source');
});
test('Log edits update React markers without replacing jump and manage drafts', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-11-01');
  await d.locator('.history-manage summary').click();
  await d.locator('[name="metricName"]').fill('Draft check-in');
  await d.locator('[data-history-note]').evaluate((el) => ((window as any).historyNoteNode = el));
  await d.locator('[data-history-note]').fill('  Raw daily note  ');
  await d.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  await d.locator('[data-history-input="spanish-speaking"]').fill('0');
  await expect(d.locator('[data-history-date]')).toHaveValue('2026-11-01');
  await expect(d.locator('[name="metricName"]')).toHaveValue('Draft check-in');
  expect(
    await d.locator('[data-history-note]').evaluate((el) => el === (window as any).historyNoteNode),
  ).toBe(true);
  await d.getByRole('button', { name: 'Close daily history' }).click();
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(d.locator('[data-history-note]')).toHaveValue('  Raw daily note  ');
  await expect(d.getByRole('button', { name: 'No · Voice work', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(d.locator('[data-history-input="spanish-speaking"]')).toHaveValue('0');
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-11-28');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(d.locator('[data-history-empty]')).toBeVisible();
  await d.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  await expect(d.locator('[data-history-empty]')).toBeHidden();
  await expect(d.locator('[data-history-day="2026-11-28"]')).toHaveAttribute(
    'aria-label',
    /has a saved entry/,
  );
  await d.getByRole('button', { name: 'Not logged · Voice work', exact: true }).click();
  await expect(d.locator('[data-history-empty]')).toBeVisible();
  await d.getByRole('button', { name: 'Add note', exact: true }).click();
  await d.locator('[data-history-note]').fill('Past note');
  await d.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(d.locator('.history-note-copy')).toHaveText('Past note');
  await expect(d.locator('[data-history-empty]')).toBeHidden();
});

test('History carries a linked task once and deleted tasks do not reopen the dialog', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate((key) => {
    const f = JSON.parse(localStorage.getItem(key)!);
    f.dayHistory['2026-12-02'].plan.priorities = [];
    localStorage.setItem(key, JSON.stringify(f));
  }, key);
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  const d = history(page);
  await d.locator('.history-week-review summary').click();
  await d.locator('[data-history-carry="past-linked"]').click();
  await expect(
    d.locator('[data-history-review-entry="past-linked"] [data-in-focus]'),
  ).toBeVisible();
  const priorities = (await stored(page)).dayHistory['2026-12-02'].plan.priorities;
  expect(priorities).toHaveLength(1);
  expect(priorities[0].source.id).toBe('submit');
  await d.locator('.history-plan [data-history-task]').click();
  await page.locator('#editor').getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(d).toBeHidden();
  await expect(page.locator('#editor')).toBeHidden();
  expect((await stored(page)).areas[0].tasks.some((t: any) => t.id === 'submit')).toBe(false);
});

test('History rejects restored targets and retains failed-save records for backup', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  const target = { date: '2026-12-02', restoreId: (await stored(page)).restoreId };
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-11-01');
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.dayHistory['2026-12-02'].plan.intention = 'Remote intention';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await expect(d.locator('[data-history-date]')).toHaveValue('2026-11-01');
  await expect(d.locator('.history-intention')).toContainText('Finish one thing');
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.restoreId = 'replacement-workspace';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await page.evaluate(
    (target) => window.hqBridge.historyViewAction(target, { historyDay: '2026-12-01' }),
    target,
  );
  await expect(d.locator('.history-day-heading h3')).toHaveText('Today');
  // Reopening explicitly refreshes History, as in the original controller.
  await d.getByRole('button', { name: 'Close daily history' }).click();
  await page.locator('[data-open-daily-history]').click();
  await expect(d.locator('.history-intention')).toContainText('Remote intention');
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await d.locator('[data-history-note]').fill('Retained after quota');
  await d.getByRole('button', { name: 'Close daily history' }).click();
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk;
  expect(JSON.parse(text).data.dayHistory['2026-12-02'].note).toBe('Retained after quota');
});

test('Sandbox History edits stay isolated and roots clear on close', async ({ page }) => {
  await page.goto('/?sandbox-preview=focus#home');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.evaluate('openDailyHistory()');
  const d = history(page);
  await expect(d.locator('[data-react-history-region="calendar"]')).toBeVisible();
  await d.locator('[data-history-note]').fill('Sandbox History note');
  await d.getByRole('button', { name: 'Close daily history' }).click();
  await expect(d.locator('[data-react-history-region]')).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await page.reload();
  await page.evaluate('openDailyHistory()');
  await expect(d.locator('[data-history-note]')).not.toHaveValue('Sandbox History note');
});

test('History composes directly without native HTML and retains review disclosure across reopening', async ({
  context,
  page,
}) => {
  await context.addInitScript(() => {
    const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
    const writes: string[] = [];
    Object.defineProperty(window, 'historyHtmlWritesForTest', { value: writes });
    Object.defineProperty(Element.prototype, 'innerHTML', {
      ...descriptor,
      set(value) {
        if ((this as Element).hasAttribute('data-history-content')) writes.push(String(value));
        descriptor.set!.call(this, value);
      },
    });
  });
  await open(page);
  await history(page).locator('.history-week-review summary').click();
  await page.keyboard.press('Escape');
  await expect(history(page)).not.toBeVisible();
  await page.locator('[data-open-daily-history]').click();
  await expect(history(page).locator('.history-week-review')).toHaveAttribute('open', '');
  expect(await page.evaluate('window.historyHtmlWritesForTest')).toEqual([]);
});
