import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { historyFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const history = (page: Page) => page.locator('#daily-history-dialog');
const editor = (page: Page) => page.locator('#editor');
const stored = (page: Page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name)!), key);
const card = (page: Page, title: string) =>
  page
    .locator('.panel')
    .filter({ has: page.getByRole('button', { name: 'Options for ' + title }) });
async function startCheckIn(page: Page) {
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await editor(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption('check-ins');
}
async function createCard(page: Page, title: string) {
  await startCheckIn(page);
  await editor(page).getByLabel('Title', { exact: true }).fill(title);
  await editor(page).getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(editor(page)).toBeHidden();
  await expect(card(page, title)).toBeVisible();
}
async function savedCard(
  page: Page,
  board: 'pinboard' | 'dashboard' | 'area',
  title: string,
  ids: string[],
) {
  await page.evaluate(
    ({ key, board, title, ids }) => {
      const fixture = JSON.parse(localStorage.getItem(key)!);
      const owner = board === 'area' ? fixture.areas[0] : fixture[board];
      owner.cards.push({
        id: 'saved-' + title,
        type: 'notes',
        title,
        items: [],
        checkInIds: ids,
        appearance: 'compact',
      });
      localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key, board, title, ids },
  );
  await page.reload();
}
async function settings(page: Page, title: string) {
  await card(page, title)
    .getByRole('button', { name: 'Options for ' + title })
    .press('Enter');
  await expect(editor(page)).toBeVisible();
}
async function closeHistory(page: Page) {
  await history(page).getByRole('button', { name: 'Close daily history' }).click();
  await expect(history(page)).toBeHidden();
}

test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  const fixture = historyFixture();
  fixture.dailyInputs.push({
    id: 'late-scrolling',
    name: 'Late scrolling',
    unit: '',
    type: 'check',
    streakTarget: false,
  });
  fixture.dayHistory['2026-11-29'].inputs = { 'voice-work': false, 'late-scrolling': false };
  fixture.dayHistory['2026-11-30'].inputs = { 'voice-work': true, 'late-scrolling': false };
  fixture.dayHistory['2026-12-01'].inputs = { 'voice-work': true, 'spanish-speaking': 0 };
  fixture.dayHistory['2026-12-02'].inputs = { 'late-scrolling': true };
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture, key },
  );
});

