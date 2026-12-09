import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
function fixture() {
  const f = migrationFixture();
  f.dev = {
    board: '',
    notes: [
      { id: 'linked', text: 'Review <Pinboard> & notes', date: '2026-12-01', page: '#pinboard' },
      { id: 'missing', text: 'Unavailable source', date: '2026-12-01', page: '#gone' },
      { id: 'done', text: 'Completed thought', date: '2026-11-30', doneDate: '2026-12-01' },
    ],
  };
  return f;
}
const row = (p: Page, id: string) => p.locator(`[data-dev-entry="${id}"]`);
async function open(p: Page) {
  const desktop = p.locator('#dev-open');
  if (await desktop.isVisible()) await desktop.click();
  else {
    const sidebar = p.locator('#sidebar-toggle');
    if ((await sidebar.getAttribute('aria-expanded')) === 'false') await sidebar.click();
    await p.locator('#sidebar-dev-open').click();
  }
  await expect(p.locator('#dev-panel')).toBeVisible();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, fixture());
});
test('Dev capture preserves draft across close, trims once, supports keyboard submit and reloads plain notes', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(page.locator('#dev-panel')).toHaveAttribute('data-react-dev-panel');
  await expect(page.locator('#dev-draft')).toBeFocused();
  await page.locator('#dev-draft').fill('  First <thought>\nSecond line  ');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dev-open')).toBeFocused();
  await open(page);
  await expect(page.locator('#dev-draft')).toHaveValue('  First <thought>\nSecond line  ');
  await page.locator('#dev-draft').press('Control+Enter');
  await expect(page.locator('[data-dev-notes] [data-dev-note]')).toHaveCount(3);
  expect(await page.evaluate('state.dev.notes[0].text')).toBe('First <thought>\nSecond line');
  expect(await page.evaluate('state.dev.notes[0].page')).toBeUndefined();
  await expect(page.locator('#dev-draft')).toHaveValue('');
  await page.reload();
  await open(page);
  await expect(page.locator('[data-dev-notes] [data-dev-note]').first()).toHaveValue(
    'First <thought>\nSecond line',
  );
});
test('Dev editing retains raw focused text, flushes trimmed notes and restores blank edits; Done, reopen, delete and Undo preserve identity and focus', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  const note = row(page, 'linked').locator('textarea');
  await note.fill('  Edited <text>  ');
  await page.evaluate('renderDevNotes()');
  await expect(note).toHaveValue('  Edited <text>  ');
  await note.fill('   ');
  await page.locator('#dev-draft').focus();
  await expect(note).toHaveValue('Edited <text>');
  await row(page, 'linked').locator('[data-dev-toggle]').click();
  await expect(page.locator('[data-dev-history-label]')).toHaveText('Done (2)');
  await page.locator('[data-dev-history-label]').click();
  await row(page, 'linked').locator('[data-dev-toggle]').click();
  await expect(row(page, 'linked').locator('[data-dev-toggle]')).toBeFocused();
  await row(page, 'linked').locator('[data-dev-remove]').click();
  await expect(row(page, 'linked')).toHaveCount(0);
  await page.locator('[data-dev-undo]').click();
  await expect(note).toBeFocused();
  expect(await page.evaluate("state.dev.notes.find(n=>n.id==='linked').page")).toBe('#pinboard');
  await page.keyboard.press('Escape');
  await expect
    .poll(() =>
      page.evaluate(
        "JSON.parse(localStorage.getItem('personal-hq-v1')).dev.notes.find(n=>n.id==='linked').text",
      ),
    )
    .toBe('Edited <text>');
});
test('Dev Trello form validates, normalizes, cancels and clears links without changing capture draft', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.locator('#dev-draft').fill('Unsent draft');
  await page.locator('[data-dev-board-edit]').click();
  await expect(page.locator('#dev-board-url')).toBeFocused();
  await page.locator('#dev-board-url').fill('https://example.com/b/AbCd1234');
  await page.locator('[data-dev-board-form] button[type=submit]').click();
  await expect(page.locator('[data-dev-board-error]')).toHaveText(
    'Paste a link to a Trello board.',
  );
  expect(await page.evaluate('state.dev.board')).toBe('');
  await page.locator('#dev-board-url').fill('https://trello.com/b/AbCd1234/example/?query=1');
  await page.locator('[data-dev-board-form] button[type=submit]').click();
  await expect(page.locator('[data-dev-board-link]')).toHaveAttribute(
    'href',
    'https://trello.com/b/AbCd1234/example',
  );
  await expect(page.locator('[data-dev-board-edit]')).toBeFocused();
  await page.locator('[data-dev-board-edit]').click();
  await page.locator('#dev-board-url').fill('https://example.com');
  await page.locator('[data-dev-board-cancel]').click();
  await page.locator('[data-dev-board-edit]').click();
  await expect(page.locator('#dev-board-url')).toHaveValue('https://trello.com/b/AbCd1234/example');
  await page.locator('#dev-board-url').fill('');
  await page.locator('[data-dev-board-form] button[type=submit]').click();
  await expect(page.locator('[data-dev-board-link]')).toBeHidden();
  await expect(page.locator('#dev-draft')).toHaveValue('Unsent draft');
  await page.reload();
  await open(page);
  await expect(page.locator('[data-dev-board-link]')).toBeHidden();
});
test('Dev preserves old page links and rejects Undo after workspace replacement while quota failures retain exportable edits', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await expect(row(page, 'missing')).toContainText('Page unavailable');
  await page.evaluate(
    "state.dev.notes.push({id:'old-people',text:'Find a person',date:'2026-12-01',page:'#/people-directory'});save();renderDevNotes()",
  );
  const peopleLink = row(page, 'old-people').getByRole('link', { name: 'People', exact: true });
  await expect(peopleLink).toHaveAttribute('href', '#/people');
  await row(page, 'linked').locator('[data-dev-page-link]').click();
  await expect(page).toHaveURL(/#pinboard$/);
  await expect(page.locator('#dev-panel')).not.toBeVisible();
  await open(page);
  await row(page, 'linked').locator('[data-dev-remove]').click();
  await page.evaluate("state.restoreId = 'new-workspace'");
  await page.locator('[data-dev-undo]').click();
  await expect(row(page, 'linked')).toHaveCount(0);
  await page.evaluate(
    "Storage.prototype.setItem = function(){ throw new DOMException('Full','QuotaExceededError') }",
  );
  await page.locator('#dev-draft').fill('Keep in memory');
  await page.locator('[data-dev-capture] button').click();
  await expect(page.locator('[data-dev-status]')).toContainText('Browser storage is unavailable');
  expect(await page.evaluate('state.dev.notes[0].text')).toBe('Keep in memory');
});
for (const width of [1440, 1001, 1000, 390])
  test(`Dev panel matches native geometry at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = fixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await open(p);
        const states = [];
        for (const mode of ['inbox', 'board', 'done', 'connections']) {
          if (mode === 'board') await p.locator('[data-dev-board-edit]').click();
          if (mode === 'done') {
            await p.locator('[data-dev-board-cancel]').click();
            await p.locator('[data-dev-history-label]').click();
          }
          if (mode === 'connections') await p.locator('.dev-connections summary').click();
          await p.evaluate(async () => {
            // Vite can settle font fallback after the initial dialog paint.
            await document.fonts.ready;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          });
          states.push(
            await p
              .locator(
                '#dev-panel,#dev-panel :is(h2,h3,form,textarea,input,button,summary,li,dl):visible',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
        }
        runs.push(states);
        await c.close();
      }
      runs[0].forEach((boxes: any[], j: number) => {
        expect(runs[1][j]).toHaveLength(boxes.length);
        boxes.forEach((box, i) => {
          for (const axis of Object.keys(box))
            expect(
              Math.abs(box[axis] - runs[1][j][i][axis]),
              `${width}/${pinned}/${j}/${i}/${axis}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
