import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { nycFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (p: Page) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const category = (p: Page, id = 'live') => p.locator(`[data-nyc-category="${id}"]`);
const row = (p: Page, id = 'show') => p.locator(`.nyc-entry[data-reorder-item="${id}"]`);
const save = (p: Page) => p.locator('#edit-form [type=submit]').click();
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: nycFixture(), key },
  );
});
test('NYC views retain literal labels, details, link visuals and native layout boundaries', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await expect(page.locator('[data-react-nyc-view]')).toHaveCount(7);
  await expect(row(page).locator('.link-visual-text')).toHaveText('Show <one> & more');
  await expect(row(page).locator('.nyc-note')).toHaveText('Bring a friend <today>');
  await expect(row(page).locator('.nyc-meta')).toHaveText('Midtown · Theatre · Free');
  await expect(row(page).locator('a')).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(row(page).locator('a')).toHaveAttribute('draggable', 'false');
  await expect(row(page, 'walk').locator('.link-visual')).toHaveCount(0);
  await expect(row(page, 'library').locator('.link-visual')).toHaveText('L');
  await expect(category(page, 'learn').locator('ul')).toHaveClass(/link-visual-grid/);
  await expect(category(page, 'unsorted').locator('.portal-card-actions button')).toHaveCount(0);
  await expect(category(page).locator('[data-card-grid-grip]')).toHaveCount(1);
  await expect(page.locator('#nyc-list-status')).toHaveText('4 links shown');
});
test('Filters intersect without changing storage and temporarily expand collapsed categories', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const toggle = page.locator('[data-nyc-collapse=live]');
  const chevron = toggle.locator('.disclosure-chevron');
  const readLine = () =>
    chevron.evaluate((line) => {
      const style = getComputedStyle(line, '::before');
      return { angle: style.transform, border: style.borderRightStyle };
    });
  const openLine = await readLine();
  expect(openLine.border).toBe('solid');
  await toggle.click();
  await expect.poll(readLine).not.toEqual(openLine);
  await expect(page.locator('#nyc-card-live')).toBeHidden();
  const before = await stored(page);
  await page.locator('[data-nyc-filter=free]').click();
  await expect(page.locator('[data-nyc-filter=free]')).toBeFocused();
  await expect(page.locator('#nyc-card-live')).toBeVisible();
  await expect(page.locator('[data-nyc-collapse=live]')).toBeHidden();
  await expect(category(page, 'empty')).toHaveCount(0);
  await expect(page.locator('#nyc-list-status')).toHaveText('2 links shown');
  await page.locator('[data-nyc-filter=nearby]').click();
  await expect(page.locator('#nyc-list-status')).toHaveText('1 links shown');
  await page.locator('[data-nyc-filter=dropIn]').click();
  await expect(page.getByText('No saved links match.', { exact: true })).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await page.locator('[data-nyc-range=tonight]').click();
  const clear = page.getByRole('button', { name: 'Clear filters', exact: true });
  await clear.focus();
  await clear.press('Enter');
  await expect(clear).toHaveCount(0);
  await expect(page.locator('[data-nyc-filter=free]')).toBeFocused();
  await expect(page.locator('[data-nyc-filter][aria-pressed=true]')).toHaveCount(0);
  await expect(page.locator('[data-nyc-range=tonight]')).toHaveAttribute('aria-pressed', 'true');
  await expect(category(page, 'empty')).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('#nyc-card-live')).toBeHidden();
  await page.reload();
  await expect(page.locator('#nyc-card-live')).toBeHidden();
});
test('Favorite toggles save once, retain focus, and use filter fallback when the last match disappears', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/#around-nyc');
  await page.locator('[data-nyc-filter=starred]').click();
  await page.locator('[data-nyc-star=show]').click();
  await expect(page.locator('[data-nyc-filter=starred]')).toBeFocused();
  await expect(row(page)).toHaveCount(0);
  expect((await stored(page)).nyc.find((x: any) => x.id === 'show').starred).toBe(false);
  await page.locator('[data-nyc-filter=starred]').click();
  await page.locator('[data-nyc-star=show]').click();
  await expect(page.locator('[data-nyc-star=show]')).toBeFocused();
  await expect(page.locator('[data-nyc-star=show]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('[data-nyc-star=show]')).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
});
test('NYC Coming up preserves ranges, Google Calendar drafts and event expiry', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const events = page.locator('.nyc-upcoming');
  await expect(events.locator('.nyc-upcoming-row')).toHaveCount(2);
  await expect(events.locator('.nyc-calendar-link').first()).toHaveAttribute(
    'href',
    /calendar.google.com/,
  );
  await page.locator('[data-nyc-range=tonight]').click();
  await expect(page.locator('[data-nyc-range=tonight]')).toBeFocused();
  await expect(events.locator('.nyc-upcoming-name')).toContainText('Evening show');
  await expect(events.locator('.nyc-upcoming-row')).toHaveCount(1);
  await page.locator('[data-nyc-range=weekend]').click();
  await expect(events.locator('.nyc-upcoming-name')).toContainText('Weekend visit');
  await page.locator('[data-nyc-range=upcoming]').click();
  await page.clock.setFixedTime(new Date('2026-12-02T19:01:00Z'));
  await page.evaluate('refreshTimeSensitiveContent()');
  await expect(events.locator('.nyc-upcoming-row')).toHaveCount(1);
  await expect(events.locator('.nyc-upcoming-name')).toContainText('Evening show');
});
test('Category settings and link Add/Edit retain native handoff, save focus and grouped undo', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const options = category(page).getByRole('button', {
    name: 'Options for Live <arts>',
    exact: true,
  });
  await options.focus();
  await page.keyboard.press('Enter');
  await page.locator('[name=name]').fill('Renamed category');
  await page.locator('#cancel').click();
  await expect(
    category(page).getByRole('button', { name: 'Options for Renamed category', exact: true }),
  ).toBeFocused();
  await page.locator('#toast-undo').click();
  await expect(category(page).locator('h2')).toHaveText('ALive <arts>');
  await category(page)
    .getByRole('button', { name: 'Add link to Live <arts>', exact: true })
    .click();
  await expect(page.locator('[name=section]')).toHaveValue('live');
  await page.locator('[name=url]').fill('https://example.org/new');
  await page.locator('[name=title]').fill('New link');
  await save(page);
  await expect(
    category(page).getByRole('button', { name: 'Add link to Live <arts>', exact: true }),
  ).toBeFocused();
  await row(page).getByRole('button', { name: 'Edit Show <one> & more', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[name=title]')).toHaveValue('Show <one> & more');
  await page.locator('[name=title]').fill('Updated show');
  await save(page);
  await expect(row(page).locator('.link-visual-text')).toHaveText('Updated show');
  await page.reload();
  await expect(row(page).locator('.link-visual-text')).toHaveText('Updated show');
});
test('Archive restore and keyboard Undo preserve entries, disclosure and focus across refreshes', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const archive = page.locator('[data-nyc-archive]');
  await archive.locator('summary').click();
  await page.locator('[data-restore-nyc=archived]').click();
  await expect(archive.locator('summary')).toBeFocused();
  await expect(archive).toHaveAttribute('open');
  await expect(row(page, 'archived')).toBeVisible();
  await row(page).getByRole('button', { name: 'Edit Show <one> & more', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.locator('#archive-nyc').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast-undo')).toBeFocused();
  await expect(row(page)).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(row(page)).toBeVisible();
  await page.locator('[data-nyc-range=tonight]').click();
  await expect(archive).toHaveAttribute('open');
  expect((await stored(page)).nycArchive).toHaveLength(0);
});
test('NYC roots follow cross-tab data and failed saves remain exportable; Sandbox stays isolated', async ({
  context,
  page,
}) => {
  await page.goto('/#around-nyc');
  const other = await context.newPage();
  await other.goto('/#around-nyc');
  await other.locator('[data-nyc-star=show]').click();
  await expect(page.locator('[data-nyc-star=show]')).toHaveAttribute('aria-pressed', 'false');
  const before = await stored(page);
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await page.locator('[data-nyc-star=show]').click();
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.nyc.find((x: any) => x.id === 'show').starred).toBe(true);
  await page.goto('/?sandbox-preview=nycCard');
  await page.locator('[data-nyc-star]').first().click();
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('[data-react-nyc-view]')).toHaveCount(1);
});
test('Link dragging and Escape preserve the existing reorder controller and category layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto('/#around-nyc');
  await category(page).scrollIntoViewIfNeeded();
  async function begin() {
    const a = (await row(page).locator('.nyc-note').boundingBox())!;
    const b = (await row(page, 'walk').boundingBox())!;
    await page.mouse.move(a.x + 10, a.y + a.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(360);
    await expect(row(page)).toHaveClass(/reorder-dragging/);
    await page.mouse.move(b.x + 25, b.y + b.height - 5, { steps: 6 });
    await expect(row(page, 'walk')).toHaveAttribute('data-reorder-drop', 'after');
  }
  const before = (await stored(page)).nyc;
  await begin();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await stored(page)).nyc).toEqual(before);
  await begin();
  await page.mouse.up();
  expect(
    (await stored(page)).nyc.filter((e: any) => e.section === 'live').map((e: any) => e.id),
  ).toEqual(['walk', 'show']);
  await expect(page.locator('#nyc-list-status')).toHaveText(
    'Show <one> & more moved to position 2 of 2',
  );
  await page.reload();
  expect(
    await category(page)
      .locator('.nyc-entry')
      .evaluateAll((es) => es.map((e) => e.getAttribute('data-reorder-item'))),
  ).toEqual(['walk', 'show']);
});

