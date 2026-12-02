import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const row = (page: Page, id = 'solo') => page.locator(`.focus-priority[data-reorder-item="${id}"]`);
const save = (page: Page) =>
  page.getByRole('button', { name: 'Save changes', exact: true }).click();
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  const entry = Object.values(fixture.dayHistory).find((e: any) => e.plan) as any;
  fixture.dayHistory['2026-12-02'] = {
    routines: [],
    tasks: [],
    inputs: {},
    plan: structuredClone(entry.plan),
  };
  const priorities = fixture.dayHistory['2026-12-02'].plan.priorities;
  priorities[0].cue = 'After lunch';
  priorities[0].short = 'Read one paragraph';
  priorities.push(
    {
      id: 'solo',
      text: 'Standalone priority',
      area: '',
      status: 'pending',
      notes: 'Original note',
      links: [{ name: 'Local note', url: 'obsidian://open?vault=Example&file=Scene' }],
    },
    {
      id: 'missing',
      text: 'Missing task',
      area: '',
      status: 'pending',
      source: { type: 'area-task', area: 'missing', card: 'tasks', id: 'lost' },
    },
    {
      id: 'future',
      text: 'Tomorrow task',
      area: '',
      status: 'pending',
      source: { type: 'area-task', area: 'sandbox-example', card: 'tasks', id: 'future' },
    },
  );
  fixture.areas[0].tasks.push({
    id: 'future',
    text: 'Tomorrow task',
    schedule: { repeat: 'weekly', days: [4] },
  });
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});

test('Focus composes once and preserves short versions, unavailable sources and completion', async ({
  page,
}) => {
  await page.goto('/#home');
  const linked = row(page, 'sample-focus');
  await expect(linked).toHaveAttribute('data-react-action-row', '');
  await expect(linked.locator('[data-react-completion]')).toHaveCount(1);
  await expect(linked.locator('[data-react-action-text]')).toHaveCount(1);
  await expect(linked.getByText('After lunch', { exact: true })).toBeVisible();
  await linked.locator('summary').click();
  await linked.getByRole('button', { name: 'Mark short version done' }).click();
  await expect(linked.locator('summary')).toHaveText('Short version done');
  expect((await stored(page)).areas[0].tasks[0].done).toBe(false);
  await linked.locator('summary').click();
  await linked.getByRole('button', { name: 'Reopen short version' }).click();
  await expect(linked.locator('summary')).toHaveText('Short version');
  await expect(row(page, 'missing').getByRole('checkbox')).toBeDisabled();
  await expect(row(page, 'missing')).toContainText('Original task unavailable');
  await expect(row(page, 'future').getByRole('checkbox')).toBeDisabled();
  await expect(row(page, 'future')).toContainText('Scheduled for another day');
  await linked.getByRole('checkbox').check();
  await expect(linked.locator('[data-today-short]')).toHaveCount(0);
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.filter(
      (t: any) => t.text === 'Review the self-tape and send the strongest take',
    ),
  ).toHaveLength(1);
  await page.reload();
  await expect(linked.getByRole('checkbox')).toBeChecked();
});

test('standalone Focus editor retains validation, links, cancel, reload and missing-source editing', async ({
  page,
}) => {
  await page.goto('/#home');
  await row(page).locator('.task-row-title').click();
  const fields = page.locator('#fields');
  await expect(fields).toHaveAttribute('data-react-focus-editor', '');
  await expect(fields.locator('[name="taskText"]')).toBeFocused();
  await fields.locator('[name="taskText"]').fill('Discarded');
  await page.keyboard.press('Escape');
  await expect(row(page).locator('.task-row-title')).toHaveText('Standalone priority');
  await row(page).locator('.task-row-title').click();
  await fields.locator('[name="taskText"]').fill('  Revised focus  ');
  await fields.locator('[name="taskNotes"]').fill('One line\nAnother line');
  await fields.locator('[data-add-task-link]').click();
  const link = fields.locator('[data-task-link]').last();
  await expect(link.locator('[data-task-link-name]')).toBeFocused();
  await link.locator('[data-task-link-name]').fill('Reference');
  await link.locator('[data-task-link-url]').fill('javascript:bad');
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  await expect(link.locator('[data-task-link-url]')).toBeFocused();
  expect(
    (await stored(page)).dayHistory['2026-12-02'].plan.priorities.find((p: any) => p.id === 'solo')
      .text,
  ).toBe('Standalone priority');
  await link.locator('[data-task-link-url]').fill('https://example.com/reference');
  await save(page);
  await expect(row(page).locator('.task-row-title')).toHaveText('Revised focus');
  await expect(row(page).getByRole('link', { name: 'Reference' })).toHaveAttribute(
    'rel',
    'noopener noreferrer',
  );
  await expect(row(page).getByRole('link', { name: 'Local note' })).not.toHaveAttribute('target');
  await page.reload();
  await expect(row(page).locator('.task-note-preview')).toHaveText('One line Another line');
  await row(page, 'missing').locator('.task-row-title').click();
  await fields.locator('[name="taskText"]').fill('Retained snapshot');
  await save(page);
  await expect(row(page, 'missing').getByRole('checkbox')).toBeDisabled();
  await expect(row(page, 'missing').locator('.task-row-title')).toHaveText('Retained snapshot');
});

