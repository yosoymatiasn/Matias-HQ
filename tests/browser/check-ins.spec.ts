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
async function createCard(page: Page, title: string, names: string[]) {
  await page.getByRole('button', { name: 'Add card', exact: true }).click();
  await editor(page).getByRole('combobox', { name: 'Type', exact: true }).selectOption('check-ins');
  await editor(page).getByLabel('Title', { exact: true }).fill(title);
  for (const name of names) await editor(page).getByRole('checkbox', { name, exact: true }).check();
  await editor(page).getByRole('button', { name: 'Add card', exact: true }).click();
  await expect(editor(page)).toBeHidden();
  await expect(card(page, title)).toBeVisible();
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

for (const width of [980, 320]) {
  test(`Check-ins pickers keep checkboxes next to their names at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/#pinboard');
    await page.evaluate((name) => {
      const fixture = JSON.parse(localStorage.getItem(name)!);
      fixture.preferences.appearance = { palette: 'cafe', mode: 'light' };
      fixture.dailyInputs.find((input: { id: string }) => input.id === 'voice-work').name =
        'Spanish reading/practice';
      localStorage.setItem(name, JSON.stringify(fixture));
    }, key);
    await page.reload();

    const picker = editor(page).getByRole('group', { name: 'Check-ins to show', exact: true });
    async function checkLayout() {
      const rows = await picker.locator('label').evaluateAll((labels) =>
        labels.map((label) => {
          const control = label.querySelector('input')!.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(label.querySelector('span') ?? label);
          const textLines = Array.from(range.getClientRects()).filter(({ width }) => width > 0);
          return {
            controlWidth: control.width,
            controlLeft: control.left,
            edge: textLines[0]!.left - control.right,
            textLineCount: textLines.length,
          };
        }),
      );
      expect(rows).toHaveLength(2);
      for (const row of rows) {
        expect(row.controlWidth).toBeLessThanOrEqual(24);
        expect(row.controlLeft).toBeCloseTo(rows[0]!.controlLeft, 1);
        expect(row.edge).toBeGreaterThanOrEqual(4);
        expect(row.edge).toBeLessThanOrEqual(16);
        expect(row.textLineCount).toBe(1);
      }
      await expect(picker).toHaveCSS('border-top-width', '0px');
    }

    await page.getByRole('button', { name: 'Add card', exact: true }).click();
    await editor(page)
      .getByRole('combobox', { name: 'Type', exact: true })
      .selectOption('check-ins');
    await checkLayout();
    await editor(page).getByLabel('Title', { exact: true }).fill('Picker layout');
    await picker.getByText('Late scrolling', { exact: true }).click();
    await expect(picker.getByRole('checkbox', { name: 'Late scrolling' })).toBeChecked();
    await editor(page).getByRole('button', { name: 'Add card', exact: true }).click();

    await settings(page, 'Picker layout');
    await checkLayout();
    await expect(picker.getByRole('checkbox', { name: 'Late scrolling' })).toBeChecked();
    await picker.getByText('Spanish reading/practice', { exact: true }).click();
    await expect(picker.getByRole('checkbox', { name: 'Spanish reading/practice' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(card(page, 'Picker layout').locator('[data-check-in-streak]')).toHaveCount(2);
  });
}

for (const width of [1440, 320]) {
  test.describe(`Check-ins layout at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, hasTouch: width < 600 });
    test('Compact keeps multiple check-ins usable and survives a reload', async ({ page }) => {
      await page.goto('/#pinboard');
      await createCard(page, 'Daily habits', ['Voice work', 'Late scrolling']);
      const checkIns = card(page, 'Daily habits');
      const standard = (await checkIns.boundingBox())!;
      const tile = checkIns.getByRole('button', { name: 'Voice work, Dec 1: Yes', exact: true });
      await expect(checkIns.getByRole('button', { name: /Daily log/ })).toHaveCount(0);
      await expect(checkIns.getByText('· Not logged', { exact: true })).toHaveCount(0);

      await settings(page, 'Daily habits');
      const display = editor(page).getByRole('group', { name: 'View', exact: true });
      await display.getByText('Compact', { exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(checkIns).toHaveAttribute('data-card-compact', '');
      await expect
        .poll(async () => (await checkIns.boundingBox())!.height)
        .toBeLessThan(standard.height - 12);
      await expect(checkIns.locator('[data-check-in-streak]')).toHaveCount(2);
      await expect(checkIns.locator('.check-in-recent button')).toHaveCount(14);
      await expect(checkIns.getByText('· Not logged', { exact: true })).toHaveCount(0);
      const row = checkIns.locator('[data-check-in-streak="voice-work"]');
      const heading = (await row.locator('.check-in-streak-heading').boundingBox())!;
      const strip = (await row.locator('.check-in-recent').boundingBox())!;
      if (width > 600) expect(strip.x).toBeGreaterThanOrEqual(heading.x + heading.width);
      else {
        expect(strip.y).toBeGreaterThanOrEqual(heading.y + heading.height);
        const launcher = (await page
          .getByRole('button', { name: 'Open Dev panel' })
          .boundingBox())!;
        expect(heading.x + heading.width).toBeLessThanOrEqual(launcher.x);
        await expect(tile).toHaveCSS('min-height', '44px');
        expect(
          await checkIns.evaluate((element) => element.scrollWidth <= element.clientWidth),
        ).toBe(true);
      }

      await page.reload();
      await expect(checkIns).toHaveAttribute('data-card-compact', '');
      if (width < 600) await tile.tap();
      else await tile.click();
      await expect(
        history(page).getByRole('group', { name: 'Voice work', exact: true }),
      ).toBeFocused();
      await closeHistory(page);

      await settings(page, 'Daily habits');
      await expect(display.getByRole('radio', { name: 'Compact', exact: true })).toBeChecked();
      await display.getByText('Standard', { exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(checkIns).not.toHaveAttribute('data-card-compact');
      expect((await stored(page)).pinboard.cards.at(-1).checkInIds).toEqual([
        'voice-work',
        'late-scrolling',
      ]);
    });
  });
}

test('Area, Pinboard and Dashboard read shared streaks with one prompt for yesterday', async ({
  page,
}) => {
  await page.goto('/#sandbox-example');
  await createCard(page, 'Creative habits', ['Voice work', 'Late scrolling']);
  const areaCard = card(page, 'Creative habits');
  await expect(areaCard.locator('[data-check-in-streak="voice-work"] strong')).toHaveText('2 days');
  await expect(
    areaCard.locator('[data-check-in-streak="late-scrolling"] time[datetime="2026-12-01"]'),
  ).toHaveAttribute('data-check-in-day', 'missing');
  await settings(page, 'Creative habits');
  await editor(page).getByRole('button', { name: 'Pin to Dashboard', exact: true }).click();
  await expect(
    editor(page).getByRole('button', { name: 'Pin to Dashboard', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');

  await page.goto('/#pinboard');
  await createCard(page, 'A few habits', ['Voice work']);
  const pinboardCard = card(page, 'A few habits');
  await expect(pinboardCard.locator('[data-check-in-streak]')).toHaveCount(1);
  await settings(page, 'A few habits');
  await editor(page).getByRole('checkbox', { name: 'Late scrolling', exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(pinboardCard.locator('[data-check-in-streak]')).toHaveCount(2);
  await expect(pinboardCard.getByRole('button', { name: /Daily log/ })).toHaveCount(0);
  const yesterdayVoice = pinboardCard.getByRole('button', {
    name: 'Voice work, Dec 1: Yes',
    exact: true,
  });
  await yesterdayVoice.click();
  await expect(history(page).locator('.history-day-heading h3')).toHaveText('Yesterday');
  await expect(history(page).getByRole('group', { name: 'Voice work', exact: true })).toBeFocused();
  await closeHistory(page);
  await yesterdayVoice.press('ArrowLeft');
  const mondayVoice = pinboardCard.getByRole('button', {
    name: 'Voice work, Nov 30: Yes',
    exact: true,
  });
  await expect(mondayVoice).toBeFocused();
  await mondayVoice.press('Enter');
  await expect(history(page).locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
    'data-history-day',
    '2026-11-30',
  );
  await expect(history(page).getByRole('group', { name: 'Voice work', exact: true })).toBeFocused();
  await closeHistory(page);
  await expect(mondayVoice).toBeFocused();

  await page.goto('/#home');
  await createCard(page, 'Daily view', ['Late scrolling']);
  await expect(areaCard).toHaveAttribute('data-dashboard-pin', /.+/);
  const logYesterday = page.getByRole('button', { name: 'Log yesterday', exact: true });
  await expect(logYesterday).toHaveCount(1);
  await expect(logYesterday.locator('..')).toContainText('1 check-in is missing');

  const dailyCard = card(page, 'Daily view');
  const dailyStreak = dailyCard.locator('[data-check-in-streak="late-scrolling"] strong');
  await expect(dailyStreak).toHaveText('1 day');
  const dialog = history(page);
  await logYesterday.click();
  await expect(dialog.locator('.history-day-heading h3')).toHaveText('Yesterday');
  await dialog.getByRole('button', { name: 'No · Late scrolling', exact: true }).click();
  await closeHistory(page);
  await expect(logYesterday).toHaveCount(0);
  await expect(dailyStreak).toHaveText('1 day');
  await expect(areaCard.locator('[data-check-in-streak="late-scrolling"] strong')).toHaveText(
    '1 day',
  );
  await expect(
    stored(page).then((data) => data.dayHistory['2026-12-02'].inputs['late-scrolling']),
  ).resolves.toBe(true);

  await areaCard
    .getByRole('button', { name: 'Voice work, Dec 2: Not logged', exact: true })
    .click();
  await expect(dialog.locator('.history-day-heading h3')).toHaveText('Today');
  const voiceStreak = page.locator(
    '[data-dashboard-pin] [data-check-in-streak="voice-work"] strong',
  );
  await dialog.getByRole('button', { name: 'Yes · Voice work', exact: true }).click();
  await expect(voiceStreak).toHaveText('3 days');
  await dialog.getByRole('button', { name: 'No · Voice work', exact: true }).click();
  await expect(voiceStreak).toHaveText('0 days');
  await dialog.getByRole('button', { name: 'Not logged · Voice work', exact: true }).click();
  await expect(voiceStreak).toHaveText('2 days');
  await dialog.locator('.history-manage summary').click();
  await expect(dialog.getByRole('combobox', { name: /Streak/ })).toHaveCount(0);
  await closeHistory(page);

  await page.goto('/#pinboard');
  await expect(pinboardCard.locator('[data-check-in-streak="late-scrolling"] strong')).toHaveText(
    '1 day',
  );
  await page.reload();
  await expect(pinboardCard.locator('[data-check-in-streak="voice-work"] strong')).toHaveText(
    '2 days',
  );
  await expect(
    pinboardCard.getByText(/Streaks through yesterday|Yes counts|No counts/),
  ).toHaveCount(0);
  await expect(
    pinboardCard
      .getByRole('button', { name: 'Late scrolling, Dec 1: No', exact: true })
      .locator('time'),
  ).toHaveAttribute('data-check-in-day', 'other');
  expect((await stored(page)).pinboard.cards.at(-1)).toMatchObject({
    type: 'notes',
    checkInIds: ['voice-work', 'late-scrolling'],
  });
});

test('hiding and unhiding a check-in reconnects the card without losing its selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#home');
  await createCard(page, 'My check-ins', ['Voice work', 'Late scrolling']);
  const checkInCard = card(page, 'My check-ins');
  await page.locator('.app-top-bar [data-open-daily-history]').click();
  await history(page).locator('.history-manage summary').click();
  await history(page).getByRole('checkbox', { name: 'Late scrolling', exact: true }).uncheck();
  await closeHistory(page);
  await expect(checkInCard.locator('[data-check-in-streak="late-scrolling"]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Log yesterday', exact: true })).toHaveCount(0);
  await settings(page, 'My check-ins');
  await editor(page).getByRole('checkbox', { name: 'Voice work', exact: true }).uncheck();
  await page.keyboard.press('Escape');
  await expect(checkInCard.locator('[data-check-in-streak]')).toHaveCount(0);
  expect((await stored(page)).dashboard.cards.at(-1).checkInIds).toEqual(['late-scrolling']);

  await page.locator('.app-top-bar [data-open-daily-history]').click();
  await history(page).locator('.history-manage summary').click();
  await history(page).getByRole('checkbox', { name: 'Late scrolling', exact: true }).check();
  await closeHistory(page);
  await expect(checkInCard.locator('[data-check-in-streak="late-scrolling"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Log yesterday', exact: true })).toHaveCount(1);
  expect(await checkInCard.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
});

test('an empty card opens the Yes/No setup and returns to choosing its new check-in', async ({
  page,
}) => {
  await page.goto('/#pinboard');
  await page.evaluate((name) => {
    const fixture = JSON.parse(localStorage.getItem(name)!);
    fixture.dailyInputs = [];
    localStorage.setItem(name, JSON.stringify(fixture));
  }, key);
  await page.reload();
  await createCard(page, 'From scratch', []);
  const empty = card(page, 'From scratch');
  await empty.getByRole('button', { name: 'Set up a check-in', exact: true }).click();
  const dialog = history(page);
  const name = dialog.getByRole('textbox', { name: 'Input name', exact: true });
  await expect(name).toBeFocused();
  await expect(dialog.getByRole('combobox', { name: 'Answer type' })).toHaveValue('check');
  await name.fill('Kept my phone away?');
  await expect(dialog.getByRole('combobox', { name: /Streak/ })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Add input', exact: true }).click();
  await closeHistory(page);
  const choose = empty.getByRole('button', { name: 'Choose check-ins', exact: true });
  await expect(choose).toBeFocused();
  await choose.click();
  await editor(page).getByRole('checkbox', { name: 'Kept my phone away?', exact: true }).check();
  await page.keyboard.press('Escape');
  await expect(empty.locator('[data-check-in-streak]')).toContainText('Kept my phone away?');
  await expect(empty.locator('[data-check-in-streak] strong')).toHaveText('0 days');
});

test.describe('touch shortcuts', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('weekday taps and the yesterday prompt put the answer controls in reach', async ({
    page,
  }) => {
    await page.goto('/#home');
    await createCard(page, 'Tap a day', ['Voice work', 'Late scrolling']);
    const checkInCard = card(page, 'Tap a day');
    const voice = checkInCard.getByRole('button', { name: 'Voice work, Nov 29: No', exact: true });
    await expect(voice.locator('.check-in-weekday')).toHaveText('Su');
    await voice.tap();
    const dialog = history(page);
    await expect(dialog.locator('[data-history-day][aria-pressed="true"]')).toHaveAttribute(
      'data-history-day',
      '2026-11-29',
    );
    const voiceAnswers = dialog.getByRole('group', { name: 'Voice work', exact: true });
    await expect(voiceAnswers).toBeFocused();
    await expect(voiceAnswers).toBeInViewport();
    await voiceAnswers.getByRole('button', { name: 'Yes · Voice work', exact: true }).tap();
    await closeHistory(page);
    await expect(checkInCard.locator('[data-check-in-streak="voice-work"] strong')).toHaveText(
      '3 days',
    );
    await expect(checkInCard.getByRole('button', { name: /Daily log/ })).toHaveCount(0);

    await page.getByRole('button', { name: 'Log yesterday', exact: true }).tap();
    await expect(dialog.getByRole('heading', { name: 'Check-ins', exact: true })).toBeFocused();
    const no = dialog.getByRole('button', { name: 'No · Late scrolling', exact: true });
    await expect(no).toBeInViewport();
    await no.tap();
    await closeHistory(page);
    await expect(page.getByRole('button', { name: 'Log yesterday', exact: true })).toHaveCount(0);
  });
});
