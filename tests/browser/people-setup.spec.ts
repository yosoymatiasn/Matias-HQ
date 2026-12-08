import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, timezoneId: 'America/New_York' });

test.beforeEach(async ({ context, page }) => {
  await context.route('https://**', (route) => route.abort());
  await page.clock.setFixedTime(new Date('2026-12-08T17:00:00Z'));
  await page.goto('/#home');
});

test('People setup from the sidebar supports name-only creation and shows a saved birthday', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Show sidebar' }).tap();
  await page.getByRole('button', { name: 'Add People directory', exact: true }).tap();
  await expect(page).toHaveURL(/#relationships\/people$/);
  await page.getByRole('button', { name: 'Show sidebar' }).tap();
  await expect(
    page.locator('#nav').getByRole('link', { name: 'People', exact: true }),
  ).toHaveAttribute('href', '#relationships/people');
  await page.getByRole('button', { name: 'Hide sidebar' }).tap();
  const directory = page.getByRole('region', { name: 'People directory', exact: true });
  await expect(directory.getByText(/Start with a name/)).toBeVisible();
  await directory.getByRole('button', { name: 'Add person', exact: true }).tap();
  const editor = page.locator('#editor');
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Maya');
  await editor.getByRole('button', { name: 'Add person', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Maya', exact: true })).toBeVisible();
  const profileURL = page.url();

  await page.getByRole('button', { name: 'Edit Maya', exact: true }).tap();
  await editor.locator('summary').tap();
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
  const directory = page.getByRole('region', { name: 'People directory', exact: true });
  await directory.getByRole('button', { name: 'Add person', exact: true }).tap();
  await editor.getByRole('textbox', { name: 'Name', exact: true }).fill('Jo');
  await editor.getByRole('button', { name: 'Add person', exact: true }).tap();
  await expect(page.getByRole('heading', { name: 'Jo', exact: true })).toBeVisible();
  const profileURL = new URL(page.url()).hash;
  await page.getByRole('link', { name: 'Back to People' }).tap();
  await expect(directory.getByRole('link', { name: 'Jo', exact: true })).toHaveAttribute(
    'href',
    profileURL,
  );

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
  const workspace = await page.evaluate(() => JSON.parse(localStorage.getItem('personal-hq-v1')!));
  expect(workspace.areas.filter(({ id }: { id: string }) => id === 'relationships')).toHaveLength(
    1,
  );
});
