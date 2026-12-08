import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { nycFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (p: Page) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const save = (p: Page) => p.locator('#edit-form [type=submit]').click();
async function open(p: Page, id = 'show') {
  if (!id) await p.locator('[data-edit=nyc][data-card=live]').click();
  else {
    await p.locator(`[data-edit=nyc][data-id="${id}"]`).focus();
    await p.keyboard.press('Enter');
  }
}
const schedule = (p: Page) => p.locator('.nyc-schedule-rule').last();
async function reveal(p: Page, name: string) {
  await p
    .locator('#fields > details')
    .filter({ has: p.locator('summary').filter({ hasText: name }) })
    .locator(':scope > summary')
    .click();
}
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ page, context }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: nycFixture(), key },
  );
});
test('NYC creation retains address focus, URL validation, fallback name, category, details and visual choices', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await open(page, '');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-nyc-editor');
  await expect(page.locator('[name=url]')).toBeFocused();
  await expect(page.locator('[name=section]')).toHaveValue('live');
  await page.locator('[name=url]').fill('javascript:1');
  await save(page);
  expect(
    await page.locator('[name=url]').evaluate((e: HTMLInputElement) => e.validationMessage),
  ).toBe('Enter a valid web address.');
  await page.locator('[name=url]').fill('www.example.org/visit');
  await reveal(page, 'Details');
  await page.locator('#fields [name=note]').fill(' Note <one> ');
  await page.locator('[name=free]').check();
  await reveal(page, 'Appearance');
  await page.locator('[name=linkIcon]').fill(' N ');
  await page.getByLabel('Site icon').selectOption('hidden');
  await save(page);
  const entry = (await stored(page)).nyc.at(-1);
  expect(entry).toMatchObject({
    name: 'example.org',
    url: 'https://www.example.org/visit',
    note: 'Note <one>',
    section: 'live',
    flags: ['free'],
    visual: { icon: 'N', hideFavicon: true },
  });
  await expect(page.locator('[data-edit=nyc][data-card=live]')).toBeFocused();
  await page.reload();
  await expect(page.getByRole('link', { name: 'example.org', exact: true })).toBeVisible();
});
test('NYC schedule add/remove retains drafts and focus; weekly, monthly and time validation use shared rules', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await open(page, '');
  await page.locator('[name=url]').fill('example.org');
  await reveal(page, 'Schedule');
  await page.locator('[data-add-schedule]').click();
  await expect(schedule(page).locator('[name=schedule-label]')).toBeFocused();
  await schedule(page).locator('[name=actionRepeat]').selectOption('weekly');
  await schedule(page).locator('[name=schedule-label]').fill('Weekday event');
  await save(page);
  await expect(page.locator('[data-schedule-error]')).toHaveText(
    'Choose at least one day for each schedule.',
  );
  await reveal(page, 'Schedule');
  await save(page);
  await expect(page.locator('[data-schedule-rules]').locator('xpath=../..')).toHaveAttribute(
    'open',
  );
  await schedule(page).locator('[name=actionDay3]').check();
  await schedule(page).locator('[name=schedule-time]').fill('18:00');
  await schedule(page).locator('[name=schedule-end-time]').fill('17:00');
  await save(page);
  await expect(page.locator('[data-schedule-error]')).toContainText(
    'End times and dates must follow their start.',
  );
  await schedule(page).locator('[name=schedule-end-time]').fill('20:00');
  await page.locator('[data-add-schedule]').click();
  await schedule(page).locator('[name=actionRepeat]').selectOption('monthly');
  await schedule(page).locator('[name=actionMonthPattern]').selectOption('date');
  await schedule(page).locator('[name=actionMonthDay]').selectOption('last');
  await schedule(page).locator('summary').click();
  await schedule(page).locator('[name=schedule-url]').fill('mailto:a@b.com');
  await save(page);
  await expect(page.locator('[data-schedule-error]')).toHaveText('Enter a valid event link.');
  await schedule(page).locator('[name=schedule-url]').fill('example.org/event');
  await page.locator('[data-add-schedule]').click();
  await schedule(page).locator('[data-remove-schedule]').click();
  await expect(page.locator('[data-add-schedule]')).toBeFocused();
  await expect(
    page.locator('.nyc-schedule-rule').first().locator('[name=schedule-label]'),
  ).toHaveValue('Weekday event');
  await save(page);
  const entry = (await stored(page)).nyc.at(-1);
  expect(entry.schedules).toEqual([
    {
      repeat: 'weekly',
      days: [3],
      label: 'Weekday event',
      time: '18:00',
      endTime: '20:00',
      timeZone: 'America/New_York',
    },
    {
      repeat: 'monthly',
      monthDay: 'last',
      url: 'https://example.org/event',
      timeZone: 'America/New_York',
    },
  ]);
  await page.reload();
  await expect(page.locator('.nyc-upcoming')).toContainText('Weekday event');
});
for (const legacy of [false, true]) {
  test(`a new schedule defaults to one date and reopens without repeat settings (${legacy ? 'native' : 'React'})`, async ({
    page,
  }) => {
    await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#around-nyc`);
    await open(page, '');
    await page.locator('[name=url]').fill('https://example.org/winter-reading');
    await page.locator('[name=title]').fill('Winter reading');
    await reveal(page, 'Schedule');
    await page.locator('[data-add-schedule]').click();
    const rule = schedule(page);
    await expect(rule.locator('[name=actionRepeat]')).toHaveValue('once');
    await expect(rule.getByRole('group', { name: 'Days of the week' })).toHaveCount(0);
    await save(page);
    await expect(page.locator('[data-schedule-error]')).toHaveText(
      'Choose a date for the one-time event.',
    );
    await rule.getByLabel('Event date').fill('2026-12-03');
    await rule.getByLabel('Starts at').fill('18:00');
    await save(page);
    const entry = (await stored(page)).nyc.at(-1);
    expect(entry.schedules).toEqual([
      {
        repeat: 'daily',
        since: '2026-12-03',
        until: '2026-12-03',
        time: '18:00',
        timeZone: 'America/New_York',
      },
    ]);
    await page.reload();
    await expect(
      page
        .locator('.nyc-upcoming')
        .getByRole('link', { name: /Add to Google Calendar for Winter reading/ }),
    ).toHaveCount(1);
    await open(page, entry.id);
    await reveal(page, 'Schedule');
    await expect(schedule(page).locator('[name=actionRepeat]')).toHaveValue('once');
    await expect(schedule(page).getByLabel('Event date')).toHaveValue('2026-12-03');
  });
}