test('Category grip cancels safely and preserves saved grid placement', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto('/#around-nyc');
  const panel = page.locator('[data-nyc-category=live][data-reorder-item]');
  const before = (await stored(page)).nycLayout;
  async function begin() {
    await panel.scrollIntoViewIfNeeded();
    const grip = (await panel.locator('[data-card-grid-grip]').boundingBox())!;
    const board = (await panel.locator('..').boundingBox())!;
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(board.x + board.width - 30, board.y + 90, { steps: 12 });
    await expect(panel).toHaveAttribute('data-grid-drag-source');
  }
  await begin();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await stored(page)).nycLayout).toEqual(before);
  await begin();
  await page.mouse.up();
  const after = (await stored(page)).nycLayout;
  expect(after).not.toEqual(before);
  await page.reload();
  expect((await stored(page)).nycLayout).toEqual(after);
  await expect(page.locator('[data-react-nyc-view]')).toHaveCount(7);
});

test('Native category layout and appearance changes update React contents and undo together', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const panel = category(page, 'learn');
  await panel.locator('[data-edit=nyc-category]').focus();
  await page.keyboard.press('Enter');
  await page.locator('[name=linkLayout]').selectOption('list');
  await expect(panel.locator('ul')).not.toHaveClass(/link-visual-grid/);
  await page.locator('#fields summary').click();
  await page.locator('[name=linkIcon]').fill('★');
  await expect(panel.locator('h2 .link-visual')).toHaveText('★');
  await page.locator('[name=name]').fill('  Learning  ');
  await page.locator('#cancel').click();
  await expect(
    panel.getByRole('button', { name: 'Options for Learning', exact: true }),
  ).toBeFocused();
  await expect(
    panel.getByRole('button', { name: 'Add link to Learning', exact: true }),
  ).toBeVisible();
  expect((await stored(page)).nycArchive[0].section).toBe('learn');
  await page.locator('#toast-undo').click();
  await expect(panel.locator('ul')).toHaveClass(/link-visual-grid/);
  await expect(panel.locator('h2')).toHaveText('Learn');
  await expect(panel.locator('h2 .link-visual')).toHaveCount(0);
  await page.reload();
  await expect(panel.locator('ul')).toHaveClass(/link-visual-grid/);
});

