import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { weatherFixture } = require('../helpers/weather.cjs');

async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
}
async function owns(page: Page, marker: string) {
  await expect(page.locator('dialog[open]')).toHaveCount(1);
  await expect(page.locator(`[data-react-${marker}]`).first()).toBeVisible();
}
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript((fixture) => {
    if (window.top !== window || location.protocol === 'about:') return;
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(fixture));
  }, weatherFixture());
  page.on('pageerror', (error) => {
    throw error;
  });
});

test('production account, area, weather and Music dialogs use React without comparison renderers', async ({
  page,
}) => {
  await page.goto('/?hq-legacy=1#home');
  // Production ignores the retired comparison query; rollback replaces the artifact.
  await expect(page.locator('#main[data-react-page]')).toHaveCount(1);
  for (const [selector, marker] of [
    ['[data-edit="profile-avatar"]', 'avatar-editor'],
    ['[data-edit="media-library"]', 'media-library'],
    ['[data-open-appearance]', 'appearance'],
  ]) {
    const menu = page.locator('#account-menu');
    await menu.locator('summary').click();
    if (marker === 'avatar-editor')
      await menu.getByRole('button', { name: 'Profile', exact: true }).click();
    await menu.locator(selector).click();
    await owns(page, marker);
    await close(page);
  }
  for (const [selector, marker] of [
    ['#sidebar [data-edit="new-area"]', 'area-editor'],
    ['#sidebar [data-edit="area-groups"]', 'area-organizer'],
    ['[data-open-weather-location]', 'weather-locations'],
    ['[data-open-weather-forecast]', 'weather-forecast'],
  ]) {
    await page.locator(selector).click();
    await owns(page, marker);
    await close(page);
  }
  if (process.env.VITE_HQ_BETA !== 'true')
    await page.locator('[data-music-action="expand"]').click();
  await page.locator('[data-music-action="settings"]').click();
  await owns(page, 'music-settings');
});

test('production card settings, creation, links, reading and gallery dialogs remain available', async ({
  page,
}) => {
  for (const route of ['sandbox-example', 'sandbox-example/tab/references']) {
    await page.goto('/#' + route);
    const options = page.locator('.card-options');
    const count = await options.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await options.nth(i).focus();
      await options.nth(i).press('Enter');
      await owns(page, 'settings');
      await close(page);
    }
  }
  await page.locator('[data-edit="new-card"]').click();
  await owns(page, 'card-creation');
  await close(page);
  await page.goto('/#sandbox-example/tab/work');
  await page.locator('[data-react-links][data-card="links"] .item-edit-button').first().focus();
  await page
    .locator('[data-react-links][data-card="links"] .item-edit-button')
    .first()
    .press('Enter');
  await owns(page, 'link-editor');
  await close(page);
  await page.goto('/#sandbox-example/tab/references');
  await page.locator('[data-react-header][data-card="reading"] .card-options').focus();
  await page.locator('[data-react-header][data-card="reading"] .card-options').press('Enter');
  await page.locator('[data-manage-readings]').click();
  await expect(page.locator('[data-react-reading-dialog]')).toHaveAttribute(
    'data-react-reading-dialog',
    'pool',
  );
  await page.locator('[data-edit-reading=""]').click();
  await expect(page.locator('[data-react-reading-dialog]')).toHaveAttribute(
    'data-react-reading-dialog',
    'edit',
  );
  await close(page);
  await page.locator('[data-react-header][data-card="gallery"] [data-edit="profile-item"]').click();
  await expect(page.locator('[data-react-gallery-dialog]')).toHaveAttribute(
    'data-react-gallery-dialog',
    'edit',
  );
});

test('production moves an Area checklist and keeps it in the destination after reload', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const source = page.locator(
    '[data-react-header][data-owner="sandbox-example"][data-card="tasks"]',
  );
  const options = source.getByRole('button', { name: 'Options for Next actions' });
  await options.focus();
  await options.press('Enter');
  await owns(page, 'settings');
  await page
    .getByRole('combobox', { name: 'Move to', exact: true })
    .selectOption({ label: 'Spanish' });
  await page.getByRole('button', { name: 'Move card', exact: true }).click();

  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(source).toHaveCount(0);
  await expect(page.locator('#toast-message')).toHaveText('Moved to Spanish.');

  await page.goto('/#spanish');
  const movedTask = page.getByRole('checkbox', { name: 'Complete Call the rehearsal space' });
  await expect(movedTask).toBeVisible();
  await page.reload();
  await expect(movedTask).toBeVisible();

  await page.goto('/#sandbox-example');
  await expect(page.getByRole('heading', { name: 'Creative practice', exact: true })).toBeVisible();
  await expect(source).toHaveCount(0);
});

test('production action editing, Focus and History persist through reload', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const details = page.locator('[data-react-task-body] [data-inline-task-details]').first();
  await details.focus();
  await details.press('Enter');
  await owns(page, 'action-details');
  await close(page);
  await page.locator('#nav a[href="#home"]').click();
  await page.locator('#today-add-task').click();
  await owns(page, 'focus-dialog');
  await close(page);
  await page.locator('[data-open-daily-history]').click();
  await expect(page.locator('[data-react-history-region="log"]')).toBeVisible();
  const note = page.locator('[data-history-note]');
  await note.fill('Production History survives reload');
  await close(page);
  await page.reload();
  await page.locator('[data-open-daily-history]').click();
  await expect(note).toHaveValue('Production History survives reload');
});

test('production People and NYC editors retain creation and reload behavior', async ({ page }) => {
  await page.goto('/#relationships/people');
  await page.locator('[data-edit="new-person"]').click();
  await owns(page, 'person-editor');
  await close(page);
  await page.goto('/#around-nyc');
  await page.locator('[data-edit="nyc"]').first().click();
  await owns(page, 'nyc-editor');
  await page.locator('#fields [name=url]').fill('https://example.org/production-place');
  await page.locator('#fields [name=title]').fill('Production place');
  await page.locator('#edit-form [type=submit]').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Production place', exact: true })).toBeVisible();
});

test('old direct Sandbox bookmarks load the isolated production artifact', async ({ page }) => {
  await page.goto('/?sandbox-preview=tasks&mode=dark#sandbox-example');
  await expect(page).toHaveURL(/\/sandbox\.html\?sandbox-preview=tasks&mode=dark#sandbox-example$/);
  await expect(page.locator('[data-react-task-body]')).toBeVisible();
});

test('production legacy import preserves unknown data and rejects a replacement that cannot be saved', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const fixture = weatherFixture();
  fixture.areas[0].notes = 'Restored in production';
  fixture.futureExtension = { retained: ['unknown data'] };
  const note = page.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
  const file = {
    name: 'legacy-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  };
  await page.locator('#file').setInputFiles(file);
  await expect(page.locator('#hq-confirm')).toHaveAttribute('data-react-confirmation');
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(note).toHaveValue('Restored in production');
  await page.reload();
  await expect(note).toHaveValue('Restored in production');
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!).futureExtension),
  ).toEqual({ retained: ['unknown data'] });
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'personal-hq-v1')
        throw new DOMException('Synthetic quota failure', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  fixture.areas[0].notes = 'Must not replace active data';
  await page
    .locator('#file')
    .setInputFiles({ ...file, buffer: Buffer.from(JSON.stringify(fixture)) });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('#toast-message')).toContainText('Could not save the backup');
  await expect(note).toHaveValue('Restored in production');
});
