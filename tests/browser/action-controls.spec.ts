import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const source = (page: Page, id = 'submit') =>
  page
    .locator('[data-react-header][data-owner="sandbox-example"][data-card="tasks"]')
    .locator('..')
    .locator(`[data-task-row][data-id="${id}"]`);
const popover = (page: Page) => page.getByRole('dialog', { name: 'Change due date', exact: true });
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
  const entry = Object.values(fixture.dayHistory).find((entry: any) => entry.plan) as any;
  fixture.dayHistory['2026-12-02'] = {
    routines: [],
    tasks: [],
    inputs: {},
    plan: structuredClone(entry.plan),
  };
  fixture.areas[0].tasks[0].dueDate = '2026-12-02';
  fixture.dayHistory['2026-12-02'].plan.priorities.push({
    id: 'standalone-test',
    text: 'Standalone priority',
    area: '',
    status: 'pending',
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('quick date fields save, reload and clear with source and pin focus', async ({ page }) => {
  await page.goto('/#home');
  const row = source(page);
  await row.locator('[data-task-date-trigger]').click();
  await expect(popover(page)).toHaveAttribute('data-react-quick-date', '');
  const date = popover(page).getByLabel('Due date', { exact: true });
  await expect(date).toBeFocused();
  await date.fill('2026-12-04');
  await popover(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(row.locator('[data-task-date-trigger]')).toBeFocused();
  expect((await stored(page)).areas[0].tasks[0].dueDate).toBe('2026-12-04');
  await page.reload();
  await source(page).locator('[data-task-date-trigger]').click();
  await expect(popover(page).getByLabel('Due date', { exact: true })).toHaveValue('2026-12-04');
  await popover(page).getByRole('button', { name: 'Clear date', exact: true }).click();
  await expect(source(page).locator('[data-inline-task-details]')).toBeFocused();
  expect((await stored(page)).areas[0].tasks[0].dueDate).toBeUndefined();
  await page.goto('/#sandbox-example');
  await expect(source(page).locator('[data-task-date-trigger]')).toHaveCount(0);
});

test('quick date dismissal cancels drafts on Escape, outside click and route replacement', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  for (const dismissal of ['escape', 'outside', 'route']) {
    await source(page).locator('[data-task-date-trigger]').click();
    await popover(page).getByLabel('Due date', { exact: true }).fill('2027-01-03');
    if (dismissal === 'escape') await page.keyboard.press('Escape');
    else if (dismissal === 'outside') await page.locator('h1').click();
    else
      await page.evaluate(() => {
        location.hash = '#home';
      });
    await expect(page.locator('[data-react-quick-date]')).toHaveCount(0);
    expect((await stored(page)).areas[0].tasks).toEqual(before.areas[0].tasks);
  }
});

test('Focus toggle uses one source link and keyboard removal undo preserves later completion', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const pick = source(page, 'call').getByRole('button', {
    name: 'Focus for today: Call the rehearsal space',
    exact: true,
  });
  await expect(pick).toHaveAttribute('data-react-action-button', '');
  await source(page, 'call').hover();
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'true');
  expect(
    (await stored(page)).dayHistory['2026-12-02'].plan.priorities.filter(
      (p: any) => p.source?.id === 'call',
    ),
  ).toHaveLength(1);
  await source(page, 'call').hover();
  await pick.click();
  await expect(pick).toHaveAttribute('aria-pressed', 'false');
  await source(page, 'call').hover();
  await pick.click();
  await page.goto('/#home');
  const remove = page.locator('.focus-panel').getByRole('button', {
    name: 'Remove from Today’s Focus: Call the rehearsal space',
    exact: true,
  });
  await remove.focus();
  await remove.press('Enter');
  const undo = page.locator('#toast-undo');
  await expect(undo).toBeFocused();
  await source(page, 'call').getByRole('checkbox').click();
  await undo.click();
  await expect(
    page
      .locator('.focus-panel')
      .getByRole('checkbox', { name: 'Complete Call the rehearsal space', exact: true }),
  ).toBeChecked();
  expect(
    (await stored(page)).dayHistory['2026-12-02'].plan.priorities.filter(
      (p: any) => p.source?.id === 'call',
    ),
  ).toHaveLength(1);
  await page.reload();
  await expect(remove).toBeVisible();
});

test('Focus standalone removal and details handoff keep native editors source-bound', async ({
  page,
}) => {
  await page.goto('/#home');
  const focus = page.locator('.focus-panel');
  await focus.locator('[data-task-row="focus"]').hover();
  await focus
    .getByRole('button', { name: 'Remove from Today’s Focus: Standalone priority', exact: true })
    .click();
  await expect(
    focus.getByRole('checkbox', { name: 'Complete Standalone priority', exact: true }),
  ).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(
    focus.getByRole('checkbox', { name: 'Complete Standalone priority', exact: true }),
  ).toBeVisible();
  await focus.locator('[data-task-row="area-task"]').hover();
  await focus
    .getByRole('button', {
      name: 'Task details for Review the self-tape and send the strongest take',
      exact: true,
    })
    .click();
  await page.locator('#fields [name="taskText"]').fill('Edited from Focus');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(source(page).locator('.task-row-title')).toHaveText('Edited from Focus');
  await page.goto('/#sandbox-example');
  await page.locator('[data-task-row="routine"]').first().hover();
  await page
    .getByRole('button', { name: 'Step details for Warm up voice and speech', exact: true })
    .click();
  await expect(page.locator('#fields [name="taskText"]')).toHaveValue('Warm up voice and speech');
  await page.keyboard.press('Escape');
  await page.goto('/#relationships/person/sample-person');
  await page.locator('[data-task-row]').first().hover();
  await page
    .getByRole('button', { name: 'Task details for Confirm next week’s rehearsal', exact: true })
    .click();
  await expect(page.locator('#fields [name="taskText"]')).toHaveValue(
    'Confirm next week’s rehearsal',
  );
});

test('quick date changes reach other tabs and quota failure preserves exportable changes', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await other.goto('/#home');
  await source(page).locator('[data-task-date-trigger]').click();
  await popover(page).getByLabel('Due date', { exact: true }).fill('2026-12-05');
  await popover(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(source(other).locator('time[datetime="2026-12-05"]')).toBeVisible();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('Synthetic quota', 'QuotaExceededError');
    };
  });
  await source(page).locator('[data-task-date-trigger]').click();
  await popover(page).getByRole('button', { name: 'Clear date', exact: true }).click();
  expect((await stored(page)).areas[0].tasks[0].dueDate).toBe('2026-12-05');
  await expect(source(page).locator('[data-task-date-trigger]')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.locator('#sidebar-backups summary').click();
  await page.locator('#export').click();
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk.toString();
  expect(JSON.parse(text).data.areas[0].tasks[0].dueDate).toBeUndefined();
});

test('Sandbox date and Focus edits leave saved workspace untouched', async ({ page }) => {
  await page.goto('/?sandbox-preview=tasks#sandbox-example');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await source(page).locator('[data-task-date-trigger]').click();
  await popover(page).getByRole('button', { name: 'Clear date', exact: true }).click();
  await source(page, 'call').hover();
  await source(page, 'call')
    .getByRole('button', { name: 'Focus for today: Call the rehearsal space', exact: true })
    .click();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await page.reload();
  await expect(source(page).locator('[data-task-date-trigger]')).toBeVisible();
});