test('Focus editor survives board updates, preserves later notes and rejects a restored workspace', async ({
  page,
}) => {
  await page.goto('/#home');
  await row(page).locator('.task-row-title').click();
  const fields = page.locator('#fields');
  await fields.locator('[name="taskText"]').fill('Draft survives');
  await page.evaluate(
    "todayPlan().priorities.find(p=>p.id==='solo').notes='Later shared note';save();render();",
  );
  await expect(fields.locator('[name="taskText"]')).toHaveValue('Draft survives');
  await save(page);
  await expect(row(page).locator('.task-note-preview')).toHaveText('Later shared note');
  await row(page).locator('.task-row-title').click();
  await fields.locator('[name="taskText"]').fill('Stale draft');
  await page.evaluate("state.restoreId='restored';save();render();");
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  expect(
    (await stored(page)).dayHistory['2026-12-02'].plan.priorities.find((p: any) => p.id === 'solo')
      .text,
  ).toBe('Draft survives');
  await page.keyboard.press('Escape');
});

test('Focus row drag cancels or persists without opening the standalone editor', async ({
  page,
}) => {
  await page.goto('/#home');
  const first = row(page, 'sample-focus'),
    second = row(page);
  async function begin() {
    await second.scrollIntoViewIfNeeded();
    const a = (await first.locator('.task-row-title').boundingBox())!,
      b = (await second.boundingBox())!;
    await page.mouse.move(a.x + 10, a.y + a.height / 2);
    await page.mouse.down();
    await expect(first).toHaveClass(/reorder-dragging/);
    await page.mouse.move(b.x + 60, b.y + b.height * 0.8, { steps: 5 });
  }
  await begin();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await stored(page)).dayHistory['2026-12-02'].plan.priorities[0].id).toBe('sample-focus');
  await begin();
  await page.mouse.up();
  expect((await stored(page)).dayHistory['2026-12-02'].plan.priorities[0].id).toBe('solo');
  await expect(page.locator('#editor')).not.toBeVisible();
  await page.reload();
  await expect(page.locator('.focus-priority').first()).toHaveAttribute(
    'data-reorder-item',
    'solo',
  );
});

test('Focus routine Reading and music updates retain drafts and the saved occurrence', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(`const step=state.areas[0].routine[0];step.readingRotation={areaId:'sandbox-example',cardId:'reading'};
    step.spotify='spotify:album:4LH4d3cOWNNsVw41Gqt2kv';step.spotifyProgress={track:'spotify:track:0000000000000000000001',position:30000,duration:180000,title:'Focus soundtrack',albumTrack:1,albumTotal:3};
    getTodayPlan().priorities.push({id:'routine-focus',text:step.text,area:'',status:'pending',source:{type:'routine',area:'sandbox-example',card:'routine',id:step.id,occurrence:day()}});save();render();`);
  const routine = row(page, 'routine-focus');
  await expect(routine.locator('[data-routine-reading]')).toBeVisible();
  await expect(routine.locator('[data-listening-track]')).toContainText('Focus soundtrack');
  await routine.locator('[data-task-field="text"] button').click();
  const draft = routine.locator('[data-task-field="text"] textarea');
  await draft.fill('Retained routine draft');
  await page.evaluate(
    `state.areas[0].routine[0].spotifyProgress.position=90000;window.hqBridge.notifyActionMusic();`,
  );
  await expect(draft).toHaveValue('Retained routine draft');
  await expect(routine.locator('progress')).toHaveAttribute('value', '90000');
  await draft.press('Enter');
  await routine.getByRole('checkbox').check();
  const completed = await stored(page);
  expect(completed.completions['2026-12-02']).toContain(completed.areas[0].routine[0].id);
  expect((await stored(page)).areas[0].routine[0].routineReadingPick.date).toBe('2026-12-02');
  await page.reload();
  await expect(routine.getByRole('checkbox')).toBeChecked();
});

test('Focus edits follow cross-tab updates and remain exportable after quota failure', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.dayHistory['2026-12-02'].plan.priorities.find((p: any) => p.id === 'solo').text =
      'Other tab';
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(data) }));
  }, key);
  await expect(row(page).locator('.task-row-title')).toHaveText('Other tab');
  await row(page).locator('.task-row-title').click();
  await page.locator('[name="taskText"]').fill('Unsaved but retained');
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await save(page);
  await expect(row(page).locator('.task-row-title')).toHaveText('Unsaved but retained');
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const exported = await download;
  const stream = await exported.createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk;
  expect(
    JSON.parse(text).data.dayHistory['2026-12-02'].plan.priorities.find((p: any) => p.id === 'solo')
      .text,
  ).toBe('Unsaved but retained');
  expect(
    (await stored(page)).dayHistory['2026-12-02'].plan.priorities.find((p: any) => p.id === 'solo')
      .text,
  ).toBe('Other tab');
});
