import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const workspaceKey = 'personal-hq-v1';
const initialNote = 'Start with one clear choice. Read the scene once before taking notes.';

async function openNotes(page: Page, query = '') {
  await page.goto(`/${query}#sandbox-example`);
  return page.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
}

async function storedNote(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).areas[0].notes,
    workspaceKey,
  );
}

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key: workspaceKey, fixture: migrationFixture() },
  );
});

test('real React note edits persist, follow their Dashboard pin, and survive reload', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const note = await openNotes(page);
  await expect(page.locator('[data-react-note][data-react-owned]')).toHaveCount(1);
  await expect(note).toHaveValue(initialNote);
  await note.fill('A clear choice.\nKeep the second line.');
  await expect.poll(() => storedNote(page)).toBe('A clear choice.\nKeep the second line.');
  await page.locator('#nav a[href="#home"]').click();
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveValue(
    'A clear choice.\nKeep the second line.',
  );
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveValue(
    'A clear choice.\nKeep the second line.',
  );
  expect(errors).toEqual([]);
});

test('ordinary navigation flushes pending data on reload and mounts exactly one root', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const note = await openNotes(page);
  await note.fill('Saved before leaving');
  await page.reload();
  await expect(note).toHaveValue('Saved before leaving');
  for (let count = 0; count < 3; count++) {
    await page.locator('#nav a[href="#home"]').click();
    await page.locator('#nav a').filter({ hasText: 'Creative practice' }).click();
  }
  await expect(page.locator('[data-react-note][data-react-owned]')).toHaveCount(1);
  await expect(note).toHaveValue('Saved before leaving');
  expect(errors).toEqual([]);
});

test('cross-tab storage updates reach an existing React root', async ({ page, context }) => {
  const first = await openNotes(page);
  const secondPage = await context.newPage();
  const second = await openNotes(secondPage);
  await first.fill('Written in the first tab');
  await expect(second).toHaveValue('Written in the first tab');
  await second.fill('Written in the second tab');
  await expect(first).toHaveValue('Written in the second tab');
});

test('card-owned and person-owned notes save to their own sources', async ({ page }) => {
  await page.goto('/#pinboard');
  await page.getByRole('textbox', { name: 'Shopping note', exact: true }).fill('Coffee and oats');
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key)!).pinboard.cards.find(
            (card: { id: string }) => card.id === 'independent-note',
          ).note,
        workspaceKey,
      ),
    )
    .toBe('Coffee and oats');
  await page.goto('/#relationships/person/sample-person');
  await page.getByRole('textbox', { name: 'Notes', exact: true }).fill('Ask about the new play');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Notes', exact: true })).toHaveValue(
    'Ask about the new play',
  );
});

test('settings, title edits and undo preserve the React note contents', async ({ page }) => {
  const note = await openNotes(page);
  await note.fill('Preserve this while changing settings');
  await page.getByRole('button', { name: 'Rename Rehearsal notes', exact: true }).click();
  const title = page.locator('[data-title-card="notes"] textarea');
  await title.fill('Scene notes');
  await title.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Scene notes', exact: true })).toHaveValue(
    'Preserve this while changing settings',
  );
  await page.getByRole('button', { name: 'Options for Scene notes', exact: true }).click();
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#editor').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Scene notes', exact: true })).toHaveAttribute(
    'rows',
    '1',
  );
  await page.locator('#toast-undo').click();
  await expect(page.getByRole('textbox', { name: 'Scene notes', exact: true })).toHaveValue(
    'Preserve this while changing settings',
  );
  await expect(page.getByRole('textbox', { name: 'Scene notes', exact: true })).toHaveAttribute(
    'rows',
    '3',
  );
});

