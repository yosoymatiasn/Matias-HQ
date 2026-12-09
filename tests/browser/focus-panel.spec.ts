import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const plan = (data: any) => data.dayHistory['2026-12-02'].plan;
const open = async (page: Page) => {
  await page.locator('#today-add-task').click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-focus-dialog', '');
};
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  const entry = Object.values(fixture.dayHistory).find((e: any) => e.plan) as any;
  fixture.dayHistory['2026-12-02'] = structuredClone(entry);
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});

test('a fresh workspace opens task creation directly and records completion in History', async ({
  baseURL,
  browser,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await context.route('https://**', (route) => route.abort());
    const page = await context.newPage();
    await page.goto('/#home');
    const panel = page.getByRole('region', { name: 'Today’s focus' });
    await panel.getByRole('button', { name: 'Add task' }).tap();
    const dialog = page.getByRole('dialog', { name: 'Add a task to Focus' });
    const task = dialog.getByRole('textbox', { name: 'Task', exact: true });
    await expect(task).toBeFocused();
    await expect(dialog.getByRole('searchbox')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /Save to|Back to tasks/ })).toHaveCount(0);
    const create = dialog.getByRole('button', { name: 'Create task' });
    await task.fill('   ');
    await create.tap();
    await expect(task).toBeFocused();
    await expect(task).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByRole('alert')).toHaveText('Enter a task name.');
    await expect(panel.getByRole('checkbox')).toHaveCount(0);
    await task.fill('Water the basil');
    await expect(dialog.getByRole('alert')).toBeEmpty();
    await create.tap();
    const checkoff = panel.getByRole('checkbox', { name: /Water the basil/ });
    await checkoff.tap();
    await page.reload();
    await expect(checkoff).toBeChecked();
    await page.getByRole('button', { name: /Open daily history/ }).tap();
    const history = page.getByRole('dialog', { name: 'Daily history' });
    await history.getByText('Completed', { exact: true }).tap();
    await expect(
      history.getByRole('button', { name: 'Remove from History: Water the basil' }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test('Focus intention preserves multiline input, keyboard commit, navigation and reload', async ({
  page,
}) => {
  await page.goto('/#home');
  const panel = page.locator('[data-react-focus-panel]');
  await expect(panel).toHaveCount(1);
  const intention = panel.getByRole('textbox', { name: 'Today’s intention' });
  await intention.fill('First line\nSecond line');
  await intention.press('Escape');
  await expect(intention).not.toBeFocused();
  expect(plan(await stored(page)).intention).toBe('First line\nSecond line');
  await intention.fill('Command commit');
  await intention.press('Meta+Enter');
  await expect(intention).not.toBeFocused();
  expect(plan(await stored(page)).intention).toBe('Command commit');
  await intention.fill('Keep this on navigation');
  await page.locator('#nav a[href="/areas/creative-practice"]').click();
  await page.goto('/#home');
  await expect(intention).toHaveValue('Keep this on navigation');
  await intention.fill('Pagehide saves');
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await expect(intention).toHaveValue('Pagehide saves');
});

test('Focus picker filters text and area, keyboard-adds one task and excludes selected tasks', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  const search = page.locator('[name="todayTaskSearch"]');
  await expect(search).toBeFocused();
  await expect(
    page.locator('.focus-choice').filter({ hasText: 'Review the self-tape' }),
  ).toHaveCount(0);
  await search.fill('no match in this workspace');
  await expect(page.locator('[data-today-empty]')).toHaveText('No matching tasks.');
  await search.press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
  await search.fill('REHEARSAL SPACE');
  await search.press('Enter');
  await expect(page.locator('#editor')).not.toBeVisible();
  expect(
    plan(await stored(page)).priorities.filter((p: any) => p.text === 'Call the rehearsal space'),
  ).toHaveLength(1);
  await expect(page.locator('#today-add-task')).toBeFocused();
  await open(page);
  await search.fill('creative practice');
  await expect(page.locator('.focus-choice:visible').first()).toBeVisible();
  await expect(
    page.locator('.focus-choice').filter({ hasText: 'Call the rehearsal space' }),
  ).toHaveCount(0);
  const choice = page.locator('.focus-choice:visible').last();
  const text = await choice.locator('span').innerText();
  await choice.click();
  expect(plan(await stored(page)).priorities.filter((p: any) => p.text === text)).toHaveLength(1);
  await page.reload();
  expect(plan(await stored(page)).priorities).toHaveLength(3);
});

test('Focus new-task dialog keeps search/back semantics and creates a Dashboard card only on save', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = (await stored(page)).dashboard.cards.length;
  await open(page);
  await page.locator('[name="todayTaskSearch"]').fill('  New focus task  ');
  await page.locator('[data-create-focus-task]').click();
  await expect(page.locator('[name="taskText"]')).toHaveValue('New focus task');
  await expect(page.locator('[name="taskText"]')).toBeFocused();
  await page.locator('[name="taskText"]').fill('Changed creation draft');
  await page.locator('[data-return-focus-picker]').click();
  await expect(page.locator('[name="todayTaskSearch"]')).toHaveValue('New focus task');
  await page.locator('[data-create-focus-task]').click();
  await page.keyboard.press('Escape');
  expect((await stored(page)).dashboard.cards).toHaveLength(before);
  await open(page);
  await page.locator('[data-create-focus-task]').click();
  await page.locator('[name="taskText"]').fill('  Created on Dashboard  ');
  await expect(page.locator('[name="taskList"]')).toHaveValue('');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  const data = await stored(page);
  const card = data.dashboard.cards.find((c: any) => c.type === 'tasks');
  expect(card.items[0].text).toBe('Created on Dashboard');
  expect(plan(data).priorities.at(-1).source.card).toBe(card.id);
  expect(plan(data).priorities.at(-1).source.taskKey).toBe(card.items[0].taskKey);
  await open(page);
  await page.locator('[data-create-focus-task]').click();
  await page.locator('[name="taskText"]').fill('Second Dashboard task');
  await page.locator('[name="taskText"]').press('Enter');
  expect((await stored(page)).dashboard.cards.filter((c: any) => c.type === 'tasks')).toHaveLength(
    1,
  );
  await page.reload();
  await expect(
    page.locator('.focus-priority').filter({ hasText: 'Second Dashboard task' }),
  ).toHaveCount(1);
});

