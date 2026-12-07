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
  await expect(d.getByRole('button', { name: 'Back to today' })).toHaveCount(0);
  await expect(d.locator('[data-history-day="2026-12-02"] .history-day-dot')).toBeVisible();
  await d.locator('[data-history-week="1"]').click();
  await expect(d.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-12-09',
  );
  await expect(d.locator('[data-history-week="1"]')).toBeFocused();
  await d.locator('[data-history-today]').click();
  await d.locator('[data-history-day="2026-12-02"]').press('ArrowLeft');
  await expect(d.locator('[data-history-day="2026-12-01"]')).toBeFocused();
  await expect(d.locator('.history-calendar-label')).toHaveText('Yesterday · Tue, Dec 1');
  await d.locator('[data-history-week="-1"]').click();
  await expect(d.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-11-24',
  );
  await expect(d.locator('[data-history-week="-1"]')).toBeFocused();
  await d.locator('[data-history-today]').click();
  const calendar = d.getByRole('navigation', { name: 'History calendar' });
  const chooseDate = calendar.locator('.history-jump summary');
  await expect(chooseDate).toHaveAccessibleName('Choose date: Today · Wed, Dec 2');
  await expect(d.locator('.history-day-heading')).toHaveCount(0);
  await chooseDate.click();
  await expect(d.locator('[data-history-date]')).toBeFocused();
  await d.locator('[data-history-date]').press('Escape');
  await expect(d).toBeVisible();
  await expect(chooseDate).toBeFocused();
  await chooseDate.click();
  await d.locator('[data-history-date]').fill('2025-12-31');
  await expect(d.locator('.history-calendar-label')).toHaveText('Today · Wed, Dec 2');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(chooseDate).toContainText('Dec 31, 2025');
  await d.getByRole('button', { name: 'Week', exact: true }).click();
  await expect(chooseDate).toContainText('2025');
  await expect(chooseDate).toContainText('2026');
  await chooseDate.click();
  await d.locator('[data-history-date]').fill('2026-12-03');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(d.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-12-03',
  );
  await expect(d.getByRole('button', { name: 'Week', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(chooseDate).toContainText('Nov 30');
  await expect(chooseDate).toContainText('Dec 6');
  await d.getByRole('button', { name: 'Day', exact: true }).click();
  await expect(chooseDate).toContainText('Thu, Dec 3');
  await expect(d.getByRole('heading', { name: 'Plan your focus' })).toBeVisible();
});

for (const width of [320, 390]) {
  test(`History keeps long Check-in notes and the date navigation in bounds at ${width}px`, async ({
    page,
  }) => {
    const note = 'First line\n' + 'unbroken'.repeat(125) + '\nLast line';
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/#home');
    await page.evaluate(
      ({ key, note }) => {
        const fixture = JSON.parse(localStorage.getItem(key)!);
        fixture.dayHistory['2026-12-01'].checkInNotes = { 'voice-work': note };
        localStorage.setItem(key, JSON.stringify(fixture));
      },
      { key, note },
    );
    await page.reload();
    await page.locator('[data-open-daily-history]').click();

    const dialog = history(page);
    const calendar = dialog.getByRole('navigation', { name: 'History calendar' });
    await calendar.locator('[data-history-day="2026-12-01"]').press('Enter');
    const date = calendar.getByLabel('Choose date: Yesterday · Tue, Dec 1');
    const back = calendar.getByRole('button', { name: 'Back to today' });
    await expect(
      calendar.locator('.history-date-controls').getByRole('button', {
        name: 'Back to today',
      }),
    ).toBeVisible();
    const dateBounds = (await date.boundingBox())!;
    const backBounds = (await back.boundingBox())!;
    expect(backBounds.x).toBeGreaterThanOrEqual(dateBounds.x + dateBounds.width);
    expect(
      Math.abs(backBounds.y + backBounds.height / 2 - dateBounds.y - dateBounds.height / 2),
    ).toBeLessThan(8);

    const check = dialog.locator('[data-history-check-row="voice-work"]');
    await check.locator(':scope > summary').click();
    const editorToggle = check.getByLabel('Edit note for Voice work');
    await expect(editorToggle).toBeVisible();
    await expect
      .poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth))
      .toBeLessThanOrEqual(1);
    await editorToggle.press('Enter');
    await expect(check.getByRole('textbox', { name: 'Note for Voice work' })).toHaveValue(note);

    await back.press('Enter');
    await expect(calendar.locator('[data-history-day="2026-12-02"]')).toBeFocused();
    await expect(back).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Week', exact: true }).click();
    await calendar.getByLabel(/Choose date/).click();
    await calendar.getByLabel('Date to open').fill('2025-12-31');
    await calendar.getByRole('button', { name: 'Go', exact: true }).click();
    const week = calendar.getByLabel(/Choose date: Dec 29, 2025.*Jan 4, 2026/);
    await expect(week).toBeVisible();
    const weekBounds = (await week.boundingBox())!;
    const weekBack = (await back.boundingBox())!;
    const previousWeek = (await calendar
      .getByRole('button', { name: 'Previous week' })
      .boundingBox())!;
    expect(weekBounds.height).toBeLessThanOrEqual(72);
    expect(weekBack.x).toBeGreaterThanOrEqual(weekBounds.x + weekBounds.width);
    expect(previousWeek.x).toBeGreaterThanOrEqual(weekBack.x + weekBack.width);
  });
}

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
  await expect(d.locator('#history-activity-title')).toHaveText('Completed · 4 items');
  await expect(d.locator('.history-completed-module')).not.toHaveAttribute('open', '');
  await d.locator('#history-activity-title').click();
  const practice = d.locator('summary').filter({ hasText: /^Practice · 2 items$/ });
  await expect(practice).toHaveCount(1);
  await expect(d.getByText('First routine', { exact: true })).toBeHidden();
  await practice.click();
  await expect(d.getByText('First routine', { exact: true })).toBeVisible();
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
test('busy past dates group items by their saved board and recoverable card, with item-only counts', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#home');
  await page.evaluate(`
    const old = dailyEntry('2026-12-01');
    const grocery = state.pinboard.cards.find(card => card.id === 'groceries');
    grocery.title = 'Groceries';
    const items = (amount, label, area, id) => Array.from({length:amount}, (_, n) => ({
      id: id(n), text: label + ' ' + n, area,
    }));
    old.tasks = [
      ...items(12, 'Grocery', 'Pinboard', n => taskLogId('area-task', '#pinboard', grocery.id, 'g' + n)),
      ...items(9, 'Errand', 'Pinboard', n => 'old-pin-' + n),
      ...items(15, 'Acting item', 'Acting', n => 'old-acting-' + n),
      ...items(11, 'Home item', 'Home', n => 'old-home-' + n),
    ];
    old.tasks.push({...old.tasks[0]});
    save();
  `);
  const before = await stored(page);
  await page.locator('[data-open-daily-history]').click();
  const d = history(page);
  await d.locator('[data-history-day="2026-12-01"]').click();
  await expect(d.locator('#history-activity-title')).toHaveText('Completed · 47 items');
  await d.locator('#history-activity-title').click();
  const pinboard = d.locator('summary').filter({ hasText: /^Pinboard · 21 items$/ });
  const grocery = d.locator('summary').filter({ hasText: /^Groceries · 12 items$/ });
  await expect(grocery).toBeHidden();
  await expect(d.getByText('Grocery 0', { exact: true })).toBeHidden();
  await pinboard.click();
  await expect(grocery).toBeVisible();
  await expect(d.getByText('Errand 0', { exact: true })).toBeVisible();
  await grocery.click();
  await expect(d.getByText('Grocery 0', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual(before);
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
test('Log edits update React markers without replacing the date draft or closing legacy settings', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-11-01');
  await d.locator('.history-manage summary').click();
  const manager = d.locator('.history-manage');
  await d.locator('[data-history-note]').evaluate((el) => ((window as any).historyNoteNode = el));
  await d.locator('[data-history-note]').fill('  Raw daily note  ');
  await d.locator('[data-history-check-row="voice-work"] > summary').click();
  await d.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  await d.locator('[data-history-input="spanish-speaking"]').fill('0');
  await expect(d.locator('[data-history-date]')).toHaveValue('2026-11-01');
  await expect(manager).toHaveAttribute('open', '');
  expect(
    await d.locator('[data-history-note]').evaluate((el) => el === (window as any).historyNoteNode),
  ).toBe(true);
  await d.getByRole('button', { name: 'Close daily history' }).click();
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(d.locator('[data-history-note]')).toHaveValue('  Raw daily note  ');
  await d.locator('[data-history-check-row="voice-work"] > summary').click();
  await expect(d.getByRole('button', { name: 'No · Voice work', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(d.locator('[data-history-input="spanish-speaking"]')).toHaveValue('0');
  await d.locator('.history-jump summary').click();
  await d.locator('[data-history-date]').fill('2026-11-28');
  await d.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(d.locator('[data-history-empty]')).toBeVisible();
  await d.getByRole('button', { name: 'Show unlogged' }).click();
  await d.locator('[data-history-check-row="voice-work"] > summary').click();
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
    incoming.dayHistory['2026-12-02'].note = 'Note from the other tab';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await expect(d.locator('[data-history-date]')).toHaveValue('2026-11-01');
  await expect(d.locator('.history-intention')).toContainText('Remote intention');
  await expect(d.locator('[data-history-note]')).toHaveValue('Note from the other tab');
  await page.evaluate((key) => {
    const note = document.querySelector<HTMLTextAreaElement>('[data-history-note]')!;
    note.value = 'Draft from the previous workspace';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.dayHistory['2026-12-02'].note = 'Restored note';
    incoming.restoreId = 'replacement-workspace';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await page.evaluate(
    (target) => window.hqBridge.historyViewAction(target, { historyDay: '2026-12-01' }),
    target,
  );
  await expect(d).toBeHidden();
  const opener = page.locator('[data-open-daily-history]');
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(d.locator('.history-calendar-label')).toHaveText('Today · Wed, Dec 2');
  await expect(d.locator('.history-intention')).toContainText('Remote intention');
  await expect(d.locator('[data-history-note]')).toHaveValue('Restored note');
  expect((await stored(page)).dayHistory['2026-12-02'].note).toBe('Restored note');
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

test('Modular History saves highlights and links weekly and check-in records back to their day', async ({
  page,
}) => {
  await open(page);
  const d = history(page);
  const highlight = d.locator('.history-highlights');
  await highlight.getByRole('button', { name: 'Add highlight' }).click();
  await highlight.getByRole('textbox', { name: 'Highlight' }).fill('Finished the rehearsal.');
  await highlight.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(highlight).toContainText('Finished the rehearsal.');

  await d.locator('#history-activity-title').click();
  await d
    .locator('summary')
    .filter({ hasText: /^Practice · 2 items$/ })
    .click();
  await d.getByRole('button', { name: 'Highlight First routine', exact: true }).click();
  await expect(highlight).toContainText('First routine');
  await expect(d.getByRole('button', { name: 'Highlighted: First routine' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect((await stored(page)).dayHistory['2026-12-02'].highlights).toHaveLength(2);
  await highlight.getByRole('button', { name: 'Edit highlight: Finished the rehearsal.' }).click();
  await highlight.getByRole('textbox', { name: 'Highlight' }).fill('Finished the run-through.');
  await highlight.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(highlight).toContainText('Finished the run-through.');

  await d.getByRole('button', { name: 'Week', exact: true }).click();
  await expect(d.getByRole('region', { name: 'Weekly highlights' })).toContainText(
    'Finished the run-through.',
  );
  await d
    .getByRole('region', { name: 'Weekly check-ins' })
    .getByRole('button', { name: 'Voice work', exact: true })
    .click();
  const timeline = d.getByRole('list', { name: 'Past check-ins' });
  await expect(timeline).toContainText('No');
  await timeline.getByRole('button', { name: 'Tue, Dec 1' }).click();
  await expect(d.getByRole('button', { name: 'Day', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const check = d.locator('[data-history-check-row="voice-work"]');
  await expect(check).toHaveAttribute('open', '');
  await expect(check.getByRole('button', { name: 'No · Voice work' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(highlight).toContainText('Finished the run-through.');
  await highlight
    .getByRole('button', { name: 'Edit highlight: Finished the run-through.' })
    .click();
  await highlight.getByRole('button', { name: 'Remove highlight' }).click();
  await expect(highlight).not.toContainText('Finished the run-through.');
  await page.locator('#toast-undo').click();
  await expect(highlight).toContainText('Finished the run-through.');
});
