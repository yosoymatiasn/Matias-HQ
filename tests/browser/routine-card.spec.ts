import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const body = (page: Page, id = 'routine') =>
  page.locator(`[data-react-routine-body][data-owner="sandbox-example"][data-card="${id}"]`);
const card = (data: any, id = 'routine') => data.areas[0].cards.find((c: any) => c.id === id);
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  card(fixture).note = 'A small routine note';
  fixture.dashboard.cards.push({
    id: 'routine-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'routine',
  });
  fixture.areas[0].cards.push({
    id: 'separate-routine',
    type: 'routine',
    title: 'Separate steps',
    note: 'Independent note',
    items: [],
    tabId: 'work',
  });
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});
test('Routine notes retain raw multiline text, source/pin identity and pagehide/reload saves', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const note = body(page).getByRole('textbox', { name: 'Routine note' });
  await expect(note).toHaveValue('A small routine note');
  await note.fill('  First line\nSecond line  ');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect(card(await stored(page)).note).toBe('  First line\nSecond line  ');
  await page.goto('/#home');
  await expect(note).toHaveValue('  First line\nSecond line  ');
  await note.fill('Edited from the pin');
  await page.goto('/#sandbox-example');
  await expect(note).toHaveValue('Edited from the pin');
  await page.reload();
  await expect(note).toHaveValue('Edited from the pin');
});
test('clearing a Routine note preserves the following checkbox click and keyboard collapse', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const note = body(page).getByRole('textbox', { name: 'Routine note' });
  const checkbox = body(page).getByRole('checkbox').first();
  await note.fill('');
  await expect(note).toBeVisible();
  const bounds = (await checkbox.boundingBox())!;
  await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await expect(checkbox).toBeChecked();
  await expect(note).toHaveCount(0);
  const data = await stored(page);
  expect(data.completions['2026-12-02']).toContain(data.areas[0].routine[0].id);
  await page.evaluate(
    "state.areas[0].cards.find(c=>c.id==='routine').note='Again';save();render();",
  );
  await note.fill('');
  await note.press('Tab');
  await expect(note).toHaveCount(0);
  await page.reload();
  await expect(note).toHaveCount(0);
});
test('Routine Add from Area and pin writes once to the correct source and keeps input focus', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  const input = body(page).getByRole('textbox', { name: 'Add a routine step…' });
  await input.fill('  Added in Area  ');
  await input.press('Enter');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  expect((await stored(page)).areas[0].routine).toHaveLength(before.areas[0].routine.length + 1);
  await body(page, 'separate-routine')
    .getByRole('textbox', { name: 'Add a routine step…' })
    .fill('Separate step');
  await body(page, 'separate-routine')
    .getByRole('button', { name: 'Add item', exact: true })
    .click();
  expect(card(await stored(page), 'separate-routine').items.map((i: any) => i.text)).toEqual([
    'Separate step',
  ]);
  await page.goto('/#home');
  await input.fill('Added from pin');
  await input.press('Enter');
  await expect(input).toBeFocused();
  expect((await stored(page)).areas[0].routine).toHaveLength(before.areas[0].routine.length + 2);
  await page.reload();
  await expect(
    body(page).getByRole('button', { name: 'Edit title of Added from pin', exact: true }),
  ).toBeVisible();
  const scheduled = page.locator('[data-react-routine-body][data-owner="routines"]').first();
  await expect(scheduled.locator('.add')).toHaveCount(0);
});
test('empty scheduled Routines keep their message and do not offer the Area Add form', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.evaluate(
    "const card=state.areas[0].cards.find(c=>c.id==='separate-routine');card.dashboardRoutine={mode:'always'};delete card.note;save();render();",
  );
  await expect(body(page, 'separate-routine')).toHaveText(
    'Add a small step to make starting easier.',
  );
  await expect(body(page, 'separate-routine').locator('.add')).toHaveCount(0);
  await page.goto('/#sandbox-example');
  await expect(body(page, 'separate-routine').locator('.empty')).toHaveCount(0);
  await expect(
    body(page, 'separate-routine').getByRole('textbox', { name: 'Add a routine step…' }),
  ).toBeVisible();
});
test('Routine note pending edits survive cross-tab refresh and quota failures stay exportable', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const note = body(page).getByRole('textbox', { name: 'Routine note' });
  await note.fill('Pending local note');
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.areas[0].cards.find((c: any) => c.id === 'routine').note = 'Remote note';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await expect(note).toHaveValue('Pending local note');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect(card(await stored(page)).note).toBe('Pending local note');
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await note.fill('Export after quota');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect(card(await stored(page)).note).toBe('Pending local note');
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(card(JSON.parse(raw).data).note).toBe('Export after quota');
});
test('Routine rows retain drag cancellation, saved order and inline editing', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const rows = body(page).locator('[data-task-row]');
  const before = (await stored(page)).areas[0].routine.map((i: any) => i.id);
  async function begin() {
    await rows.nth(1).scrollIntoViewIfNeeded();
    const a = (await rows.nth(0).locator('.task-row-title').boundingBox())!;
    const b = (await rows.nth(1).boundingBox())!;
    await page.mouse.move(a.x + 10, a.y + a.height / 2);
    await page.mouse.down();
    await expect(rows.nth(0)).toHaveClass(/reorder-dragging/);
    await page.mouse.move(b.x + 50, b.y + b.height * 0.8, { steps: 5 });
    await expect(rows.nth(1)).toHaveAttribute('data-reorder-drop');
  }
  await begin();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await stored(page)).areas[0].routine.map((i: any) => i.id)).toEqual(before);
  await begin();
  await page.mouse.up();
  expect((await stored(page)).areas[0].routine.map((i: any) => i.id)).toEqual([
    before[1],
    before[0],
  ]);
  await page.reload();
  await expect(rows.first()).toHaveAttribute('data-id', before[1]);
  await rows.first().locator('.task-row-title').click();
  await expect(rows.first().locator('textarea:visible')).toBeFocused();
});
test('Sandbox Routine additions remain isolated from saved data', async ({ page }) => {
  await page.goto('/?sandbox-preview=routine#home');
  const before = await stored(page);
  const host = page.locator('[data-react-routine-body]');
  await expect(host).toHaveCount(1);
  const input = host.getByRole('textbox', { name: 'Add a routine step…' });
  await input.fill('Sandbox step');
  await input.press('Enter');
  await expect(
    host.getByRole('button', { name: 'Edit title of Sandbox step', exact: true }),
  ).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await page.reload();
  await expect(
    host.getByRole('button', { name: 'Edit title of Sandbox step', exact: true }),
  ).toHaveCount(0);
});