for (const width of [1440, 1001, 1000, 390]) {
  test(`NYC geometry and focus match native fallback at ${width}px with both sidebar preferences`, async ({
    browser,
  }) => {
    for (const pinned of [true, false]) {
      const measurements: any[] = [],
        focus: any[] = [];
      for (const legacy of [true, false]) {
        const context = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
          timezoneId: 'America/New_York',
        });
        await context.route('https://**', (r) => r.abort());
        const fixture = nycFixture();
        fixture.preferences.sidebar = { pinned, open: pinned };
        await context.addInitScript(
          (f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)),
          fixture,
        );
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#around-nyc`);
        const boxes: any[] = [],
          active: any[] = [];
        for (const mode of [
          'filled',
          'collapsed',
          'filtered',
          'empty',
          'cleared',
          'weekend',
          'archive',
        ]) {
          if (mode === 'collapsed') await page.locator('[data-nyc-collapse=live]').click();
          if (mode === 'filtered') await page.locator('[data-nyc-filter=free]').click();
          if (mode === 'empty') await page.locator('[data-nyc-filter=dropIn]').click();
          if (mode === 'cleared')
            for (const flag of ['free', 'dropIn'])
              await page.locator(`[data-nyc-filter=${flag}]`).click();
          if (mode === 'weekend') await page.locator('[data-nyc-range=weekend]').click();
          if (mode === 'archive') await page.locator('[data-nyc-archive] summary').click();
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          boxes.push(
            await page
              .locator(
                '.nyc-toolbar, .nyc-upcoming, .nyc-upcoming-row, .nyc-section, .nyc-section h2, .nyc-entry:visible, .nyc-section .card-add-item:visible, .nyc-archive, .nyc-archive li:visible',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          active.push(
            await page.evaluate(() => {
              const e = document.activeElement!;
              return [
                e.tagName,
                e.getAttribute('data-nyc-filter'),
                e.getAttribute('data-nyc-range'),
                e.getAttribute('data-nyc-collapse'),
              ];
            }),
          );
        }
        measurements.push(boxes);
        focus.push(active);
        await context.close();
      }
      expect(focus[1]).toEqual(focus[0]);
      measurements[0].forEach((boxes: any[], mode: number) => {
        expect(measurements[1][mode]).toHaveLength(boxes.length);
        boxes.forEach((box, i) => {
          for (const axis of Object.keys(box))
            expect(
              Math.abs(box[axis] - measurements[1][mode][i][axis]),
              `${width}/${pinned}/${mode}/${i}/${axis}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
}
