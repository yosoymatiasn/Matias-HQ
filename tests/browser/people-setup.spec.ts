import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';

const { migrationFixture } = createRequire(import.meta.url)('../helpers/fixtures.cjs');
const workspaceKey = 'personal-hq-v1';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'America/New_York' });

test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.setFixedTime(new Date('2026-12-08T17:00:00Z'));
  await page.goto('/#home');
});

test('The account menu opens empty People and supports name-only creation and a birthday', async ({
  page,
}) => {
  const account = page.locator('#account-menu');
  await account.locator('summary').tap();
  await account.getByRole('link', { name: 'People', exact: true }).tap();
  await expect(page).toHaveURL(/#\/people$/);
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toBeVisible();
  expect(
    await page.evaluate((key) => {
      const state = JSON.parse(localStorage.getItem(key) ?? '{"areas":[]}');
      return state.areas.some(({ id }: { id: string }) => id === 'relationships');
    }, workspaceKey),
  ).toBe(false);
  await page.goto('/#/people-directory');
  await expect(page).toHaveURL(/#\/people$/);
  const directory = page.getByRole('region', { name: 'People', exact: true });
  await expect(directory.getByText(/Start with a name/)).toBeVisible();
  await directory.getByRole('button', { name: 'Add person', exact: true }).tap();
  const editor = page.locator('#editor');
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Maya');
  await editor.getByRole('button', { name: 'Add person', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Maya', exact: true })).toBeVisible();
  const profileURL = page.url();

  await page.getByRole('button', { name: 'Edit Maya', exact: true }).tap();
  await editor
    .locator('summary')
    .filter({ hasText: /^Optional details/ })
    .tap();
  await editor.getByRole('button', { name: 'Add birthday' }).tap();
  await editor.locator('[name=birthMonth]').selectOption('12');
  await editor.locator('[name=birthDay]').fill('9');
  await editor.getByRole('button', { name: 'Save changes', exact: true }).tap();

  await page.getByRole('link', { name: 'Back to People' }).tap();
  const upcoming = directory.getByRole('region', { name: 'Coming up' });
  const birthday = upcoming.getByRole('link', { name: /Maya’s birthday/ });
  await expect(birthday).toBeVisible();
  await expect(birthday.locator('time')).toHaveAttribute('datetime', '2026-12-09');
  await birthday.tap();
  await expect(page).toHaveURL(profileURL);
});

test('an existing Area can add a People tab without moving its cards or duplicating its directory', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Show sidebar' }).tap();
  await page.getByRole('button', { name: 'Add area', exact: true }).tap();
  const editor = page.locator('#editor');
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Family');
  await editor.getByRole('button', { name: 'Create area', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Family', exact: true })).toBeVisible();
  const areaURL = page.url();
  const existingCards = await page.locator('.portal-grid [data-card]').count();
  expect(existingCards).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Portal details' }).tap();
  await editor.getByRole('button', { name: 'Add tab…' }).tap();
  await editor.getByRole('button', { name: 'Add People tab' }).tap();
  await expect(page).toHaveURL(areaURL + '/people');
  const tabs = page.getByRole('navigation', { name: 'Family tabs' });
  await expect(tabs.getByRole('link', { name: 'People', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const directory = page.getByRole('region', { name: 'People', exact: true });
  await expect(directory.getByRole('link', { name: 'All people' })).toHaveAttribute(
    'href',
    '#/people',
  );
  await directory.getByRole('button', { name: 'Add person', exact: true }).tap();
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Jo');
  await editor.getByRole('button', { name: 'Create new person', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Jo', exact: true })).toBeVisible();
  const profileURL = new URL(page.url()).hash;
  await page.reload();
  await page.getByRole('link', { name: 'Back to Family People' }).tap();
  await expect(page).toHaveURL(areaURL + '/people');
  await expect(directory.getByRole('link', { name: /Jo/ })).toHaveAttribute('href', profileURL);

  await page.goto(areaURL + '/people');
  await page.reload();
  await expect(directory.getByRole('link', { name: 'Jo', exact: true })).toHaveAttribute(
    'href',
    profileURL,
  );
  await tabs.getByRole('link', { name: 'Overview' }).tap();
  await expect(page.locator('.portal-grid [data-card]')).toHaveCount(existingCards);
  await page.getByRole('button', { name: 'Add tab', exact: true }).tap();
  await expect(editor.getByRole('button', { name: 'Add People tab' })).toHaveCount(0);
  await editor.getByRole('button', { name: 'Cancel', exact: true }).tap();
  const workspace = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), workspaceKey);
  const before = await workspace();
  const central = before.areas.filter(({ id }: { id: string }) => id === 'relationships');
  expect(central).toHaveLength(1);

  await tabs.getByRole('link', { name: 'People', exact: true }).tap();
  const options = page.getByLabel('Options for People', { exact: true });
  const confirm = page.locator('#hq-confirm');
  await options.tap();
  await expect(page.getByRole('button', { name: 'Rename tab', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Remove tab', exact: true }).tap();
  await expect(confirm).toContainText('unlink everyone from this Area');
  await expect(confirm).toContainText('Their profiles stay in People.');
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await expect(options).toBeFocused();
  expect(await workspace()).toEqual(before);

  await options.tap();
  await page.getByRole('button', { name: 'Remove tab', exact: true }).tap();
  await confirm.getByRole('button', { name: 'Remove', exact: true }).tap();
  await expect(page).toHaveURL(areaURL);
  await expect(page.getByRole('button', { name: 'Portal details' })).toBeFocused();
  await expect(directory).toHaveCount(0);
  const expectedAreas = structuredClone(before.areas);
  delete expectedAreas.find(({ name }: { name: string }) => name === 'Family').peopleTab;
  delete expectedAreas.find(({ id }: { id: string }) => id === 'relationships').people[0].areaIds;
  expect((await workspace()).areas).toEqual(expectedAreas);

  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Family tabs' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Portal details' }).tap();
  await editor.getByRole('button', { name: 'Add tab…' }).tap();
  await editor.getByRole('button', { name: 'Add People tab' }).tap();
  await expect(directory.getByRole('link', { name: 'Jo', exact: true })).toHaveCount(0);
  await page.goto('/#relationships/people');
  await expect(page).toHaveURL(/#\/people$/);
  await expect(options).toHaveCount(0);
  await directory.getByRole('button', { name: 'By Area', exact: true }).tap();
  await expect(directory.getByRole('heading', { name: 'No Area', exact: true })).toBeVisible();
  await expect(directory.getByRole('link', { name: 'Jo', exact: true })).toHaveAttribute(
    'href',
    profileURL,
  );
});

test('one person can join multiple Area rosters and be removed from one without deleting the profile', async ({
  page,
}) => {
  const editor = page.locator('#editor');
  const roster = page.getByRole('region', { name: 'People', exact: true });
  const name = editor.getByRole('textbox', { name: 'Name', exact: true });

  const account = page.locator('#account-menu');
  await account.locator('summary').tap();
  await account.getByRole('link', { name: 'People', exact: true }).tap();
  await roster.getByRole('button', { name: 'Add person', exact: true }).tap();
  await name.fill('José García');
  await editor.getByRole('button', { name: 'Add person', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'José García', exact: true })).toBeVisible();
  const profileHash = new URL(page.url()).hash;
  await page.getByRole('link', { name: 'Back to People', exact: true }).tap();
  await roster.getByRole('button', { name: 'By Area', exact: true }).tap();
  await expect(roster.getByRole('heading', { name: 'No Area', exact: true })).toBeVisible();

  const openNewRoster = async (area: string) => {
    await page.getByRole('button', { name: 'Show sidebar', exact: true }).tap();
    await page.getByRole('button', { name: 'Add area', exact: true }).tap();
    await name.fill(area);
    await editor.getByRole('button', { name: 'Create area', exact: true }).tap();
    await expect(page.getByRole('heading', { name: area, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Portal details', exact: true }).tap();
    await editor.getByRole('button', { name: 'Add tab…', exact: true }).tap();
    await editor.getByRole('button', { name: 'Add People tab', exact: true }).tap();
    await expect(roster.getByRole('link', { name: 'All people', exact: true })).toBeVisible();
    return page.url();
  };
  const addJose = async (area: string) => {
    await roster.getByRole('button', { name: 'Add person', exact: true }).tap();
    await name.fill('Jose Garcia');
    await editor.getByRole('button', { name: 'Add José García to ' + area, exact: true }).tap();
    await expect(roster.getByRole('link', { name: 'José García', exact: true })).toHaveAttribute(
      'href',
      profileHash,
    );
  };
  const acting = await openNewRoster('Acting');
  await expect(roster.getByText(/People without an Area are in All people/)).toBeVisible();
  await addJose('Acting');
  await openNewRoster('Friends');
  await addJose('Friends');
  await page.reload();
  await expect(roster.getByRole('link', { name: 'José García', exact: true })).toHaveAttribute(
    'href',
    profileHash,
  );
  await roster.getByRole('link', { name: 'All people', exact: true }).tap();
  await roster.getByRole('searchbox', { name: 'Search people' }).fill('Jose Garcia');
  await expect(roster.getByRole('link', { name: /José García/ })).toHaveCount(1);
  await roster.getByRole('button', { name: 'By Area', exact: true }).tap();
  await expect(roster.getByRole('link', { name: 'Acting', exact: true })).toBeVisible();
  await expect(roster.getByRole('link', { name: 'Friends', exact: true })).toBeVisible();
  await expect(roster.getByRole('link', { name: 'José García', exact: true })).toHaveCount(2);

  await page.goto(acting);
  await roster.getByRole('button', { name: 'Remove José García from Acting', exact: true }).tap();
  await expect(roster.getByRole('link', { name: 'José García', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo', exact: true }).tap();
  await expect(roster.getByRole('link', { name: 'José García', exact: true })).toBeVisible();
  await roster.getByRole('button', { name: 'Remove José García from Acting', exact: true }).tap();
  await roster.getByRole('link', { name: 'All people', exact: true }).tap();
  const person = roster.getByRole('link', { name: /José García/ });
  await expect(person).toHaveCount(1);
  await roster.getByRole('button', { name: 'By Area', exact: true }).tap();
  await expect(roster.getByRole('link', { name: 'Friends', exact: true })).toBeVisible();
  await expect(roster.getByRole('link', { name: 'Acting', exact: true })).toHaveCount(0);
  await person.tap();
  await expect(page.locator('.person-meta')).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit José García', exact: true }).tap();
  await editor
    .locator('summary')
    .filter({ hasText: /^Area membership/ })
    .tap();
  await expect(editor.getByRole('checkbox', { name: 'Friends', exact: true })).toBeChecked();
  await expect(editor.getByRole('checkbox', { name: 'Acting', exact: true })).not.toBeChecked();
});

test('native People tab removal rejects a changed workspace and preserves normal tabs', async ({
  page,
  context,
}) => {
  const fixture = migrationFixture();
  fixture.areas[0].peopleTab = true;
  fixture.areas[1].peopleTab = true;
  const person = fixture.areas.find(({ id }: { id: string }) => id === 'relationships').people[0];
  person.areaIds = ['sandbox-example', 'spanish'];
  await page.evaluate(({ key, fixture }) => localStorage.setItem(key, JSON.stringify(fixture)), {
    key: workspaceKey,
    fixture,
  });
  await page.goto('/?hq-legacy=1#sandbox-example/people');
  const options = page.getByLabel('Options for People', { exact: true });
  const confirm = page.locator('#hq-confirm');
  const askToRemove = async () => {
    await options.tap();
    await page.getByRole('button', { name: 'Remove tab', exact: true }).tap();
    await expect(confirm).toBeVisible();
  };
  await askToRemove();
  const other = await context.newPage();
  await other.goto('/#home');
  await other.evaluate((key) => {
    const backup = JSON.parse(localStorage.getItem(key)!);
    backup.areas[0].name = 'Restored studio';
    localStorage.setItem(key, JSON.stringify(backup));
  }, workspaceKey);
  await expect(page.locator('h1')).toHaveText('Restored studio');
  await confirm.getByRole('button', { name: 'Remove', exact: true }).tap();
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toHaveText('People');

  await askToRemove();
  await confirm.getByRole('button', { name: 'Remove', exact: true }).tap();
  await expect(page).toHaveURL(/#\/areas\/creative-practice$/);
  await expect(page.locator('.portal-tab-list a')).toHaveText(['Work', 'Materials and references']);
  await expect(page.locator('.portal-tab-list [aria-current="page"]')).toBeFocused();
  await page.goto('/?hq-legacy=1#/people');
  await expect(
    page.locator('.people-card').getByRole('link', { name: /^Sam Rivera/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'By Area', exact: true }).tap();
  await expect(page.locator('.people-roster-group h2 a')).toHaveText('Spanish');
  await page.getByRole('link', { name: 'Spanish', exact: true }).last().tap();
  await expect(page).toHaveURL(/#\/areas\/spanish\/people$/);
  await expect(
    page.locator('.people-card').getByRole('link', { name: /^Sam Rivera/ }),
  ).toBeVisible();
});

test('an existing Relationships tab has its own roster and still shares profiles with the directory', async ({
  page,
}) => {
  const fixture = migrationFixture();
  const relationships = fixture.areas.find(({ id }: { id: string }) => id === 'relationships');
  relationships.people[0].areaIds = ['relationships'];
  relationships.people.push({
    id: 'unassigned-person',
    name: 'Taylor Quinn',
    obsidian: '',
    cards: [],
  });
  fixture.areas.push({
    ...structuredClone(fixture.areas[0]),
    id: 'people-directory',
    name: 'Directory planning',
    cards: [],
    tabs: [],
  });
  await page.evaluate(({ key, fixture }) => localStorage.setItem(key, JSON.stringify(fixture)), {
    key: workspaceKey,
    fixture,
  });

  await page.goto('/#people-directory');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Directory planning' })).toBeVisible();
  await page.goto('/#relationships');
  const tabs = page.getByRole('navigation', { name: 'Relationships tabs' });
  await tabs.getByRole('link', { name: 'People', exact: true }).tap();
  await expect(page).toHaveURL(/#\/areas\/relationships\/people$/);
  const roster = page.getByRole('region', { name: 'People', exact: true });
  const sam = roster.locator('.people-card').getByRole('link', { name: /^Sam Rivera/ });
  const taylor = roster.getByRole('link', { name: 'Taylor Quinn', exact: true });
  const samHref = '#relationships/person/sample-person';
  await expect(sam).toHaveAttribute('href', samHref);
  await expect(taylor).toHaveCount(0);
  await sam.tap();
  const back = page.getByRole('link', { name: 'Back to Relationships People', exact: true });
  await expect(back).toBeVisible();
  await page.reload();
  await back.tap();

  await roster.getByRole('link', { name: 'All people', exact: true }).tap();
  await expect(page).toHaveURL(/#\/people$/);
  await expect(sam).toHaveAttribute('href', samHref);
  await expect(taylor).toBeVisible();
  await roster.getByRole('button', { name: 'By Area', exact: true }).tap();
  await expect(roster.getByRole('link', { name: 'Relationships', exact: true })).toHaveAttribute(
    'href',
    '#/areas/relationships/people',
  );
  await roster.getByRole('link', { name: 'Relationships', exact: true }).tap();

  await roster.getByRole('button', { name: 'Add person', exact: true }).tap();
  const editor = page.locator('#editor');
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Taylor');
  await editor
    .getByRole('button', { name: 'Add Taylor Quinn to Relationships', exact: true })
    .tap();
  await expect(taylor).toHaveAttribute('href', '#relationships/person/unassigned-person');
  await expect(sam).toHaveAttribute('href', samHref);
});