for (const width of [1440, 320]) {
  test.describe(`Check-in cards at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 600 });
    test('cards previously set to Day show seven directly editable dates', async ({ page }) => {
      await page.goto('/#pinboard');
      await savedCard(page, 'pinboard', 'Old card title', ['voice-work']);
      await page.evaluate((name) => {
        const workspace = JSON.parse(localStorage.getItem(name)!);
        workspace.pinboard.cards.at(-1).checkInView = 'day';
        workspace.dayHistory['2026-12-01'].checkInNotes = { 'voice-work': 'Evening warm-up' };
        localStorage.setItem(name, JSON.stringify(workspace));
      }, key);
      await page.reload();

      const checkIn = card(page, 'Voice work');
      const strip = checkIn.getByRole('list', { name: 'Last 7 days' });
      await expect(strip.getByRole('button')).toHaveCount(7);
      const yesterday = strip.locator('[data-check-in-date="2026-12-01"]');
      await expect(yesterday.locator('time')).toHaveAttribute('data-check-in-day', 'met');
      const pastNote = yesterday.locator('svg[data-check-in-has-note]');
      await expect(pastNote).toBeVisible();
      await expect(pastNote).toHaveAttribute('aria-hidden', 'true');
      await expect(yesterday).toHaveAccessibleName(/Yes, has a note$/);
      await expect(yesterday).toHaveAttribute('title', /has a note$/);
      const markerBounds = (await pastNote.boundingBox())!;
      const statusBounds = (await yesterday.locator('time').boundingBox())!;
      expect(markerBounds.y).toBeGreaterThanOrEqual(statusBounds.y + statusBounds.height);
      await expect(strip.locator('svg[data-check-in-has-note]')).toHaveCount(1);

      await settings(page, 'Voice work');
      await expect(editor(page).getByRole('group', { name: 'View', exact: true })).toHaveCount(0);
      await page.keyboard.press('Escape');

      const today = strip.locator('[data-check-in-date="2026-12-02"]');
      await expect(today).toHaveCSS('min-height', '44px');
      await expect(today.locator('time')).toHaveAttribute('data-check-in-day', 'missing');
      const noteButton = checkIn.getByRole('button', { name: 'Add today’s note for Voice work' });
      const note = checkIn.getByRole('textbox', { name: 'Today’s check-in note for Voice work' });
      const todayBounds = (await today.boundingBox())!;
      const noteBounds = (await noteButton.boundingBox())!;
      expect(noteBounds.x).toBeGreaterThanOrEqual(todayBounds.x + todayBounds.width);
      expect(noteBounds.x - todayBounds.x - todayBounds.width).toBeLessThan(8);
      if (width < 600) {
        expect(noteBounds.width).toBeGreaterThanOrEqual(44);
        await noteButton.tap();
      } else await noteButton.click();
      await expect(note).toBeFocused();
      await expect(note).toBeEmpty();
      await expect(checkIn.getByRole('combobox', { name: 'Note date' })).toHaveCount(0);
      await expect(today.locator('time')).toHaveAttribute('data-check-in-day', 'missing');
      await note.fill('Today’s warm-up');
      await note.press('Escape');
      await expect(note).toHaveCount(0);
      await expect(
        checkIn.getByRole('button', { name: 'Edit today’s note for Voice work' }),
      ).toBeFocused();

      if (width < 600) await today.tap();
      else await today.click();
      await expect(today.locator('time')).toHaveAttribute('data-check-in-day', 'met');
      await expect(history(page)).toBeHidden();
      await expect(
        checkIn.evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).resolves.toBe(true);

      const records = (await stored(page)).dayHistory;
      expect(records['2026-12-02'].checkInNotes['voice-work']).toBe('Today’s warm-up');
      expect(records['2026-12-01'].checkInNotes['voice-work']).toBe('Evening warm-up');
      await page.reload();
      await checkIn.getByRole('button', { name: 'Edit today’s note for Voice work' }).click();
      await expect(note).toHaveValue('Today’s warm-up');
      expect((await stored(page)).pinboard.cards.at(-1).checkInIds).toEqual(['voice-work']);
    });
  });
}

test.describe('Check-in title layout', () => {
  test.use({ viewport: { width: 320, height: 844 }, isMobile: true, hasTouch: true });

  test('long titles get their own row while short titles fit beside the dates when there is room', async ({
    page,
  }) => {
    const title = 'Did I do a quiet vocal warm-up before opening my messages or starting work?';
    await page.goto('/#pinboard');
    await page.evaluate(
      ({ key, title }) => {
        const fixture = JSON.parse(localStorage.getItem(key)!);
        fixture.dailyInputs.find(({ id }: { id: string }) => id === 'voice-work').name = title;
        localStorage.setItem(key, JSON.stringify(fixture));
      },
      { key, title },
    );
    await savedCard(page, 'pinboard', 'Long prompt', ['voice-work']);
    await savedCard(page, 'pinboard', 'Short prompt', ['late-scrolling']);

    const longCard = card(page, title);
    const titleButton = longCard.getByRole('button', { name: 'Rename ' + title });
    const dates = longCard.getByRole('list', { name: 'Last 7 days' });
    const options = longCard.getByRole('button', { name: 'Options for ' + title });
    await expect(titleButton).toHaveCSS('font-size', '16px');
    await expect(dates.getByRole('button')).toHaveCount(7);
    for (const width of [320, 390, 480, 600]) {
      await page.setViewportSize({ width, height: 844 });
      await expect
        .poll(async () => {
          const [headingBox, datesBox] = await Promise.all([
            titleButton.boundingBox(),
            dates.boundingBox(),
          ]);
          return (
            datesBox!.y >= headingBox!.y + headingBox!.height &&
            Math.abs(datesBox!.x - headingBox!.x) <= 1
          );
        })
        .toBe(true);
      expect(await longCard.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
        await longCard.evaluate((element) => element.clientWidth),
      );
    }

    const shortCard = card(page, 'Late scrolling');
    const shortTitle = await shortCard
      .getByRole('heading', { name: 'Late scrolling' })
      .boundingBox();
    const shortDates = await shortCard.getByRole('list', { name: 'Last 7 days' }).boundingBox();
    expect(shortDates!.y).toBeLessThan(shortTitle!.y + shortTitle!.height);

    await options.tap();
    await expect(editor(page)).toBeVisible();
  });
});

test('the card edits today’s note and History edits past notes', async ({ page }) => {
  await page.goto('/#sandbox-example');
  await savedCard(page, 'area', 'Creative habits', ['voice-work']);
  const checkIn = card(page, 'Voice work');
  await expect(checkIn.locator('.check-in-streak-count')).toHaveText('2 days');
  await settings(page, 'Voice work');
  await editor(page).getByRole('button', { name: 'Pin to Dashboard', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.goto('/#home');
  await expect(checkIn).toHaveAttribute('data-dashboard-pin', /.+/);

  const today = checkIn.locator('[data-check-in-date="2026-12-02"]');
  const yesterday = checkIn.locator('[data-check-in-date="2026-12-01"]');
  const noteButton = checkIn.getByRole('button', { name: /today’s note for Voice work/ });
  const note = checkIn.getByRole('textbox', { name: 'Today’s check-in note for Voice work' });
  for (const state of ['met', 'other', 'missing', 'met']) {
    await today.click();
    await expect(today.locator('time')).toHaveAttribute('data-check-in-day', state);
    await expect(note).toHaveCount(0);
  }
  await expect(checkIn.locator('.check-in-streak-count')).toHaveText('3 days');
  await yesterday.click();
  await expect(yesterday.locator('time')).toHaveAttribute('data-check-in-day', 'other');
  await expect(history(page)).toBeHidden();
  const title = checkIn.getByRole('heading', { name: 'Voice work' });
  const closedTitle = (await title.boundingBox())!;
  const closedLine = (await today.boundingBox())!;
  await noteButton.click();
  await expect(note).toBeFocused();
  const openTitle = (await title.boundingBox())!;
  const openLine = (await today.boundingBox())!;
  const noteRow = (await checkIn.locator('.check-in-card-note').boundingBox())!;
  expect(Math.abs(openTitle.y - closedTitle.y)).toBeLessThan(2);
  expect(Math.abs(openLine.y - closedLine.y)).toBeLessThan(2);
  expect(noteRow.y).toBeGreaterThanOrEqual(openLine.y + openLine.height);
  await note.fill('Warm-up before the audition');
  await expect(noteButton).toHaveAccessibleName('Edit today’s note for Voice work');

  await page.locator('.app-top-bar [data-open-daily-history]').click();
  const dialog = history(page);
  await dialog.locator('[data-history-day="2026-12-01"]').click();
  await dialog.locator('[data-history-check-row="voice-work"] > summary').click();
  await expect(
    dialog.getByRole('button', { name: 'No · Voice work', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  const noteControl = dialog.locator('summary[aria-label="Add note for Voice work"]');
  await noteControl.click();
  const historyNote = dialog.getByRole('textbox', { name: 'Note for Voice work' });
  await expect(historyNote).toBeFocused();
  await historyNote.fill('Rested my voice');
  await historyNote.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('summary[aria-label="Edit note for Voice work"]')).toBeFocused();
  await dialog.getByRole('button', { name: 'Not logged · Voice work', exact: true }).click();
  await closeHistory(page);
  await expect(yesterday.locator('time')).toHaveAttribute('data-check-in-day', 'missing');
  await expect(yesterday.locator('[data-check-in-has-note]')).toHaveCount(1);
  await expect(note).toHaveValue('Warm-up before the audition');
  expect((await stored(page)).dayHistory['2026-12-01'].checkInNotes['voice-work']).toBe(
    'Rested my voice',
  );

  await noteButton.click();
  await expect(note).toHaveCount(0);
  await noteButton.click();
  await expect(note).toHaveValue('Warm-up before the audition');
  await yesterday.press('ArrowLeft');
  const monday = checkIn.locator('[data-check-in-date="2026-11-30"]');
  await expect(monday).toBeFocused();
  await monday.press('Enter');
  await expect(monday.locator('time')).toHaveAttribute('data-check-in-day', 'other');
  await expect(history(page)).toBeHidden();
});

test('old grouped and compact cards retain their saved answers and have no picker', async ({
  page,
}) => {
  await page.goto('/#home');
  await savedCard(page, 'dashboard', 'Legacy habits', ['voice-work', 'late-scrolling']);
  const checkIn = card(page, 'Legacy habits');
  await expect(checkIn.locator('[data-check-in-streak]')).toHaveCount(2);
  await settings(page, 'Legacy habits');
  await expect(editor(page).getByRole('group', { name: 'Check-in to show' })).toHaveCount(0);
  await expect(editor(page).getByRole('button', { name: 'Create check-in' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(checkIn.locator('[data-check-in-streak]')).toHaveCount(2);
  expect((await stored(page)).dayHistory['2026-12-01'].inputs['voice-work']).toBe(true);
  expect((await stored(page)).dashboard.cards.at(-1).checkInIds).toEqual([
    'voice-work',
    'late-scrolling',
  ]);
});

test('naming an old empty card creates its own check-in', async ({ page }) => {
  await page.goto('/#pinboard');
  await savedCard(page, 'pinboard', 'From scratch', []);
  const empty = card(page, 'From scratch');
  await empty.getByRole('button', { name: 'Rename From scratch', exact: true }).click();
  await empty.getByRole('textbox', { name: 'Card title', exact: true }).fill('Kept my phone away?');
  await empty.getByRole('textbox', { name: 'Card title', exact: true }).press('Enter');
  const created = card(page, 'Kept my phone away?');
  expect((await stored(page)).dailyInputs.at(-1).startedOn).toBe('2026-12-02');
  await expect(created.locator('[data-check-in-streak]')).toHaveCount(1);
  await expect(created.locator('.check-in-streak-count')).toHaveText('0 days');
  await page.locator('.app-top-bar [data-open-daily-history]').click();
  await history(page)
    .locator('[data-history-check-row] > summary')
    .filter({ hasText: 'Kept my phone away?' })
    .click();
  await history(page)
    .getByRole('button', { name: 'Yes · Kept my phone away?', exact: true })
    .click();
  await closeHistory(page);
  await expect(created.locator('.check-in-streak-count')).toHaveText('1 day');
});

test('new check-ins start reminders on their creation date and allow earlier answers', async ({
  page,
}) => {
  await page.goto('/#home');
  await createCard(page, 'Evening walk');
  const checkIn = card(page, 'Evening walk');
  const reminder = page.getByRole('button', { name: 'Log yesterday’s check-in', exact: true });
  const created = (await stored(page)).dailyInputs.at(-1);
  expect(created.startedOn).toBe('2026-12-02');
  await expect(reminder).toHaveCount(0);
  await expect(checkIn.locator('.check-in-legend')).toHaveText(/Yes.*No.*Not logged/);
  await expect(checkIn.locator('[aria-current="date"]')).toHaveAttribute(
    'data-check-in-date',
    '2026-12-02',
  );
  await checkIn.locator('[data-check-in-date="2026-12-01"]').click();
  expect((await stored(page)).dayHistory['2026-12-01'].inputs[created.id]).toBe(true);

  await page.clock.setFixedTime(new Date('2026-12-03T17:00:00Z'));
  await page.reload();
  await expect(reminder).toBeVisible();
  await expect(checkIn.locator('[data-check-in-date="2026-12-01"] time')).toHaveAttribute(
    'data-check-in-day',
    'met',
  );
  await reminder.click();
  await history(page).getByRole('button', { name: 'No · Evening walk', exact: true }).click();
  await closeHistory(page);
  await expect(reminder).toHaveCount(0);
});

test('adding a named card creates one check-in and renaming keeps its dated entries', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  const originalInputs = (await stored(page)).dailyInputs;
  await startCheckIn(page);
  const title = editor(page).getByRole('textbox', { name: 'Title', exact: true });
  const submit = editor(page).getByRole('button', { name: 'Add card', exact: true });
  await expect(submit).toBeDisabled();
  await expect(editor(page).getByRole('group', { name: 'Check-in to show' })).toHaveCount(0);
  await title.fill('Abandoned draft');
  await page.keyboard.press('Escape');
  expect((await stored(page)).dailyInputs).toEqual(originalInputs);

  await createCard(page, 'Rehearsed scene');
  const first = card(page, 'Rehearsed scene');
  const created = (await stored(page)).dailyInputs.at(-1);
  expect(created).toMatchObject({ name: 'Rehearsed scene', type: 'check' });
  const date = '2026-12-02';
  await first.locator(`[data-check-in-date="${date}"]`).click();
  await first.getByRole('button', { name: 'Note for Rehearsed scene' }).click();
  await first
    .getByRole('textbox', { name: 'Check-in note for Rehearsed scene' })
    .fill('Afternoon rehearsal');
  await first.getByRole('button', { name: 'Rename Rehearsed scene' }).click();
  const edit = first.getByRole('textbox', { name: 'Card title' });
  await expect(edit).toHaveValue('Rehearsed scene');
  await edit.fill('Scene rehearsal');
  await edit.press('Enter');
  const renamed = card(page, 'Scene rehearsal');
  await expect(renamed.locator(`[data-check-in-streak="${created.id}"]`)).toBeVisible();
  const data = await stored(page);
  expect(data.dailyInputs).toHaveLength(originalInputs.length + 1);
  expect(data.dailyInputs.at(-1)).toMatchObject({ id: created.id, name: 'Scene rehearsal' });
  expect(data.pinboard.cards.at(-1)).toMatchObject({
    title: 'Scene rehearsal',
    checkInIds: [created.id],
  });
  expect(data.dayHistory[date].inputs[created.id]).toBe(true);
  expect(data.dayHistory[date].checkInNotes[created.id]).toBe('Afternoon rehearsal');
  await page.locator('.app-top-bar [data-open-daily-history]').click();
  await expect(
    history(page)
      .locator('[data-history-check-row] > summary')
      .filter({ hasText: 'Scene rehearsal' }),
  ).toContainText('Yes');
  await expect(
    history(page).getByText('Afternoon rehearsal', { exact: true }).first(),
  ).toBeVisible();
});

test('card settings pause check-ins while History keeps their saved answers and notes', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  await createCard(page, 'Evening stretch');
  const checkIn = card(page, 'Evening stretch');
  await checkIn.locator('[data-check-in-date="2026-12-01"]').click();
  await page.locator('.app-top-bar [data-open-daily-history]').click();
  const dialog = history(page);
  await dialog.locator('.history-manage summary').click();
  await expect(dialog.getByRole('button', { name: 'Delete Evening stretch' })).toHaveCount(0);
  await dialog.locator('[data-history-day="2026-12-01"]').click();
  const row = dialog.locator('[data-history-check-row]').filter({ hasText: 'Evening stretch' });
  await row.locator(':scope > summary').click();
  await row.locator('summary[aria-label="Add note for Evening stretch"]').click();
  await row.getByRole('textbox', { name: 'Note for Evening stretch' }).fill('After rehearsal');
  await closeHistory(page);

  await settings(page, 'Evening stretch');
  await editor(page).getByRole('checkbox', { name: 'Check-in active' }).uncheck();
  await page.keyboard.press('Escape');
  await expect(checkIn.getByText('Check-in paused.')).toBeVisible();
  await page.locator('.app-top-bar [data-open-daily-history]').click();
  await expect(row).toHaveCount(0);
  await dialog.locator('[data-history-day="2026-12-01"]').click();
  await expect(row.locator(':scope > summary')).toContainText('Yes');
  await expect(row.locator(':scope > summary')).toContainText('After rehearsal');
  await closeHistory(page);

  await settings(page, 'Evening stretch');
  await editor(page).getByRole('checkbox', { name: 'Check-in active' }).check();
  await page.keyboard.press('Escape');
  await expect(checkIn.locator('[data-check-in-date="2026-12-01"] time')).toHaveAttribute(
    'data-check-in-day',
    'met',
  );
  await page.locator('#toast-undo').click();
  await expect(checkIn.getByText('Check-in paused.')).toBeVisible();
  await page.reload();
  await expect(checkIn.getByText('Check-in paused.')).toBeVisible();
});

test.describe('touch shortcuts', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('weekday taps and the yesterday prompt put the answer controls in reach', async ({
    page,
  }) => {
    await page.goto('/#home');
    await savedCard(page, 'dashboard', 'Tap a day', ['voice-work']);
    await savedCard(page, 'dashboard', 'Late scrolling', ['late-scrolling']);
    const checkInCard = card(page, 'Voice work');
    const voice = checkInCard.locator('[data-check-in-date="2026-11-29"]');
    await expect(voice.locator('.check-in-weekday')).toHaveText('Su');
    await voice.tap();
    const dialog = history(page);
    await expect(dialog).toBeHidden();
    await expect(voice.locator('time')).toHaveAttribute('data-check-in-day', 'missing');
    await voice.tap();
    await expect(voice.locator('time')).toHaveAttribute('data-check-in-day', 'met');
    await expect(checkInCard.locator('.check-in-streak-count')).toHaveText('3 days');

    await page.getByRole('button', { name: 'Log yesterday’s check-in', exact: true }).tap();
    await expect(dialog.getByRole('heading', { name: 'Check-ins', exact: true })).toBeFocused();
    const no = dialog.getByRole('button', { name: 'No · Late scrolling', exact: true });
    await expect(no).toBeInViewport();
    await no.tap();
    await closeHistory(page);
    await expect(
      page.getByRole('button', { name: 'Log yesterday’s check-in', exact: true }),
    ).toHaveCount(0);
  });
});
