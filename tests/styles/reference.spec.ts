import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { galleryFixture } = require('../helpers/fixtures.cjs');

const browserTime = new Date('2026-12-02T17:00:00Z');
// The fixture runs in Node. Use the same local calendar day as the New York browser.
const fixtureTime = new Date(2026, 11, 2, 12);

// Frozen output of Site v50 / 36d2a13. Candidate CSS must never regenerate this oracle.
const properties = [
  'display',
  'color',
  'backgroundColor',
  'borderTopColor',
  'borderTopWidth',
  'borderRadius',
  'padding',
  'gap',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'opacity',
  'outlineColor',
  'outlineWidth',
  'outlineOffset',
  'boxShadow',
  'minHeight',
  'visibility',
  'animationDuration',
  'transitionDuration',
];
const board = [
  '#main',
  '.app-top-bar',
  '.portal-tab-list',
  '.portal-grid',
  '.portal-grid > .panel',
  '.card-options',
  '[data-task-body] .add input',
  '.portal-note',
  '.portal-add-card',
];
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((image) => image.complete)
        .map((image) => image.decode().catch(() => {})),
    );
  });
  // Initial board measurements follow paint; do not capture while they are being applied.
  await page.waitForTimeout(450);
}
async function capture(page: Page, selectors: string[], geometry = false) {
  await settle(page);
  for (const selector of selectors)
    await expect(page.locator(selector).first(), selector).toBeAttached();
  return page.evaluate(
    ({ selectors, properties, geometry }) =>
      selectors.map((selector) => ({
        selector,
        elements: [...document.querySelectorAll<HTMLElement>(selector)]
          .slice(0, 3)
          .map((element) => {
            const style = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            return {
              styles: Object.fromEntries(
                properties.map((property) => [property, Reflect.get(style, property)]),
              ),
              ...(geometry
                ? {
                    box: [box.x, box.y, box.width, box.height].map(
                      (n) => Math.round(n * 100) / 100,
                    ),
                  }
                : {}),
            };
          }),
      })),
    { selectors, properties, geometry },
  );
}
async function settings(page: Page) {
  await page.locator('[data-react-header][data-card="tasks"] .card-options').first().focus();
  await page.locator('[data-react-header][data-card="tasks"] .card-options').first().press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
}
const editor = [
  '#editor',
  '#edit-title',
  '.card-settings-fields',
  '.card-display-settings',
  '.card-icon-option',
  '.dialog-actions button',
];
for (const palette of ['forest', 'cafe', 'orbit', 'dusk', 'harbor', 'graphite']) {
  for (const mode of ['light', 'dark']) {
    test(`${palette}-${mode} shared styles and interactions`, async ({ page, context }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await context.route('https://**', (route) => route.abort());
      const fixture = galleryFixture(fixtureTime);
      fixture.preferences.appearance = { palette, mode };
      fixture.preferences.sidebar = { pinned: true, open: true };
      fixture.dev = {
        board: '',
        notes: [{ id: 'style-note', text: 'Style reference note', date: '2026-12-01' }],
      };
      await context.addInitScript((f) => {
        if (window.top === window && !localStorage.getItem('personal-hq-v1'))
          localStorage.setItem('personal-hq-v1', JSON.stringify(f));
      }, fixture);
      await page.clock.setFixedTime(browserTime);
      await page.goto('/#sandbox-example');
      await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
      const samples: Record<string, unknown> = {};
      samples.board = await capture(page, board);
      const options = page.locator('[data-react-header][data-card="tasks"] .card-options').first();
      await page.locator('.panel[data-reorder-item="tasks"]').hover();
      await options.hover();
      samples.hover = await capture(page, ['.card-options:hover']);
      await page.keyboard.press('Tab');
      await options.focus();
      samples.focus = await capture(page, ['.card-options:focus-visible']);
      await page.locator('#dev-open').click();
      samples.dev = await capture(page, [
        '#dev-panel',
        '.dev-heading',
        '#dev-draft',
        '.dev-note',
        '.dev-note textarea',
        '.dev-capture button',
        '.dev-note-check',
      ]);
      // Empty capture exercises its actual disabled state; nonempty exercises its enabled state.
      await page.locator('#dev-draft').fill('Draft');
      samples.devEnabled = await capture(page, ['.dev-capture button']);
      await page.keyboard.press('Escape');
      await page.locator('[data-open-daily-history]').click();
      if (process.env.HQ_STYLE_REFERENCE !== '1') {
        const nextWeek = page.getByRole('button', { name: 'Next week', exact: true });
        await expect(nextWeek).toBeEnabled();
        await expect(nextWeek).toHaveCSS('opacity', '1');
        // V50 ended at today. Exercise the same disabled control style for the frozen comparison.
        await nextWeek.evaluate((button: HTMLButtonElement) => {
          button.disabled = true;
        });
      }
      samples.history = await capture(page, [
        '#daily-history-dialog',
        '.history-calendar',
        '#daily-history-dialog textarea',
        '#daily-history-dialog input',
        '#daily-history-dialog button',
      ]);
      await page.keyboard.press('Escape');
      await settings(page);
      samples.settings = await capture(page, editor);
      expect(JSON.stringify(samples, null, 2)).toMatchSnapshot(`${palette}-${mode}.json`);
    });
  }
}
// The candidate intentionally redesigns the 390px layout. The mobile production test
// owns that layout's acceptance checks while the v50 phone captures remain reproducible.
const referenceWidths =
  process.env.HQ_STYLE_REFERENCE === '1' ? [1440, 1001, 1000, 390] : [1440, 1001, 1000];
for (const width of referenceWidths)
  for (const pinned of [true, false]) {
    test(`layout-${width}-${pinned}`, async ({ page, context }) => {
      await page.setViewportSize({ width, height: 900 });
      await context.route('https://**', (route) => route.abort());
      const fixture = galleryFixture(fixtureTime);
      fixture.preferences.sidebar = { pinned, open: pinned };
      await context.addInitScript((f) => {
        if (window.top === window && !localStorage.getItem('personal-hq-v1'))
          localStorage.setItem('personal-hq-v1', JSON.stringify(f));
      }, fixture);
      await page.clock.setFixedTime(browserTime);
      await page.goto('/#sandbox-example');
      await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
      const samples: Record<string, unknown> = { board: await capture(page, board, true) };
      await settings(page);
      samples.settings = await capture(page, editor, true);
      expect(JSON.stringify(samples, null, 2)).toMatchSnapshot(`layout-${width}-${pinned}.json`);
    });
  }
test('forced colors retain native focus and controls', async ({ page, context }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    (f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)),
    galleryFixture(fixtureTime),
  );
  await page.clock.setFixedTime(browserTime);
  await page.goto('/#sandbox-example');
  await settings(page);
  expect(JSON.stringify(await capture(page, editor), null, 2)).toMatchSnapshot(
    'forced-colors.json',
  );
});
