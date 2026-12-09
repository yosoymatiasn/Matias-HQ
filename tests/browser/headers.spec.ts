import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import type { Page } from '@playwright/test';
const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const header = (page: Page, card = 'notes', owner = 'sandbox-example') =>
  page.locator(`[data-react-header][data-owner="${owner}"][data-card="${card}"]`);
const savedTitle = (page: Page) =>
  page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key)!).areas[0].cards.find(
        (c: { id: string }) => c.id === 'notes',
      ).title,
    key,
  );
async function beginTitle(page: Page, card = 'notes', owner = 'sandbox-example') {
  const h = header(page, card, owner);
  await h.locator('[data-edit-card-title]').focus();
  await h.locator('[data-edit-card-title]').press('Enter');
  return h.getByRole('textbox', { name: 'Card title', exact: true });
}
async function options(page: Page, card = 'notes', owner = 'sandbox-example') {
  const button = header(page, card, owner).locator('.card-options');
  await button.focus();
  await button.press('Enter');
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
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, fixture },
  );
});

test('React titles commit, cancel and become untitled without losing content or focus', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#sandbox-example');
  await expect(header(page)).toHaveAttribute('data-react-owned', '');
  let input = await beginTitle(page);
  await input.fill('  Scene\nnotes  ');
  await input.press('Enter');
  await expect(
    header(page).getByRole('button', { name: 'Rename Scene notes', exact: true }),
  ).toBeFocused();
  expect(await savedTitle(page)).toBe('Scene notes');
  await expect(page.getByRole('textbox', { name: 'Scene notes', exact: true })).toContainText(
    'Start with one clear choice.',
  );
  input = await beginTitle(page);
  await input.fill('Cancel this');
  await input.press('Escape');
  expect(await savedTitle(page)).toBe('Scene notes');
  await expect(
    header(page).getByRole('button', { name: 'Rename Scene notes', exact: true }),
  ).toBeFocused();
  input = await beginTitle(page);
  await input.fill('');
  await input.press('Enter');
  await expect(header(page).locator('h2')).toHaveAttribute('role', 'presentation');
  await expect(header(page).locator('..')).toHaveClass(/untitled-note/);
  await expect(
    header(page).getByRole('button', { name: 'Add card title', exact: true }),
  ).toBeFocused();
  await page.reload();
  expect(await savedTitle(page)).toBe('');
  expect(errors).toEqual([]);
});

test('Titles across card types share one edit session and respect composition', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  let input = await beginTitle(page);
  await input.fill('React draft');
  await page.locator('[data-title-card="tasks"] [data-edit-card-title]').click();
  expect(await savedTitle(page)).toBe('React draft');
  const legacy = page.locator('[data-title-card="tasks"] textarea');
  await legacy.fill('Legacy draft');
  input = await beginTitle(page);
  await expect(page.locator('[data-title-card="tasks"] [data-edit-card-title]')).toHaveText(
    'Legacy draft',
  );
  await input.fill('Composing title');
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  await expect(input).toBeVisible();
  expect(await savedTitle(page)).toBe('React draft');
  await input.press('Escape');
  expect(await savedTitle(page)).toBe('React draft');
});

test('pending titles flush on route replacement and page exit', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const input = await beginTitle(page);
  await input.fill('Before navigation');
  await page.evaluate(() => {
    location.hash = '#home';
  });
  await expect(header(page).locator('[data-edit-card-title]')).toHaveText('Before navigation');
  await expect(header(page).locator('.dashboard-card-origin')).toHaveAttribute(
    'href',
    /#\/areas\/creative-practice/,
  );
  const pinned = await beginTitle(page);
  await pinned.fill('Before reload');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  expect(await savedTitle(page)).toBe('Before reload');
});

test('restoring another workspace discards a pending title while ordinary cross-tab changes preserve it', async ({
  page,
  context,
}) => {
  await page.goto('/#sandbox-example');
  const input = await beginTitle(page);
  await input.fill('Local draft');
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.areas[0].notes = 'Other tab body';
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await expect(header(page).locator('[data-edit-card-title]')).toHaveText('Local draft');
  const pending = await beginTitle(page);
  await pending.fill('Must not leak into restore');
  await other.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.restoreId = 'synthetic-replacement';
    data.areas[0].cards.find((c: { id: string }) => c.id === 'notes').title = 'Restored title';
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await expect(header(page).locator('[data-edit-card-title]')).toHaveText('Restored title');
  expect(await savedTitle(page)).toBe('Restored title');
});

test('source-bound header settings retain grouped undo and focus across pin removal', async ({
  page,
}) => {
  await page.goto('/#home');
  await options(page);
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#editor').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(header(page).locator('.card-options')).toBeFocused();
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveAttribute(
    'rows',
    '1',
  );
  await page.locator('#toast-undo').click();
  await expect(page.getByRole('textbox', { name: 'Rehearsal notes', exact: true })).toHaveAttribute(
    'rows',
    '3',
  );
  await options(page);
  await page.getByRole('button', { name: 'Pin to Dashboard', exact: true }).click();
  await expect(header(page)).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(header(page)).toHaveCount(1);
  await page.goto('/#sandbox-example');
  await expect(header(page).locator('[data-edit-card-title]')).toHaveText('Rehearsal notes');
});

test('independent owners, link header visuals and failed title saves stay compatible', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  const h = page.locator('[data-react-header][data-card="person-links"]');
  await h.locator('[data-edit-card-title]').click();
  await h.getByRole('textbox', { name: 'Card title', exact: true }).fill('Sam resources');
  await h.getByRole('textbox', { name: 'Card title', exact: true }).press('Enter');
  await expect(
    page.getByRole('button', { name: 'Add link to Sam resources', exact: true }),
  ).toBeVisible();
  await page.goto('/#sandbox-example');
  await options(page, 'links');
  await page.locator('#editor summary').filter({ hasText: 'Card icon' }).click();
  await page.locator('[name="linkIcon"]').fill('★');
  await page.locator('#editor').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(header(page, 'links').locator('.link-visual')).toHaveText('★');
  await page.reload();
  await expect(header(page, 'links').locator('.link-visual')).toHaveText('★');
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'personal-hq-v1') throw new DOMException('Synthetic quota', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  const input = await beginTitle(page);
  await input.fill('Unsaved title');
  await input.press('Enter');
  await expect(header(page).locator('[data-edit-card-title]')).toHaveText('Unsaved title');
  await expect(page.locator('#toast-message')).toContainText('Browser storage is unavailable');
  expect(await savedTitle(page)).toBe('Rehearsal notes');
});

for (const width of [1440, 1001, 1000, 390])
  test(`shared header geometry matches legacy at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const boxes = () =>
      page
        .locator('[data-react-header], [data-react-header] h2, [data-react-header] .card-options')
        .evaluateAll((elements) =>
          elements.map((el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return { x, y, width, height };
          }),
        );
    await page.goto('/?hq-legacy=1#home');
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const previous = await boxes();
    const count = await page.locator('[data-react-header]').count();
    await page.goto('/#home');
    await expect(page.locator('[data-react-header][data-react-owned]')).toHaveCount(count);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    const candidate = await boxes();
    expect(candidate).toHaveLength(previous.length);
    previous.forEach((box, i) => {
      for (const key of ['x', 'y', 'width', 'height'] as const)
        expect(Math.abs(candidate[i][key] - box[key])).toBeLessThanOrEqual(1);
    });
    if (width === 1440 || width === 390)
      await page.screenshot({ path: info.outputPath(`headers-${width}.png`), fullPage: true });
  });