test('a failed save remains visible alongside Undo and keeps the note exportable', async ({
  page,
}) => {
  const note = await openNotes(page);
  await page
    .getByRole('button', { name: 'Options for Rehearsal notes', exact: true })
    .press('Enter');
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#editor').getByRole('button', { name: 'Done', exact: true }).click();
  const undo = page.locator('#toast-undo');
  await expect(undo).toBeVisible();
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'personal-hq-v1')
        throw new DOMException('Synthetic quota error', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await note.fill('Keep this unsaved text');
  await expect(page.locator('#toast-message')).toContainText('Browser storage is unavailable');
  await expect(undo).toBeVisible();
  expect(await storedNote(page)).toBe(initialNote);
  await expect(note).toHaveValue('Keep this unsaved text');
  await page.locator('#sidebar-backups summary').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#export').click();
  const download = await downloading;
  const backup = JSON.parse(readFileSync((await download.path())!, 'utf8'));
  expect(backup.data.areas[0].notes).toBe('Keep this unsaved text');
  expect(backup.format).toBe('matias-hq-backup');
  expect(backup.version).toBe(1);
});

test('backup restore replaces React content only after a successful write', async ({ page }) => {
  const note = await openNotes(page);
  const fixture = migrationFixture();
  fixture.areas[0].notes = 'Restored content';
  const file = {
    name: 'fixture.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'matias-hq-backup', version: 1, data: fixture })),
  };
  await page.locator('#file').setInputFiles(file);
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(note).toHaveValue('Restored content');
  await page.reload();
  await expect(note).toHaveValue('Restored content');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'personal-hq-v1')
        throw new DOMException('Synthetic quota error', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  fixture.areas[0].notes = 'Must not replace the current workspace';
  await page.locator('#file').setInputFiles({
    ...file,
    buffer: Buffer.from(JSON.stringify({ format: 'matias-hq-backup', version: 1, data: fixture })),
  });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('#toast-message')).toContainText('Could not save the backup');
  await expect(note).toHaveValue('Restored content');
  expect(await storedNote(page)).toBe('Restored content');
});

test('an old tab cannot save over a restore before its storage event arrives', async ({
  page,
  context,
}) => {
  await openNotes(page);
  const stale = await context.newPage();
  await stale.addInitScript(() => {
    window.addEventListener(
      'storage',
      (event) => {
        if (event.isTrusted) event.stopImmediatePropagation();
      },
      { capture: true },
    );
  });
  const staleNote = await openNotes(stale);

  const fixture = migrationFixture();
  fixture.areas[0].notes = 'Restored by the first tab';
  await page.locator('#file').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect.poll(() => storedNote(page)).toBe('Restored by the first tab');
  await expect(staleNote).toHaveValue(initialNote);

  await staleNote.fill('Stale edit after the restore');
  await stale.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(stale.locator('#toast-message')).toContainText('changed in another tab');
  expect(await storedNote(page)).toBe('Restored by the first tab');

  await stale.evaluate((key) => {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }));
  }, workspaceKey);
  await expect(staleNote).toHaveValue('Restored by the first tab');
  await page.reload();
  expect(await storedNote(page)).toBe('Restored by the first tab');
});

test('a stale ordinary save keeps both the newer stored workspace and the exportable local edit', async ({
  page,
  context,
}) => {
  await openNotes(page);
  const stale = await context.newPage();
  await stale.addInitScript(() => {
    window.addEventListener(
      'storage',
      (event) => {
        if (event.isTrusted) event.stopImmediatePropagation();
      },
      { capture: true },
    );
  });
  const staleNote = await openNotes(stale);

  await page.evaluate((key) => {
    const workspace = JSON.parse(localStorage.getItem(key)!);
    workspace.future = 'Newer independent edit';
    localStorage.setItem(key, JSON.stringify(workspace));
  }, workspaceKey);
  await staleNote.fill('Unsaved edit from the stale tab');
  await stale.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await expect(stale.locator('#toast-message')).toContainText('changed in another tab');

  await stale.evaluate((key) => {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: localStorage.getItem(key) }));
  }, workspaceKey);
  await expect(staleNote).toHaveValue('Unsaved edit from the stale tab');
  expect(await storedNote(page)).toBe(initialNote);
  expect(
    await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).future, workspaceKey),
  ).toBe('Newer independent edit');
});

