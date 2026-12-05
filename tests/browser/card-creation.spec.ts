import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { migrationFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const fields = (page: Page) => page.locator('[data-react-card-creation]');
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
async function open(page: Page) {
  const button = page.getByRole('button', { name: 'Add card', exact: true });
  await button.focus();
  await button.press('Enter');
  await expect(fields(page)).toBeVisible();
  await expect(page.locator('#edit-title')).toBeFocused();
}
async function radio(page: Page, name: string) {
  await fields(page)
    .locator('label')
    .filter({ has: page.getByRole('radio', { name, exact: true }) })
    .click();
}
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript(
    ({ f, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(f));
    },
    { f: migrationFixture(), key },
  );
});
for (const [route, owner, first] of [
  ['#home', '#home', 'tasks'],
  ['#sandbox-example', 'sandbox-example', 'tasks'],
  ['#pinboard', '#pinboard', 'notes'],
  ['#relationships/person/sample-person', '#relationships/person/sample-person', 'tasks'],
])
  test(`Add card retains choices, untitled Note defaults and reload on ${route}`, async ({
    page,
  }) => {
    await page.goto('/' + route);
    await open(page);
    const type = fields(page).getByRole('combobox', { name: 'Type', exact: true });
    await expect(type).toHaveValue(first);
    expect(
      await type
        .locator('option')
        .evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value)),
    ).toEqual(
      first === 'notes'
        ? ['notes', 'tasks', 'links', 'photos', 'upcoming', 'check-ins', 'routine', 'reading']
        : owner.startsWith('#relationships/person/')
          ? ['tasks', 'links', 'notes', 'photos', 'upcoming', 'check-ins']
          : ['tasks', 'links', 'notes', 'photos', 'upcoming', 'check-ins', 'routine', 'reading'],
    );
    await type.selectOption('notes');
    await radio(page, 'Half');
    await radio(page, 'Sage');
    await page.getByRole('button', { name: 'Add card', exact: true }).last().click();
    await expect(page.locator('#editor')).toBeHidden();
    const card = await page.evaluate(
      (owner) =>
        JSON.parse(eval(`JSON.stringify(portalById(${JSON.stringify(owner)}).cards.at(-1))`)),
      owner,
    );
    expect(card).toMatchObject({
      type: 'notes',
      title: '',
      width: 'half',
      tint: 'sage',
      items: [],
    });
    await page.reload();
    expect(
      await page.evaluate(
        (owner) =>
          JSON.parse(eval(`JSON.stringify(portalById(${JSON.stringify(owner)}).cards.at(-1))`)),
        owner,
      ),
    ).toEqual(card);
  });
test('an untitled Checklist displays its default title and item prompt after reload', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  await open(page);
  await fields(page).getByRole('combobox', { name: 'Type' }).selectOption({ label: 'Checklist' });
  await expect(fields(page).getByPlaceholder('Checklist')).toHaveValue('');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(page.locator('#editor')).toBeHidden();
  const checklist = page.getByRole('heading', { name: 'Checklist', exact: true }).locator('../..');
  await expect(checklist.getByRole('textbox', { name: 'Add an item…' })).toBeVisible();
  await page.reload();
  await expect(checklist.getByRole('textbox', { name: 'Add an item…' })).toBeVisible();
});

