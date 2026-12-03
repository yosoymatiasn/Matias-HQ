import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript(
    (f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)),
    migrationFixture(),
  );
});
test('Shared confirmation preserves literal labels, Cancel autofocus, Escape/Enter and accepted results', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.locator('#dev-open').focus();
  await page.evaluate(
    "void confirmHqAction('Delete <literal> & note?', 'Delete').then(result=>window.confirmResult=result)",
  );
  await expect(page.locator('#hq-confirm')).toHaveAttribute('data-react-confirmation');
  await expect(page.locator('#hq-confirm-title')).toHaveText('Delete <literal> & note?');
  await expect(page.locator('#hq-confirm [value=cancel]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate('window.confirmResult')).toBe(false);
  await expect(page.locator('#dev-open')).toBeFocused();
  await page.evaluate(
    "window.confirmResult=undefined;void confirmHqAction('Delete again?', 'Delete').then(result=>window.confirmResult=result)",
  );
  await page.locator('#hq-confirm [value=confirm]').click();
  await expect.poll(() => page.evaluate('window.confirmResult')).toBe(true);
  await page.evaluate(
    "window.confirmResult=undefined;void confirmHqAction('Remove again?').then(result=>window.confirmResult=result)",
  );
  await expect(page.locator('#hq-confirm [value=cancel]')).toBeFocused();
  await expect(page.locator('[data-confirm-action]')).toHaveText('Remove');
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate('window.confirmResult')).toBe(false);
});
test('Shared confirmation rejects overlapping prompts and a workspace replaced while awaiting acceptance', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "void confirmHqAction('First question').then(result=>window.firstResult=result);void confirmHqAction('Second question').then(result=>window.secondResult=result)",
  );
  await expect.poll(() => page.evaluate('window.secondResult')).toBe(false);
  await expect(page.locator('#hq-confirm-title')).toHaveText('First question');
  await page.evaluate('state=structuredClone(state)');
  await page.locator('#hq-confirm [value=confirm]').click();
  await expect.poll(() => page.evaluate('window.firstResult')).toBe(false);
  await expect(page.locator('#toast-message')).toHaveText(
    'HQ changed in another tab. Please try again.',
  );
});
for (const width of [1440, 1001, 1000, 390])
  test(`Shared confirmation matches native geometry at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = migrationFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await p.evaluate(
          "void confirmHqAction('Delete this area and all of its content?', 'Delete')",
        );
        await expect(p.locator('#hq-confirm [value=cancel]')).toBeFocused();
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
        );
        runs.push(
          await p.locator('#hq-confirm,#hq-confirm :is(h2,button)').evaluateAll((es) =>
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
