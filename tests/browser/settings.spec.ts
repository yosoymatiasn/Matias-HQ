import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const header = (page: Page, card = 'links', owner = 'sandbox-example') =>
  page.locator(`[data-react-header][data-owner="${owner}"][data-card="${card}"]`);
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
async function options(page: Page, card = 'links', owner = 'sandbox-example') {
  const button = header(page, card, owner).locator('.card-options');
  await button.focus();
  await button.press('Enter');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  const fixture = linksFixture();
  fixture.dashboard.cards.push({
    id: 'reading-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'reading',
  });
  fixture.dashboard.cards.push({
    id: 'dashboard-note',
    type: 'notes',
    title: 'Inbox note',
    note: 'Keep this content',
    items: [],
  });
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 4;
        canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
        fixture.media = [
          { id: 'settings-photo', title: 'Synthetic photo', image: canvas.toDataURL('image/jpeg') },
        ];
        localStorage.setItem(key, JSON.stringify(fixture));
      }
    },
    { key, fixture },
  );
});

test('React settings save immediately, preserve form focus and undo only setting fields', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#sandbox-example');
  await options(page);
  const original = (await stored(page)).areas[0].cards.find(
    (c: { id: string }) => c.id === 'links',
  );
  const dialog = page.locator('#editor');
  await dialog.getByText('Tiles', { exact: true }).click();
  await dialog.getByText('Compact', { exact: true }).click();
  await dialog.getByText('Half', { exact: true }).click();
  await dialog.getByText('Sage', { exact: true }).click();
  const title = dialog.locator('[name="compactCardTitle"]');
  await title.fill('  Updated resources  ');
  // The established title field commits on change, not on each keystroke.
  expect(
    (await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'links').title,
  ).toBe(original.title);
  await title.press('Tab');
  await dialog.locator('summary').filter({ hasText: 'Card icon' }).click();
  const icon = dialog.locator('[name="linkIcon"]');
  await icon.fill('★');
  await expect(icon).toBeFocused();
  await expect(dialog.locator('details')).toHaveAttribute('open', '');
  const changed = (await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'links');
  expect(changed).toMatchObject({
    title: 'Updated resources',
    appearance: 'compact',
    linkLayout: 'grid',
    width: 'half',
    tint: 'sage',
    visual: { icon: '★' },
  });
  await page.locator('#cancel').click();
  await expect(header(page).locator('.card-options')).toBeFocused();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  // A later content edit must survive settings undo.
  await page.evaluate(() =>
    window.hqBridge.updateNote('sandbox-example', 'notes', 'After settings'),
  );
  await page.locator('#toast-undo').click();
  expect((await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'links')).toEqual(
    original,
  );
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveValue(
    'After settings',
  );
  await page.reload();
  expect((await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'links')).toEqual(
    original,
  );
  expect(errors.filter((message) => !message.includes('net::ERR_FAILED'))).toEqual([]);
});

test('pin and unpin retain grouped undo, and replacement native editors release React ownership', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await options(page);
  await page.getByRole('button', { name: 'Pin to Dashboard', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pin to Dashboard', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('[data-add-compact-item]').click();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await expect(page.locator('#edit-heading-action button')).toHaveCount(0);
  await expect(page.locator('[name="name"]')).toBeVisible();
  await page.locator('[name="name"]').fill('Added through settings');
  await page.locator('[name="url"]').fill('https://example.com/new');
  await page.locator('#editor [type="submit"]').click();
  await page.locator('#toast-undo').click();
  const data = await stored(page);
  expect(data.dashboard.cards.some((c: { id: string }) => c.id === 'link-pin')).toBe(true);
  expect(data.areas[0].links.at(-1).name).toBe('Added through settings');
  expect(
    data.areas[0].cards.find((c: { id: string }) => c.id === 'links').appearance,
  ).toBeUndefined();
});

test('tab changes stay open, and Dashboard-owned cards move with their contents', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await options(page, 'notes');
  await page.locator('[name="cardTab"]').selectOption('references');
  await expect(header(page, 'notes')).toHaveCount(0);
  await expect(page.locator('#editor')).toBeVisible();
  await page.locator('#cancel').click();
  await page.locator('#toast-undo').click();
  await expect(header(page, 'notes')).toHaveCount(1);
  await page.goto('/#home');
  await options(page, 'dashboard-note', '#home');
  await expect(page.locator('[data-move-card]')).toBeDisabled();
  await page.locator('[name="cardDestination"]').selectOption('sandbox-example');
  await page.locator('[data-move-card]').click();
  await expect(page.locator('#editor')).not.toBeVisible();
  const data = await stored(page);
  expect(data.areas[0].cards.find((c: { id: string }) => c.id === 'dashboard-note').note).toBe(
    'Keep this content',
  );
  expect(data.dashboard.cards.some((c: { id: string }) => c.id === 'dashboard-note')).toBe(false);
});

test('People and Pinboard settings edit their own cards and removal respects confirmation', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await options(page, 'person-links', '#relationships/person/sample-person');
  await expect(page.locator('[name="cardTab"]')).toHaveCount(0);
  await expect(page.locator('[data-card-dashboard-pin]')).toHaveCount(0);
  await page.locator('#editor').getByText('Rose', { exact: true }).click();
  await page.locator('#cancel').click();
  await page.reload();
  const person = (await stored(page)).areas.find((a: { id: string }) => a.id === 'relationships')
    .people[0];
  expect(person.cards.find((c: { id: string }) => c.id === 'person-links').tint).toBe('rose');
  await page.goto('/#pinboard');
  await options(page, 'independent-note', '#pinboard');
  await page.locator('[data-delete-card]').click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
  await page.locator('[data-delete-card]').click();
  await page.locator('#hq-confirm').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(header(page, 'independent-note', '#pinboard')).toHaveCount(0);
  await page.reload();
  expect(
    (await stored(page)).pinboard.cards.some((c: { id: string }) => c.id === 'independent-note'),
  ).toBe(false);
  expect((await stored(page)).areas[0].notes).toBe(linksFixture().areas[0].notes);
});

