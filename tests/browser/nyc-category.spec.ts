import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { nycFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (p: Page) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const save = (p: Page) => p.locator('#edit-form [type=submit]').click();
async function open(p: Page, id = 'live') {
  if (!id) await p.getByRole('button', { name: 'Add category', exact: true }).click();
  else {
    await p.locator(`[data-edit=nyc-category][data-id="${id}"]`).focus();
    await p.keyboard.press('Enter');
  }
}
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
test('Category creation keeps drafts local, validation, fields and reload behavior', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const before = await stored(page);
  await open(page, '');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-nyc-category');
  await expect(page.locator('#edit-title')).toBeFocused();
  await expect(page.locator('[name=name]')).toHaveAttribute('maxlength', '80');
  await expect(page.locator('[name=linkIcon]')).toHaveAttribute('maxlength', '12');
  await expect(page.locator('#fields summary')).toHaveText('Appearance');
  await expect(page.locator('[name=linkMedia]')).toHaveCount(0);
  await save(page);
  await expect(page.locator('[name=name]')).toBeFocused();
  await page.locator('[name=name]').fill('  New <category>  ');
  await page.locator('[name=linkLayout]').selectOption('grid');
  await page.locator('#fields summary').click();
  await page.locator('[name=linkIcon]').fill(' N ');
  expect(await stored(page)).toEqual(before);
  await save(page);
  await expect(page.locator('#editor')).not.toBeVisible();
  const added = (await stored(page)).nycCategories.at(-1);
  expect(added).toMatchObject({
    name: 'New <category>',
    linkLayout: 'grid',
    visual: { icon: 'N' },
  });
  await page.reload();
  await expect(page.locator(`[data-nyc-category="${added.id}"] h2`)).toHaveText('NNew <category>');
});
test('Live category fields retain blank reset, composition, drafts, shared Undo and opener focus', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await open(page);
  await expect(page.locator('#fields summary')).toHaveText('AppearanceCustom');
  await page.locator('[name=name]').fill('');
  await page.locator('[name=linkLayout]').focus();
  await expect(page.locator('[name=name]')).toHaveValue('Live <arts>');
  await page.locator('[name=name]').evaluate((e) => {
    (e as HTMLInputElement).value = 'Composing';
    e.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
  });
  expect((await stored(page)).nycCategories[0].name).toBe('Live <arts>');
  await page.locator('[name=name]').fill('  Live edited  ');
  await page.locator('[name=linkLayout]').selectOption('grid');
  await page.locator('#fields summary').click();
  await page.locator('[name=linkIcon]').fill('B');
  await page.evaluate("state.nyc[0].note='Later link note';save();render()");
  await expect(page.locator('[name=name]')).toHaveValue('  Live edited  ');
  await expect(page.locator('#fields details')).toHaveAttribute('open');
  await page.locator('#cancel').click();
  await expect(page.locator('[data-edit=nyc-category][data-id=live]')).toBeFocused();
  await page.locator('#toast-undo').click();
  expect((await stored(page)).nycCategories[0]).toMatchObject({
    name: 'Live <arts>',
    visual: { icon: 'A' },
  });
  expect((await stored(page)).nyc[0].note).toBe('Later link note');
});
test('Media choices use opening labels, resolve current assets and preserve disclosure summary', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await page.evaluate(
    "state.media=[{id:'photo',title:'Photo <one>',image:'data:image/jpeg;base64,AAAA'}];save()",
  );
  await open(page);
  await page.locator('#fields summary').click();
  await expect(page.locator('[name=linkMedia] option')).toHaveText(['None', 'Photo <one>']);
  await page.locator('[name=linkMedia]').selectOption('photo');
  expect((await stored(page)).nycCategories[0].visual.mediaId).toBe('photo');
  await page.evaluate('state.media=[];save();render()');
  await page.locator('[name=linkIcon]').fill('C');
  expect((await stored(page)).nycCategories[0].visual).toEqual({ icon: 'C' });
  await expect(page.locator('#fields summary')).toHaveText('AppearanceCustom');
});
test('Removal cancellation and confirmation work in React and native fallback, preserving archived links and layout', async ({
  page,
}) => {
  for (const legacy of [false, true]) {
    await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#around-nyc`);
    await page.evaluate(
      "state.nycLayout={slots:{4:[{id:'live',row:1,start:0},{id:'learn',row:1,start:2}],2:[{id:'learn',row:1,start:0}]}};save();render()",
    );
    await open(page, 'learn');
    const before = await stored(page);
    await page.locator('[data-delete-nyc-category]').click();
    await expect(page.locator('#hq-confirm')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-delete-nyc-category]')).toBeFocused();
    expect(await stored(page)).toEqual(before);
    await page.locator('[data-delete-nyc-category]').click();
    await page.locator('[data-confirm-action]').click();
    await expect(page.locator('[data-nyc-category=learn]')).toHaveCount(0);
    expect((await stored(page)).nyc.find((x: any) => x.id === 'library').section).toBe('unsorted');
    expect((await stored(page)).nycArchive[0].section).toBe('unsorted');
    expect(
      Object.values((await stored(page)).nycLayout.slots)
        .flat()
        .some((s: any) => s.id === 'learn'),
    ).toBe(false);
    await page.reload();
    await expect(
      page.locator('[data-nyc-category=unsorted] [data-reorder-item=library]'),
    ).toBeVisible();
    await page.evaluate(({ fixture, key }) => localStorage.setItem(key, JSON.stringify(fixture)), {
      fixture: nycFixture(),
      key,
    });
  }
});
test('Replacement and restored workspaces reject pending removal and clean the footer portal', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await open(page);
  await page.locator('[data-delete-nyc-category]').click();
  await page.evaluate("editNycCategory('learn')");
  await page.locator('[data-confirm-action]').click();
  expect((await stored(page)).nycCategories.some((c: any) => c.id === 'live')).toBe(true);
  await expect(page.locator('[name=name]')).toHaveValue('Learn');
  await page.locator('[data-delete-nyc-category]').click();
  await page.evaluate("state.restoreId='restored';save()");
  await page.locator('[data-confirm-action]').click();
  expect((await stored(page)).nycCategories.some((c: any) => c.id === 'learn')).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-nyc-category');
  await expect(page.locator('[data-delete-nyc-category]')).toHaveCount(0);
});
test('Creation drafts survive cross-tab edits; live settings close on cross-tab replacement', async ({
  page,
  context,
}) => {
  await page.goto('/#around-nyc');
  const other = await context.newPage();
  await other.goto('/#around-nyc');
  await open(page, '');
  await page.locator('[name=name]').fill('Local draft');
  await other.locator('[data-nyc-star=show]').click();
  await expect(page.locator('[name=name]')).toHaveValue('Local draft');
  await save(page);
  expect((await stored(page)).nycCategories.at(-1).name).toBe('Local draft');
  await open(page);
  await other.locator('[data-nyc-star=show]').click();
  await expect(page.locator('#editor')).not.toBeVisible();
});
test('Failed live saves stay exportable and Sandbox category edits stay isolated', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const before = await stored(page);
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await open(page);
  await page.locator('[name=name]').fill('Unsaved category');
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.nycCategories[0].name).toBe('Unsaved category');
  await page.goto('/?sandbox-preview=nycCard');
  await page.locator('[data-edit=nyc-category]').focus();
  await page.keyboard.press('Enter');
  await page.locator('[name=name]').fill('Sandbox category');
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
});
for (const width of [1440, 1001, 1000, 390])
  test(`NYC category editors match native geometry and focus at ${width}px`, async ({
    browser,
  }) => {
    for (const pinned of [true, false]) {
      const boxes: any[] = [],
        focus: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const fixture = nycFixture();
        fixture.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript(
          (f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)),
          fixture,
        );
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#around-nyc`);
        const measured = [],
          active = [];
        for (const mode of ['live', 'appearance', 'blank', 'reset', 'add', 'add-appearance']) {
          if (mode === 'live') await open(p);
          if (mode === 'appearance' || mode === 'add-appearance')
            await p.locator('#fields summary').click();
          if (mode === 'blank') await p.locator('[name=name]').fill('');
          if (mode === 'reset') await p.locator('[name=linkLayout]').focus();
          if (mode === 'add') await p.evaluate('editNycCategory()');
          await p.evaluate(async () => {
            // Imported styles may finish font fallback after the first paint in Vite dev.
            await document.fonts.ready;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          });
          measured.push(
            await p
              .locator(
                '#editor:visible,#editor input:visible,#editor select:visible,#editor button:visible,#editor summary:visible',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          active.push(
            await p.evaluate(() => {
              const e = document.activeElement!;
              return [e.tagName, e.id, e.getAttribute('name')];
            }),
          );
        }
        boxes.push(measured);
        focus.push(active);
        await c.close();
      }
      expect(focus[1]).toEqual(focus[0]);
      boxes[0].forEach((bs: any[], mode: number) => {
        expect(boxes[1][mode]).toHaveLength(bs.length);
        bs.forEach((b, i) => {
          for (const a of Object.keys(b))
            expect(
              Math.abs(b[a] - boxes[1][mode][i][a]),
              `${width}/${pinned}/${mode}/${i}/${a}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
