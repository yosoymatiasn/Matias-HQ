import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { serializeHqBackup, workspaceStorageKey } from '../../src/persistence/workspace-storage';
import type { WorkspaceV1 } from '../../src/persistence/workspace-v1';

const require = createRequire(import.meta.url);
const { duplicateRoutineFixture } = require('../helpers/fixtures.cjs');
const date = '2026-12-02';
const areaId = 'sandbox-example';

const stored = (page: Page): Promise<WorkspaceV1> =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), workspaceStorageKey);
const row = (page: Page, card: string) =>
  page
    .locator(`[data-reorder-list="routine"][data-reorder-card="${card}"] [data-task-row]`)
    .filter({ hasText: 'Same step' });

test.use({ timezoneId: 'America/New_York' });

test('restored routine steps with identical labels check off, undo, and move independently', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.setFixedTime(new Date(`${date}T17:00:00Z`));
  await page.goto('/#home');
  const fixture = duplicateRoutineFixture() as WorkspaceV1;
  await page.locator('#file').setInputFiles({
    name: 'v1-duplicate-routines.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serializeHqBackup(fixture)),
  });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await page.goto('/#sandbox-example/tab/work');

  const first = row(page, 'routine-a');
  const second = row(page, 'routine-b');
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  const firstCheck = first.getByRole('checkbox');
  const secondCheck = second.getByRole('checkbox');
  await firstCheck.check();
  await expect(secondCheck).not.toBeChecked();
  await secondCheck.check();
  await expect(firstCheck).toBeChecked();
  await page.reload();
  await expect(firstCheck).toBeChecked();
  await expect(secondCheck).toBeChecked();

  const reopened = await stored(page);
  const saved = reopened.dayHistory![date];
  expect(saved.routines.map(({ completionSource }) => completionSource?.cardId)).toEqual([
    'routine-a',
    'routine-b',
  ]);
  const [firstId, secondId] = saved.routines.map(({ id }) => id);
  expect(firstId).not.toBe(secondId);
  await page.locator('[data-open-daily-history]').click();
  await expect(page.locator('#history-activity-title')).toHaveText('Completed · 2 items');
  await page.getByRole('button', { name: 'Close daily history' }).click();

  // The existing step removal Undo restores that step, its checked state and its Focus link.
  for (const step of [first, second]) {
    await step.hover();
    await step.getByRole('button', { name: 'Step details for Same step' }).click();
    await page.getByRole('button', { name: 'Delete step', exact: true }).click();
    await expect(step).toHaveCount(0);
    await page.locator('#toast-undo').click();
    await expect(step.getByRole('checkbox')).toBeChecked();
  }
  expect((await stored(page)).dayHistory![date].routines).toEqual(saved.routines);
  await secondCheck.uncheck();
  await expect(firstCheck).toBeChecked();
  expect((await stored(page)).dayHistory![date].routines.map(({ id }) => id)).toEqual([firstId]);
  await secondCheck.check();
  await firstCheck.uncheck();
  await expect(secondCheck).toBeChecked();
  expect((await stored(page)).dayHistory![date].routines.map(({ id }) => id)).toEqual([secondId]);

  const header = page.locator(`[data-react-header][data-owner="${areaId}"][data-card="routine-a"]`);
  await header.hover();
  await header.getByRole('button', { name: 'Options for Same routine' }).click();
  await page.getByRole('combobox', { name: 'Move to', exact: true }).selectOption('#pinboard');
  await page.getByRole('button', { name: 'Move card', exact: true }).click();
  await expect(first).toHaveCount(0);
  await expect(secondCheck).toBeChecked();

  await page.goto('/#home');
  const focusCheck = page.locator('[data-focus-panel]').getByRole('checkbox', {
    name: 'Complete Same step',
    exact: true,
  });
  await focusCheck.check();
  await page.goto('/#pinboard');
  await page.reload();
  await expect(firstCheck).toBeChecked();
  const moved = (await stored(page)).dayHistory![date];
  expect(moved.plan!.priorities.find(({ id }) => id === 'exact-focus')?.source).toMatchObject({
    area: '#pinboard',
    card: 'routine-a',
    id: firstId,
  });
  expect(moved.routines.map(({ id, completionSource }) => [id, completionSource?.boardId])).toEqual(
    [
      [secondId, areaId],
      [firstId, '#pinboard'],
    ],
  );
});