test('startup recovery preserves an invalid workspace, downloads its exact contents and restores a valid backup', async ({
  page,
}) => {
  await openNotes(page);
  const invalid = migrationFixture();
  invalid.preferences.appearance = { palette: 'unsupported', mode: 'light' };
  const raw = JSON.stringify(invalid, null, 2);
  const stored = () => page.evaluate((key) => localStorage.getItem(key), workspaceKey);
  await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: workspaceKey, raw });
  await page.reload();
  const recovery = page.getByRole('dialog', { name: 'Saved workspace couldn’t be opened' });
  await expect(recovery).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(recovery).toBeVisible();
  await page.evaluate('save()');
  expect(await stored()).toBe(raw);

  const downloading = page.waitForEvent('download');
  await recovery.getByRole('button', { name: 'Download saved data' }).click();
  const download = await downloading;
  expect(readFileSync((await download.path())!, 'utf8')).toBe(raw);

  const file = recovery.locator('input[type=file]');
  await expect(file).toBeHidden();
  const fixture = migrationFixture();
  fixture.areas[0].notes = 'Recovered notes';
  const json = (text: string) => ({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(text),
  });
  await file.setInputFiles(json(raw));
  await expect(recovery.getByRole('status')).toHaveText(
    'Could not import this Personal HQ backup.',
  );
  expect(await stored()).toBe(raw);

  await file.setInputFiles(json(JSON.stringify(fixture)));
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(recovery).toBeHidden();
  const note = await openNotes(page);
  await expect(note).toHaveValue('Recovered notes');
  await note.fill('Edited after recovery');
  await expect.poll(() => storedNote(page)).toBe('Edited after recovery');
});

test('starting fresh requires confirmation and protects a saved value that changed during recovery', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openNotes(page);
  const stored = () => page.evaluate((key) => localStorage.getItem(key), workspaceKey);
  const replace = (raw: string) =>
    page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key: workspaceKey, raw });
  const original = '{cannot parse';
  await replace(original);
  await page.reload();
  const recovery = page.getByRole('dialog', { name: 'Saved workspace couldn’t be opened' });
  const confirm = page.locator('#hq-confirm');
  const startFresh = recovery.getByRole('button', { name: 'Start fresh', exact: true });
  await expect(recovery).toBeVisible();
  await startFresh.click();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  expect(await stored()).toBe(original);

  await startFresh.click();
  const later = '{newer invalid copy';
  await replace(later);
  await confirm.getByRole('button', { name: 'Start fresh', exact: true }).click();
  await expect(recovery.getByRole('status')).toContainText('Could not start fresh');
  expect(await stored()).toBe(later);

  await page.reload();
  await startFresh.click();
  await confirm.getByRole('button', { name: 'Start fresh', exact: true }).click();
  await expect(recovery).toBeHidden();
  expect(JSON.parse((await stored())!).areas).toEqual([]);
  await page.reload();
  await expect(recovery).toBeHidden();
});

test('Sandbox uses the real React component without persisting fixture edits', async ({ page }) => {
  await page.goto('/?sandbox-preview=notes#sandbox-example');
  const before = await page.evaluate((key) => localStorage.getItem(key), workspaceKey);
  await expect(page.locator('[data-react-note][data-react-owned]')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Rehearsal notes', exact: true }).fill('Sandbox only');
  // Force the existing page-exit save path rather than waiting for its timer.
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect(await page.evaluate((key) => localStorage.getItem(key), workspaceKey)).toBe(before);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveValue(
    initialNote,
  );
});

for (const width of [1440, 1001, 1000, 390]) {
  test(`React/legacy note geometry and data agree at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const legacy = await openNotes(page, '?hq-legacy=1');
    await expect(legacy).toBeVisible();
    const legacyBox = await legacy.boundingBox();
    const candidate = await openNotes(page);
    await expect(page.locator('[data-react-note][data-react-owned]')).toHaveCount(1);
    const candidateBox = await candidate.boundingBox();
    expect(candidateBox).not.toBeNull();
    expect(legacyBox).not.toBeNull();
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(candidateBox![key] - legacyBox![key])).toBeLessThanOrEqual(1);
    }
    await expect(candidate).toHaveValue(initialNote);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    if (width === 1440 || width === 390)
      await page.screenshot({ path: testInfo.outputPath(`notes-${width}.png`), fullPage: true });
  });
}

test('sidebar keyboard focus remains mounted after a route change', async ({ page }) => {
  await openNotes(page);
  const link = page.locator('#nav a[href="#home"]');
  await link.focus();
  await link.press('Enter');
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute('aria-current', 'page');
});
