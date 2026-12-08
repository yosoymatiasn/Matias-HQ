import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const view = (page: Page, id = 'mixed') =>
  page.locator(`[data-react-upcoming-body][data-card="${id}"]`);
const row = (page: Page, id: string, card = 'mixed') =>
  view(page, card).locator(`[data-task-row][data-id="${id}"]`);
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = migrationFixture();
  fixture.areas[0].tasks.push(
    {
      id: 'daily-upcoming',
      text: 'Daily practice',
      taskKey: 'daily-upcoming-key',
      schedule: { repeat: 'daily' },
    },
    {
      id: 'future-upcoming',
      text: 'Thursday practice',
      taskKey: 'future-upcoming-key',
      schedule: { repeat: 'weekly', days: [4] },
    },
  );
  fixture.areas[0].cards.push({
    id: 'mixed',
    type: 'upcoming',
    title: 'Mixed upcoming',
    items: [],
    tabId: 'work',
    upcoming: {
      kinds: ['tasks', 'routines', 'birthdays', 'nyc'],
      days: 7,
      taskScopes: [],
      nycCategories: [],
    },
  });
  fixture.dashboard.cards.push({
    id: 'mixed-pin',
    type: 'pinned',
    areaId: 'sandbox-example',
    cardId: 'mixed',
  });
  fixture.areas.find((a: any) => a.id === 'relationships').people[0].birthday = {
    month: 12,
    day: 2,
    year: 1990,
  };
  fixture.nyc = [
    {
      id: 'test-event',
      name: 'Saved event',
      url: 'https://example.org/source',
      section: 'events',
      note: '',
      neighborhood: '',
      tags: '',
      flags: [],
      schedules: [
        {
          repeat: 'daily',
          since: '2026-12-02',
          until: '2026-12-02',
          time: '13:00',
          endTime: '14:00',
          label: 'Matinee',
          url: 'https://example.org/matinee',
        },
        { repeat: 'daily', since: '2026-12-03', until: '2026-12-03', label: 'All-day visit' },
      ],
    },
  ];
  const entry = Object.values(fixture.dayHistory).find((e: any) => e.plan) as any;
  fixture.dayHistory['2026-12-02'] = structuredClone(entry);
  fixture.areas[0].tasks[0].dueDate = '2026-12-02';
  expect(
    require('../helpers/hq.cjs')
      .openHq()
      .run('valid(' + JSON.stringify(fixture) + ')'),
  ).toBe(true);
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});
test('Upcoming composes source rows and preserves Dashboard daily/Focus rules and completion History', async ({
  page,
}) => {
  await page.goto('/#home');
  await expect(row(page, 'daily-upcoming', 'dashboard:upcoming')).toBeVisible();
  await expect(row(page, 'future-upcoming').getByRole('checkbox')).toHaveCount(0);
  await expect(row(page, 'future-upcoming').locator('[data-focus-task]')).toHaveCount(0);
  await expect(row(page, 'submit', 'dashboard:upcoming')).toHaveCount(0);
  await row(page, 'daily-upcoming', 'dashboard:upcoming').getByRole('checkbox').click();
  await expect(row(page, 'daily-upcoming', 'dashboard:upcoming')).toHaveCount(0);
  await expect(row(page, 'daily-upcoming')).toBeVisible();
  await expect(row(page, 'daily-upcoming').getByRole('checkbox')).toHaveCount(0);
  expect(
    (await stored(page)).dayHistory['2026-12-02'].tasks.some(
      (t: any) => t.text === 'Daily practice',
    ),
  ).toBe(true);
  await page.reload();
  await expect(row(page, 'daily-upcoming', 'dashboard:upcoming')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(
    row(page, 'daily-upcoming', 'dashboard:upcoming').getByRole('checkbox'),
  ).not.toBeChecked();
});
test('Coming up shows neutral row space while keeping actions and the card grip usable', async ({
  page,
}) => {
  await page.goto('/#home');
  const coming = row(page, 'daily-upcoming', 'dashboard:upcoming');
  const date = coming.locator('time');
  const title = coming.getByRole('button', { name: 'Edit title of Daily practice' });
  const details = coming.getByRole('button', { name: 'Task details for Daily practice' });
  await date.hover();
  await expect(date).toHaveCSS('cursor', 'auto', { timeout: 1000 });
  await expect(coming).not.toHaveAttribute('data-reorder-item');
  await expect(row(page, 'future-upcoming').locator('time')).toHaveCSS('cursor', 'auto');
  await expect(title).toHaveCSS('cursor', 'text');
  await expect(coming.getByRole('checkbox')).toHaveCSS('cursor', 'pointer');
  await expect(details).toHaveCSS('cursor', 'pointer');
  await expect(details).toHaveCSS('pointer-events', 'auto');
  await expect(
    page.locator('[data-reorder-item="dashboard:upcoming"] > [data-card-grid-grip]'),
  ).toHaveCSS('cursor', 'grab');

  const box = (await date.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const before = await stored(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(350);
  await page.mouse.move(x + 18, y + 28, { steps: 4 });
  await expect(page.locator('.reorder-dragging, [data-grid-drag-source]')).toHaveCount(0);
  await page.mouse.up();
  expect(await stored(page)).toEqual(before);

  await title.press('Enter');
  await expect(coming.getByRole('textbox', { name: 'Task title' })).toBeFocused();
  await page.keyboard.press('Escape');
  await details.click();
  await expect(page.locator('#editor')).toBeVisible();

  await page.goto('/#sandbox-example');
  const source = page.locator('[data-reorder-item="daily-upcoming"]');
  await expect(source).toHaveCSS('cursor', 'grab');
  await expect(source.getByRole('button', { name: 'Edit title of Daily practice' })).toHaveCSS(
    'cursor',
    'text',
  );
});

test.describe('touch cursors and hit targets', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('Coming up date and inline title keep distinct touch actions', async ({ page }) => {
    await page.goto('/#home');
    const coming = row(page, 'daily-upcoming', 'dashboard:upcoming');
    const title = coming.getByRole('button', { name: 'Edit title of Daily practice' });
    const input = coming.getByRole('textbox', { name: 'Task title' });
    await coming.locator('time').tap();
    await expect(input).toBeHidden();
    await title.tap();
    await expect(input).toBeFocused();
    await input.fill('Revised from Coming up');
    await coming.locator('time').tap();
    await expect(
      coming.getByRole('button', { name: 'Edit title of Revised from Coming up' }),
    ).toBeVisible();
  });
});

test('Upcoming disclosures remain independent for each view and survive source changes', async ({
  page,
}) => {
  await page.goto('/#home');
  const fixed = view(page, 'dashboard:upcoming'),
    pinned = view(page);
  await fixed.locator('[data-roundup-kind="tasks"] > summary').click();
  await pinned.locator('[data-roundup-kind="nyc"] > summary').click();
  await row(page, 'daily-upcoming').getByRole('checkbox').click();
  await expect(fixed.locator('[data-roundup-kind="tasks"]')).not.toHaveAttribute('open');
  await expect(pinned.locator('[data-roundup-kind="tasks"]')).toHaveAttribute('open');
  await expect(pinned.locator('[data-roundup-kind="nyc"]')).toHaveAttribute('open');
  await expect(fixed.locator('[data-roundup-kind="nyc"]')).not.toHaveAttribute('open');
  await page.goto('/#sandbox-example');
  await expect(view(page).locator('[data-roundup-kind="nyc"]')).not.toHaveAttribute('open');
});
test('Upcoming birthdays and NYC rows preserve links, local dates, Calendar drafts and expiry', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const birthday = view(page).locator('.birthday-list a');
  await expect(birthday).toHaveAttribute('href', '#relationships/person/sample-person');
  await expect(birthday.locator('time')).toHaveText('Today');
  await expect(birthday.locator('time')).toHaveAttribute('datetime', '2026-12-02');
  await view(page).locator('[data-roundup-kind="nyc"] > summary').click();
  const event = view(page).locator('.nyc-upcoming-row').first();
  await expect(event).toHaveAttribute('data-nyc-ends', '2026-12-02T19:00:00.000Z');
  await expect(event.locator('.nyc-upcoming-link')).toHaveAttribute(
    'href',
    'https://example.org/matinee',
  );
  await expect(event.locator('.nyc-upcoming-when')).toHaveText('Today · 1 pm–2 pm');
  await expect(event.locator('.nyc-upcoming-name small')).toHaveText('Saved event');
  const calendar = event.getByRole('link', {
    name: 'Add to Google Calendar for Matinee',
    exact: true,
  });
  const url = new URL((await calendar.getAttribute('href'))!);
  expect(url.searchParams.get('dates')).toBe('20261202T180000Z/20261202T190000Z');
  expect(url.searchParams.get('stz')).toBe('America/New_York');
  await expect(calendar).toHaveAttribute('target', '_blank');
  await expect(calendar).toHaveAttribute('rel', 'noopener noreferrer');
  const allDay = view(page).getByRole('link', {
    name: 'Add to Google Calendar for All-day visit',
    exact: true,
  });
  expect(new URL((await allDay.getAttribute('href'))!).searchParams.get('dates')).toBe(
    '20261203/20261204',
  );
  await page.clock.setFixedTime(new Date('2026-12-02T19:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(view(page).locator('.nyc-upcoming-name').filter({ hasText: 'Matinee' })).toHaveCount(
    0,
  );
  await expect(view(page).locator('[data-roundup-kind="nyc"]')).toHaveAttribute('open');
});
test('fixed Coming up header retains live filters, empty range, grouped undo and focus', async ({
  page,
}) => {
  await page.goto('/#home');
  const opener = page.locator('#dashboard-upcoming-settings');
  await opener.focus();
  await opener.press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
  await page.locator('[data-upcoming-source-picker] > summary').click();
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: '14 days', exact: true }) })
    .click();
  await page.locator('#cancel').click();
  await expect(opener).toBeFocused();
  expect((await stored(page)).dashboard.upcoming.days).toBe(14);
  await page.locator('#toast-undo').click();
  expect((await stored(page)).dashboard.upcoming).toBeUndefined();
  await page.evaluate(
    "state.dashboard.upcoming={kinds:['tasks'],days:14,taskScopes:[['missing-area']],nycCategories:[]};save();render();",
  );
  await expect(view(page, 'dashboard:upcoming').locator('.empty')).toHaveText(
    'Nothing in the next 14 days.',
  );
  await page.reload();
  await expect(view(page, 'dashboard:upcoming').locator('.empty')).toHaveText(
    'Nothing in the next 14 days.',
  );
});
test('Upcoming source text updates from another tab and completion remains exportable after quota failure', async ({
  page,
  context,
}) => {
  await page.goto('/#home');
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await other.goto('/#sandbox-example');
  const source = other.locator('[data-task-row="area-task"][data-id="daily-upcoming"]').first();
  await source.locator('.task-row-title').click();
  await source.locator('textarea:visible').fill('Remote daily title');
  await source.locator('textarea:visible').press('Enter');
  await expect(row(page, 'daily-upcoming').locator('.task-row-title')).toHaveText(
    'Remote daily title',
  );
  await other.close();
  await page.evaluate((key) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return original.call(this, k, v);
    };
  }, key);
  await row(page, 'daily-upcoming', 'dashboard:upcoming').getByRole('checkbox').click();
  await expect(row(page, 'daily-upcoming', 'dashboard:upcoming')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(
    JSON.parse(raw).data.dayHistory['2026-12-02'].tasks.some(
      (t: any) => t.text === 'Remote daily title',
    ),
  ).toBe(true);
});
test('Sandbox Upcoming views use the production renderer without changing saved data', async ({
  page,
}) => {
  await page.goto('/?sandbox-preview=upcoming#home');
  const before = await stored(page);
  const host = page.locator('[data-react-upcoming-body]');
  await expect(host).toHaveCount(1);
  const checkbox = host.getByRole('checkbox').first();
  await checkbox.click();
  expect(await stored(page)).toEqual(before);
});
