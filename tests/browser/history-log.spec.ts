import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { historyFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const log = (page: Page) => page.locator('[data-react-history-region="log"]');
async function open(page: Page) {
  await page.goto('/#home');
  await page.locator('[data-open-daily-history]').click();
  await expect(log(page)).toBeVisible();
}
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = historyFixture();
  fixture.preferences.obsidian = { vault: 'Notes & plans', dailyFolder: 'Daily notes' };
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});
test('Daily log preserves raw multiline notes, dated Obsidian links, pagehide and blank deletion', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  const note = l.locator('[data-history-note]');
  const href = await l.getByRole('link', { name: 'Open in Obsidian' }).getAttribute('href');
  expect(decodeURIComponent(href!)).toContain('Daily notes/2026-12-02.md');
  await note.fill('  First line\nSecond <line>  ');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect((await stored(page)).dayHistory['2026-12-02'].note).toBe('  First line\nSecond <line>  ');
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(note).toHaveValue('  First line\nSecond <line>  ');
  await page.locator('[data-history-day="2026-12-01"]').click();
  await l.getByRole('button', { name: 'Edit note', exact: true }).click();
  await expect(note).toBeFocused();
  await note.fill('   ');
  await l.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(l.getByRole('button', { name: 'Add note', exact: true })).toBeFocused();
  expect((await stored(page)).dayHistory['2026-12-01'].note).toBeUndefined();
  await expect(l.locator('.history-manage')).toHaveCount(0);
});
test('Check-ins distinguish zero, negative decimals, No and clearing while preserving drafts and keyboard behavior', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  const number = l.locator('[data-history-input="spanish-speaking"]');
  await number.fill('-2.5');
  await number.press('Enter');
  await expect(number).not.toBeFocused();
  await l.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  expect((await stored(page)).dayHistory['2026-12-02'].inputs).toEqual({
    'spanish-speaking': -2.5,
    'voice-work': false,
  });
  await number.fill('0');
  await l.getByRole('button', { name: 'Not logged · Voice work', exact: true }).click();
  expect((await stored(page)).dayHistory['2026-12-02'].inputs).toEqual({ 'spanish-speaking': 0 });
  await number.fill('');
  await l.getByRole('button', { name: 'Yes · Voice work', exact: true }).click();
  expect((await stored(page)).dayHistory['2026-12-02'].inputs).toEqual({ 'voice-work': true });
  await number.pressSequentially('1e');
  await expect(number).toBeFocused();
  await l.locator('[data-history-note]').fill('Note draft');
  await l.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  expect(await number.evaluate((el: HTMLInputElement) => el.validity.badInput)).toBe(true);
  await number.fill('3.25');
  await page.locator('[data-history-day="2026-12-01"]').click();
  await page.locator('[data-history-today]').click();
  await expect(number).toHaveValue('3.25');
});
test('Input management adds once, trims fields, keeps type-specific units and focuses the new control', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await l.locator('.history-manage summary').click();
  const name = l.locator('[name="metricName"]');
  await name.fill('   ');
  await name.press('Enter');
  await expect(name).toHaveValue('');
  expect((await stored(page)).dailyInputs).toHaveLength(2);
  await name.fill('  Practice time  ');
  await l.locator('[name="metricUnit"]').fill('  minutes  ');
  await name.press('Enter');
  const added = (await stored(page)).dailyInputs.at(-1);
  expect(added.name).toBe('Practice time');
  expect(added.unit).toBe('minutes');
  expect((await stored(page)).dailyInputs).toHaveLength(3);
  await expect(l.locator(`[data-history-input="${added.id}"]`)).toBeFocused();
  await l.locator('.history-manage summary').click();
  await name.fill('Stretch');
  await l.locator('[name="metricUnit"]').fill('ignored');
  await l.locator('[name="metricType"]').selectOption('check');
  await expect(l.locator('[data-history-unit]')).toBeHidden();
  await l.getByRole('button', { name: 'Add input', exact: true }).click();
  await expect(l.getByRole('button', { name: 'Yes · Stretch', exact: true })).toBeFocused();
  expect((await stored(page)).dailyInputs.at(-1).unit).toBe('');
  expect((await stored(page)).dailyInputs).toHaveLength(4);
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(
    l.getByRole('button', { name: 'Not logged · Stretch', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});
test('Hide, delete, cancel and undo preserve all dated values and the input form draft', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await l.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  await l.locator('[data-history-input="spanish-speaking"]').fill('0');
  await l.locator('.history-manage summary').click();
  await l.locator('[name="metricName"]').fill('Still drafting');
  await l.locator('[data-history-visibility="spanish-speaking"]').uncheck();
  await expect(l.locator('.history-input-value')).toHaveText('0');
  await expect(l.locator('[name="metricName"]')).toHaveValue('Still drafting');
  await l.getByRole('button', { name: 'Delete Voice work', exact: true }).click();
  const confirm = page.locator('#hq-confirm');
  await expect(confirm).toContainText('saved values from all dates');
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect((await stored(page)).dailyInputs).toHaveLength(2);
  await l.getByRole('button', { name: 'Delete Voice work', exact: true }).click();
  await confirm.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(l.locator('.history-manage summary')).toBeFocused();
  await expect(l.getByRole('group', { name: 'Voice work', exact: true })).toHaveCount(0);
  expect((await stored(page)).dayHistory['2026-12-01'].inputs['voice-work']).toBeUndefined();
  await expect(l.locator('[name="metricName"]')).toHaveValue('Still drafting');
  await page.locator('#toast-undo').click();
  await expect(l.getByRole('button', { name: 'No · Voice work', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect((await stored(page)).dayHistory['2026-12-01'].inputs['voice-work']).toBe(false);
  await l.locator('[data-history-visibility="spanish-speaking"]').check();
  await expect(l.locator('[data-history-input="spanish-speaking"]')).toHaveValue('0');
});
test('Restoring during delete confirmation rejects the old transaction and pending notes survive ordinary cross-tab updates', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await page.clock.pauseAt(new Date('2026-12-02T17:00:01Z'));
  await l.locator('[data-history-note]').fill('Pending local note');
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.dayHistory['2026-12-02'].note = 'Other tab';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await expect(l.locator('[data-history-note]')).toHaveValue('Pending local note');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect((await stored(page)).dayHistory['2026-12-02'].note).toBe('Pending local note');
  await l.locator('.history-manage summary').click();
  await l.getByRole('button', { name: 'Delete Voice work', exact: true }).click();
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.restoreId = 'restored-during-confirm';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await page.locator('#hq-confirm').getByRole('button', { name: 'Delete', exact: true }).click();
  expect((await stored(page)).dailyInputs).toHaveLength(2);
  await l.getByRole('button', { name: 'Yes · Voice work', exact: true }).click();
  expect((await stored(page)).dayHistory['2026-12-02'].inputs['voice-work']).toBeUndefined();
});

test('Hidden values remain readable on past days and deleting the last input keeps Add and Undo usable', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await l.locator('.history-manage summary').click();
  await l.locator('[data-history-visibility="voice-work"]').uncheck();
  await page.locator('[data-history-day="2026-12-01"]').click();
  await expect(l.locator('.history-input-value')).toHaveText('No');
  await expect(l.getByRole('group', { name: 'Voice work', exact: true })).toHaveCount(0);
  await page.locator('[data-history-today]').click();
  await l.locator('.history-manage summary').click();
  for (const name of ['Voice work', 'Spanish speaking']) {
    await l.getByRole('button', { name: 'Delete ' + name, exact: true }).click();
    await page.locator('#hq-confirm').getByRole('button', { name: 'Delete', exact: true }).click();
  }
  await expect(l.locator('.history-check-ins')).toHaveCount(0);
  await expect(l.locator('.history-manage summary')).toHaveText('Add an input');
  await expect(l.locator('.history-manage summary')).toBeFocused();
  await l.locator('[name="metricName"]').fill('Draft after removal');
  await page.locator('#toast-undo').click();
  await expect(l.locator('.history-manage summary')).toHaveText('Manage inputs');
  await expect(l.locator('[name="metricName"]')).toHaveValue('Draft after removal');
  expect((await stored(page)).dayHistory['2026-12-01'].inputs['spanish-speaking']).toBe(0);
});
