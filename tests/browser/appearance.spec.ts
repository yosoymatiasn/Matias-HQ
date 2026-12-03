import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const modal = (p: Page) => p.locator('#appearance-dialog');
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
async function open(p: Page) {
  await p.locator('#account-menu summary').click();
  await p.getByRole('button', { name: 'Appearance', exact: true }).click();
  await expect(modal(p)).toHaveAttribute('data-react-appearance');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, migrationFixture());
});
test('Appearance previews all palettes, mode and spacing without saving and Cancel restores current preferences', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  await open(page);
  await expect(modal(page).locator('[name=palette]:checked')).toBeFocused();
  for (const [id, name] of [
    ['cafe', 'Café'],
    ['forest', 'Forest'],
    ['harbor', 'Harbor'],
    ['orbit', 'Orbit'],
    ['dusk', 'Dusk'],
    ['graphite', 'Graphite'],
  ]) {
    await modal(page).getByText(name, { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-palette', id);
  }
  await modal(page).getByText('Dark', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await modal(page).locator('[name=gridSpacing]').selectOption('roomy');
  await modal(page).locator('[name=pageGridSpacing]').selectOption('compact');
  await expect(page.locator('#main .portal-grid')).toHaveAttribute('data-grid-spacing', 'compact');
  expect(await stored(page)).toEqual(before);
  await modal(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-palette',
    before.preferences.appearance.palette,
  );
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    before.preferences.appearance.mode,
  );
  await expect(page.locator('#main .portal-grid')).toHaveAttribute('data-grid-spacing', 'standard');
  await expect(page.locator('#account-menu summary')).toBeFocused();
});
test('Appearance Apply retains page overrides, saves once and survives reload; Use default removes only the current override', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.evaluate(
    "state.preferences.gridSpacingOverrides={other:'roomy'};save();window.appearanceSaves=0;const originalSave=save;save=()=>{window.appearanceSaves++;originalSave()}",
  );
  await open(page);
  await modal(page).getByText('Harbor', { exact: true }).click();
  await modal(page).getByText('Dark', { exact: true }).click();
  await modal(page).locator('[name=gridSpacing]').selectOption('roomy');
  await modal(page).locator('[name=pageGridSpacing]').selectOption('compact');
  await modal(page).getByRole('button', { name: 'Apply', exact: true }).click();
  expect(await page.evaluate('window.appearanceSaves')).toBe(1);
  let f = await stored(page);
  expect(f.preferences.appearance).toEqual({ palette: 'harbor', mode: 'dark' });
  expect(f.preferences.gridSpacingOverrides).toEqual({
    other: 'roomy',
    'sandbox-example': 'compact',
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'harbor');
  await expect(page.locator('#main .portal-grid')).toHaveAttribute('data-grid-spacing', 'compact');
  await open(page);
  await modal(page).locator('[name=pageGridSpacing]').selectOption('');
  await modal(page).getByRole('button', { name: 'Apply', exact: true }).click();
  f = await stored(page);
  expect(f.preferences.gridSpacingOverrides).toEqual({ other: 'roomy' });
  await expect(page.locator('#main .portal-grid')).toHaveAttribute('data-grid-spacing', 'roomy');
});
test('Appearance drafts survive board refresh, merge current other-page overrides and reject restored sessions', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await open(page);
  await modal(page).getByText('Dusk', { exact: true }).click();
  await page.evaluate("state.preferences.gridSpacingOverrides={newer:'compact'};render()");
  await expect(modal(page).locator('[name=palette][value=dusk]')).toBeChecked();
  await modal(page).getByRole('button', { name: 'Apply', exact: true }).click();
  expect((await stored(page)).preferences.gridSpacingOverrides).toEqual({ newer: 'compact' });
  await open(page);
  await modal(page).getByText('Orbit', { exact: true }).click();
  await page.evaluate("state.restoreId='replacement'");
  const before = await page.evaluate('JSON.stringify(state)');
  await modal(page).getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(modal(page)).toBeVisible();
  expect(await page.evaluate('JSON.stringify(state)')).toBe(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'dusk');
});
test('Appearance omits page spacing outside boards and retains exportable quota-failed preferences', async ({
  page,
}) => {
  await page.goto('/#relationships/people');
  await open(page);
  await expect(modal(page).locator('[name=pageGridSpacing]')).toHaveCount(0);
  await modal(page).getByText('Orbit', { exact: true }).click();
  await page.evaluate(
    "Storage.prototype.setItem=function(){throw new DOMException('Full','QuotaExceededError')}",
  );
  await modal(page).getByRole('button', { name: 'Apply', exact: true }).click();
  expect(await page.evaluate('storageOK')).toBe(false);
  expect(
    await page.evaluate('JSON.parse(serializeHqBackup(state)).data.preferences.appearance.palette'),
  ).toBe('orbit');
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'orbit');
});
for (const width of [1440, 1001, 1000, 390])
  test(`Appearance geometry matches native at ${width}px`, async ({ browser }) => {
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
        const p = await c.newPage(),
          states = [];
        for (const route of ['sandbox-example', 'relationships/people']) {
          await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#${route}`);
          await p.evaluate('openAppearance()');
          await expect(modal(p).locator('[name=palette]:checked')).toBeFocused();
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator(
                '#appearance-dialog,#appearance-dialog :is(h2,label,fieldset,select,button,strong,small)',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          await p.keyboard.press('Escape');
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
