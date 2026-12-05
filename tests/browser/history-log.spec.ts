import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { historyFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const log = (page: Page) => page.locator('[data-react-history-region="log"]');
async function expandCheck(page: Page, id = 'voice-work') {
  const row = log(page).locator(`[data-history-check-row="${id}"]`);
  if ((await row.getAttribute('open')) === null) await row.locator(':scope > summary').click();
}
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
  await expandCheck(page);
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
test('History keeps legacy numeric records editable and leaves new setup to cards', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await l.locator('.history-manage summary').click();
  await expect(l.getByRole('textbox', { name: 'Check-in prompt' })).toHaveCount(0);
  await expect(l.getByRole('button', { name: 'Add check-in', exact: true })).toHaveCount(0);
  await expect(l.getByRole('heading', { name: 'Numeric records' })).toBeVisible();
  await expect(l.locator('[data-history-input="spanish-speaking"]')).toBeEditable();
});

test('Past days show recorded answers and notes and can reveal active unlogged check-ins', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.dailyInputs.push(
      { id: 'writing', name: 'Morning pages', type: 'check', unit: '' },
      { id: 'stretch', name: 'Stretch', type: 'check', unit: '' },
      { id: 'paused', name: 'Paused sample', type: 'check', unit: '', hidden: true },
    );
    data.dayHistory['2026-12-01'].checkInNotes = { writing: 'Wrote on the train.' };
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  const l = log(page);
  await expect(l.locator('[data-history-check-row="stretch"]')).toBeVisible();
  await expect(l.locator('[data-history-check-row="paused"]')).toHaveCount(0);
  await page.locator('[data-history-day="2026-12-01"]').click();
  await expect(l.locator('[data-history-check-row="voice-work"]')).toContainText('No');
  const writing = l.locator('[data-history-check-row="writing"]');
  await expect(writing).toContainText('Wrote on the train.');
  await expandCheck(page, 'writing');
  await writing.locator('summary[aria-label="Edit note for Morning pages"]').click();
  const note = writing.getByRole('textbox', { name: 'Note for Morning pages' });
  await note.fill('');
  await expect(note).toBeFocused();
  await note.fill('Revised train note.');
  await writing.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(l.locator('[data-history-check-row="stretch"]')).toHaveCount(0);
  await l.getByRole('button', { name: 'Show unlogged' }).click();
  await expect(l.locator('[data-history-check-row="paused"]')).toHaveCount(0);
  await expandCheck(page, 'stretch');
  await l.getByRole('button', { name: 'Yes · Stretch', exact: true }).click();
  await page.locator('[data-history-day="2026-12-02"]').click();
  await page.locator('[data-history-day="2026-12-01"]').click();
  await expect(l.locator('[data-history-check-row="stretch"]')).toContainText('Yes');
  await expect(l.getByRole('button', { name: 'Hide unlogged' })).toHaveCount(0);
  expect((await stored(page)).dayHistory['2026-12-01'].inputs.stretch).toBe(true);
});

test('Legacy hide, delete, cancel and undo preserve dated values and an open daily note', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await expandCheck(page);
  await l.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  await l.locator('[data-history-input="spanish-speaking"]').fill('0');
  await l.locator('.history-manage summary').click();
  const note = l.locator('[data-history-note]');
  await note.fill('Still drafting');
  await l.locator('[data-history-visibility="spanish-speaking"]').uncheck();
  await expect(l.locator('.history-input-value')).toHaveText('0');
  await expect(note).toHaveValue('Still drafting');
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
  await expect(note).toHaveValue('Still drafting');
  await page.locator('#toast-undo').click();
  await expandCheck(page);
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
  await expect(page.locator('#daily-history-dialog')).toBeHidden();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Delete', exact: true }).click();
  expect((await stored(page)).dailyInputs).toHaveLength(2);
  expect((await stored(page)).dayHistory['2026-12-02'].inputs['voice-work']).toBeUndefined();
  await page.locator('[data-open-daily-history]').click();
  await expandCheck(page);
  await l.getByRole('button', { name: 'Yes · Voice work', exact: true }).click();
  expect((await stored(page)).dayHistory['2026-12-02'].inputs['voice-work']).toBe(true);
});

test('Paused legacy values remain readable and deleting the last input can be undone', async ({
  page,
}) => {
  await open(page);
  const l = log(page);
  await l.locator('.history-manage summary').click();
  await l.locator('[data-history-visibility="voice-work"]').uncheck();
  await page.locator('[data-history-day="2026-12-01"]').click();
  await expect(l.locator('.history-check-status')).toHaveText('× No');
  await expect(l.getByRole('group', { name: 'Voice work', exact: true })).toHaveCount(0);
  await page.locator('[data-history-today]').click();
  await l.locator('.history-manage summary').click();
  for (const name of ['Voice work', 'Spanish speaking']) {
    await l.getByRole('button', { name: 'Delete ' + name, exact: true }).click();
    await page.locator('#hq-confirm').getByRole('button', { name: 'Delete', exact: true }).click();
  }
  await expect(l.locator('.history-check-ins')).toHaveCount(0);
  await expect(l.locator('.history-manage')).toHaveCount(0);
  await expect(l.getByRole('heading', { name: 'Check-ins', exact: true })).toBeFocused();
  await page.locator('#toast-undo').click();
  await expect(l.locator('.history-manage summary')).toHaveText('Manage legacy inputs');
  expect((await stored(page)).dayHistory['2026-12-01'].inputs['spanish-speaking']).toBe(0);
});