test('Reading width help, localized native management and media selection retain their behavior', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/#sandbox-example/tab/references');
  await options(page, 'reading');
  await expect(page.locator('[name="cardView"]')).toHaveCount(0);
  await page.locator('#editor').getByText('Wide', { exact: true }).click();
  await expect(page.locator('[data-card-width-note]')).toHaveText(
    'Full and Wide use the same width here.',
  );
  await page.locator('[data-manage-readings]').click();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await expect(page.locator('[data-edit-reading="scene-note"]')).toBeVisible();
  await page.locator('#cancel').click();
  await page.goto('/#sandbox-example');
  await options(page);
  await page.locator('#editor summary').filter({ hasText: 'Card icon' }).click();
  const media = page.locator('[name="linkMedia"]');
  const value = await media.locator('option').nth(1).getAttribute('value');
  await media.selectOption(value!);
  await page.locator('#cancel').click();
  await page.reload();
  await expect(header(page).locator('.link-visual-photo img')).toBeVisible();
  expect(
    (await stored(page)).areas[0].cards.find((c: { id: string }) => c.id === 'links').visual
      .mediaId,
  ).toBe(value);
});

test('cross-tab workspace replacement closes settings and prevents late confirmation from deleting new data', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  await options(page, 'notes');
  await page.locator('[data-delete-card]').click();
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.restoreId = 'replacement-settings';
    data.areas[0].notes = 'Replacement contents';
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await page.locator('#hq-confirm').getByRole('button', { name: 'Remove', exact: true }).click();
  expect((await stored(page)).areas[0].cards.some((c: { id: string }) => c.id === 'notes')).toBe(
    true,
  );
  expect((await stored(page)).areas[0].notes).toBe('Replacement contents');
});

test('failed setting saves remain visible and exportable without changing stored data', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'personal-hq-v1') throw new DOMException('Synthetic quota', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  await options(page, 'notes');
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#cancel').click();
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveAttribute(
    'rows',
    '1',
  );
  await expect(page.locator('#toast-message')).toContainText('Browser storage is unavailable');
  expect(await stored(page)).toEqual(before);
  await page.locator('#sidebar-backups summary').click();
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export').click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const backup = JSON.parse(Buffer.concat(chunks).toString());
  expect(backup.data.areas[0].cards.find((c: { id: string }) => c.id === 'notes').appearance).toBe(
    'compact',
  );
});

for (const width of [1440, 1001, 1000, 390])
  test(`settings geometry matches vanilla at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      await page.goto('/#sandbox-example');
      await page.evaluate(
        ({ key, pinned }) => {
          const data = JSON.parse(localStorage.getItem(key)!);
          data.preferences.sidebar = { pinned, open: pinned };
          localStorage.setItem(key, JSON.stringify(data));
        },
        { key, pinned },
      );
      const measurements: Array<Array<{ x: number; y: number; width: number; height: number }>> =
        [];
      for (const legacy of [true, false]) {
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#sandbox-example`);
        const button = header(page).locator('.card-options');
        await button.focus();
        await button.press('Enter');
        if (!legacy)
          await expect(page.locator('#fields')).toHaveAttribute('data-react-settings', '');
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        measurements.push(
          await page
            .locator(
              '#editor, #fields, #fields fieldset, #editor .card-settings-pin, #editor .card-settings-remove',
            )
            .evaluateAll((elements) =>
              elements.map((el) => {
                const { x, y, width, height } = el.getBoundingClientRect();
                return { x, y, width, height };
              }),
            ),
        );
        if (!legacy && !pinned && [1440, 390].includes(width))
          await page.screenshot({ path: info.outputPath(`settings-${width}.png`), fullPage: true });
      }
      expect(measurements[1]).toHaveLength(measurements[0].length);
      measurements[0].forEach((box, i) => {
        for (const key of ['x', 'y', 'width', 'height'] as const)
          expect(Math.abs(box[key] - measurements[1][i][key])).toBeLessThanOrEqual(1);
      });
    }
  });

test('Sandbox settings stay isolated and Escape releases the dialog root and returns focus', async ({
  page,
}) => {
  await page.goto('/?sandbox-preview=notes#sandbox-example');
  const before = await stored(page);
  await options(page, 'notes');
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('[name="compactCardTitle"]').fill('Sandbox title');
  await page.locator('[name="compactCardTitle"]').press('Tab');
  await page.keyboard.press('Escape');
  await expect(page.locator('#editor')).not.toBeVisible();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await expect(header(page, 'notes').locator('.card-options')).toBeFocused();
  expect(await stored(page)).toEqual(before);
  await options(page, 'notes');
  await expect(page.locator('[name="compactCardTitle"]')).toHaveValue('Sandbox title');
  await page.keyboard.press('Escape');
});

test('Spanish Reading settings retain their localized management action', async ({ page }) => {
  await page.goto('/#spanish');
  await options(page, 'cuentos', 'spanish');
  await expect(page.locator('[data-manage-readings]')).toHaveText('Editar lecturas›');
  await page.locator('[data-manage-readings]').click();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-settings');
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('[data-edit-reading=""]')).toBeVisible();
});