test('Focus creation uses chosen source and refreshes unavailable destinations without losing the draft', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.locator('[data-create-focus-task]').click();
  await page.locator('[name="taskText"]').fill('Area task');
  await page.getByRole('button', { name: /Save to Dashboard/ }).click();
  await page
    .getByRole('searchbox', { name: 'Search task lists' })
    .fill('creative practice next actions');
  await page.getByRole('searchbox', { name: 'Search task lists' }).press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  let data = await stored(page);
  expect(data.areas[0].tasks.at(-1).text).toBe('Area task');
  expect(plan(data).priorities.at(-1).source.area).toBe('sandbox-example');
  await page.evaluate(
    "state.areas[0].cards.push({id:'temporary-destination',type:'tasks',title:'Temporary',items:[]});save();render();",
  );
  await open(page);
  await page.locator('[data-create-focus-task]').click();
  await page.locator('[name="taskText"]').fill('Retained destination draft');
  await page.getByRole('button', { name: /Save to Dashboard/ }).click();
  await page.getByRole('searchbox', { name: 'Search task lists' }).fill('temporary');
  await page.getByRole('button', { name: 'Creative practice · Temporary', exact: true }).click();
  await page.evaluate(
    "state.areas[0].cards=state.areas[0].cards.filter(c=>c.id!=='temporary-destination');save();render();",
  );
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.locator('[name="taskText"]')).toHaveValue('Retained destination draft');
  await page.getByRole('button', { name: /Save to Dashboard/ }).click();
  await page.getByRole('searchbox', { name: 'Search task lists' }).fill('temporary');
  await expect(page.locator('#fields').getByRole('status')).toHaveText('No matching task lists.');
  await page.keyboard.press('Escape');
  expect(
    plan(await stored(page)).priorities.filter((p: any) => p.text === 'Retained destination draft'),
  ).toHaveLength(0);
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  expect(
    plan(await stored(page)).priorities.filter((p: any) => p.text === 'Retained destination draft'),
  ).toHaveLength(1);
});

test.describe('Focus destination picker on a phone-width viewport', () => {
  test.use({ viewport: { width: 320, height: 844 }, hasTouch: true, isMobile: true });

  test('searches a crowded list by card and Area, and confirms the exact destination', async ({
    page,
  }) => {
    await page.goto('/#home');
    await page.evaluate(`
      for (const [areaIndex, name] of ['Morning Plans', 'Taller Creatívo'].entries()) {
        const area = makeArea('destination-area-' + areaIndex, name, '◇', '');
        area.cards = Array.from({length: 18}, (_, index) => ({
          id: 'destination-' + index,
          type: 'tasks',
          title: 'Checklist ' + (index + 1),
          items: [],
        }));
        state.areas.push(area);
      }
      save();
      render();
    `);
    await open(page);
    await page.locator('[data-create-focus-task]').tap();
    await page.locator('[name="taskText"]').fill('Task for a specific checklist');

    const picker = page.getByRole('button', { name: /Save to Dashboard/ });
    const search = page.getByRole('searchbox', { name: 'Search task lists' });
    await expect(picker).toHaveAttribute('aria-expanded', 'false');
    await picker.tap();
    await expect(search).toBeFocused();
    const options = page.getByRole('list', { name: 'Task lists' });
    expect(await options.getByRole('listitem').count()).toBeGreaterThan(35);
    expect(
      await options.evaluate(
        (list) => list.scrollHeight > list.clientHeight && list.scrollWidth <= list.clientWidth,
      ),
    ).toBe(true);

    await search.fill('no such list');
    await expect(page.locator('#fields').getByRole('status')).toHaveText('No matching task lists.');
    await search.press('Enter');
    await expect(page.locator('#editor')).toBeVisible();
    await search.fill('checklist 12 taller creativo');
    const match = page.getByRole('button', { name: 'Taller Creatívo · Checklist 12', exact: true });
    await expect(match).toBeVisible();
    await expect(page.getByRole('list', { name: 'Task lists' }).getByRole('listitem')).toHaveCount(
      1,
    );
    await search.press('ArrowDown');
    await expect(match).toBeFocused();
    await match.press('Enter');
    await expect(
      page.getByRole('button', { name: /Save to Taller Creatívo · Checklist 12/ }),
    ).toBeFocused();
    await page.getByRole('button', { name: 'Create task', exact: true }).tap();
    const data = await stored(page);
    const area = data.areas.find((item: any) => item.id === 'destination-area-1');
    const destination = area.cards.find((card: any) => card.id === 'destination-11');
    expect(destination.items[0].text).toBe('Task for a specific checklist');
    expect(plan(data).priorities.at(-1).source).toMatchObject({
      area: area.id,
      card: destination.id,
    });
  });
});

