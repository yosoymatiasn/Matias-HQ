import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { readingFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const fields = (page: Page) => page.locator('[data-react-reading-dialog]');
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const card = (data: ReturnType<typeof readingFixture>) =>
  data.areas[0].cards.find((c: { id: string }) => c.id === 'reading');
async function pool(page: Page, spanish = false) {
  await page.evaluate((spanish) => {
    eval(
      spanish
        ? "editReadingPool('spanish',readingCardAt('spanish','cuentos'))"
        : "editReadingPool('sandbox-example',readingCardAt('sandbox-example','reading'))",
    );
  }, spanish);
  await expect(fields(page)).toHaveAttribute('data-react-reading-dialog', 'pool');
}
async function edit(page: Page, id: string) {
  const button = fields(page).locator(`[data-edit-reading="${id}"]`);
  await button.locator('..').hover();
  await button.click();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript(
    ({ key, f }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(f));
    },
    { key, f: readingFixture() },
  );
});
test('Reading pool and document retain source progress, back focus, links and escaped text', async ({
  page,
}) => {
  await page.goto('/#home');
  await pool(page);
  await expect(page.locator('#edit-title')).toBeFocused();
  await expect(
    fields(page).getByRole('link', { name: 'Scene study notes', exact: true }),
  ).toHaveAttribute('target', '_blank');
  await fields(page).locator('[data-open-pool-reading="scene-note"]').click();
  await expect(fields(page)).toHaveAttribute('data-react-reading-dialog', 'document');
  await expect(fields(page).locator('[data-reading-status]')).toBeFocused();
  await expect(fields(page).locator('.reading-document-text')).toContainText(
    'Read once without stopping.',
  );
  await fields(page).locator('[data-reading-status]').check();
  await fields(page).locator('[data-reading-status]').uncheck();
  expect(card(await stored(page)).readingPickId).toBe('script');
  await page.locator('[data-return-reading-pool]').click();
  await expect(fields(page).locator('[data-edit-reading="scene-note"]')).toBeFocused();
  await expect(fields(page).locator('[data-pool-read="scene-note"]')).not.toBeChecked();
  await edit(page, 'scene-note');
  await fields(page).locator('[name="readingTitle"]').fill('<b>A title</b>');
  await fields(page).locator('[name="readingText"]').fill('<script>Literal text</script>');
  await fields(page)
    .locator('[name="readingURL"]')
    .fill('obsidian://open?vault=Example&file=Scene');
  await page.locator('#edit-form [type="submit"]').click();
  await fields(page).locator('[data-open-pool-reading="scene-note"]').click();
  await expect(page.locator('#edit-title')).toHaveText('<b>A title</b>');
  await expect(fields(page).locator('.reading-document-text')).toHaveText(
    '<script>Literal text</script>',
  );
  await expect(fields(page).locator('script')).toHaveCount(0);
  await expect(
    fields(page).getByRole('link', { name: 'Open reading', exact: true }),
  ).not.toHaveAttribute('target');
});
test('Spanish creation keeps localized validation, metadata, limits, selection and Save-to-pool focus', async ({
  page,
}) => {
  await page.goto('/#spanish');
  await pool(page, true);
  await expect(fields(page).locator('[lang="es-AR"]')).toBeVisible();
  await expect(page.locator('#cancel')).toHaveText('Cerrar');
  await fields(page).locator('[data-edit-reading=""]').click();
  await expect(fields(page).locator('[name="readingTitle"]')).toBeFocused();
  await expect(page.locator('#cancel')).toHaveText('Cancel');
  await fields(page).locator('[name="readingTitle"]').fill('  Una lectura  ');
  await fields(page).locator('[name="readingURL"]').fill('javascript:alert(1)');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('#toast-message')).toContainText('Ingresá un título');
  await fields(page).locator('[name="readingURL"]').fill('');
  await fields(page).locator('[name="readingText"]').fill('  Texto nuevo.\nOtra línea.  ');
  await fields(page).locator('summary').click();
  for (const [name, value] of [
    ['readingSource', '  Borges  '],
    ['readingKind', '  Cuento  '],
    ['readingMinutes', '  5–8  '],
  ]) {
    await fields(page).locator(`[name="${name}"]`).fill(value);
    await expect(fields(page).locator(`[name="${name}"]`)).toHaveAttribute('maxlength', '500');
  }
  await expect(fields(page).locator('[name="readingText"]')).toHaveAttribute('maxlength', '20000');
  await expect(fields(page).locator('[name="readingURL"]')).toHaveAttribute('maxlength', '1500');
  await fields(page).locator('[name="readingRead"]').check();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(fields(page)).toHaveAttribute('data-react-reading-dialog', 'pool');
  await expect(
    fields(page).getByRole('button', { name: 'Editar lectura: Una lectura', exact: true }),
  ).toBeFocused();
  const saved = (await stored(page)).areas
    .find((a: { id: string }) => a.id === 'spanish')
    .cards.find((c: { id: string }) => c.id === 'cuentos')
    .items.at(-1);
  expect(saved).toMatchObject({
    title: 'Una lectura',
    text: 'Texto nuevo.\nOtra línea.',
    source: 'Borges',
    kind: 'Cuento',
    minutes: '5–8',
    read: true,
  });
  await page.reload();
  expect(
    (await stored(page)).areas
      .find((a: { id: string }) => a.id === 'spanish')
      .cards.find((c: { id: string }) => c.id === 'cuentos')
      .items.at(-1),
  ).toEqual(saved);
});
test('Reading edit drafts survive board/cross-tab changes without overwriting untouched read progress', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await pool(page);
  await edit(page, 'scene-note');
  await fields(page).locator('[name="readingText"]').fill('  Retained\ndraft  ');
  await fields(page).locator('summary').click();
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const c = data.areas[0].cards.find((c: { id: string }) => c.id === 'reading');
    c.items[0].read = true;
    c.readingPickId = 'script';
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(data) }));
  }, key);
  await expect(fields(page).locator('[name="readingText"]')).toHaveValue('  Retained\ndraft  ');
  await expect(fields(page).locator('details')).toHaveAttribute('open', '');
  await page.locator('#edit-form [type="submit"]').click();
  expect(card(await stored(page)).items[0]).toMatchObject({ text: 'Retained\ndraft', read: true });
  expect(card(await stored(page)).readingPickId).toBe('script');
  await expect(fields(page).locator('[data-edit-reading="scene-note"]')).toBeFocused();
});
test('Reading removal refreshes the pool and keyboard undo restores selection without losing later edits', async ({
  page,
}) => {
  await page.goto('/#home');
  await pool(page);
  await edit(page, 'scene-note');
  const remove = page.locator('[data-remove-reading]');
  await remove.focus();
  await remove.press('Enter');
  await expect(fields(page)).toHaveAttribute('data-react-reading-dialog', 'pool');
  await expect(fields(page).locator('[data-edit-reading="scene-note"]')).toHaveCount(0);
  await expect(page.locator('#toast-undo')).toBeFocused();
  await page.evaluate(
    "readingCardAt('sandbox-example','reading').items[0].title='Later title';save();render()",
  );
  await page.locator('#toast-undo').click();
  expect(card(await stored(page)).readingPickId).toBe('scene-note');
  await expect(fields(page)).toContainText('Later title');
  await edit(page, 'scene-note');
  await page.locator('[data-remove-reading]').click();
  await edit(page, 'script');
  await page.locator('[data-remove-reading]').click();
  await expect(fields(page).locator('.empty')).toHaveText('No readings yet.');
  await fields(page).locator('[data-edit-reading=""]').click();
  await expect(fields(page).locator('[name="readingTitle"]')).toBeFocused();
});
test('Reading close/replacement/restore cleanup rejects late changes and retains a missing-item draft', async ({
  page,
}) => {
  await page.goto('/#home');
  await pool(page);
  await edit(page, 'scene-note');
  const before = await stored(page);
  await fields(page).locator('[name="readingText"]').fill('Discard me');
  await page.keyboard.press('Escape');
  expect(await stored(page)).toEqual(before);
  await expect(fields(page)).toHaveCount(0);
  await expect(page.locator('#edit-secondary-action')).toBeEmpty();
  await pool(page);
  await fields(page).locator('[data-open-pool-reading="scene-note"]').click();
  await page.evaluate("state.restoreId='replacement'");
  await fields(page).locator('[data-reading-status]').click();
  await expect(fields(page).locator('[data-reading-status]')).not.toBeChecked();
  expect(await stored(page)).toEqual(before);
  await page.evaluate("portalEditor('Replacement','<p>Native controls</p>',null)");
  await expect(fields(page)).toHaveCount(0);
  await expect(page.locator('#edit-secondary-action')).toBeEmpty();
  await pool(page);
  await edit(page, 'scene-note');
  await page.evaluate("readingCardAt('sandbox-example','reading').items.shift()");
  await fields(page).locator('[name="readingTitle"]').fill('Unavailable');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(fields(page)).toHaveAttribute('data-react-reading-dialog', 'edit');
  expect(await stored(page)).toEqual(before);
});
test('Reading editor keeps failed-save additions exportable and Sandbox dialogs isolated', async ({
  page,
}) => {
  await page.goto('/?sandbox-preview=reading#sandbox-example');
  const original = await stored(page);
  await pool(page);
  await fields(page).locator('[data-edit-reading=""]').click();
  await fields(page).locator('[name="readingTitle"]').fill('Sandbox');
  await fields(page).locator('[name="readingText"]').fill('Only here');
  await page.locator('#edit-form [type="submit"]').click();
  expect(await stored(page)).toEqual(original);
  await page.goto('/#home');
  await pool(page);
  await fields(page).locator('[data-edit-reading=""]').click();
  await fields(page).locator('[name="readingTitle"]').fill('Unsaved but exportable');
  await fields(page).locator('[name="readingText"]').fill('Text');
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await page.locator('#edit-form [type="submit"]').click();
  await expect(fields(page)).toHaveAttribute('data-react-reading-dialog', 'pool');
  expect(await stored(page)).toEqual(original);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const part of stream!) text += part;
  expect(card(JSON.parse(text).data).items.at(-1).title).toBe('Unsaved but exportable');
});