test.describe('Around Town outside New York', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('saves a local event while preserving the time zone of an older event', async ({ page }) => {
    await page.goto('/#around-nyc');
    await expect(page).toHaveTitle('Around Town · Personal HQ');
    await open(page);
    await reveal(page, 'Schedule');
    await expect(page.getByLabel('Time zone').first()).toHaveValue('America/New_York');
    await page.keyboard.press('Escape');

    await open(page, '');
    await page.locator('[name=url]').fill('https://example.org/local-show');
    await page.locator('[name=title]').fill('Local show');
    await reveal(page, 'Schedule');
    await page.locator('[data-add-schedule]').click();
    const timeZone = page.getByLabel('Time zone');
    await expect(timeZone).toHaveValue('America/Los_Angeles');
    await schedule(page).locator('[name=actionRepeat]').selectOption('weekly');
    await schedule(page).locator('[name=actionDay3]').check();
    await schedule(page).locator('[name=schedule-time]').fill('18:00');
    await schedule(page).locator('[name=schedule-end-time]').fill('19:00');

    await timeZone.fill('Unknown/City');
    await save(page);
    await expect(page.locator('[data-schedule-error]')).toContainText('Enter a time zone');
    await timeZone.fill('America/Los_Angeles');
    await save(page);
    const data = await stored(page);
    expect(data.nyc.at(-1).schedules[0].timeZone).toBe('America/Los_Angeles');
    expect(
      data.nyc.find((entry: { id: string }) => entry.id === 'show').schedules[0].timeZone,
    ).toBeUndefined();

    await page.reload();
    await page.getByRole('button', { name: 'Tonight', exact: true }).click();
    const calendar = page.getByRole('link', { name: 'Add to Google Calendar for Local show' });
    const url = new URL((await calendar.getAttribute('href'))!);
    expect(url.searchParams.get('stz')).toBe('America/Los_Angeles');
    expect(url.searchParams.get('dates')).toBe('20261203T020000Z/20261203T030000Z');
  });
});

