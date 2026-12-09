import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { peopleFixture } = require('../helpers/fixtures.cjs');
const key = 'personal-hq-v1';
const stored = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
const save = (page: Page) => page.locator('#edit-form [type=submit]').click();
const person = (data: any) =>
  data.areas
    .find((a: any) => a.id === 'relationships')
    .people.find((p: any) => p.id === 'sample-person');
async function open(page: Page, editing = true) {
  await page.evaluate(editing ? "editPerson('sample-person')" : 'editPerson()');
  await expect(page.locator('#fields')).toHaveAttribute('data-react-person-editor', '');
}
const optionalDetails = (page: Page) =>
  page.locator('#fields details').filter({
    has: page.locator('summary').filter({ hasText: /^Optional details/ }),
  });
const areaMembership = (page: Page) =>
  page.locator('#fields details').filter({
    has: page.locator('summary').filter({ hasText: /^Area membership/ }),
  });
async function details(page: Page) {
  await optionalDetails(page).locator('summary').click();
}
test.beforeEach(async ({ context }) => {
  await context.route('https://**', (r) => r.abort());
  await context.addInitScript(
    ({ fixture, key }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
    },
    { fixture: peopleFixture(), key },
  );
});
test('Person editor preserves opening summaries, native field limits and cancellation', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  const before = await stored(page);
  await page.getByRole('button', { name: 'Edit Sam Rivera', exact: true }).click();
  await expect(page.locator('#fields')).toHaveAttribute('data-react-person-editor', '');
  await expect(page.locator('#edit-title')).toBeFocused();
  await expect(optionalDetails(page).locator('summary')).toHaveText('Optional details1 added');
  await expect(page.locator('[name=personName]')).toHaveAttribute('maxlength', '250');
  await expect(page.locator('[name=personName]')).toHaveAttribute('required', '');
  await details(page);
  await expect(page.getByLabel('Reference link')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add location' })).toBeVisible();
  await expect(page.getByLabel('Location', { exact: true })).toHaveCount(0);
  await expect(page.locator('[name=birthYear]')).toHaveAttribute('max', '9999');
  await expect(page.locator('[name=birthDay]')).toHaveAttribute('max', '31');
  await page.locator('[name=personName]').fill('Unsaved');
  await page.keyboard.press('Escape');
  expect(await stored(page)).toEqual(before);
});
test.describe('On a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('Area membership uses compact native checkboxes with a tappable label', async ({ page }) => {
    await page.goto('/#relationships/person/sample-person');
    await open(page);

    const membership = areaMembership(page);
    const checkbox = page.locator('[name="personAreaIds"][value="sandbox-example"]');
    await expect(checkbox).toBeHidden();
    await expect(optionalDetails(page)).not.toHaveAttribute('open', '');
    await membership.locator('summary').tap();
    await expect(checkbox).toHaveCSS('width', '18px');
    await expect(checkbox).toHaveCSS('height', '18px');
    await expect(checkbox).toHaveCSS('padding-left', '0px');
    const label = membership.locator('label').filter({ has: checkbox });
    await expect(label).toHaveCSS('min-height', '44px');
    await label.tap({ position: { x: 75, y: 22 } });
    await expect(checkbox).toBeChecked();
    await save(page);

    expect(person(await stored(page)).areaIds).toContain('sandbox-example');
    await open(page);
    await membership.locator('summary').tap();
    await expect(checkbox).toBeChecked();
  });
});
test('Validation opens Details and preserves drafts; valid leap birthday and trimmed fields save once', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await open(page);
  const before = await stored(page);
  await page.locator('[name=personName]').fill('  Updated name  ');
  await details(page);
  await page.getByRole('button', { name: 'Add location' }).click();
  const location = page.getByRole('textbox', { name: 'Location', exact: true });
  await expect(location).toBeFocused();
  await location.fill('  Queens  ');
  await page.getByRole('button', { name: 'Add how you know them' }).click();
  await page.getByRole('textbox', { name: 'How you know them' }).fill('  Improv class  ');
  await page.locator('[name=birthYear]').fill('2001');
  await details(page);
  await save(page);
  await expect(optionalDetails(page)).toHaveAttribute('open');
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('#toast')).toContainText('Enter a valid birthday month and day.');
  await expect(page.locator('[name=personName]')).toHaveValue('  Updated name  ');
  await page.locator('[name=birthYear]').fill('2000');
  await save(page);
  await expect(page.locator('h1')).toHaveText('Updated name');
  expect(person(await stored(page)).birthday).toEqual({ month: 2, day: 29, year: 2000 });
  expect(person(await stored(page)).basedIn).toBe('Queens');
  expect(person(await stored(page)).connection).toBe('Improv class');
  await page.reload();
  await expect(page.locator('.person-meta')).toContainText('February 29, 2000');
  await expect(page.locator('.person-meta dd')).toHaveText([
    'February 29, 2000',
    'Queens',
    'Improv class',
  ]);
});
test('Add person retains initial empty fields and default cards; clearing metadata keeps existing cards', async ({
  page,
}) => {
  await page.goto('/#/people-directory');
  await page.getByRole('button', { name: 'Add person', exact: true }).click();
  await expect(page.locator('[data-delete-person]')).toHaveCount(0);
  await expect(optionalDetails(page).locator('summary')).toHaveText('Optional details');
  await expect(optionalDetails(page)).not.toHaveAttribute('open', '');
  await expect(page.locator('#fields :is(input, select):visible')).toHaveCount(1);
  await save(page);
  await expect(page.locator('[name=personName]')).toBeFocused();
  await page.locator('[name=personName]').fill('New friend');
  await save(page);
  await expect(page.locator('h1')).toHaveText('New friend');
  const added = (await stored(page)).areas.find((a: any) => a.id === 'relationships').people.at(-1);
  expect(added.cards.map((c: any) => c.type)).toEqual(['notes', 'tasks']);
  await open(page);
  const before = person(await stored(page)).cards;
  await details(page);
  await page.getByRole('button', { name: 'Remove birthday' }).click();
  const addBirthday = page.getByRole('button', { name: 'Add birthday' });
  await expect(addBirthday).toBeFocused();
  await addBirthday.click();
  await expect(page.locator('[name=birthMonth]')).toHaveValue('');
  await page.getByRole('button', { name: 'Remove birthday' }).click();
  await save(page);
  expect(person(await stored(page)).birthday).toBeUndefined();
  expect(person(await stored(page)).cards).toEqual(before);
});
test('Draft survives cross-tab refresh and saves without overwriting new reminder data', async ({
  context,
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await open(page);
  await page.locator('[name=personName]').fill('Local draft');
  await details(page);
  await page.locator('[name=birthDay]').fill('28');
  const other = await context.newPage();
  await other.goto('/#relationships/person/sample-person');
  await other.locator('[data-react-task-body][data-card=reminders] input[type=checkbox]').click();
  await expect
    .poll(() => page.evaluate("personById('sample-person').cards[1].items[0].done"))
    .toBe(true);
  await expect(page.locator('[name=personName]')).toHaveValue('Local draft');
  await expect(page.locator('[name=birthDay]')).toHaveValue('28');
  await save(page);
  expect(person(await stored(page)).cards[1].items[0].done).toBe(true);
  expect(person(await stored(page)).birthday.day).toBe(28);
});
test('Delete confirmation preserves cancel focus and removes the person with directory navigation', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await open(page);
  const before = await stored(page);
  const remove = page.locator('[data-delete-person]');
  await remove.focus();
  await remove.press('Enter');
  await expect(page.locator('#hq-confirm')).toContainText('Delete Sam Rivera and their cards?');
  await page.keyboard.press('Escape');
  await expect(remove).toBeFocused();
  expect(await stored(page)).toEqual(before);
  await remove.click();
  await page.locator('[data-confirm-action]').click();
  await expect(page.locator('.people-directory')).toBeVisible();
  expect(person(await stored(page))).toBeUndefined();
  await expect(page.locator('#fields')).not.toHaveAttribute('data-react-person-editor');
  await expect(page.locator('[data-delete-person]')).toHaveCount(0);
  await page.reload();
  expect(person(await stored(page))).toBeUndefined();
});
test('Restored or replaced workspaces reject pending deletion and late saves', async ({ page }) => {
  await page.goto('/#relationships/person/sample-person');
  await open(page);
  await page.locator('[data-delete-person]').click();
  await page.evaluate("state.restoreId='synthetic-restore';save();render()");
  await page.locator('[data-confirm-action]').click();
  expect(person(await stored(page))).toBeDefined();
  await page.locator('[name=personName]').fill('Late save');
  await save(page);
  await expect(page.locator('#editor')).toBeVisible();
  expect(person(await stored(page)).name).toBe('Sam Rivera');
  await page.locator('#cancel').click();
  await open(page);
  await page.locator('[data-delete-person]').click();
  await page.evaluate("portalEditor('Replacement','<p>Replacement contents</p>',null)");
  await page.locator('[data-confirm-action]').click();
  await expect(page.locator('#edit-title')).toHaveText('Replacement');
  expect(person(await stored(page))).toBeDefined();
});
test('Quota failures keep person edits exportable; Sandbox person edits remain isolated', async ({
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  const before = await stored(page);
  await open(page);
  await page.locator('[name=personName]').fill('Exportable draft');
  await page.evaluate((key) => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('Full', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  }, key);
  await save(page);
  expect(await stored(page)).toEqual(before);
  const download = page.waitForEvent('download');
  await page.evaluate(() => window.hqBridge.exportBackup());
  const stream = await (await download).createReadStream();
  let raw = '';
  for await (const chunk of stream!) raw += chunk;
  expect(person(JSON.parse(raw).data).name).toBe('Exportable draft');
  await page.goto('/?sandbox-preview=personPage#relationships/person/sample-person');
  await open(page);
  await page.locator('[name=personName]').fill('Sandbox name');
  await save(page);
  expect(await stored(page)).toEqual(before);
});

test('Area rosters link existing people and still allow distinct people with the same name', async ({
  page,
}) => {
  await page.goto('/#/people-directory');
  await page.evaluate(`state.areas.find(a => a.id === 'spanish').peopleTab = true;
    setPersonAreaIds(personById('sample-person'), ['sandbox-example']); save(); render();`);
  const openRoster = () => page.evaluate("editPerson(undefined, 'spanish')");
  const name = page.getByRole('textbox', { name: 'Name', exact: true });
  await openRoster();
  await name.fill(' sam ');
  const matches = page.getByRole('region', { name: 'Existing people' });
  await expect(matches).toContainText('Creative practice');
  await matches.getByRole('button', { name: 'Add Sam Rivera to Spanish' }).click();
  const shared = person(await stored(page));
  expect(shared.areaIds).toEqual(['sandbox-example', 'spanish']);
  expect(shared.cards[0].note).toBe('Ask how rehearsal went.');
  await openRoster();
  await name.fill('Sam Rivera');
  await expect(matches.getByRole('button', { name: 'Already in Spanish' })).toBeDisabled();
  await name.press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
  await page.getByRole('button', { name: 'Create new person' }).click();
  const directory = (await stored(page)).areas.find(
    (a: { id: string }) => a.id === 'relationships',
  );
  const sameName = directory.people.filter((p: { name: string }) => p.name === 'Sam Rivera');
  expect(sameName).toHaveLength(2);
  expect(sameName[1].id).not.toBe(shared.id);
  expect(sameName[1].areaIds).toEqual(['spanish']);
});

test('Editing Areas preserves membership and detail updates from another tab', async ({
  context,
  page,
}) => {
  await page.goto('/#relationships/person/sample-person');
  await page.evaluate(
    "setPersonAreaIds(personById('sample-person'), ['spanish']); save(); render()",
  );
  await open(page);
  await areaMembership(page).locator('summary').click();
  const areas = page.getByRole('group', { name: 'Area membership', exact: true });
  await areas.getByRole('checkbox', { name: 'Spanish', exact: true }).uncheck();
  const other = await context.newPage();
  await other.goto('/#relationships/person/sample-person');
  await other.evaluate(`const person = personById('sample-person');
    setPersonAreaIds(person, ['spanish', 'sandbox-example']);
    person.basedIn = 'Brooklyn';
    save(); render();`);
  await expect
    .poll(() => page.evaluate("personById('sample-person').areaIds"))
    .toEqual(['spanish', 'sandbox-example']);
  await save(page);
  const updated = person(await stored(page));
  expect(updated.areaIds).toEqual(['sandbox-example']);
  expect(updated.basedIn).toBe('Brooklyn');
});

for (const width of [1440, 1001, 1000, 390])
  test(`Person editor matches fallback geometry and focus at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const pinned of [true, false]) {
      const results: any[] = [];
      const focuses: any[] = [];
      for (const legacy of [true, false]) {
        await page.goto(`/${legacy ? '?hq-legacy=1' : ''}#relationships/person/sample-person`);
        await page.evaluate(`state.preferences.sidebar={pinned:${pinned},open:${pinned}};render()`);
        const boxes: any[] = [];
        const focus: any[] = [];
        for (const mode of [
          'edit',
          'details',
          'add-location',
          'remove-location',
          'error',
          'confirm',
          'cancel',
          'replacement',
          'add',
        ]) {
          if (mode === 'edit') await page.evaluate("editPerson('sample-person')");
          if (mode === 'details') await details(page);
          if (mode === 'add-location')
            await page.getByRole('button', { name: 'Add location' }).click();
          if (mode === 'remove-location')
            await page.getByRole('button', { name: 'Remove location' }).click();
          if (mode === 'error') {
            await page.locator('[name=birthDay]').fill('30');
            await save(page);
          }
          if (mode === 'confirm') await page.locator('[data-delete-person]').click();
          if (mode === 'cancel') await page.keyboard.press('Escape');
          if (mode === 'replacement') await page.evaluate("editPerson('sample-person')");
          if (mode === 'add') await page.evaluate('editPerson()');
          await page.evaluate(
            () =>
              new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          boxes.push(
            await page
              .locator(
                '#editor:visible, #editor input:visible, #editor select:visible, #editor button:visible, #editor summary:visible, #hq-confirm:visible, #hq-confirm button:visible',
              )
              .evaluateAll((es) =>
                es.map((e) => {
                  const { x, y, width, height } = e.getBoundingClientRect();
                  return { x, y, width, height };
                }),
              ),
          );
          focus.push(
            await page.evaluate(() => {
              const e = document.activeElement;
              return [
                e?.tagName,
                e?.id,
                e?.getAttribute('name'),
                e?.hasAttribute('data-delete-person'),
              ];
            }),
          );
        }
        results.push(boxes);
        focuses.push(focus);
      }
      expect(focuses[0]).toEqual(focuses[1]);
      results[0].forEach((boxes: any[], i: number) => {
        expect(boxes.length).toBe(results[1][i].length);
        boxes.forEach((b: any, j: number) => {
          for (const axis of ['x', 'y', 'width', 'height'])
            expect(Math.abs(b[axis] - results[1][i][j][axis])).toBeLessThanOrEqual(1);
        });
      });
    }
  });
