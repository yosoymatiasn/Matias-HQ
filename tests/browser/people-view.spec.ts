import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { peopleFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const directory = (page: Page) => page.locator('.people-directory');
const sam = (page: Page) =>
  directory(page).locator('.people-list').locator('a[href="/people/sample-person"]');
const save = (page: Page) => page.locator('#edit-form [type=submit]').click();
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
test.use({ timezoneId: 'America/New_York' });
test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (r) => r.abort());
  await page.clock.setFixedTime(new Date('2026-12-02T17:00:00Z'));
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: peopleFixture(), key },
  );
});
test('Directory preserves sorted literal names, reminder counts, encoded routes and keyboard navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1760, height: 950 });
  await page.goto('/#relationships');
  const areaGrid = page.locator('#main > .portal-grid');
  const overview = {
    title: (await page.locator('.app-top-bar').boundingBox())!,
    content: await areaGrid.evaluate((element) => {
      const { x, width } = element.getBoundingClientRect();
      return { x, width };
    }),
  };

  await page.evaluate("personById('sample-person').areaIds = ['sandbox-example'];save()");
  await page.goto('/#/people');
  await expect(directory(page)).toHaveAttribute('data-react-people-view', '');
  const people = {
    title: (await page.locator('.app-top-bar').boundingBox())!,
    content: (await directory(page).boundingBox())!,
  };
  await expect(page.locator('.portal-tab-bar')).toHaveCount(0);
  for (const part of ['title', 'content'] as const) {
    expect(Math.abs(people[part].x - overview[part].x)).toBeLessThanOrEqual(1);
    expect(Math.abs(people[part].width - overview[part].width)).toBeLessThanOrEqual(1);
  }
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await skip.focus();
  await skip.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await expect(page.locator('#main')).toHaveCSS('outline-style', 'none');
  await expect(page.locator('.app-top-bar h1')).toHaveCSS('outline-style', 'none');
  const add = (await directory(page).locator('.portal-card-footer').boundingBox())!;
  const roster = (await directory(page).locator('.people-roster').boundingBox())!;
  expect(add.y).toBeGreaterThanOrEqual(roster.y + roster.height);
  expect(Math.abs(add.width - people.content.width)).toBeLessThanOrEqual(1);
  expect(
    await directory(page).locator('.people-list .people-entry-name').allTextContents(),
  ).toEqual(['Ada <friend> & Co', 'Sam Rivera', 'Zoë Martin']);
  await expect(sam(page).locator('small')).toHaveText('2 reminders');
  await expect(directory(page).locator('small')).toHaveCount(1);
  const ada = directory(page).getByRole('link', { name: 'Ada <friend> & Co', exact: true });
  await expect(ada).toHaveAttribute('href', '/people/ada%20%2F%20%C3%B1');
  await ada.focus();
  await ada.press('Enter');
  await expect(page.locator('h1')).toHaveText('Ada <friend> & Co');
  await expect(page.locator('.person-meta')).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to People', exact: true }).click();
  await expect(directory(page)).toBeVisible();
});
test('Person metadata preserves birthday/year and moves old links into an independent card', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await page.evaluate("personById('sample-person').areaIds = ['sandbox-example'];save();render()");
  const meta = page.locator('.person-meta');
  await expect(meta).toHaveAttribute('data-react-people-view', '');
  await expect(meta.locator('dt')).toHaveText('Birthday');
  await expect(meta.locator('dd')).toHaveText('February 29, 2000');
  await expect(meta.getByRole('link')).toHaveCount(0);
  await expect(
    page.locator('.link-row-target').filter({ hasText: 'Obsidian note' }),
  ).toHaveAttribute('href', 'obsidian://open?vault=Example&file=People%2FSam');
  await expect(page.locator('[data-react-card=notes][data-react-owned]')).toHaveCount(1);
  await expect(page.locator('[data-react-task-body]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Edit Sam Rivera', exact: true }).click();
  await page
    .locator('#fields summary')
    .filter({ hasText: /^Optional details/ })
    .click();
  await page.locator('[name=birthYear]').fill('');
  await save(page);
  await expect(meta.locator('dd')).toHaveText('February 29');
  await expect(meta).not.toContainText('2000');
  await page.reload();
  await expect(meta).not.toContainText('2000');
});
test('Add person opens once, validates and saves through the retained editor; cancel leaves data unchanged', async ({
  page,
}) => {
  await page.goto('/#/people');
  const before = await stored(page);
  await page.evaluate(
    'window.personOpenCount=0;window.nativeEditPerson=editPerson;editPerson=(...args)=>{window.personOpenCount++;return window.nativeEditPerson(...args)}',
  );
  await directory(page).getByRole('button', { name: 'Add person', exact: true }).click();
  expect(await page.evaluate('window.personOpenCount')).toBe(1);
  await expect(page.locator('#edit-title')).toBeFocused();
  await page.locator('[name=personName]').fill('Cancelled');
  await page.locator('#cancel').click();
  expect(await stored(page)).toEqual(before);
  await directory(page).getByRole('button', { name: 'Add person', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.locator('[name=personName]').fill('  Beatriz  ');
  await expect(page.locator('#fields :is(input, select):visible')).toHaveCount(1);
  await save(page);
  await expect(page.locator('h1')).toHaveText('Beatriz');
  await expect(page.locator('.person-meta')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Beatriz');
  const people = (await stored(page)).areas.find((a: any) => a.id === 'relationships').people;
  expect(people).toHaveLength(4);
  expect(people.at(-1).cards.map((c: any) => c.type)).toEqual(['notes', 'tasks']);
});
test('An older web reference appears in the Links card and survives reload', async ({ page }) => {
  await page.goto('/#relationships/person/sample-person');
  await page.evaluate((key) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    const area = data.areas.find((entry: { id: string }) => entry.id === 'relationships');
    const sample = area.people.find((entry: { id: string }) => entry.id === 'sample-person');
    sample.referenceLink = 'https://example.com/shared-note';
    localStorage.setItem(key, JSON.stringify(data));
  }, key);
  await page.reload();
  const reference = page.locator('.link-row-target').filter({ hasText: 'Reference link' });
  await expect(reference).toHaveAttribute('href', 'https://example.com/shared-note');
  await expect(reference).toHaveAttribute('target', '_blank');
  await page.reload();
  await expect(reference).toHaveCount(1);
  await expect(page.locator('.link-row-target').filter({ hasText: 'Obsidian note' })).toHaveCount(
    1,
  );
});
test('Reminder completion updates counts across profile, directory, other tabs and reload', async ({
  context,
  page,
}) => {
  await page.goto('/#/people');
  const other = await context.newPage();
  await other.goto('/#relationships/person/sample-person');
  await other.evaluate(
    "personById('sample-person').cards.find((card) => card.id === 'second-reminders').items[0].dueDate='2026-12-03';save();render()",
  );
  const followUp = directory(page)
    .getByRole('region', { name: 'Coming up' })
    .getByRole('link', { name: /Ask about opening night/ });
  await expect(followUp.locator('time')).toHaveAttribute('datetime', '2026-12-03');
  await other.locator('[data-react-task-body][data-card=reminders] input[type=checkbox]').click();
  await expect(sam(page).locator('small')).toHaveText('1 reminder');
  await other
    .locator(
      '[data-react-task-body][data-card=second-reminders] [data-task-done-group="false"] input[type=checkbox]',
    )
    .first()
    .click();
  await expect(sam(page).locator('small')).toHaveCount(0);
  await expect(followUp).toHaveCount(0);
  await expect(directory(page).getByRole('region', { name: 'Coming up' })).toHaveCount(0);
  await page.reload();
  await expect(sam(page).locator('small')).toHaveCount(0);
});
test('Cross-tab person metadata and rename update live; deletion returns to the directory without old metadata', async ({
  context,
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  const other = await context.newPage();
  await other.goto('/#relationships/person/sample-person');
  await other.getByRole('button', { name: 'Edit Sam Rivera', exact: true }).click();
  await other.locator('[name=personName]').fill('Renamed friend');
  await other
    .locator('#fields summary')
    .filter({ hasText: /^Optional details/ })
    .click();
  await other.getByRole('button', { name: 'Remove birthday' }).click();
  await save(other);
  await expect(page.locator('h1')).toHaveText('Renamed friend');
  await expect(page.locator('.person-meta')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit Renamed friend', exact: true }).click();
  await page.locator('[data-delete-person]').click();
  await page.locator('[data-confirm-action]').click();
  await expect(directory(page)).toBeVisible();
  await expect(sam(page)).toHaveCount(0);
  await expect(page.locator('.person-meta')).toHaveCount(0);
});
test('Empty directory keeps its Add label and Sandbox additions leave personal storage unchanged', async ({
  page,
}) => {
  await page.goto('/#/people');
  const before = await stored(page);
  await page.evaluate('relationshipsArea().people=[];render()');
  await expect(directory(page).getByRole('button')).toHaveText('+ Add person');
  await expect(directory(page).locator('a')).toHaveCount(0);
  await page.goto('/?sandbox-preview=peoplePage#/people');
  await directory(page).getByRole('button', { name: 'Add person', exact: true }).click();
  await page.locator('[name=personName]').fill('Sandbox friend');
  await save(page);
  expect(await stored(page)).toEqual(before);
});
for (const width of [1440, 1001, 1000, 390])
  test(`People geometry and focus match the native fallback at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      const results: any[] = [];
      const focus: any[] = [];
      for (const legacy of [true, false]) {
        await page.goto(legacy ? '/people?hq-legacy=1' : '/people');
        await page.evaluate(`state.preferences.sidebar={pinned:${pinned},open:${pinned}};render()`);
        const states: any[] = [];
        const focused: any[] = [];
        for (const mode of [
          'directory',
          'empty',
          'profile',
          'all-details',
          'location',
          'no-details',
        ]) {
          if (mode === 'empty')
            await page.evaluate(
              'window.savedPeople=relationshipsArea().people;relationshipsArea().people=[];render()',
            );
          if (mode === 'profile') {
            await page.evaluate('relationshipsArea().people=window.savedPeople');
            await page.evaluate(() => {
              location.hash = '#relationships/person/sample-person';
            });
            await expect(page.getByRole('heading', { level: 1, name: 'Sam Rivera' })).toBeVisible();
          }
          if (mode === 'all-details')
            await page.evaluate(
              "const person=personById('sample-person');person.basedIn='Queens';person.connection='A'.repeat(160);render()",
            );
          if (mode === 'location')
            await page.evaluate(
              "delete personById('sample-person').birthday;delete personById('sample-person').connection;render()",
            );
          if (mode === 'no-details')
            await page.evaluate("delete personById('sample-person').basedIn;render()");
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          if (mode === 'directory') {
            const columns = await directory(page)
              .locator('.people-list')
              .first()
              .evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(' ').length);
            expect(columns).toBe(width === 390 ? 1 : 2);
            const card = await directory(page).locator('.people-card').first().boundingBox();
            expect(card!.height).toBeLessThanOrEqual(width === 390 ? 60 : 68);
          }
          if (mode === 'all-details') {
            const fit = await page.locator('.person-meta').evaluate((meta) => {
              const bounds = meta.getBoundingClientRect();
              const heading = meta
                .parentElement!.querySelector('.app-top-bar')!
                .getBoundingClientRect();
              const board = meta
                .parentElement!.querySelector('.portal-grid')!
                .getBoundingClientRect();
              return {
                titleOffset: Math.abs(bounds.left - heading.left),
                cardOffset: Math.abs(bounds.left - board.left),
                cardWidthDifference: Math.abs(bounds.width - board.width),
                detailsOverflow: [...meta.querySelectorAll('dd')].some(
                  (value) => value.scrollWidth > value.clientWidth,
                ),
              };
            });
            expect(fit.titleOffset).toBeLessThanOrEqual(1);
            expect(fit.cardOffset).toBeLessThanOrEqual(1);
            expect(fit.cardWidthDifference).toBeLessThanOrEqual(1);
            expect(fit.detailsOverflow).toBe(false);
          }
          states.push(
            await page
              .locator(
                '.people-directory, .people-list a:visible, .people-list button:visible, .person-meta, .person-meta > *, .portal-grid',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          focused.push(await page.evaluate(() => document.activeElement?.tagName));
        }
        results.push(states);
        focus.push(focused);
      }
      expect(focus[0]).toEqual(focus[1]);
      results[0].forEach((boxes: any[], i: number) => {
        expect(boxes.length).toBe(results[1][i].length);
        boxes.forEach((box: any, j: number) => {
          for (const axis of ['x', 'y', 'width', 'height'])
            expect(Math.abs(box[axis] - results[1][i][j][axis])).toBeLessThanOrEqual(1);
        });
      });
    }
  });
