import { expect, test } from '@playwright/test';
import type { Page, Locator } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const sourceRow = (page: Page) =>
  page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"]')
    .locator('..')
    .first()
    .locator('[data-task-row]')
    .first();
async function edit(row: Locator, field: 'text' | 'notes' = 'text') {
  await expect(row.locator('[data-react-action-text]')).toHaveCount(1);
  const editor = row.locator(`[data-task-field="${field}"]`);
  await editor.locator('button').click();
  await expect(editor.locator('textarea')).toBeFocused();
  return editor.locator('textarea');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  const fixture = migrationFixture();
  fixture.dashboard.cards.push({
    id: 'tasks-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'tasks',
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('inline action title validates, cancels, commits on blur and preserves focus/reload', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const row = sourceRow(page);
  const original = await row.locator('.task-row-title').textContent();
  let input = await edit(row);
  await input.fill('');
  await input.press('Enter');
  await expect(row.locator('.task-row-title')).toHaveText(original!);
  input = await edit(row);
  await input.fill('Discard');
  await input.press('Escape');
  await expect(row.locator('.task-row-title')).toHaveText(original!);
  await expect(row.locator('.task-row-title')).toBeFocused();
  input = await edit(row);
  await input.fill('  Revised\nscene  ');
  await input.press('Enter');
  await expect(row.locator('.task-row-title')).toHaveText('Revised scene');
  await expect(row.getByRole('checkbox')).toHaveAttribute('aria-label', 'Complete Revised scene');
  await expect(row.locator('[data-inline-task-details]')).toHaveAttribute(
    'aria-label',
    'Task details for Revised scene',
  );
  input = await edit(row);
  await input.fill('Saved on blur');
  await page.locator('h1').click();
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Saved on blur');
  await page.reload();
  await expect(sourceRow(page).locator('.task-row-title')).toHaveText('Saved on blur');
});

test('notes retain multiline editing, cancel, save and clearing with title focus', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const row = sourceRow(page);
  const original = (await stored(page)).areas[0].tasks[0].notes;
  let input = await edit(row, 'notes');
  await input.fill('Line one');
  await input.press('Enter');
  await input.press('End');
  await input.type('Line two');
  await expect(input).toBeVisible();
  await input.press('Escape');
  expect((await stored(page)).areas[0].tasks[0].notes).toBe(original);
  input = await edit(row, 'notes');
  await input.fill('Line one\nLine two');
  await input.press('Control+Enter');
  await expect(row.locator('.task-note-preview')).toHaveText('Line one Line two');
  input = await edit(row, 'notes');
  await input.fill('');
  await input.press('Control+Enter');
  await expect(row.locator('.task-note-preview')).not.toBeVisible();
  await expect(row.locator('.task-row-title')).toBeFocused();
  expect((await stored(page)).areas[0].tasks[0].notes).toBeUndefined();
});

test('edits agree across source, Focus, Upcoming and pin while completion reaches History', async ({
  page,
}) => {
  await page.goto('/#home');
  const row = page
    .locator('[data-task-row="area-task"][data-area="sandbox-example"][data-card="tasks"]')
    .first();
  const id = await row.getAttribute('data-id');
  const input = await edit(row);
  await input.fill('Shared edited action');
  await input.press('Enter');
  const copies = page.locator(`[data-task-row="area-task"][data-id="${id}"]`);
  expect(await copies.count()).toBeGreaterThanOrEqual(2);
  for (const copy of await copies.all())
    await expect(copy.locator('.task-row-title')).toHaveText('Shared edited action');
  await page.goto('/#sandbox-example');
  await expect(
    page
      .locator('.upcoming-task-list')
      .getByRole('button', { name: 'Edit title of Shared edited action', exact: true }),
  ).toBeVisible();
  await sourceRow(page).getByRole('checkbox').click();
  await page.locator('[data-open-daily-history]').click();
  await expect(page.locator('#daily-history-dialog')).toContainText('Shared edited action');
  await page.keyboard.press('Escape');
  await page.goto('/#sandbox-example');
  await page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"]')
    .locator('..')
    .locator('.completed-tasks summary')
    .click();
  await expect(
    page.getByRole('checkbox', { name: 'Complete Shared edited action', exact: true }).first(),
  ).toBeChecked();
});

test('routine text edits preserve occurrence, Reading and completion data', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const before = (await stored(page)).areas[0].routine;
  const row = page.locator('[data-task-row="routine"]').first();
  const input = await edit(row);
  await input.fill('Gentle warmup');
  await input.press('Enter');
  const after = (await stored(page)).areas[0].routine;
  expect(after).toEqual(
    before.map((item: any, index: number) => (index ? item : { ...item, text: 'Gentle warmup' })),
  );
  await row.getByRole('checkbox').click();
  await page.reload();
  await expect(
    page.getByRole('checkbox', { name: 'Complete Gentle warmup', exact: true }).first(),
  ).toBeChecked();
});

test('pending edits flush before route replacement and pagehide', async ({ page }) => {
  await page.goto('/#sandbox-example');
  let input = await edit(sourceRow(page));
  await input.fill('Route flush');
  await page.evaluate(() => {
    location.hash = '#home';
  });
  await expect(page.locator('[data-dashboard-clock]')).toHaveCount(1);
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Route flush');
  await page.goto('/#sandbox-example');
  input = await edit(sourceRow(page));
  await input.fill('Page exit flush');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Page exit flush');
});

test('cross-tab source replacement updates text and quota failure keeps edits exportable', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  const other = await context.newPage();
  await other.goto('/#sandbox-example');
  const input = await edit(sourceRow(other));
  await input.fill('Other tab edit');
  await input.press('Enter');
  await expect(sourceRow(page).locator('.task-row-title')).toHaveText('Other tab edit');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Synthetic quota', 'QuotaExceededError');
    };
  });
  const local = await edit(sourceRow(page));
  await local.fill('Unsaved in memory');
  await local.press('Enter');
  await expect(sourceRow(page).locator('.task-row-title')).toHaveText('Unsaved in memory');
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Other tab edit');
  const download = page.waitForEvent('download');
  await page.locator('#sidebar-backups summary').click();
  await page.locator('#export').click();
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk.toString();
  expect(JSON.parse(text).data.areas[0].tasks[0].text).toBe('Unsaved in memory');
});

test('composition and editor handoff retain a single draft and native details/quick dates', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const row = sourceRow(page);
  const input = await edit(row);
  await input.fill('Composed title');
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(input).toBeVisible();
  await row.locator('[data-task-field="notes"] button').click();
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Composed title');
  await row.locator('[data-task-field="notes"] textarea').fill('Native handoff note');
  await row.locator('[data-inline-task-details]').click();
  await expect(page.locator('#fields [name="taskText"]')).toHaveValue('Composed title');
  await expect(page.locator('#fields [name="taskNotes"]')).toHaveValue('Native handoff note');
  await page.locator('#fields [name="taskNotes"]').fill('Changed through details');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(sourceRow(page).locator('.task-note-preview')).toHaveText('Changed through details');
  await sourceRow(page).locator('[data-task-date-trigger]').click();
  await page.getByRole('button', { name: 'Clear date', exact: true }).click();
  await expect(sourceRow(page).locator('[data-task-date-trigger]')).toHaveCount(0);
  await expect(sourceRow(page).locator('[data-inline-task-details]')).toBeFocused();
});
