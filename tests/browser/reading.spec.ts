import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
const require = createRequire(import.meta.url);
const { readingFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const route = '/#sandbox-example/tab/references';
const host = '[data-react-card="reading"][data-owner="sandbox-example"][data-card="reading"]';
const reading = (page: Page) => page.locator(host);
const stored = (page: Page) =>
  page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key)!).areas[0].cards.find(
        (card: { id: string }) => card.id === 'reading',
      ),
    key,
  );
async function manage(page: Page) {
  const options = page.getByRole('button', { name: 'Options for Scene readings', exact: true });
  await options.focus();
  await options.press('Enter');
  await page.locator('[data-manage-readings]').click();
}

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture: readingFixture() },
  );
});

test('Reading rotates once, preserves keyboard focus, and shares progress with its pin', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#home');
  await expect(reading(page)).toHaveAttribute('data-react-owned', '');
  await expect(reading(page).locator('h3')).toHaveText('The first read');
  await reading(page).getByRole('button', { name: 'Another', exact: true }).press('Enter');
  await expect(reading(page).locator('h3')).toHaveText('Scene study notes');
  await expect(reading(page).getByRole('button', { name: 'Another', exact: true })).toBeFocused();
  await reading(page).getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(reading(page).locator('h3')).toHaveText('The first read');
  await expect(
    reading(page).getByRole('button', { name: 'Mark as read', exact: true }),
  ).toBeFocused();
  await expect(reading(page).getByRole('button', { name: 'Another', exact: true })).toHaveCount(0);
  expect((await stored(page)).items.filter((item: { read?: boolean }) => item.read)).toHaveLength(
    1,
  );
  await page.goto(route);
  await expect(reading(page).locator('h3')).toHaveText('The first read');
  await page.reload();
  await reading(page).getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(reading(page)).toContainText('You’re caught up.');
  await expect(
    reading(page).getByRole('button', { name: 'Manage readings', exact: true }),
  ).toBeFocused();
  await reading(page).getByRole('button', { name: 'Manage readings', exact: true }).click();
  await page.locator('[data-pool-read="script"]').uncheck();
  await page.locator('#cancel').click();
  await expect(reading(page).locator('h3')).toHaveText('Scene study notes');
  expect(errors).toEqual([]);
});

test('text reading opens the native document and cross-tab progress updates the React card', async ({
  page,
  context,
}) => {
  await page.goto(route);
  const other = await context.newPage();
  await other.goto('/#home');
  await reading(page).getByRole('button', { name: 'Read', exact: true }).click();
  await expect(page.locator('.reading-document-text')).toContainText('Read once without stopping.');
  await page.locator('[data-reading-status]').check();
  await expect(reading(other).locator('h3')).toHaveText('Scene study notes');
  await page.locator('[data-reading-status]').uncheck();
  await page.locator('#cancel').click();
  expect((await stored(page)).items[0].read).toBe(false);
  await expect(reading(page).locator('h3')).toHaveText('Scene study notes');
  const external = reading(page).getByRole('link', { name: 'Read', exact: true });
  await expect(external).toHaveAttribute('target', '_blank');
  await expect(external).toHaveAttribute('rel', 'noopener noreferrer');
});

test('native reading management adds, validates, edits, deletes and undoes without losing source', async ({
  page,
}) => {
  await page.goto(route);
  await manage(page);
  await page.locator('[data-edit-reading=""]').click();
  await page.locator('[name="readingTitle"]').fill('A <new> reading');
  await page.locator('[name="readingURL"]').fill('javascript:alert(1)');
  await page.locator('#editor').getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('[name="readingTitle"]')).toBeVisible();
  await page.locator('[name="readingURL"]').fill('obsidian://open?vault=Example&file=Scene');
  await page.locator('#editor').getByRole('button', { name: 'Save', exact: true }).click();
  const edit = page.getByRole('button', { name: 'Edit reading: A <new> reading', exact: true });
  await expect(edit).toBeFocused();
  await expect(
    page.getByRole('link', { name: 'A <new> reading', exact: true }),
  ).not.toHaveAttribute('target');
  await edit.press('Enter');
  await page.locator('[name="readingText"]').fill('Stored text.');
  await page.locator('#editor').getByRole('button', { name: 'Save', exact: true }).click();
  await edit.press('Enter');
  await page.getByRole('button', { name: 'Remove reading', exact: true }).click();
  await expect(edit).toHaveCount(0);
  await page.locator('#cancel').click();
  await page.locator('#toast-undo').click();
  await manage(page);
  await expect(edit).toHaveCount(1);
  await page.reload();
  expect((await stored(page)).items.at(-1).text).toBe('Stored text.');
});