test('All Area creation types retain defaults, width transitions, tab destination and trimmed titles', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await page.getByRole('link', { name: 'Materials and references', exact: true }).click();
  for (const type of [
    'tasks',
    'links',
    'notes',
    'photos',
    'upcoming',
    'check-ins',
    'routine',
    'reading',
  ]) {
    await open(page);
    await expect(fields(page).getByRole('combobox', { name: 'Tab', exact: true })).toHaveValue(
      'references',
    );
    await fields(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption('photos');
    await radio(page, 'Wide');
    await fields(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption(type);
    if (['photos', 'reading'].includes(type))
      await expect(fields(page).getByRole('radio', { name: 'Wide', exact: true })).toBeChecked();
    else await expect(fields(page).locator('[name="cardWidth"][value="full"]')).toBeChecked();
    await fields(page)
      .getByLabel('Title', { exact: true })
      .fill('  Created ' + type + '  ');
    await page.locator('#edit-form [type="submit"]').click();
    const card = (await stored(page)).areas[0].cards.at(-1);
    expect(card).toMatchObject({
      type: type === 'check-ins' ? 'notes' : type,
      title: 'Created ' + type,
      items: [],
      tint: 'neutral',
      tabId: 'references',
    });
    expect(card.width).toBe(
      type === 'upcoming' ? undefined : ['photos', 'reading'].includes(type) ? 'wide' : 'full',
    );
    if (type === 'photos') expect(card.galleryFrame).toBe('auto');
    if (type === 'reading') expect(card.readingPickId).toBe('');
    if (type === 'check-ins') {
      const checkIn = (await stored(page)).dailyInputs.at(-1);
      expect(checkIn).toMatchObject({ name: card.title, type: 'check' });
      expect(card.checkInIds).toEqual([checkIn.id]);
    }
    if (type === 'upcoming')
      expect(card.upcoming).toEqual({
        days: 7,
        kinds: ['tasks'],
        taskScopes: [['sandbox-example']],
        nycCategories: [],
      });
  }
  await open(page);
  await fields(page).getByRole('combobox', { name: 'Tab', exact: true }).selectOption('work');
  await page.locator('#edit-form [type="submit"]').click();
  expect((await stored(page)).areas[0].cards.at(-1).tabId).toBe('work');
});
test('Upcoming creation keeps an unsaved draft across type changes and blocks only an empty Upcoming submission', async ({
  page,
}) => {
  await page.goto('/#home');
  const before = await stored(page);
  await open(page);
  await fields(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption('upcoming');
  await expect(fields(page).locator('[data-upcoming-source-picker]')).toHaveAttribute('open', '');
  await expect(fields(page).locator('[data-upcoming-summary]')).toContainText('7 days');
  for (const kind of ['tasks', 'nyc']) {
    await fields(page).locator(`[data-upcoming-source-kind="${kind}"] > summary`).click();
    await fields(page)
      .locator(`[data-upcoming-source-kind="${kind}"] [data-remove-upcoming-source]`)
      .click();
  }
  await expect(page.locator('#edit-form [type="submit"]')).toBeDisabled();
  await expect(fields(page).getByLabel('Add source')).toBeFocused();
  await expect(fields(page).locator('[data-upcoming-error]')).toHaveText(
    'Add a source to continue.',
  );
  await radio(page, '14 days');
  await expect(fields(page).locator('[data-upcoming-error]')).toHaveText(
    'Add a source to continue.',
  );
  await fields(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption('notes');
  await expect(page.locator('#edit-form [type="submit"]')).toBeEnabled();
  await fields(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption('upcoming');
  await expect(page.locator('#edit-form [type="submit"]')).toBeDisabled();
  await fields(page)
    .getByLabel('Add source')
    .selectOption(JSON.stringify(['tasks', [['sandbox-example']]]));
  await expect(page.locator('#edit-form [type="submit"]')).toBeEnabled();
  expect(await stored(page)).toEqual(before);
  await page.locator('#edit-form [type="submit"]').click();
  expect((await stored(page)).dashboard.cards.at(-1).upcoming).toEqual({
    days: 14,
    kinds: ['tasks'],
    taskScopes: [['sandbox-example']],
    nycCategories: [],
  });
  await page.reload();
  expect((await stored(page)).dashboard.cards.at(-1).upcoming.days).toBe(14);
});
test('Creation drafts survive board refreshes, cancel without saving and unmount on replacement', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  const before = await stored(page);
  await open(page);
  await fields(page).getByLabel('Title', { exact: true }).fill('Retained draft');
  await page.evaluate('render()');
  await expect(fields(page).getByLabel('Title', { exact: true })).toHaveValue('Retained draft');
  await page.keyboard.press('Escape');
  await expect(fields(page)).toHaveCount(0);
  expect(await stored(page)).toEqual(before);
  await open(page);
  await page.evaluate("portalEditor('Replacement','<p>Native replacement</p>',null)");
  await expect(fields(page)).toHaveCount(0);
  await expect(page.locator('#fields')).toHaveText('Native replacement');
  await page.keyboard.press('Escape');
  await open(page);
  await fields(page).getByLabel('Title', { exact: true }).fill('Unavailable owner');
  await page.evaluate('state.areas=[]');
  await page.locator('#edit-form [type="submit"]').click();
  await expect(fields(page)).toBeVisible();
  expect(await stored(page)).toEqual(before);
});
test('Creation preserves quota-failure export and Sandbox storage isolation', async ({ page }) => {
  await page.goto('/?sandbox-preview=focus#home');
  const before = await stored(page);
  await page.evaluate("editPortalCard(state.pinboard,undefined,'#pinboard')");
  await fields(page).getByLabel('Title', { exact: true }).fill('Sandbox only');
  await page.locator('#edit-form [type="submit"]').click();
  expect(await stored(page)).toEqual(before);
  await page.goto('/#home');
  await open(page);
  await fields(page).getByLabel('Title', { exact: true }).fill('Export after quota');
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await page.locator('#edit-form [type="submit"]').click();
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let json = '';
  for await (const chunk of stream!) json += chunk;
  expect(JSON.parse(json).data.dashboard.cards.at(-1).title).toBe('Export after quota');
});
