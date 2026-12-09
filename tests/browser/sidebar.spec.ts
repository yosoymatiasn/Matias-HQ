import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
function fixture() {
  const data = migrationFixture();
  data.areaGroups = [
    { id: 'practice', name: 'Practice', collapsed: false },
    { id: 'personal', name: 'Personal', collapsed: false },
    { id: 'empty', name: 'Empty', collapsed: false },
  ];
  data.areas[0].groupId = 'practice';
  data.areas[1].groupId = 'practice';
  data.areas[2].groupId = 'personal';
  delete data.areas[3].groupId;
  return data;
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    ({ key, data }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
    },
    { key, data: fixture() },
  );
});

test('sidebar links stay mounted across routes and group changes while preserving focus', async ({
  page,
}) => {
  await page.goto('/#home');
  await expect(page.locator('#sidebar')).toHaveAttribute('data-react-sidebar', '');
  const spanish = page.locator('#nav a[href="/areas/spanish"]');
  const node = await spanish.elementHandle();
  await spanish.focus();
  await spanish.press('Enter');
  await expect(spanish).toHaveAttribute('aria-current', 'page');
  await expect(spanish).toBeFocused();
  const dashboard = page.locator('#nav a[href="/"]');
  await dashboard.click();
  await expect(dashboard).toHaveAttribute('aria-current', 'page');
  await spanish.click();
  await expect(spanish).toHaveAttribute('aria-current', 'page');
  expect(await node!.evaluate((element) => element.isConnected)).toBe(true);
  const group = page.locator('[data-toggle-area-group="practice"]');
  const groupLine = group.locator('.disclosure-chevron');
  const groupAngle = () =>
    groupLine.evaluate((line) => getComputedStyle(line, '::before').transform);
  const expanded = await groupAngle();
  expect(expanded).not.toBe('none');
  await group.click();
  await expect.poll(groupAngle).not.toBe(expanded);
  await expect(group).toHaveAttribute('aria-expanded', 'false');
  await expect(spanish).not.toBeVisible();
  expect((await stored(page)).areaGroups[0].collapsed).toBe(true);
  await group.press('Enter');
  await expect(group).toHaveAttribute('aria-expanded', 'true');
  expect(await node!.evaluate((element) => element.isConnected)).toBe(true);
  const backups = page.locator('#sidebar-backups summary');
  const closedChevron = await backups.evaluate((summary) => ({
    marker: getComputedStyle(summary).listStyleType,
    line: getComputedStyle(summary, '::before').borderRightStyle,
    angle: getComputedStyle(summary, '::before').transform,
  }));
  expect(closedChevron).toMatchObject({ marker: 'none', line: 'solid' });
  await backups.click();
  await expect
    .poll(() => backups.evaluate((summary) => getComputedStyle(summary, '::before').transform))
    .not.toBe(closedChevron.angle);
  await page.locator('#nav a[href="/pinboard"]').click();
  await expect(page.locator('#sidebar-backups')).toHaveAttribute('open', '');
  await page.goto('/#relationships/person/sample-person');
  await expect(page.locator('#nav a[href="/areas/relationships"]')).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.goto('/#sandbox');
  await expect(page.locator('#nav [aria-current]')).toHaveCount(0);
  await page.goto('/#unrecognized');
  await expect(page.locator('#nav a[href="/"]')).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-toggle-area-group="empty"]')).toHaveCount(0);
});

