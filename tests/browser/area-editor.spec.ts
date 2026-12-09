import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const fields = (p: Page) => p.locator('[data-react-area-editor]');
const save = (p: Page) => p.locator('#edit-form [type=submit]').click();
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, migrationFixture());
});
test('New Area preserves group/default cards, hidden options, validation, cancel and reload', async ({
  page,
}) => {
  await page.goto('/#home');
  await page.getByRole('button', { name: 'Add area', exact: true }).click();
  await expect(fields(page).locator('[name=name]')).toBeFocused();
  await expect(fields(page).locator('.area-create-options')).not.toHaveAttribute('open');
  await expect(fields(page).locator('[name=includePeople]')).toHaveCount(0);
  const before = await stored(page);
  await fields(page).locator('[name=name]').fill('   ');
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  expect(await stored(page)).toEqual(before);
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
  await page.getByRole('button', { name: 'Add area', exact: true }).click();
  await fields(page).locator('[name=name]').fill(' New <Area> ');
  await fields(page).locator('[name=areaGroup]').selectOption('practice');
  await fields(page).getByText('More options', { exact: true }).click();
  await fields(page).locator('[name=description]').fill('  Description  ');
  await fields(page).locator('[name=icon]').fill('  ');
  await save(page);
  await expect(page.locator('h1')).toHaveText('New <Area>');
  const area = (await stored(page)).areas.find((a: any) => a.name === 'New <Area>');
  expect(area).toMatchObject({
    description: 'Description',
    icon: '○',
    groupId: 'practice',
    routeSlug: 'new-area',
  });
  await expect(page).toHaveURL(/#\/areas\/new-area$/);
  await page.goto('/#' + area.id);
  await expect(page).toHaveURL(/#\/areas\/new-area$/);
  expect(area.cards.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('New <Area>');
});
test('Area editing preserves newer cards and local drafts across refresh, and rejects restored/deleted sources', async ({
  page,
}) => {
  await page.goto('/#sandbox-example/tab/references');
  await expect(page).toHaveURL(/#\/areas\/creative-practice\/tab\/references$/);
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await fields(page).locator('[name=name]').fill('Changed title');
  await page.evaluate(
    "state.areas[0].cards.push(makePortalCard('notes','Concurrent card'));render()",
  );
  await expect(fields(page).locator('[name=name]')).toHaveValue('Changed title');
  await save(page);
  expect((await stored(page)).areas[0].cards.some((c: any) => c.title === 'Concurrent card')).toBe(
    true,
  );
  await expect(page.locator('h1')).toHaveText('Changed title');
  await expect(page).toHaveURL(/#\/areas\/creative-practice\/tab\/references$/);
  expect((await stored(page)).areas[0].id).toBe('sandbox-example');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Changed title');
  await expect(page).toHaveURL(/#\/areas\/creative-practice\/tab\/references$/);
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await fields(page).locator('[name=name]').fill('Stale title');
  await page.evaluate("state.restoreId='replacement'");
  const before = await page.evaluate('JSON.stringify(state)');
  await save(page);
  expect(await page.evaluate('JSON.stringify(state)')).toBe(before);
  await expect(page.locator('#editor')).toBeVisible();
  await page.locator('#cancel').click();
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await page.evaluate("state.areas=state.areas.filter(a=>a.id!=='sandbox-example')");
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  expect(await page.evaluate("state.areas.some(a=>a.id==='sandbox-example')")).toBe(false);
});
test('Area creation stays separate from the workspace People directory', async ({ page }) => {
  await page.goto('/#home');
  await page.evaluate('state.areas=state.areas.filter(a=>a.id!==RELATIONSHIPS_ID);save();render()');
  await page.getByRole('button', { name: 'Add area', exact: true }).click();
  await fields(page).getByText('More options', { exact: true }).click();
  await expect(fields(page).getByRole('checkbox')).toHaveCount(0);
  await fields(page).getByRole('textbox', { name: 'Name', exact: true }).fill('People');
  await save(page);
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/#\/areas\/people$/);
  const regularAreaId = (await stored(page)).areas.at(-1).id;
  expect(regularAreaId).not.toBe('relationships');
  const account = page.locator('#account-menu');
  await account.locator('summary').click();
  await account.getByRole('link', { name: 'People', exact: true }).click();
  await expect(page).toHaveURL(/#\/people$/);
  await expect(page.locator('.people-directory')).toBeVisible();
  const areas = (await stored(page)).areas;
  expect(areas.some((a: any) => a.id === 'relationships')).toBe(false);
  expect(areas.find((a: any) => a.id === regularAreaId).name).toBe('People');
});
for (const legacy of [false, true]) {
  test(`Area names are checked on create and rename (${legacy ? 'native' : 'React'})`, async ({
    page,
  }) => {
    await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#sandbox-example`);
    await page.evaluate(
      "const other = {...makeArea('another-area','Studio Plan','○',''),cards:[]};state.areas.push(other);save();render()",
    );
    const before = await stored(page);
    const name = page.locator('#fields').getByRole('textbox', { name: 'Name', exact: true });
    const error = page.locator('#area-name-error');

    await page.getByRole('button', { name: 'Add area', exact: true }).click();
    await name.fill('  sTuDiO   PlAn  ');
    await save(page);
    await expect(error).toHaveText('An Area already has this name. Choose a different name.');
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(await stored(page)).toEqual(before);
    await name.fill('Studio North');
    await expect(error).toBeEmpty();
    await expect(name).not.toHaveAttribute('aria-invalid');
    await page.locator('#cancel').click();

    await page.getByRole('button', { name: 'Portal details', exact: true }).click();
    await name.fill('STUDIO PLAN');
    await save(page);
    await expect(error).toContainText('Choose a different name.');
    expect(await stored(page)).toEqual(before);
    await page.locator('#cancel').click();

    // Workspaces already containing duplicates still load and can be edited.
    await page.evaluate("state.areas[0].name='studio plan';save()");
    await page.reload();
    await expect(page.getByRole('heading', { name: 'studio plan', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Portal details', exact: true }).click();
    await page.locator('#fields').getByRole('textbox', { name: 'Description' }).fill('Draft space');
    await save(page);
    expect((await stored(page)).areas[0].description).toBe('Draft space');
    await page.getByRole('button', { name: 'Portal details', exact: true }).click();
    await name.fill('Studio North');
    await save(page);
    await expect(page.getByRole('heading', { name: 'Studio North', exact: true })).toBeVisible();
    const areas = (await stored(page)).areas;
    expect(areas[0]).toMatchObject({ id: 'sandbox-example', name: 'Studio North' });
    expect(areas.find((a: any) => a.id === 'another-area').name).toBe('Studio Plan');
  });
}
test('Area deletion confirms once, cancels safely, and ignores an accepted confirmation after editor replacement', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await fields(page).locator('[data-delete-area]').click();
  await expect(page.locator('#hq-confirm')).toBeVisible();
  await page.locator('#hq-confirm [value=cancel]').click();
  await expect(fields(page).locator('[data-delete-area]')).toBeFocused();
  expect((await stored(page)).areas[0].id).toBe('sandbox-example');
  await fields(page).locator('[data-delete-area]').click();
  await page.evaluate("edit('new-area')");
  await page.locator('#hq-confirm [value=confirm]').click();
  await expect(page.locator('#edit-title')).toHaveText('New life area');
  expect((await stored(page)).areas[0].id).toBe('sandbox-example');
  await page.locator('#cancel').click();
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await fields(page).locator('[data-delete-area]').click();
  await page.locator('#hq-confirm [value=confirm]').click();
  await expect(page).toHaveURL(/#home$/);
  expect((await stored(page)).areas.some((a: any) => a.id === 'sandbox-example')).toBe(false);
  await page.getByRole('button', { name: 'Add area', exact: true }).click();
  await fields(page).locator('[name=name]').fill('Creative practice');
  await save(page);
  await expect(page).toHaveURL(/#\/areas\/creative-practice-2$/);
  await page.goto('/#/areas/creative-practice');
  await expect(page.getByRole('heading', { name: 'Creative practice', exact: true })).toHaveCount(
    0,
  );
});
test('First-tab creation from Area details assigns existing cards, preserves replacement focus and saves new route', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.evaluate('delete state.areas[0].tabs;save();render()');
  const before = (await stored(page)).areas.find((a: any) => a.id === 'sandbox-example');
  await page.getByRole('button', { name: 'Portal details', exact: true }).click();
  await page.locator('#edit-secondary-action [data-edit=new-tab]').click();
  await expect(page.locator('#edit-title')).toHaveText('Add tab');
  await expect(fields(page).locator('[name=tabTitle]')).toBeFocused();
  await fields(page).locator('[name=tabTitle]').fill('  Connections  ');
  await save(page);
  const area = (await stored(page)).areas.find((a: any) => a.id === 'sandbox-example');
  expect(area.tabs).toHaveLength(1);
  expect(area.tabs[0].title).toBe('Connections');
  expect(area.cards.map((c: any) => c.id)).toEqual(before.cards.map((c: any) => c.id));
  expect(area.cards.every((c: any) => c.tabId === area.tabs[0].id)).toBe(true);
  await page.reload();
  await expect(page.locator('.portal-tab-list [aria-current=page]')).toHaveText('Connections');
});
for (const width of [1440, 1001, 1000, 390])
  test(`Area editor and Add tab match native geometry at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = migrationFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#sandbox-example`);
        const states = [];
        for (const mode of ['edit', 'new', 'options', 'people', 'tab']) {
          if (mode === 'edit') await p.evaluate("edit('area')");
          if (mode === 'new') await p.evaluate("edit('new-area')");
          if (mode === 'options') await p.locator('.area-create-options summary').click();
          if (mode === 'people')
            await p.evaluate(
              "state.areas=state.areas.filter(a=>a.id!==RELATIONSHIPS_ID);edit('new-area')",
            );
          if (mode === 'tab') await p.evaluate('addPortalTab(state.areas[0])');
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator('#editor:visible,#editor :is(label,input,select,button,summary,h2):visible')
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
        }
        runs.push(states);
        await c.close();
      }
      runs[0].forEach((boxes: any[], j: number) => {
        expect(runs[1][j]).toHaveLength(boxes.length);
        boxes.forEach((box, i) => {
          for (const axis of Object.keys(box))
            expect(
              Math.abs(box[axis] - runs[1][j][i][axis]),
              `${width}/${pinned}/${j}/${i}/${axis}`,
            ).toBeLessThanOrEqual(1);
        });
      });
    }
  });
