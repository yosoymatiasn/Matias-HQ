import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const header = (page: Page, id: string, owner = 'sandbox-example') =>
  page.locator(`[data-react-header][data-owner="${owner}"][data-card="${id}"]`);
async function options(page: Page, id: string, owner = 'sandbox-example') {
  const button = header(page, id, owner).locator('.card-options');
  await button.focus();
  await button.press('Enter');
}
async function rename(page: Page, id: string, title: string, owner = 'sandbox-example') {
  const h = header(page, id, owner);
  await expect(h).toHaveAttribute('data-react-owned', '');
  await h.locator('[data-edit-card-title]').focus();
  await h.locator('[data-edit-card-title]').press('Enter');
  await h.getByRole('textbox', { name: 'Card title', exact: true }).fill(title);
  await h.getByRole('textbox', { name: 'Card title', exact: true }).press('Enter');
  await expect(h.locator('[data-edit-card-title]')).toBeFocused();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  const fixture = linksFixture();
  for (const id of ['tasks', 'gallery', 'favorites', 'upcoming'])
    fixture.dashboard.cards.push({
      id: `${id}-pin`,
      type: 'pinned',
      areaId: 'sandbox-example',
      cardId: id,
    });
  fixture.areas[0].cards.push({
    id: 'empty-gallery',
    type: 'photos',
    title: 'Empty gallery',
    items: [],
    tabId: 'references',
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (localStorage.getItem(key)) return;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 4;
      canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
      fixture.media = [
        { id: 'header-photo', title: 'Header sample', image: canvas.toDataURL('image/jpeg') },
      ];
      for (const card of fixture.areas[0].cards)
        if (card.type === 'photos') for (const item of card.items) item.mediaId = 'header-photo';
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('task progress updates through legacy completion, pins and cross-tab changes', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  await expect(header(page, 'tasks')).toHaveAttribute('data-react-owned', '');
  await expect(header(page, 'tasks').locator('small')).toHaveText('1/4 complete');
  await header(page, 'tasks')
    .locator('..')
    .getByRole('checkbox', { name: 'Complete Call the rehearsal space', exact: true })
    .click();
  await expect(header(page, 'tasks').locator('small')).toHaveText('2/4 complete');
  await rename(page, 'tasks', 'Practice tasks');
  await page.goto('/#home');
  await expect(header(page, 'tasks').locator('[data-edit-card-title]')).toHaveText(
    'Practice tasks',
  );
  await expect(header(page, 'tasks').locator('small')).toHaveText('2/4 complete');
  await expect(header(page, 'tasks').locator('.dashboard-card-origin')).toHaveAttribute(
    'href',
    '#sandbox-example/tab/work',
  );
  const other = await context.newPage();
  await other.goto('/#sandbox-example');
  await header(other, 'tasks').locator('..').locator('.completed-tasks summary').click();
  await header(other, 'tasks')
    .locator('..')
    .getByRole('checkbox', { name: 'Complete Print the sides', exact: true })
    .click();
  await expect(header(page, 'tasks').locator('small')).toHaveText('1/4 complete');
  await page.reload();
  await expect(header(page, 'tasks').locator('small')).toHaveText('1/4 complete');
});

test('Gallery header adds to the source from a pin and preserves Compact controls and native undo', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#home');
  await header(page, 'gallery').getByRole('button', { name: 'Add photo', exact: true }).focus();
  await header(page, 'gallery')
    .getByRole('button', { name: 'Add photo', exact: true })
    .press('Enter');
  await page.locator('[name="mediaPhoto"]').selectOption('header-photo');
  await page.locator('[name="itemTitle"]').fill('From pinned gallery');
  await page.locator('#editor [type="submit"]').click();
  await expect(
    header(page, 'gallery')
      .locator('..')
      .getByRole('button', { name: 'View From pinned gallery', exact: true }),
  ).toBeVisible();
  await options(page, 'gallery');
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#cancel').click();
  await expect(header(page, 'gallery').locator('.card-options')).toBeFocused();
  await expect(
    header(page, 'gallery').getByRole('button', { name: 'Add photo', exact: true }),
  ).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(
    header(page, 'gallery').getByRole('button', { name: 'Add photo', exact: true }),
  ).toHaveCount(1);
  await page.goto('/#sandbox-example/tab/references');
  await rename(page, 'gallery', 'Photos to keep');
  await rename(page, 'empty-gallery', 'Waiting photos');
  await expect(
    page.getByRole('button', { name: 'Add photo to Waiting photos', exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    header(page, 'gallery')
      .locator('..')
      .getByRole('button', { name: 'View From pinned gallery', exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test('Favorites and Upcoming header titles retain native settings and source identity', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await rename(page, 'favorites', 'Listening shelf');
  await options(page, 'favorites');
  await page.locator('#editor').getByText('Sage', { exact: true }).click();
  await page.locator('#cancel').click();
  await expect(header(page, 'favorites').locator('.card-options')).toBeFocused();
  await rename(page, 'upcoming', 'Ahead this week');
  await options(page, 'upcoming');
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await page.locator('#cancel').click();
  await page.goto('/#home');
  await expect(header(page, 'favorites').locator('[data-edit-card-title]')).toHaveText(
    'Listening shelf',
  );
  await expect(header(page, 'upcoming').locator('[data-edit-card-title]')).toHaveText(
    'Ahead this week',
  );
});

test('People task headers omit progress while Pinboard task headers retain it', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await rename(page, 'reminders', 'Sam reminders', '#relationships/person/sample-person');
  await expect(
    header(page, 'reminders', '#relationships/person/sample-person').locator('small'),
  ).toHaveCount(0);
  await options(page, 'reminders', '#relationships/person/sample-person');
  await page.locator('#editor').getByText('Half', { exact: true }).click();
  await page.locator('#cancel').click();
  await expect(
    header(page, 'reminders', '#relationships/person/sample-person').locator('.card-options'),
  ).toBeFocused();
  await page.goto('/#pinboard');
  await rename(page, 'groceries', 'Groceries for home', '#pinboard');
  await expect(header(page, 'groceries', '#pinboard').locator('small')).toHaveText('0/4 complete');
});

test('routine headers retain source titles and schedule changes through the native form', async ({
  page,
}) => {
  await page.goto('/#routines');
  await rename(page, 'sample-daily', 'Morning practice', 'routines');
  await page.goto('/#home');
  const h = header(page, 'sample-daily', 'routines');
  await expect(h.locator('[data-edit-card-title]')).toHaveText('Morning practice');
  await expect(h).toHaveAttribute('data-header-variant', 'scheduled-routine');
  const schedule = h.getByRole('button', {
    name: 'Dashboard schedule for Morning practice',
    exact: true,
  });
  await schedule.focus();
  await schedule.press('Enter');
  await page.locator('#cancel').click();
  await expect(schedule).toBeFocused();
  await schedule.press('Enter');
  await page.locator('[name="routineMode"]').selectOption('off');
  await page.locator('#cancel').click();
  await expect(h).not.toBeVisible();
  await page.locator('#toast-undo').click();
  await expect(h).toBeVisible();
  await page.reload();
  await expect(h).toBeVisible();
});

for (const width of [1440, 1001, 1000, 390])
  test(`all source header layouts match vanilla at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      await page.goto('/#home');
      await page.evaluate(
        ({ key, pinned }) => {
          const data = JSON.parse(localStorage.getItem(key)!);
          data.preferences.sidebar = { pinned, open: pinned };
          localStorage.setItem(key, JSON.stringify(data));
        },
        { key, pinned },
      );
      for (const route of ['#home', '#sandbox-example/tab/references']) {
        const measurements: Array<Array<{ x: number; y: number; width: number; height: number }>> =
          [];
        for (const legacy of [true, false]) {
          await page.goto(`/${legacy ? '?hq-legacy=1' : ''}${route}`);
          if (!legacy)
            await expect(
              page.locator('[data-react-header][data-react-owned]').first(),
            ).toBeVisible();
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          measurements.push(
            await page
              .locator(
                '[data-react-header], [data-react-header] h2, [data-react-header] small, [data-react-header] .portal-icon-button',
              )
              .evaluateAll((elements) =>
                elements.map((el) => {
                  const { x, y, width, height } = el.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          if (!legacy && !pinned && route === '#home' && [1440, 390].includes(width))
            await page.screenshot({
              path: info.outputPath(`all-headers-${width}.png`),
              fullPage: true,
            });
        }
        expect(measurements[1]).toHaveLength(measurements[0].length);
        measurements[0].forEach((box, i) => {
          for (const key of ['x', 'y', 'width', 'height'] as const)
            expect(Math.abs(box[key] - measurements[1][i][key])).toBeLessThanOrEqual(1);
        });
      }
    }
  });