test('desktop pin and drawer actions execute once and preserve saved preferences', async ({
  page,
}) => {
  await page.goto('/#home');
  await expect(page.locator('#sidebar')).toHaveAttribute('data-react-sidebar', '');
  await page.locator('#sidebar-pin').click();
  await expect(page.locator('#sidebar-pin')).toHaveAttribute('aria-pressed', 'false');
  expect((await stored(page)).preferences.sidebar).toEqual({ pinned: false, open: true });
  await expect(page.locator('#main')).toHaveAttribute('inert', '');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await skip.focus();
  await skip.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#sidebar-toggle').click();
  await page.locator('#nav a[href="/pinboard"]').click();
  await expect(page.locator('#sidebar-toggle')).toBeFocused();
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
  expect((await stored(page)).preferences.sidebar).toEqual({ pinned: false, open: false });
  await page.locator('#sidebar-toggle').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#sidebar-toggle').click();
  await page.locator('#sidebar-pin').click();
  await expect(page.locator('#sidebar-backdrop')).not.toBeVisible();
  await expect(page.locator('#main')).not.toHaveAttribute('inert');
  await page.reload();
  expect((await stored(page)).preferences.sidebar).toEqual({ pinned: true, open: true });
});

test('mobile drawer is temporary and closes on navigation, backdrop and breakpoint changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#home');
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
  const before = (await stored(page)).preferences.sidebar;
  const menu = page.locator('#sidebar-toggle');
  await menu.focus();
  await menu.press('Enter');
  await expect(page.locator('#main')).toHaveAttribute('inert', '');
  await page.keyboard.press('Shift+Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await menu.click();
  await page.locator('#nav a[href="/areas/spanish"]').click();
  await expect(page.locator('#sidebar-toggle')).toBeFocused();
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
  expect((await stored(page)).preferences.sidebar).toEqual(before);
  await page.locator('#sidebar-toggle').click();
  await page.locator('#sidebar-backdrop').click({ position: { x: 380, y: 400 } });
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.locator('#sidebar-toggle').click();
  await page.locator('#nav a[href="/"]').focus();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('#sidebar-toggle')).toBeFocused();
  await expect(page.locator('#sidebar-toggle')).toHaveAttribute('aria-expanded', 'true');
  expect((await stored(page)).preferences.sidebar).toEqual(before);
});

test('the narrow phone drawer shows an Add area label alongside Manage Areas', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/#/people');
  await page.getByRole('button', { name: 'Show sidebar', exact: true }).click();
  const heading = page.locator('.nav-group-heading');
  const add = heading.getByRole('button', { name: 'Add area', exact: true });
  await expect(add.getByText('Add area', { exact: true })).toBeVisible();
  await expect(heading.getByRole('button', { name: 'Manage Areas', exact: true })).toBeVisible();
  const [headingBox, addBox] = await Promise.all([heading.boundingBox(), add.boundingBox()]);
  expect(addBox!.x + addBox!.width).toBeLessThanOrEqual(headingBox!.x + headingBox!.width + 1);
  await add.click();
  await expect(page.getByRole('heading', { name: 'New life area', exact: true })).toBeVisible();
});

test('Area editors update navigation without duplicate actions or replacing unrelated links', async ({
  page,
}) => {
  await page.goto('/#home');
  const spanish = await page.locator('#nav a[href="/areas/spanish"]').elementHandle();
  await page.getByRole('button', { name: 'Add area', exact: true }).click();
  await page.locator('[name="name"]').fill('New workspace');
  await page.locator('[name="areaGroup"]').selectOption('practice');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(page.locator('#nav a').filter({ hasText: 'New workspace' })).toHaveCount(1);
  expect(
    (await stored(page)).areas.filter((a: { name: string }) => a.name === 'New workspace'),
  ).toHaveLength(1);
  expect(await spanish!.evaluate((element) => element.isConnected)).toBe(true);
  await page.getByRole('button', { name: 'Manage Areas', exact: true }).click();
  await expect(page.locator('#edit-title')).toHaveText('Manage Areas');
  await page.locator('#cancel').click();
  await page.reload();
  await expect(page.locator('#nav a').filter({ hasText: 'New workspace' })).toBeVisible();
});

