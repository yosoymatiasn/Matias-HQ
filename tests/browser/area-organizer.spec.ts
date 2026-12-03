import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { organizerFixture } = require('../helpers/area-organizer.cjs');
const host = (p: Page) => p.locator('[data-react-area-organizer]');
const section = (p: Page, id: string) => host(p).locator(`[data-organizer-section="${id}"]`);
const grip = (p: Page, id: string) => host(p).locator(`[data-organizer-id="${id}"]`);
const stored = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
async function open(p: Page) {
  await p.getByRole('button', { name: 'Manage Areas', exact: true }).click();
  await expect(host(p)).toBeVisible();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript((f) => {
    if (!localStorage.getItem('personal-hq-v1'))
      localStorage.setItem('personal-hq-v1', JSON.stringify(f));
  }, organizerFixture());
});
test('Manage Areas keeps edits in a draft, validates names, focuses new groups and cancels without writes', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  await section(page, 'practice').locator('input').fill(' Personal ');
  await page.locator('#edit-form [type=submit]').click();
  await expect(host(page).locator('[role=status]')).toHaveText(
    'Enter a different name for each group.',
  );
  expect(await stored(page)).toEqual(before);
  await page.locator('[data-organizer-add]').click();
  await expect(host(page).locator('.organizer-group input').last()).toBeFocused();
  await expect(host(page).locator('.organizer-group')).toHaveCount(3);
  await host(page).locator('.organizer-group input').last().fill('New group');
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
  await open(page);
  await expect(host(page).locator('.organizer-group')).toHaveCount(2);
  await expect(section(page, 'practice').locator('input')).toHaveValue('Practice');
});
test('Manage Areas keyboard controls save ordering, membership and labels without changing cards or collapse state', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  await section(page, 'practice').locator('input').fill('Creative');
  await grip(page, 'personal').focus();
  await page.keyboard.press('Enter');
  await section(page, 'personal').getByRole('button', { name: 'Move up', exact: true }).click();
  await expect(grip(page, 'personal')).toBeFocused();
  await grip(page, 'spanish').click();
  await section(page, 'practice').locator('[data-organizer-destination]').selectOption('personal');
  await expect(grip(page, 'spanish')).toBeFocused();
  await grip(page, 'spanish').click();
  await section(page, 'personal').getByRole('button', { name: 'Move up', exact: true }).click();
  await page.locator('#edit-form [type=submit]').click();
  const after = await stored(page);
  expect(after.areaGroups.map((g: any) => [g.name, g.collapsed])).toEqual([
    ['Personal', true],
    ['Creative', false],
  ]);
  expect(after.areas.find((a: any) => a.id === 'spanish').groupId).toBe('personal');
  for (const old of before.areas)
    expect(after.areas.find((a: any) => a.id === old.id).cards).toEqual(old.cards);
  await page.reload();
  await open(page);
  expect(
    await host(page)
      .locator('.organizer-group input')
      .evaluateAll((es) => es.map((e) => (e as HTMLInputElement).value)),
  ).toEqual(['Personal', 'Creative']);
});
test('Manage Areas removes a group into ungrouped drafts, preserves name focus and rejects changed arrangements', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await grip(page, 'practice').click();
  await section(page, 'practice')
    .getByRole('button', { name: 'Remove group', exact: true })
    .click();
  await expect(page.locator('[data-organizer-add]')).toBeFocused();
  await expect(section(page, '').locator('[data-organizer-area]')).toHaveCount(3);
  await page.evaluate(
    "state.areas[0].name='Newer title';state.areaGroups[0].name='Changed group';save();render()",
  );
  await page.locator('#edit-form [type=submit]').click();
  await expect(host(page).locator('[role=status]')).toHaveText(
    'Areas changed in another tab. Reopen Manage Areas to see the latest arrangement.',
  );
  expect((await stored(page)).areaGroups[0].name).toBe('Changed group');
  await page.locator('#cancel').click();
  await open(page);
  await expect(section(page, 'practice').locator('input')).toHaveValue('Changed group');
});
test('Manage Areas drag cancels with Escape, commits only its draft and saves the dropped membership', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#home');
  await open(page);
  const before = await stored(page);
  const move = async (cancel: boolean) => {
    await grip(page, 'sandbox-example').scrollIntoViewIfNeeded();
    const from = await grip(page, 'sandbox-example').boundingBox();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(from!.x + from!.width / 2 + 12, from!.y + from!.height / 2, { steps: 3 });
    await expect(host(page).locator('.organizer-no-group-drop')).toBeVisible();
    const to = await host(page).locator('.organizer-no-group-drop').boundingBox();
    await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 12 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
  };
  await move(true);
  await expect(
    section(page, 'practice').locator('[data-organizer-id=sandbox-example]'),
  ).toHaveCount(1);
  await move(false);
  await expect(section(page, '').locator('[data-organizer-id=sandbox-example]')).toHaveCount(1);
  expect(await stored(page)).toEqual(before);
  await page.locator('#edit-form [type=submit]').click();
  expect(
    (await stored(page)).areas.find((a: any) => a.id === 'sandbox-example').groupId,
  ).toBeUndefined();
});
test('Manage Areas marks and accepts group drops above the first group and between groups', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/#home');
  await open(page);
  const before = await stored(page);
  await page.locator('[data-organizer-add]').click();
  const groups = host(page).locator('.organizer-group');
  const groupNames = groups.getByRole('textbox', { name: 'Group name' });
  await groupNames.last().fill('Projects');

  const names = () =>
    groupNames.evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
  const mark = host(page).locator('.organizer-group[data-reorder-drop]');
  async function dragToGap(index: number) {
    const to = (await groups.nth(index).boundingBox())!;
    const from = (await groups.last().locator('[data-organizer-move=group]').boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y - 4, { steps: 12 });
    await expect(groups.nth(index)).toHaveAttribute('data-reorder-drop', 'before');
    const lineWidth = await mark.evaluate(
      (target) => getComputedStyle(target, '::before').borderBlockStartWidth,
    );
    expect(lineWidth).toBe('3px');
  }

  await dragToGap(0);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(mark).toHaveCount(0);
  expect(await names()).toEqual(['Practice', 'Personal', 'Projects']);

  await dragToGap(1);
  await page.mouse.up();
  await expect(mark).toHaveCount(0);
  expect(await names()).toEqual(['Practice', 'Projects', 'Personal']);

  await dragToGap(0);
  await page.mouse.up();
  await expect(mark).toHaveCount(0);
  expect(await names()).toEqual(['Personal', 'Practice', 'Projects']);
  expect(await stored(page)).toEqual(before);
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  expect((await stored(page)).areaGroups.map(({ name }: { name: string }) => name)).toEqual([
    'Personal',
    'Practice',
    'Projects',
  ]);
});
for (const width of [1440, 1001, 1000, 390])
  test(`Manage Areas geometry matches native at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const runs: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
        });
        await c.route('https://**', (r) => r.abort());
        const f = organizerFixture();
        f.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript((f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)), f);
        const p = await c.newPage();
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#home`);
        await p.evaluate('editAreaOrganizer()');
        const states = [];
        for (const mode of ['initial', 'group', 'area', 'new', 'error']) {
          if (mode === 'group') await p.locator('[data-organizer-id=practice]').click();
          if (mode === 'area') await p.locator('[data-organizer-id=spanish]').click();
          if (mode === 'new') await p.locator('[data-organizer-add]').click();
          if (mode === 'error') await p.locator('#edit-form [type=submit]').click();
          await p.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
          );
          states.push(
            await p
              .locator('#editor:visible,#editor :is(h2,p,label,input,select,button,li):visible')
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