test('empty and Spanish Reading cards retain their language and source ownership', async ({
  page,
}) => {
  await page.goto(route);
  const empty = page.locator('[data-react-card="reading"][data-card="empty-reading"]');
  await expect(empty).toContainText('No readings yet.');
  await empty.getByRole('button', { name: 'Add reading', exact: true }).click();
  await page.locator('[name="readingTitle"]').fill('Independent reading');
  await page.locator('[name="readingText"]').fill('Independent text.');
  await page.locator('#editor').getByRole('button', { name: 'Save', exact: true }).click();
  await page.locator('#cancel').click();
  await page.reload();
  await expect(empty.locator('h3')).toHaveText('Independent reading');
  expect((await stored(page)).items[0].read).not.toBe(true);
  await page.goto('/#spanish');
  const spanish = page.locator('[data-react-card="reading"][data-card="cuentos"]');
  await expect(spanish.getByRole('link', { name: 'Leer', exact: true })).toBeVisible();
  await expect(spanish).toContainText('min aprox.');
  await spanish.getByRole('button', { name: 'Marcar como leída', exact: true }).click();
  await expect(spanish.getByRole('button', { name: 'Otra lectura', exact: true })).toHaveCount(0);
});

test('Reading save failure keeps progress exportable; raw restore replaces the React selection', async ({
  page,
}) => {
  await page.goto(route);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'personal-hq-v1') throw new DOMException('Synthetic quota', 'QuotaExceededError');
      return set.call(this, key, value);
    };
  });
  await reading(page).getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(page.locator('#toast-message')).toContainText('Browser storage is unavailable');
  await expect(reading(page).locator('h3')).toHaveText('Scene study notes');
  expect((await stored(page)).items[0].read).not.toBe(true);
  await page.locator('#sidebar-backups summary').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#export').click();
  const backup = JSON.parse(readFileSync((await (await downloading).path())!, 'utf8'));
  expect(
    backup.data.areas[0].cards.find((c: { id: string }) => c.id === 'reading').items[0].read,
  ).toBe(true);
  const fixture = readingFixture();
  fixture.areas[0].cards.find((c: { id: string }) => c.id === 'reading').items[0].title =
    'Restored reading';
  const file = {
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  };
  await page.locator('#file').setInputFiles(file);
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('#toast-message')).toContainText('Could not save the backup');
  await expect(reading(page).locator('h3')).toHaveText('Scene study notes');
  await page.reload();
  await page.locator('#file').setInputFiles(file);
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(reading(page).locator('h3')).toHaveText('Restored reading');
  await page.reload();
  await expect(reading(page).locator('h3')).toHaveText('Restored reading');
});

test('linked routine completion updates the React Reading card and keeps progress on uncheck', async ({
  page,
  context,
}) => {
  await page.goto('/#spanish');
  const card = page.locator('[data-react-card="reading"][data-card="cuentos"]');
  const original = await card.locator('h3').textContent();
  const routine = await context.newPage();
  await routine.goto('/#routines');
  const complete = routine.getByRole('checkbox', { name: 'Complete Read one cuento', exact: true });
  await complete.check();
  await expect(card.locator('h3')).not.toHaveText(original!);
  const next = await card.locator('h3').textContent();
  await complete.uncheck();
  await expect(card.locator('h3')).toHaveText(next!);
  await page.reload();
  await expect(card.locator('h3')).toHaveText(next!);
});

test('Sandbox Reading uses React and does not persist progress', async ({ page }) => {
  await page.goto('/?sandbox-preview=reading#sandbox-example');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await expect(reading(page)).toHaveAttribute('data-react-owned', '');
  await reading(page).getByRole('button', { name: 'Mark as read', exact: true }).click();
  await expect(reading(page).locator('h3')).toHaveText('Scene study notes');
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await page.reload();
  await expect(reading(page).locator('h3')).toHaveText('The first read');
});

for (const width of [1440, 1001, 1000, 390])
  test(`Reading geometry matches legacy at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const boxes = () =>
      reading(page)
        .locator('.reading-rotation-content, h3, .reading-rotation-actions')
        .evaluateAll((elements) =>
          elements.map((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
    await page.goto('/?hq-legacy=1#sandbox-example/tab/references');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const old = await boxes();
    await page.goto(route);
    await expect(reading(page)).toHaveAttribute('data-react-owned', '');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const current = await boxes();
    expect(current).toHaveLength(old.length);
    for (let i = 0; i < old.length; i++)
      for (const key of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(current[i][key] - old[i][key])).toBeLessThanOrEqual(1);
    if (width === 1440 || width === 390)
      await page.screenshot({ path: info.outputPath(`reading-${width}.png`), fullPage: true });
  });