test('Focus picker revalidates completed tasks and rejects a workspace restored during creation', async ({
  page,
}) => {
  await page.goto('/#home');
  await open(page);
  await page.locator('[name="todayTaskSearch"]').fill('rehearsal space');
  await page.evaluate(
    "const task=state.areas[0].tasks.find(t=>t.text==='Call the rehearsal space');task.done=true;save();render();",
  );
  await page.locator('.focus-choice:visible').click();
  await expect(page.locator('#editor')).toBeVisible();
  expect(plan(await stored(page)).priorities).toHaveLength(1);
  await page.locator('[data-create-focus-task]').click();
  await page.locator('[name="taskText"]').fill('Stale task');
  await page.evaluate("state.restoreId='restored';save();render();");
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.locator('#editor')).toBeVisible();
  expect(plan(await stored(page)).priorities).toHaveLength(1);
  await page.keyboard.press('Escape');
});

test('Focus intention retains pending cross-tab edits and quota failures remain exportable', async ({
  page,
}) => {
  await page.goto('/#home');
  const intention = page.getByRole('textbox', { name: 'Today’s intention' });
  await intention.fill('Pending intention');
  await page.evaluate((key) => {
    const incoming = JSON.parse(localStorage.getItem(key)!);
    incoming.dayHistory['2026-12-02'].plan.intention = 'Remote intention';
    localStorage.setItem(key, JSON.stringify(incoming));
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: JSON.stringify(incoming) }));
  }, key);
  await expect(intention).toHaveValue('Pending intention');
  await intention.press('Escape');
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await intention.fill('Retained after quota');
  await intention.press('Escape');
  await expect(intention).toHaveValue('Retained after quota');
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let text = '';
  for await (const chunk of stream!) text += chunk;
  expect(plan(JSON.parse(text).data).intention).toBe('Retained after quota');
});

test('Sandbox Focus panel and new tasks stay isolated from saved data', async ({ page }) => {
  await page.goto('/?sandbox-preview=focus#home');
  const before = await page.evaluate((key) => localStorage.getItem(key), key);
  await expect(page.locator('[data-react-focus-panel]')).toHaveCount(1);
  await page.getByRole('textbox', { name: 'Today’s intention' }).fill('Sandbox intention');
  await open(page);
  await page.locator('[data-create-focus-task]').click();
  await page.locator('[name="taskText"]').fill('Sandbox task');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.locator('.focus-priority').filter({ hasText: 'Sandbox task' })).toHaveCount(1);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(before);
  await page.reload();
  await expect(page.locator('.focus-priority').filter({ hasText: 'Sandbox task' })).toHaveCount(0);
});

test('Focus panel grip preserves board drag cancellation and saved placement', async ({ page }) => {
  await page.goto('/#home');
  const panel = page.locator('[data-react-focus-panel][data-reorder-item="dashboard:focus"]');
  const initial = (await stored(page)).dashboard.slots;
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
  expect((await stored(page)).dashboard.slots).toEqual(initial);
  await begin();
  await page.mouse.up();
  await expect(panel).not.toHaveAttribute('data-grid-drag-source');
  const saved = (await stored(page)).dashboard.slots;
  expect(saved).not.toEqual(initial);
  expect(
    Object.values(saved)
      .flat()
      .some((slot: any) => slot.id === 'dashboard:focus'),
  ).toBe(true);
  await page.reload();
  expect((await stored(page)).dashboard.slots).toEqual(saved);
  await expect(page.locator('[data-react-focus-panel]')).toHaveCount(1);
});
