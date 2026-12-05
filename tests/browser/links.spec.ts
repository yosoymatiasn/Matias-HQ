import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

const require = createRequire(import.meta.url);
const { linksFixture } = require('../helpers/fixtures.cjs');
const workspaceKey = 'personal-hq-v1';
const sourceHost = '[data-react-links][data-owner="sandbox-example"][data-card="links"]';

async function storedLinks(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).areas[0].links,
    workspaceKey,
  );
}
async function editLink(page: Page, name: string, next: string) {
  const edit = page.getByRole('button', { name: `Edit ${name}`, exact: true });
  await edit.locator('..').hover();
  await edit.click();
  await page.locator('#editor [name="name"]').fill(next);
  await page.locator('#editor').getByRole('button', { name: 'Save changes', exact: true }).click();
}

test.beforeEach(async ({ context }) => {
  await context.route('https://**', (route) => route.abort());
  await context.addInitScript(
    ({ key, fixture }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key: workspaceKey, fixture: linksFixture() },
  );
});

test('Links source and Dashboard pin share edits, validation, deletion and undo', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#home');
  await expect(page.locator(`${sourceHost}[data-react-owned]`)).toHaveCount(1);
  await editLink(page, 'Rehearsal calendar', 'Changed through pin');
  expect((await storedLinks(page))[0].name).toBe('Changed through pin');
  await page.goto('/#sandbox-example');
  await expect(page.getByRole('link', { name: 'Changed through pin', exact: false })).toBeVisible();
  const add = page.getByRole('button', { name: 'Add link to Quick launch', exact: true });
  await add.focus();
  await add.press('Enter');
  await page.locator('#editor [name="name"]').fill('New resource');
  await page.locator('#editor [name="url"]').fill('javascript:alert(1)');
  await page.locator('#editor').getByRole('button', { name: 'Add link', exact: true }).click();
  await expect(page.locator('#editor')).toBeVisible();
  expect(await storedLinks(page)).toHaveLength(2);
  await page.locator('#editor [name="url"]').fill('https://example.org/new');
  await page.locator('#editor').getByRole('button', { name: 'Add link', exact: true }).click();
  await expect(add).toBeFocused();
  expect(await storedLinks(page)).toHaveLength(3);
  await page.reload();
  await page.getByRole('button', { name: 'Edit New resource', exact: true }).locator('..').hover();
  await page.getByRole('button', { name: 'Edit New resource', exact: true }).click();
  await page.getByRole('button', { name: 'Delete link', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Edit New resource', exact: true })).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(page.getByRole('button', { name: 'Edit New resource', exact: true })).toBeVisible();
  expect(await storedLinks(page)).toHaveLength(3);
  expect(errors).toEqual([]);
});

test('independent cards, empty Compact cards and Obsidian links preserve their identity', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  const host = page.locator('[data-react-links][data-card="resources"]');
  await expect(host).toHaveAttribute('data-react-owned', '');
  await editLink(page, 'Independent calendar', 'Independent edited');
  expect((await storedLinks(page))[0].name).toBe('Rehearsal calendar');
  const local = host.getByRole('link', { name: 'Local <note> Obsidian', exact: true });
  await expect(local).toHaveAttribute('href', 'obsidian://open?vault=Example&file=Scene');
  await expect(local).not.toHaveAttribute('target');
  await expect(local.locator('.link-visual')).toHaveCount(0);
  await expect(host.locator('.link-visual')).toHaveText('★');
  await page.getByRole('button', { name: 'Add link to Empty resources', exact: true }).click();
  await page.locator('#editor [name="name"]').fill('First compact link');
  await page.locator('#editor [name="url"]').fill('https://example.com/first');
  await page.locator('#editor').getByRole('button', { name: 'Add link', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Add link to Empty resources', exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'First compact link', exact: false })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit Independent edited', exact: true }),
  ).toBeVisible();
});