test('cross-tab navigation metadata updates preserve local route, link focus and disclosures', async ({
  page,
  context,
}) => {
  await page.goto('/#spanish');
  await page.locator('#sidebar-backups summary').click();
  const link = page.locator('#nav a[href="/areas/spanish"]');
  await link.focus();
  const node = await link.elementHandle();
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.areas.find((a: { id: string }) => a.id === 'spanish').name = 'Spanish practice';
    data.areaGroups[0].name = 'Creative';
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await expect(link).toContainText('Spanish practice');
  await expect(link).toBeFocused();
  await expect(link).toHaveAttribute('aria-current', 'page');
  expect(await node!.evaluate((element) => element.isConnected)).toBe(true);
  await expect(page.locator('#sidebar-backups')).toHaveAttribute('open', '');
  await other.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.areaGroups[0].collapsed = true;
    data.preferences.sidebar.pinned = false;
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await expect(page.locator('[data-toggle-area-group="practice"]')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.locator('#sidebar-pin')).toHaveAttribute('aria-pressed', 'false');
});

test('React backup controls export and restore the existing format without losing the sidebar root', async ({
  page,
}) => {
  await page.goto('/#home');
  await expect(page.locator('#sidebar')).toHaveAttribute('data-react-sidebar', '');
  await page.locator('#sidebar-backups summary').click();
  const download = page.waitForEvent('download');
  await page.locator('#export').click();
  const data = JSON.parse(readFileSync((await (await download).path())!, 'utf8'));
  expect(data.format).toBe('matias-hq-backup');
  expect(data.version).toBe(1);
  data.data.areas[0].name = 'Restored Area';
  data.data.areaGroups[0].name = 'Restored group';
  const choose = page.waitForEvent('filechooser');
  await page.locator('#import').click();
  await (
    await choose
  ).setFiles({
    name: 'synthetic.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('#nav a[href="/areas/creative-practice"]')).toContainText(
    'Restored Area',
  );
  await expect(page.locator('#sidebar-backups')).toHaveAttribute('open', '');
  await expect(page.locator('#sidebar')).toHaveAttribute('data-react-sidebar', '');
  await page.reload();
  await expect(page.locator('#nav a[href="/areas/creative-practice"]')).toContainText(
    'Restored Area',
  );
});

for (const width of [1440, 1001, 1000, 390])
  test(`sidebar geometry matches vanilla at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      const boxes: Array<Array<{ x: number; y: number; width: number; height: number }>> = [];
      for (const legacy of [true, false]) {
        await page.goto('/#home');
        await page.evaluate(
          ({ key, pinned }) => {
            const data = JSON.parse(localStorage.getItem(key)!);
            data.preferences.sidebar = { pinned, open: true };
            localStorage.setItem(key, JSON.stringify(data));
          },
          { key, pinned },
        );
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#spanish`);
        if (!legacy)
          await expect(page.locator('#sidebar')).toHaveAttribute('data-react-sidebar', '');
        if (width <= 700) await page.locator('#sidebar-toggle').click();
        await page.locator('#sidebar-backups summary').click();
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
        boxes.push(
          await page
            .locator(
              '#sidebar, #sidebar-toggle, #sidebar-backdrop, #sidebar .sidebar-heading, #sidebar a, #sidebar button, #sidebar summary, #sidebar small, #sidebar .nav-area-group-toggle',
            )
            .evaluateAll((elements) =>
              elements.map((el) => {
                const { x, y, width, height } = el.getBoundingClientRect();
                return { x, y, width, height };
              }),
            ),
        );
        if (!legacy && pinned && [1440, 390].includes(width))
          await page.screenshot({ path: info.outputPath(`sidebar-${width}.png`), fullPage: true });
      }
      expect(boxes[1]).toHaveLength(boxes[0].length);
      boxes[0].forEach((box, i) => {
        for (const axis of ['x', 'y', 'width', 'height'] as const)
          expect(Math.abs(box[axis] - boxes[1][i][axis]), `${i} ${axis}`).toBeLessThanOrEqual(1);
      });
    }
  });
