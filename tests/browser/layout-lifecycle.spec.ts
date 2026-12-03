import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
test('grid measurements settle without observer loops across resize, edits and page replacement', async ({
  context,
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript((fixture) => {
    if (window.top !== window || location.protocol === 'about:') return;
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, migrationFixture());
  await page.goto('/#home');
  for (const route of ['home', 'sandbox-example', 'around-nyc', 'sandbox-example']) {
    await page.evaluate((route) => {
      location.hash = route;
    }, route);
    for (const width of [1440, 1001, 1000, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
          ),
      );
      await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
    }
  }
  const note = page.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
  await note.fill('A growing note.\n'.repeat(30));
  await page.setViewportSize({ width: 1440, height: 900 });
  await note.fill('Short again.');
  await page.locator('#nav a[href="#home"]').click();
  await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
  await page.waitForTimeout(100);
  expect(errors).toEqual([]);
});
