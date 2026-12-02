import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const routine = (data: any) => data.areas[0].cards.find((c: any) => c.id === 'routine');
const panel = (page: Page) =>
  page.locator('[data-dashboard-routine="sandbox-example"][data-routine-card="routine"]');
const open = async (page: Page) => {
  const button = panel(page).getByRole('button', { name: /^Dashboard schedule for/ });
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-routine-schedule', '');
};
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T06:00:00Z'));
  const fixture = migrationFixture();
  Object.assign(routine(fixture), {
    dashboardRoutine: { mode: 'always' },
    routineResetAt: '04:00',
  });
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});

test('standalone routine schedule validates native time commits, retains fields and overnight completion on reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(page.locator('#edit-title')).toBeFocused();
  await expect(page.locator('#edit-form [type="submit"]')).not.toBeVisible();
  await page.locator('[name="routineMode"]').selectOption('window');
  await expect(page.locator('[data-routine-window-error]')).not.toBeEmpty();
  await page.locator('[name="routineStart"]').fill('22:00');
  await page.locator('[name="routineEnd"]').fill('22:00');
  await page.locator('[name="routineEnd"]').press('Tab');
  expect(routine(await stored(page)).dashboardRoutine).toEqual({ mode: 'always' });
  // Typing alone must not commit a partial time. The original fields save on native change.
  await page.locator('[name="routineEnd"]').evaluate((el: HTMLInputElement) => {
    el.value = '03:00';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dataset.retained = 'yes';
  });
  expect(routine(await stored(page)).dashboardRoutine).toEqual({ mode: 'always' });
  await page.locator('[name="routineEnd"]').dispatchEvent('change');
  await expect(page.locator('[data-routine-window-error]')).toBeEmpty();
  await expect(page.locator('[name="routineEnd"]')).toHaveAttribute('data-retained', 'yes');
  expect(routine(await stored(page)).dashboardRoutine).toEqual({
    mode: 'window',
    start: '22:00',
    end: '03:00',
  });
  expect(routine(await stored(page)).routineResetAt).toBeUndefined();
  await page.locator('#cancel').click();
  await expect(panel(page).getByRole('button', { name: /^Dashboard schedule for/ })).toBeFocused();
  await panel(page).locator('input[type="checkbox"]').first().check();
  const data = await stored(page);
  expect(data.completions['2026-12-01']).toContain(data.areas[0].routine[0].id);
  await page.reload();
  await expect(panel(page).locator('input[type="checkbox"]').first()).toBeChecked();
  await open(page);
  await expect(page.locator('[name="routineStart"]')).toHaveValue('22:00');
  await expect(page.locator('[name="routineEnd"]')).toHaveValue('03:00');
});

test('routine schedule groups visibility changes into undo while retaining later source contents', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = routine(await stored(page));
  await open(page);
  await page.locator('[name="routineMode"]').selectOption('off');
  await expect(panel(page)).toHaveCount(0);
  await page.evaluate("state.areas[0].routine[0].text='Later routine content';save();render();");
  await expect(page.locator('#fields')).toHaveAttribute('data-react-routine-schedule', '');
  await page.locator('[name="routineMode"]').selectOption('always');
  await page.locator('[name="routineMode"]').selectOption('off');
  await page.keyboard.press('Escape');
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-routine-schedule');
  await page.locator('#toast-undo').click();
  expect(routine(await stored(page))).toEqual(before);
  expect((await stored(page)).areas[0].routine[0].text).toBe('Later routine content');
  await expect(panel(page)).toBeVisible();
  await page.reload();
  await expect(panel(page)).toBeVisible();
});

test('routine schedule closes on cross-tab updates and rejects replaced-workspace edits', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.locator('[name="routineMode"]').selectOption('window');
  await page.locator('[name="routineStart"]').fill('22:00');
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.areas[0].routine[0].text = 'Remote routine content';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  // Live settings deliberately close on any incoming workspace, matching the native editor.
  await expect(page.locator('#editor')).not.toBeVisible();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-routine-schedule');
  expect(routine(await stored(page)).dashboardRoutine).toEqual({ mode: 'always' });
  expect((await stored(page)).areas[0].routine[0].text).toBe('Remote routine content');
  await open(page);
  await page.locator('[name="routineMode"]').selectOption('window');
  await page.locator('[name="routineStart"]').fill('22:00');
  await page.locator('[name="routineEnd"]').fill('03:00');
  await page.locator('[name="routineEnd"]').press('Tab');
  expect(routine(await stored(page)).dashboardRoutine.mode).toBe('window');
  // A replacement outside the storage-event path must also invalidate old commands.
  await page.evaluate("state.restoreId='replacement';save();render();");
  const before = await stored(page);
  await page.locator('[name="routineMode"]').selectOption('off');
  expect(await stored(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-routine-schedule');
});

test('routine schedule quota failures remain exportable and native dialog replacement removes its root', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  const before = await stored(page);
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await page.locator('[name="routineMode"]').selectOption('off');
  expect(await stored(page)).toEqual(before);
  await page.locator('#cancel').click();
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk;
  expect(routine(JSON.parse(text).data).dashboardRoutine).toEqual({ mode: 'off' });
  await page.reload();
  await open(page);
  await page.evaluate("portalEditor('Replacement','<p>Another editor</p>',null)");
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-routine-schedule');
  await expect(page.locator('[name="routineMode"]')).toHaveCount(0);
  await expect(page.locator('#fields')).toHaveText('Another editor');
});
