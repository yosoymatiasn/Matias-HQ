import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { musicFixture, setupPlayback } = require('../helpers/music.cjs');
const input = (p: Page) => p.locator('[data-task-notes-input]');
const notes = (p: Page) => p.locator('#task-notes');
async function open(p: Page) {
  await p.evaluate(setupPlayback);
  await p.locator('[data-music-action=notes]').click();
  await expect(notes(p)).toHaveAttribute('data-react-task-notes');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, musicFixture());
});
test('Task Notes preserve autofocus, multiline drafts, trim, immediate updates, close flush and reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveAttribute('maxlength', '5000');
  // Native dialog close is queued; visibility/focus can settle before its save handler.
  await page.evaluate(
    "taskNotesDialog.addEventListener('close', () => globalThis.notesClosedForTest = true, { once: true })",
  );
  await input(page).fill('  First line\nSecond <line> & text  ');
  expect(await page.evaluate("state.areas[0].tasks.find(t=>t.id==='submit').notes")).toBe(
    'First line\nSecond <line> & text',
  );
  await page.keyboard.press('Escape');
  await expect(notes(page)).not.toBeVisible();
  await expect(page.locator('[data-music-action=notes]')).toBeFocused();
  await expect.poll(() => page.evaluate('globalThis.notesClosedForTest')).toBe(true);
  expect(
    await page.evaluate(
      "JSON.parse(localStorage.getItem('personal-hq-v1')).areas[0].tasks.find(t=>t.id==='submit').notes",
    ),
  ).toBe('First line\nSecond <line> & text');
  await page.reload();
  await open(page);
  await expect(input(page)).toHaveValue('First line\nSecond <line> & text');
  await input(page).fill('   ');
  await page.getByRole('button', { name: 'Close task notes', exact: true }).click();
  expect(
    await page.evaluate("state.areas[0].tasks.find(t=>t.id==='submit').notes"),
  ).toBeUndefined();
});
test('Task Notes keep their opening target and draft through playback and board refreshes', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await input(page).fill('Draft stays here');
  await page.evaluate('musicSelection=undefined;render();syncMusicDock()');
  await expect(input(page)).toHaveValue('Draft stays here');
  await expect(input(page)).toBeFocused();
  await input(page).fill('Original source');
  await page.keyboard.press('Escape');
  expect(await page.evaluate("state.areas[0].tasks.find(t=>t.id==='submit').notes")).toBe(
    'Original source',
  );
});
test('Task Notes reject deleted and restored sources and preserve exportable edits after quota failure', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.evaluate("state.restoreId='restored'");
  const before = await page.evaluate('JSON.stringify(state)');
  await input(page).fill('Stale');
  expect(await page.evaluate('JSON.stringify(state)')).toBe(before);
  await page.keyboard.press('Escape');
  await open(page);
  await page.evaluate("state.areas[0].tasks=state.areas[0].tasks.filter(t=>t.id!=='submit')");
  await input(page).fill('Deleted');
  await page.keyboard.press('Escape');
  expect(await page.evaluate("state.areas[0].tasks.some(t=>t.id==='submit')")).toBe(false);
  await page.reload();
  await open(page);
  await page.evaluate(
    "Storage.prototype.setItem=function(){throw new DOMException('Full','QuotaExceededError')}",
  );
  await input(page).fill('Still exportable');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate('storageOK')).toBe(false);
  expect(
    await page.evaluate(
      "JSON.parse(serializeHqBackup(state)).data.areas[0].tasks.find(t=>t.id==='submit').notes",
    ),
  ).toBe('Still exportable');
});
for (const width of [1440, 1001, 1000, 390])
  test(`Task Notes matches native geometry at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = musicFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await p.evaluate(setupPlayback);
        await p.locator('[data-music-action=notes]').click();
        await expect(input(p)).toBeFocused();
        await input(p).fill('A multiline\nnote to check.');
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        runs.push(
          await p.locator('#task-notes,#task-notes :is(h2,p,button,textarea)').evaluateAll((es) =>
            es.map((e) => {
              const { x, y, width, height } = e.getBoundingClientRect();
              return { x, y, width, height };
            }),
          ),
        );
        await c.close();
      }
      expect(runs[1]).toHaveLength(runs[0].length);
      runs[0].forEach((box: any, i: number) => {
        for (const axis of Object.keys(box))
          expect(Math.abs(box[axis] - runs[1][i][axis])).toBeLessThanOrEqual(1);
      });
    }
  });