test('NYC edits preserve opening summaries, original field limits, archive Undo and new category placement', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  await open(page);
  await expect(page.locator('#fields > details > summary')).toHaveText([
    'DetailsMidtown',
    'Schedule3 schedules',
    'AppearanceCustom',
  ]);
  await expect(page.locator('[name=url]')).toHaveAttribute('maxlength', '2048');
  await expect(page.locator('#fields [name=note]')).toHaveAttribute('maxlength', '500');
  await page.locator('[name=section]').selectOption('learn');
  await page.locator('[name=title]').fill('Moved show');
  await save(page);
  await expect(page.locator('[data-nyc-category=learn] [data-reorder-item=show]')).toBeVisible();
  await open(page);
  await page.locator('#archive-nyc').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#toast-undo')).toBeFocused();
  await expect(page.locator('[data-reorder-item=show]')).toHaveCount(0);
  await page.locator('#toast-undo').click();
  await expect(page.locator('[data-nyc-category=learn] [data-reorder-item=show]')).toBeVisible();
});
test('NYC draft survives cross-tab favorites and media changes without overwriting unrelated entry fields', async ({
  page,
  context,
}) => {
  await page.goto('/#around-nyc');
  await page.evaluate(
    "state.media=[{id:'photo',title:'Photo <one>',image:'data:image/jpeg;base64,AAAA'}];save()",
  );
  const other = await context.newPage();
  await other.goto('/#around-nyc');
  await open(page);
  await page.locator('[name=title]').fill('Draft');
  await reveal(page, 'Appearance');
  await page.locator('[name=linkMedia]').selectOption('photo');
  await other.locator('[data-nyc-star=show]').click();
  await expect(page.locator('[name=title]')).toHaveValue('Draft');
  await other.evaluate('state.media=[];save()');
  await expect.poll(() => page.evaluate('state.media.length')).toBe(0);
  await save(page);
  const entry = (await stored(page)).nyc.find((e: any) => e.id === 'show');
  expect(entry.starred).toBe(false);
  expect(entry.visual).toEqual({ icon: 'S' });
  expect(entry.name).toBe('Draft');
});
test('NYC stale restore, deleted targets, replaced dialogs and cancellation never save obsolete drafts', async ({
  page,
}) => {
  await page.goto('/#around-nyc');
  const before = await stored(page);
  await open(page);
  await page.locator('[name=title]').fill('Cancelled');
  await page.keyboard.press('Escape');
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-nyc-editor');
  await open(page);
  await page.evaluate("state.restoreId='restored';save()");
  await page.locator('[name=title]').fill('Obsolete');
  await save(page);
  expect((await stored(page)).nyc[0].name).toBe('Show <one> & more');
  await page.evaluate("editNyc('show');state.nyc=state.nyc.filter(e=>e.id!=='show');save()");
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  await page.evaluate('editNycCategory()');
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-nyc-editor');
  await expect(page.locator('#archive-nyc')).toHaveCount(0);
});
test('NYC failed saves remain exportable; Sandbox editor mutations stay isolated', async ({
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
  await page.locator('[name=title]').fill('Export me');
  await save(page);
  expect(await stored(page)).toEqual(before);
  const downloaded = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await downloaded).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(JSON.parse(raw).data.nyc[0].name).toBe('Export me');
  await page.goto('/?sandbox-preview=nycCard');
  await page.locator('[data-edit=nyc][data-id]').first().focus();
  await page.keyboard.press('Enter');
  await page.locator('[name=title]').fill('Sandbox link');
  await save(page);
  expect(await stored(page)).toEqual(before);
});
for (const width of [1440, 1001, 1000, 390])
  test(`NYC link editor geometry and focus match native at ${width}px`, async ({ browser }) => {
    for (const pinned of [true, false]) {
      const boxes: any[] = [],
        focus: any[] = [];
      for (const legacy of [true, false]) {
        const c = await browser.newContext({
          viewport: { width, height: 900 },
          reducedMotion: 'reduce',
          timezoneId: 'America/New_York',
        });
        await c.route('https://**', (r) => r.abort());
        const fixture = nycFixture();
        fixture.preferences.sidebar = { pinned, open: pinned };
        await c.addInitScript(
          (f) => localStorage.setItem('personal-hq-v1', JSON.stringify(f)),
          fixture,
        );
        const p = await c.newPage();
        await p.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
        await p.goto(`/${legacy ? '?hq-legacy=1' : ''}#around-nyc`);
        const measured = [],
          active = [];
        for (const mode of [
          'edit',
          'details',
          'schedules',
          'options',
          'appearance',
          'add',
          'added-rule',
          'monthly',
        ]) {
          if (mode === 'edit') await open(p);
          if (mode === 'details') await reveal(p, 'Details');
          if (mode === 'schedules') await reveal(p, 'Schedule');
          if (mode === 'options')
            await p.locator('.nyc-schedule-rule').first().locator('summary').click();
          if (mode === 'appearance') await reveal(p, 'Appearance');
          if (mode === 'add') await p.evaluate("editNyc(undefined,'live')");
          if (mode === 'added-rule') {
            await reveal(p, 'Schedule');
            await p.locator('[data-add-schedule]').click();
          }
          if (mode === 'monthly') {
            await schedule(p).locator('[name=actionRepeat]').selectOption('monthly');
            await schedule(p).locator('[name=actionMonthPattern]').selectOption('date');
          }
          await p.evaluate(async () => {
            // Imported styles may finish font fallback after the first paint in Vite dev.
            await document.fonts.ready;
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
          });
          measured.push(
            await p
              .locator(
                '#editor:visible,#editor input:visible,#editor select:visible,#editor button:visible,#editor textarea:visible,#editor summary:visible',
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
