import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const area = async (page: Page) => (await stored(page)).areas[0];
const ready = async (page: Page) => expect(page.locator('[data-react-top-bar]')).toHaveCount(1);
const menu = (page: Page) => page.locator('#account-menu');
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture: migrationFixture() },
  );
});

test('top bar menus retain theme preview, Escape and appearance focus', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await ready(page);
  const summary = menu(page).locator('summary');
  const appearance = page.locator('#appearance-dialog');
  const openAppearance = async () => {
    await summary.press('Enter');
    await menu(page).getByRole('button', { name: 'Appearance', exact: true }).press('Enter');
  };
  await summary.press('Enter');
  await expect(menu(page).getByRole('button', { name: 'Dark mode', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(menu(page)).not.toHaveAttribute('open');
  await expect(summary).toBeFocused();
  await openAppearance();
  await appearance.getByText('Dark', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect((await stored(page)).preferences.appearance.mode).toBe('light');
  await appearance.getByRole('button', { name: 'Apply', exact: true }).click();
  expect((await stored(page)).preferences.appearance.mode).toBe('dark');
  await expect(summary).toBeFocused();
  await openAppearance();
  await page.locator('#appearance-dialog').getByText('Light', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page
    .locator('#appearance-dialog')
    .getByRole('button', { name: 'Cancel', exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(menu(page).locator('summary')).toBeFocused();
  await menu(page).locator('summary').press('Enter');
  await page.locator('h1').click();
  await expect(menu(page)).not.toHaveAttribute('open');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('top bar opens shared history, search, profile and media editors', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await ready(page);
  await page.locator('[data-open-daily-history]').click();
  await expect(page.locator('#daily-history-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Search HQ', exact: true }).click();
  await expect(page.locator('#hq-search')).toBeVisible();
  await page.locator('#hq-search-input').fill('Rehearsal');
  await expect(page.locator('#hq-search-results')).toContainText('Rehearsal');
  await page.keyboard.press('Escape');
  await expect(page.locator('#hq-search-input')).toHaveValue('');
  await page.keyboard.press('Escape');
  await menu(page).locator('summary').click();
  await menu(page).getByRole('button', { name: 'Profile', exact: true }).click();
  await menu(page).getByRole('button', { name: 'Profile picture', exact: true }).click();
  await expect(page.locator('#edit-title')).toHaveText('Profile picture');
  await page.locator('#cancel').click();
  await menu(page).locator('summary').click();
  await menu(page).getByRole('button', { name: 'Media Library', exact: true }).click();
  await expect(page.locator('#edit-title')).toHaveText('Media Library');
  await page.locator('#cancel').click();
  await menu(page).locator('summary').click();
  await expect(menu(page).getByRole('link', { name: 'Open calendar' })).toHaveCount(0);
});

test('phone Workspace groups backup actions and restores the same workspace format', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#sandbox-example');
  await ready(page);
  const account = menu(page);
  const summary = account.locator('summary');
  const profile = account.getByRole('button', { name: 'Profile', exact: true });
  const workspace = account.getByRole('button', { name: 'Workspace', exact: true });
  const restore = account.getByRole('button', { name: 'Restore backup', exact: true });
  await summary.press('Enter');
  const panel = account.locator('.account-menu-panel');
  await expect(panel.locator('.account-menu-identity')).toContainText('Personal HQ');
  await expect(panel.locator('.account-menu-section')).toHaveCount(3);
  const bounds = (await panel.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  await profile.press('Enter');
  await expect(profile).toHaveAttribute('aria-expanded', 'true');
  await workspace.press('Enter');
  await expect(workspace).toHaveAttribute('aria-expanded', 'true');
  await expect(profile).toHaveAttribute('aria-expanded', 'false');
  await expect(restore).toBeVisible();
  await expect(account.getByRole('button', { name: 'Workspace sync', exact: true })).toHaveCount(0);
  await expect(account.getByRole('button', { name: 'Media Library', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(summary).toBeFocused();
  await summary.press('Enter');
  await expect(workspace).toHaveAttribute('aria-expanded', 'false');
  await workspace.press('Enter');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    account.getByRole('button', { name: 'Export backup', exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^personal-hq-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(backup.format).toBe('matias-hq-backup');
  expect(backup.data.areas[0].name).toBe((await area(page)).name);
  await expect(summary).toBeFocused();

  await summary.press('Enter');
  await workspace.press('Enter');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), restore.click()]);
  backup.data.areas[0].name = 'Restored studio';
  await chooser.setFiles({
    name: 'hq-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  const confirm = page.locator('dialog[open]');
  await expect(confirm).toContainText('Replace your current Personal HQ data');
  await confirm.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Restored studio' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Restored studio' })).toBeVisible();
});

test('Area and Person top bars keep their distinct source actions', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await page.locator('[name="name"]').fill('Creative studio');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(page.locator('h1')).toHaveText('Creative studio');
  await page.goto('/#relationships/person/sample-person');
  await ready(page);
  await expect(page.getByRole('link', { name: 'Back to People', exact: true })).toHaveAttribute(
    'href',
    '#/people-directory',
  );
  await page.getByRole('button', { name: 'Edit Sam Rivera', exact: true }).click();
  await expect(page.locator('#edit-title')).toHaveText('Edit person');
  await expect(
    page
      .getByRole('dialog', { name: 'Edit person', exact: true })
      .getByRole('textbox', { name: 'Name', exact: true }),
  ).toHaveValue('Sam Rivera');
  await page.locator('#cancel').click();
  await page.getByRole('link', { name: 'Back to People', exact: true }).click();
  await expect(page.locator('h1')).toHaveText('People directory');
  await expect(page.locator('.portal-tab-list')).toHaveCount(0);
  await expect(page.locator('#portal-tab-editor')).toHaveCount(0);
  await page.locator('#nav a[href="#/areas/relationships"]').click();
  await expect(page.locator('.portal-tab-list a[aria-current="page"]')).toHaveText('Overview');
  await expect(page.locator('.portal-tab-menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add tab', exact: true })).toBeVisible();
});

test('tab renaming validates and cancels drafts then restores active-tab focus on save', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await expect(page.locator('[data-react-tabs]')).toHaveCount(1);
  await page.locator('.portal-tab-menu summary').click();
  await page.getByRole('button', { name: 'Rename tab', exact: true }).click();
  const input = page.locator('#portal-tab-editor input');
  await expect(input).toBeFocused();
  await input.fill('   ');
  await page.locator('#portal-tab-editor [type="submit"]').click();
  expect(await input.evaluate((el: HTMLInputElement) => el.validationMessage)).toBe(
    'Enter a tab name.',
  );
  await input.fill('Discard me');
  await input.press('Escape');
  await expect(page.locator('#portal-tab-editor')).not.toBeVisible();
  await expect(page.locator('.portal-tab-menu summary')).toBeFocused();
  await page.locator('.portal-tab-menu summary').press('Enter');
  await page.getByRole('button', { name: 'Rename tab', exact: true }).click();
  await input.fill('Practice');
  await input.press('Enter');
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toHaveText('Practice');
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toBeFocused();
  await page.reload();
  expect((await area(page)).tabs[0].title).toBe('Practice');
});

test('tab creation and removal preserve card ownership and confirmation', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const before = (await area(page)).cards;
  await page.getByRole('button', { name: 'Add tab', exact: true }).click();
  await page.locator('#fields [name="tabTitle"]').fill('New tab');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toHaveText('New tab');
  expect((await area(page)).tabs).toHaveLength(3);
  await page
    .locator('.portal-tab-list')
    .getByRole('link', { name: 'Materials and references', exact: true })
    .click();
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toBeFocused();
  await page.locator('.portal-tab-menu summary').click();
  await page.getByRole('button', { name: 'Remove tab', exact: true }).click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Cancel', exact: true }).click();
  expect((await area(page)).tabs).toHaveLength(3);
  await page.locator('.portal-tab-menu summary').click();
  await page.getByRole('button', { name: 'Remove tab', exact: true }).click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toHaveText('Work');
  const after = (await area(page)).cards;
  expect(after.map((c: { id: string }) => c.id)).toEqual(before.map((c: { id: string }) => c.id));
  for (const card of before.filter((c: { tabId: string }) => c.tabId === 'references'))
    expect(after.find((c: { id: string }) => c.id === card.id).tabId).toBe('work');
  await page.reload();
  expect((await area(page)).tabs).toHaveLength(2);
});

test('tab pointer reorder retains the selected tab and saved card assignments', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await expect(page.locator('[data-react-tabs]')).toHaveCount(1);
  const work = await page.locator('.portal-tab-list [data-reorder-item="work"]').boundingBox();
  const references = await page
    .locator('.portal-tab-list [data-reorder-item="references"]')
    .boundingBox();
  await page.mouse.move(work!.x + work!.width / 2, work!.y + work!.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await page.mouse.move(
    references!.x + references!.width / 2,
    references!.y + references!.height / 2,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect
    .poll(async () => (await area(page)).tabs.map((tab: { id: string }) => tab.id))
    .toEqual(['references', 'work']);
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toHaveText('Work');
  await expect(page).toHaveURL(/\/tab\/work$/);
  expect((await area(page)).cards.find((c: { id: string }) => c.id === 'notes').tabId).toBe('work');
  await page.reload();
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toHaveText('Work');
});

test('Dashboard clock and weather controls survive React rendering and route return', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-12-02T15:00:00Z') });
  await page.goto('/#home');
  await ready(page);
  await expect(page.locator('[data-react-dashboard-header] [data-dashboard-clock]')).toHaveCount(1);
  const clock = page.locator('[data-dashboard-clock]');
  const before = await clock.textContent();
  await page.clock.runFor(61000);
  await expect(clock).not.toHaveText(before!);
  await page.locator('[data-open-weather-location]').click();
  await expect(page.locator('#weather-location-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#nav a[href="#pinboard"]').click();
  await expect(page.locator('[data-dashboard-clock]')).toHaveCount(0);
  await page.locator('#nav a[href="#home"]').click();
  await expect(page.locator('[data-react-dashboard-header] [data-dashboard-weather]')).toHaveCount(
    1,
  );
});

for (const width of [1440, 1001, 1000, 390])
  test(`top bar and tab geometry match vanilla at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-12-02T15:00:00Z'));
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
      for (const route of [
        '#home',
        '#sandbox-example',
        '#/people-directory',
        '#relationships/person/sample-person',
      ]) {
        const boxes: Array<Array<{ x: number; y: number; width: number; height: number }>> = [];
        for (const legacy of [true, false]) {
          await page.goto(`/${legacy ? '?hq-legacy=1' : ''}${route}`);
          if (!legacy) await ready(page);
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          boxes.push(
            await page
              .locator(
                '.app-top-bar, .app-top-content, .app-top-actions, .app-page-title, .app-top-bar h1, .app-top-bar button, .app-top-bar summary, .app-top-bar time, .portal-tab-bar, .portal-tab-list a, .portal-tab-actions',
              )
              .evaluateAll((elements) =>
                elements.map((el) => {
                  const { x, y, width, height } = el.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          if (
            !legacy &&
            !pinned &&
            [1440, 390].includes(width) &&
            ['#home', '#sandbox-example'].includes(route)
          )
            await page.screenshot({
              path: info.outputPath(`${route.slice(1)}-${width}.png`),
              fullPage: true,
            });
        }
        expect(boxes[1], route).toHaveLength(boxes[0].length);
        boxes[0].forEach((box, i) => {
          for (const axis of ['x', 'y', 'width', 'height'] as const)
            expect(
              Math.abs(box[axis] - boxes[1][i][axis]),
              `${route} ${i} ${axis}`,
            ).toBeLessThanOrEqual(1);
        });
      }
    }
  });

test('top bar avatar preserves saved media and crop coordinates across routes', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 4;
    canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
    data.media = [{ id: 'avatar-fixture', title: 'Avatar', image: canvas.toDataURL('image/jpeg') }];
    data.profile.avatar = { mediaId: 'avatar-fixture', x: 25, y: 75, zoom: 150 };
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  await ready(page);
  const avatar = page.locator('#account-menu summary .avatar-photo');
  await expect(avatar).toHaveCount(1);
  await expect(avatar).toHaveCSS('--avatar-x', '25%');
  await expect(avatar).toHaveCSS('--avatar-y', '75%');
  await expect(avatar).toHaveCSS('--avatar-zoom', '1.5');
  await page.locator('#nav a[href="#pinboard"]').click();
  await expect(avatar).toHaveCount(1);
  expect((await stored(page)).profile.avatar).toEqual({
    mediaId: 'avatar-fixture',
    x: 25,
    y: 75,
    zoom: 150,
  });
});