test('person-owned Links retain their explicit source and survive reload', async ({ page }) => {
  await page.goto('/#relationships/person/sample-person');
  await expect(
    page.locator('[data-react-links][data-card="person-links"][data-react-owned]'),
  ).toHaveCount(1);
  await editLink(page, 'Sam website', 'Sam portfolio');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Edit Sam portfolio', exact: true })).toBeVisible();
  expect((await storedLinks(page))[0].name).toBe('Rehearsal calendar');
});

test('link settings and grouped undo preserve contents and source labels', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await page.getByRole('button', { name: 'Rename Quick launch', exact: true }).click();
  const title = page.locator('[data-title-card="links"] textarea');
  await title.fill('Resources');
  await title.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Add link to Resources', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Options for Resources', exact: true }).click();
  await page.locator('#editor').getByText('Tiles', { exact: true }).click();
  await page.locator('#editor').getByText('Compact', { exact: true }).click();
  await page.locator('#editor').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator(`${sourceHost} .link-visual-grid`)).toHaveCount(1);
  await expect(
    page.getByRole('button', { name: 'Add link to Resources', exact: true }),
  ).toHaveCount(0);
  await editLink(page, 'Rehearsal calendar', 'Content after settings');
  await page.locator('#toast-undo').click();
  await expect(page.locator(`${sourceHost} .link-visual-grid`)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Add link to Resources', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit Content after settings', exact: true }),
  ).toBeVisible();
});

test('React link rows retain drag ordering and Escape cancellation', async ({ page }) => {
  await page.goto('/#sandbox-example');
  const rows = page.locator(`${sourceHost} .link-row`);
  async function beginDrag() {
    await rows.nth(1).scrollIntoViewIfNeeded();
    const first = (await rows.nth(0).boundingBox())!;
    const second = (await rows.nth(1).boundingBox())!;
    await page.mouse.move(first.x + 35, first.y + first.height / 2);
    await page.mouse.down();
    await expect(rows.nth(0)).toHaveClass(/reorder-dragging/);
    await page.mouse.move(second.x + 35, second.y + second.height * 0.75, { steps: 5 });
    await expect(rows.nth(1)).toHaveAttribute('data-reorder-drop');
  }
  await beginDrag();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect((await storedLinks(page)).map((link: { id: string }) => link.id)).toEqual([
    'calendar',
    'notes-link',
  ]);
  await expect(page.locator('.reorder-dragging')).toHaveCount(0);
  await beginDrag();
  await page.mouse.up();
  await expect(rows.nth(0)).toHaveAttribute('data-reorder-item', 'notes-link');
  await page.reload();
  expect((await storedLinks(page)).map((link: { id: string }) => link.id)).toEqual([
    'notes-link',
    'calendar',
  ]);
});

test('link rows use initials until the user opts into the website icon', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#sandbox-example');
  const other = await context.newPage();
  await other.goto('/#home');
  await editLink(other, 'Rehearsal calendar', 'From second tab');
  await expect(
    page.getByRole('button', { name: 'Edit From second tab', exact: true }),
  ).toBeVisible();
  const first = page.locator(`${sourceHost} .link-row`).first();
  await expect(first.locator('[data-link-favicon]')).toHaveCount(0);
  await expect(first.locator('.link-visual')).toHaveText('F');
  await expect(first.locator('a')).toHaveAttribute('target', '_blank');
  await expect(first.locator('a')).toHaveAttribute('rel', 'noopener noreferrer');

  await page.evaluate(() => {
    const main = document.querySelector<HTMLElement>('#main')!;
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          const image = node.matches('[data-link-favicon]')
            ? node
            : node.querySelector('[data-link-favicon]');
          if (image) main.dataset.observedSiteIcon = image.getAttribute('src') ?? '';
        }
      }
    }).observe(main, { childList: true, subtree: true });
  });
  await page.getByRole('button', { name: 'Edit From second tab', exact: true }).press('Enter');
  const editor = page.locator('#editor');
  await editor.getByText('Appearance', { exact: true }).click();
  await editor.getByLabel('Site icon').selectOption('website');
  await editor.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect((await storedLinks(page))[0].visual).toEqual({ hideFavicon: false });
  await first.scrollIntoViewIfNeeded();
  await expect(page.locator('#main')).toHaveAttribute(
    'data-observed-site-icon',
    'https://example.org/favicon.ico',
  );
  await expect(first.locator('.link-visual')).toHaveText('F');
  expect(errors).toEqual([]);
});

