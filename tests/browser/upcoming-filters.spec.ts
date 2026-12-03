import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const fields = (page: Page) => page.locator('[data-react-upcoming-filters]');
async function open(page: Page) {
  const opener = page.locator('#dashboard-upcoming-settings');
  await opener.focus();
  await opener.press('Enter');
  await expect(fields(page)).toBeVisible();
  await expect(page.locator('#edit-title')).toBeFocused();
  await fields(page).locator('[data-upcoming-source-picker] > summary').click();
}
async function days(page: Page, n: number) {
  await fields(page)
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: n + ' days', exact: true }) })
    .click();
}
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript(
    ({ f, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(f));
    },
    { f: migrationFixture(), key },
  );
});
test('Standalone filters save immediately, retain controls across board refreshes and group undo with opener focus', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(page.locator('#edit-form [type="submit"]')).toBeHidden();
  await fields(page).evaluate((el) => (el.dataset.retained = 'yes'));
  await days(page, 14);
  await expect(fields(page)).toHaveAttribute('data-retained', 'yes');
  expect((await stored(page)).dashboard.upcoming.days).toBe(14);
  await days(page, 30);
  await page.evaluate("state.areas[0].tasks[0].text='Later task text';save();render();");
  await expect(fields(page)).toHaveAttribute('data-retained', 'yes');
  await page.locator('#cancel').click();
  await expect(page.locator('#dashboard-upcoming-settings')).toBeFocused();
  await page.locator('#toast-undo').click();
  expect((await stored(page)).dashboard.upcoming).toBeUndefined();
  expect((await stored(page)).areas[0].tasks[0].text).toBe('Later task text');
  await open(page);
  await days(page, 2);
  await page.keyboard.press('Escape');
  await expect(fields(page)).toHaveCount(0);
  await page.reload();
  expect((await stored(page)).dashboard.upcoming.days).toBe(2);
});
test('Standalone filters retain the last source, saved unavailable scopes/categories and keyboard focus', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "state.dashboard.upcoming={days:7,kinds:['tasks','nyc'],taskScopes:[['missing-area']],nycCategories:['missing-category']};save();render();",
  );
  await open(page);
  const tasks = fields(page).locator('[data-upcoming-source-kind="tasks"]');
  const nyc = fields(page).locator('[data-upcoming-source-kind="nyc"]');
  await tasks.locator('summary').click();
  await expect(
    tasks.getByRole('checkbox', { name: 'Saved task scope', exact: true }),
  ).toBeChecked();
  await nyc.locator('summary').click();
  await expect(
    nyc.getByRole('checkbox', { name: 'Unavailable category', exact: true }),
  ).toBeChecked();
  await nyc.locator('[data-remove-upcoming-source]').click();
  await expect(fields(page).locator('[data-upcoming-add-source]')).toBeFocused();
  await tasks.locator('[data-remove-upcoming-source]').click();
  await expect(fields(page).locator('[data-upcoming-error]')).toHaveText(
    'Add another source before removing this one.',
  );
  await tasks.getByRole('checkbox', { name: 'All HQ', exact: true }).check();
  await expect(tasks.getByRole('checkbox', { name: 'All HQ', exact: true })).toBeFocused();
  expect((await stored(page)).dashboard.upcoming.taskScopes).toEqual([]);
  await fields(page)
    .locator('[data-upcoming-add-source]')
    .selectOption(JSON.stringify(['nyc', []]));
  await expect(nyc.locator('summary')).toBeFocused();
  expect((await stored(page)).dashboard.upcoming.kinds).toEqual(['tasks', 'nyc']);
  await page.locator('#cancel').click();
  await page.reload();
  await open(page);
  await expect(fields(page).locator('[data-upcoming-summary]')).toContainText('All HQ');
});
test('Cross-tab updates close live filters, native replacement cleans up and quota failures stay exportable', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.dashboard.upcoming = { days: 14, kinds: ['tasks'], taskScopes: [], nycCategories: [] };
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(data) }));
  }, key);
  await expect(page.locator('#editor')).toBeHidden();
  await expect(fields(page)).toHaveCount(0);
  await open(page);
  await expect(fields(page).getByRole('radio', { name: '14 days', exact: true })).toBeChecked();
  await page.evaluate("portalEditor('Replacement','<p>Native contents</p>',null)");
  await expect(fields(page)).toHaveCount(0);
  await expect(page.locator('#fields')).toHaveText('Native contents');
  await page.keyboard.press('Escape');
  await open(page);
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await days(page, 30);
  await page.locator('#cancel').click();
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let json = '';
  for await (const chunk of stream!) json += chunk;
  expect(JSON.parse(json).data.dashboard.upcoming.days).toBe(30);
});
test('Sandbox filter settings use the shared React controls without writing the real workspace', async ({
  page,
}) => {
  await page.goto('/?sandbox-preview=focus#home');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await page.evaluate('editUpcomingSettings(DASHBOARD_PORTAL_ID)');
  await expect(fields(page)).toBeVisible();
  await fields(page).locator('[data-upcoming-source-picker] > summary').click();
  await days(page, 30);
  await page.locator('#cancel').click();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
});

test('Legacy filters with no currently supported source open with the original recovery prompt', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "state.dashboard.upcoming={days:14,kinds:['routines'],taskScope:[],nycCategory:''};save();render();",
  );
  await page.reload();
  await page.locator('#dashboard-upcoming-settings').focus();
  await page.locator('#dashboard-upcoming-settings').press('Enter');
  await expect(fields(page).locator('[data-upcoming-source-picker]')).toHaveAttribute('open', '');
  await expect(fields(page).locator('[data-upcoming-summary]')).toHaveText('Add a source');
  await expect(fields(page).locator('[data-upcoming-error]')).toHaveText(
    'Add a source to continue.',
  );
  expect((await stored(page)).dashboard.upcoming.kinds).toEqual(['routines']);
  await fields(page)
    .locator('[data-upcoming-add-source]')
    .selectOption(JSON.stringify(['tasks', []]));
  await expect(fields(page).locator('[data-upcoming-error]')).toBeEmpty();
  expect((await stored(page)).dashboard.upcoming).toEqual({
    days: 14,
    kinds: ['tasks'],
    taskScopes: [],
    nycCategories: [],
  });
});