test('failed link saves remain exportable and legacy raw backup restore updates React', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'personal-hq-v1')
        throw new DOMException('Synthetic quota error', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await editLink(page, 'Rehearsal calendar', 'Unsaved resource');
  await expect(page.locator('#toast-message')).toContainText('Browser storage is unavailable');
  await expect(
    page.getByRole('button', { name: 'Edit Unsaved resource', exact: true }),
  ).toBeVisible();
  expect((await storedLinks(page))[0].name).toBe('Rehearsal calendar');
  await page.locator('#sidebar-backups summary').click();
  const downloading = page.waitForEvent('download');
  await page.locator('#export').click();
  const backup = JSON.parse(readFileSync((await (await downloading).path())!, 'utf8'));
  expect(backup.data.areas[0].links[0].name).toBe('Unsaved resource');
  const fixture = linksFixture();
  fixture.areas[0].links[0].name = 'Restored resource';
  const file = {
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  };
  await page.locator('#file').setInputFiles(file);
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(page.locator('#toast-message')).toContainText('Could not save the backup');
  await expect(
    page.getByRole('button', { name: 'Edit Unsaved resource', exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.locator('#file').setInputFiles(file);
  await page.getByRole('button', { name: 'Restore backup', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Edit Restored resource', exact: true }),
  ).toBeVisible();
  await page.reload();
  expect((await storedLinks(page))[0].name).toBe('Restored resource');
});

test('Sandbox edits use the real React Links component without persisting', async ({ page }) => {
  await page.goto('/?sandbox-preview=links#sandbox-example');
  const before = await page.evaluate((key) => localStorage.getItem(key), workspaceKey);
  await expect(page.locator(`${sourceHost}[data-react-owned]`)).toHaveCount(1);
  await editLink(page, 'Rehearsal calendar', 'Sandbox resource');
  expect(await page.evaluate((key) => localStorage.getItem(key), workspaceKey)).toBe(before);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Edit Rehearsal calendar', exact: true }),
  ).toBeVisible();
});

for (const width of [1440, 1001, 1000, 390]) {
  test(`Links geometry matches legacy with either sidebar state at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      await page.goto('/?hq-legacy=1#pinboard');
      await page.evaluate(
        ({ key, pinned }) => {
          const workspace = JSON.parse(localStorage.getItem(key)!);
          workspace.preferences.sidebar.pinned = pinned;
          localStorage.setItem(key, JSON.stringify(workspace));
        },
        { key: workspaceKey, pinned },
      );
      await page.reload();
      const getBoxes = () =>
        page
          .locator('[data-react-links] .link-row, [data-react-links] .card-add-item')
          .evaluateAll((elements) =>
            elements.map((el) => {
              const { x, y, width, height } = el.getBoundingClientRect();
              return { x, y, width, height };
            }),
          );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const legacy = await getBoxes();
      await page.goto('/#pinboard');
      await expect(page.locator('[data-react-links][data-react-owned]')).toHaveCount(2);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      const candidate = await getBoxes();
      expect(candidate).toHaveLength(legacy.length);
      for (let i = 0; i < candidate.length; i++)
        for (const key of ['x', 'y', 'width', 'height'] as const)
          expect(Math.abs(candidate[i][key] - legacy[i][key])).toBeLessThanOrEqual(1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
    }
    if (width > 700) await page.locator('#sidebar-toggle').click();
    if (width === 1440 || width === 390)
      await page.screenshot({ path: testInfo.outputPath(`links-${width}.png`), fullPage: true });
  });
}
