import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.skip(process.env.VITE_HQ_BETA !== 'true', 'Requires the browser-only beta build');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('the first visit saves a display name and the retired replay link opens the Dashboard', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  const start = new Date('2026-01-01T12:00:00Z');
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
  await page.goto('/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to Personal HQ' });
  const skip = welcome.getByRole('button', { name: 'Skip', exact: true });
  await expect(skip).toHaveCount(0);
  await expect(welcome.getByRole('heading', { name: 'Welcome to Personal HQ' })).toBeFocused();
  await expect(welcome.getByText('Personal', { exact: true })).toBeVisible();
  const mark = welcome.locator('.hq-welcome-hq');
  const form = welcome.locator('.hq-welcome-form');
  await page.evaluate(() => document.fonts.ready);
  const initialPosition = await mark.boundingBox();

  const wordmark = welcome.locator('.hq-welcome-wordmark');
  const word = welcome.locator('.hq-welcome-word');
  const wordStart = (await word.boundingBox())!.x;
  const originalReveal = await word.evaluate((element) =>
    parseFloat(getComputedStyle(element).getPropertyValue('--welcome-reveal')),
  );

  await page.clock.resume();
  await expect(wordmark).toHaveAttribute('data-beat', 'typing');
  expect(
    await word.evaluate((element) =>
      parseFloat(getComputedStyle(element).getPropertyValue('--welcome-reveal')),
    ),
  ).toBeLessThan(originalReveal);
  for (const palette of ['cafe', 'dusk', 'orbit', 'harbor']) {
    await expect(form).toHaveAttribute('data-palette', palette);
    expect((await word.boundingBox())!.x).toBeCloseTo(wordStart);
  }

  await expect(word).toHaveText('Yash');
  expect((await word.boundingBox())!.x).toBeCloseTo(wordStart);
  await expect(form).toHaveAttribute('data-palette', 'orbit');
  await expect(form).toHaveAttribute('data-theme', 'dark');
  const activeWash = welcome.locator('.hq-welcome-wash[data-active]');
  await expect(activeWash).toHaveCSS('opacity', '1');
  expect(
    await activeWash.evaluate((element) =>
      getComputedStyle(element).getPropertyValue('--bg').trim(),
    ),
  ).toBe('#0d1626');

  const name = welcome.getByRole('textbox', { name: 'Your name (optional)' });
  const caret = welcome.locator('.hq-welcome-entry-caret');
  await expect(caret).toBeVisible({ timeout: 10000 });
  await expect(name).not.toBeFocused();
  await expect(form).toHaveAttribute('data-theme', 'dark');
  await expect(activeWash).toHaveAttribute('data-palette', 'orbit');
  expect((await caret.boundingBox())!.x).toBeCloseTo(wordStart);
  await name.tap();
  await expect(name).toBeFocused();
  await expect(caret).toBeHidden();
  expect(await name.evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(0);
  await page.keyboard.type('Val');
  await expect(name).toHaveValue('Val');

  await expect(activeWash).toHaveCount(0);
  await expect(form).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(welcome.getByText('Your name (optional)', { exact: true })).toHaveCount(0);
  await expect(form).not.toHaveAttribute('data-palette', /.+/);
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Val');
  await expect(skip).toBeVisible();
  const titleBounds = (await wordmark.boundingBox())!;
  const continueBounds = (await welcome.getByRole('button', { name: 'Continue' }).boundingBox())!;
  expect(continueBounds.x + continueBounds.width).toBeCloseTo(titleBounds.x + titleBounds.width);
  expect(continueBounds.y - (titleBounds.y + titleBounds.height)).toBeGreaterThanOrEqual(36);
  expect((await mark.boundingBox())?.x).toBeCloseTo(initialPosition!.x);
  expect((await name.boundingBox())!.x).toBeCloseTo(wordStart);
  await expect(name).toHaveCSS('text-align', 'start');
  await expect(name).toHaveAttribute('autocomplete', 'off');
  await expect(name).toHaveCSS('outline-style', 'none');
  await expect(name).toHaveCSS('box-shadow', 'none');
  expect(
    await name.evaluate((input) => getComputedStyle(input.parentElement!, '::after').content),
  ).toBe('none');
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toHaveCSS('outline-style', 'solid');
  await expect(skip).toHaveCSS('outline-width', '2px');
  await expect(skip).toHaveCSS('outline-offset', '-2px');
  await name.fill('  Valentina  ');
  await name.press('Enter');
  await expect(welcome).toBeHidden();
  const greeting = page.locator('h1[data-dashboard-greeting]');
  const typing = greeting.locator('.dashboard-welcome-name');
  await expect(greeting).toBeFocused();
  await expect(typing).toHaveText('Valentina.');
  await expect(typing.locator('span').first()).toHaveCSS('animation-delay', '0.1s');
  await expect(typing.locator('span').last()).toHaveCSS('animation-delay', '0.568s');
  await expect(greeting).toHaveAccessibleName(/Valentina\./);
  await expect(typing).toHaveCount(0);
  await expect(greeting).toContainText('Valentina');
  await page.reload();
  await expect(greeting).toContainText('Valentina');
  await expect(typing).toHaveCount(0);
  await expect(welcome).toHaveCount(0);
  await expect(page.locator('#sidebar .brand')).toHaveText('Valentina HQ');

  await page.goto('/?welcome=preview');
  await expect(page.locator('h1[data-dashboard-greeting]')).toContainText('Valentina');
  await expect(welcome).toHaveCount(0);
  await expect(page.locator('#sidebar .brand')).toHaveText('Valentina HQ');
});

test('reduced motion opens the optional name field immediately and Skip leaves HQ unnamed', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to Personal HQ' });
  const name = welcome.getByRole('textbox', { name: 'Your name (optional)' });
  await expect(name).toBeVisible();
  await expect(name).not.toBeFocused();
  await expect(welcome.locator('.hq-welcome-entry-caret')).toHaveCSS('animation-name', 'none');
  await expect(welcome.locator('.hq-welcome-wash[data-active]')).toHaveCount(0);
  await name.fill('Unsaved draft');
  await welcome.getByRole('button', { name: 'Skip' }).tap();
  await expect(welcome).toHaveCount(0);
  await expect(page.locator('#sidebar .brand')).toHaveText('Personal HQ');
  await expect(page.locator('.dashboard-welcome-name')).toHaveCount(0);
  await page.reload();
  await expect(welcome).toHaveCount(0);
});

test('the phone welcome blinks at the empty field and waits for a tap', async ({ page }) => {
  await page.goto('/');
  const welcome = page.getByRole('dialog', { name: 'Welcome to Personal HQ' });
  const name = welcome.getByRole('textbox', { name: 'Your name (optional)' });
  const caret = welcome.locator('.hq-welcome-entry-caret');
  await expect(caret).toBeVisible({ timeout: 12000 });
  await expect(caret).toHaveCSS('animation-name', 'hq-welcome-caret-blink');
  await expect(name).not.toHaveAttribute('placeholder');
  await expect(name).not.toBeFocused();
  await name.tap();
  await expect(name).toBeFocused();
  await expect(caret).toBeHidden();
  await page.keyboard.insertText('Maya');
  await expect(name).toHaveValue('Maya');
  await welcome.getByRole('button', { name: 'Continue' }).tap();
  await expect(page.locator('h1[data-dashboard-greeting]')).toHaveAccessibleName(/Maya\./);
});

test('a name entered with reduced motion appears immediately in the greeting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Your name (optional)' }).tap();
  await page.keyboard.type('Ana');
  await page.keyboard.press('Enter');
  await expect(page.locator('h1[data-dashboard-greeting]')).toHaveAccessibleName(/Ana\./);
  await expect(page.locator('.dashboard-welcome-name')).toHaveCount(0);
});

test('a beta visitor can find Help, keep a backup, and restore it in another browser', async ({
  page,
  browser,
  baseURL,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.goto('/#home');
  await expect(page.locator('#dev-open')).toBeHidden();

  const guide = page.getByRole('button', { name: 'Getting started', exact: true });
  await guide.tap();
  const help = page.getByRole('dialog', { name: 'Getting started' });
  await expect(help.getByText('Today’s Focus', { exact: true })).toBeVisible();
  await expect(help.getByText('Your workspace is saved in this browser.')).toBeVisible();
  await expect(help.getByRole('link', { name: 'Open Help Center' })).toHaveAttribute(
    'href',
    '/help/getting-started',
  );
  await help.getByRole('button', { name: 'Done' }).tap();
  await expect(guide).toBeFocused();

  await page.locator('#account-menu summary').tap();
  await page.getByRole('button', { name: 'Workspace', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Workspace sync' })).toHaveCount(0);
  await page.locator('#account-menu summary').tap();

  const focus = page.getByRole('region', { name: 'Today’s focus' });
  await focus.getByRole('button', { name: '+ Add task', exact: true }).tap();
  const taskEditor = page.getByRole('dialog', { name: 'Add a task to Focus' });
  await taskEditor.getByRole('textbox', { name: 'Task', exact: true }).fill('Water the basil');
  await taskEditor.getByRole('button', { name: 'Create task' }).tap();
  await focus.getByRole('checkbox', { name: /Water the basil/ }).tap();
  await expect(guide).toBeVisible();

  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Dev', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Around Town' })).toHaveAttribute(
    'href',
    '/around-town',
  );
  await expect(page.locator('#sidebar-backups')).toBeHidden();
  await expect(
    page.locator('#sidebar').getByRole('link', { name: 'Help', exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Close menu', exact: true }).tap();
  const account = page.locator('#account-menu');
  await account.locator('summary').tap();
  await account.getByRole('link', { name: 'Help', exact: true }).tap();
  await page.getByRole('combobox', { name: 'Help topic' }).selectOption('backups');
  await expect(page).toHaveURL(/\/help\/backups$/);
  const backups = page.getByRole('article', { name: 'Backups' });
  await expect(backups.locator('input[type=file]')).toBeHidden();
  await account.locator('summary').tap();
  await account.getByRole('button', { name: 'Workspace', exact: true }).tap();
  const download = page.waitForEvent('download');
  await account.getByRole('button', { name: 'Export backup' }).tap();
  const backup = await (await download).path();
  expect(backup).toBeTruthy();

  const restoredBrowser = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await restoredBrowser.route('https://**', (route) => route.abort());
    const restored = await restoredBrowser.newPage();
    await restored.goto('/#help/backups');
    const restoreHelp = restored.getByRole('article', { name: 'Backups' });
    const chooser = restored.waitForEvent('filechooser');
    await restoreHelp.getByRole('button', { name: 'Restore backup' }).tap();
    await (await chooser).setFiles(backup!);
    await restored
      .getByRole('dialog')
      .getByRole('button', { name: 'Restore backup', exact: true })
      .tap();
    await expect(restored.locator('#toast-message')).toHaveText('Backup restored.');
    await restored.goto('/');
    await expect(
      restored
        .getByRole('region', { name: 'Today’s focus' })
        .getByRole('checkbox', { name: /Water the basil/ }),
    ).toBeChecked();
    await restored.getByRole('button', { name: /Open daily history/ }).tap();
    const history = restored.getByRole('dialog', { name: 'Daily history' });
    await history.getByText('Completed', { exact: true }).tap();
    await expect(
      history.getByRole('button', { name: 'Remove from History: Water the basil' }),
    ).toBeVisible();
  } finally {
    await restoredBrowser.close();
  }
});

test('the Dashboard keeps its regular Focus control after the last task is deleted', async ({
  page,
}) => {
  await page.goto('/#home');
  const focus = page.getByRole('region', { name: 'Today’s focus' });
  const addTask = focus.getByRole('button', { name: '+ Add task', exact: true });
  const guide = page.getByRole('button', { name: 'Getting started', exact: true });
  const firstTask = page.getByRole('button', { name: 'Add your first task', exact: true });

  await expect(firstTask).toHaveCount(0);
  await expect(guide).toBeVisible();
  await addTask.tap();
  const editor = page.getByRole('dialog', { name: 'Add a task to Focus' });
  await editor.getByRole('textbox', { name: 'Task', exact: true }).fill('Water the basil');
  await editor.getByRole('button', { name: 'Create task' }).tap();

  await focus.locator('[data-inline-task-details]').press('Enter');
  await page.getByRole('button', { name: 'Delete task', exact: true }).tap();
  await expect(focus.getByRole('checkbox', { name: /Water the basil/ })).toHaveCount(0);
  await expect(firstTask).toHaveCount(0);
  await expect(addTask).toBeVisible();
  await expect(guide).toBeVisible();

  await page.reload();
  await expect(addTask).toBeVisible();
  await expect(firstTask).toHaveCount(0);
  await expect(guide).toBeVisible();
});

test('pointer and keyboard focus use quiet, distinct cues across HQ', async ({ page }) => {
  await page.goto('/#home');
  const focus = page.getByRole('region', { name: 'Today’s focus' });
  const addTask = focus.getByRole('button', { name: '+ Add task', exact: true });
  await addTask.tap();
  const taskDialog = page.getByRole('dialog', { name: 'Add a task to Focus' });
  const taskName = taskDialog.getByRole('textbox', { name: 'Task', exact: true });
  await expect(taskName).toBeFocused();
  await expect(taskName).toHaveCSS('outline-style', 'none');
  await expect(taskName).toHaveCSS('box-shadow', /-2px.*inset/);
  await taskDialog.getByRole('button', { name: 'Cancel', exact: true }).tap();
  await expect(addTask).toBeFocused();
  await expect(addTask).toHaveCSS('outline-style', 'none');
  await expect(addTask).toHaveCSS('text-decoration-line', 'none');

  await addTask.press('Enter');
  await expect(taskName).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(addTask).toBeFocused();
  await expect(addTask).toHaveCSS('text-decoration-line', 'underline');
  await expect(addTask).toHaveCSS('text-decoration-thickness', '2px');

  await page.goto('/#help/getting-started');
  const title = page.getByRole('heading', { name: 'Getting started', exact: true });
  await expect(title).toBeFocused();
  await expect(title).toHaveCSS('outline-style', 'none');

  const helpLink = page.getByRole('link', { name: 'Go to Dashboard', exact: true });
  await page.keyboard.press('Tab');
  await expect(helpLink).toBeFocused();
  await expect(helpLink).toHaveCSS('outline-style', 'none');
  await expect(helpLink).toHaveCSS('text-decoration-thickness', '2px');

  await page.setViewportSize({ width: 1320, height: 900 });
  await page.goto('/#home');
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  const dashboard = navigation.getByRole('link', { name: 'Dashboard' });
  const pinboard = navigation.getByRole('link', { name: 'Pinboard' });
  await expect(dashboard).toHaveAttribute('aria-current', 'page');
  await dashboard.focus();
  await page.keyboard.press('Tab');
  await expect(pinboard).toBeFocused();
  await expect(pinboard).toHaveCSS('text-decoration-line', 'none');
  await expect(pinboard.getByText('Pinboard')).toHaveCSS('text-decoration-line', 'underline');
  await expect(pinboard.locator('[aria-hidden]')).toHaveCSS('text-decoration-line', 'none');

  await page.keyboard.press('Enter');
  await expect(pinboard).toHaveAttribute('aria-current', 'page');
  const addCard = page.getByRole('button', { name: 'Add card', exact: true });
  await addCard.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(addCard).toBeFocused();
  await expect(addCard).toHaveCSS('text-decoration-line', 'none');
  await expect(addCard.getByText('Add card')).toHaveCSS('text-decoration-line', 'underline');
  await expect(addCard.locator('[aria-hidden]')).toHaveCSS('text-decoration-line', 'none');

  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/#home');
  await addTask.press('Enter');
  await expect(taskName).toBeFocused();
  await expect(taskName).toHaveCSS('outline-style', 'solid');
});

test('Help has shareable topics with clear navigation and focus', async ({ page }) => {
  await page.setViewportSize({ width: 1320, height: 900 });
  await page.goto('/#help/music');
  const topics = page.getByRole('navigation', { name: 'Help topics' });
  await expect(page.getByRole('heading', { name: 'Help Center', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Music', exact: true })).toBeFocused();
  await expect(topics.getByRole('link', { name: 'Music', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const topicsAndRoutes = [
    ['Focus & History', 'focus-history'],
    ['Card reference', 'card-reference'],
    ['Example workflows', 'workflows'],
    ['Places & people', 'places-people'],
    ['Areas & cards', 'areas-cards'],
    ['Backups', 'backups'],
    ['Getting started', 'getting-started'],
  ];
  for (const [name, slug] of topicsAndRoutes) {
    await topics.getByRole('link', { name, exact: true }).press('Enter');
    await expect(page).toHaveURL(new RegExp(`/help/${slug}$`));
    await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
    await expect(topics.getByRole('link', { name, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Backups', exact: true })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/help\/backups$/);
  await expect(page.getByRole('heading', { name: 'Backups', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const picker = page.getByRole('combobox', { name: 'Help topic' });
  await expect(picker).toHaveValue('backups');
  await picker.selectOption('card-reference');
  const reference = page.getByRole('article', { name: 'Card reference' });
  await expect(reference.getByRole('term')).toHaveText([
    'Checklist',
    'Links',
    'Note',
    'Gallery',
    'Upcoming',
    'Check-in',
    'Routine',
    'Reading rotation',
    'Favorites',
  ]);
  expect(await page.locator('#main').evaluate((page) => page.scrollWidth)).toBe(390);
});

test('retired beta feedback is absent from the menu, Help, and search', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.goto('/#home');
  const accountMenu = page.locator('#account-menu');
  await accountMenu.locator('summary').tap();
  await expect(accountMenu.getByText('Give feedback', { exact: true })).toHaveCount(0);
  await accountMenu.getByRole('link', { name: 'Help', exact: true }).tap();
  await expect(page.locator('.hq-help-center [href="/help/feedback"]')).toHaveCount(0);
  await expect(page.locator('.hq-help-topic-picker option[value="feedback"]')).toHaveCount(0);

  await page.goto('/#help/feedback');
  await expect(page.getByRole('heading', { name: 'Getting started', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Search HQ', exact: true }).tap();
  await page.locator('#hq-search-input').fill('feedback');
  await expect(page.locator('#hq-search-status')).toHaveText('No matches.');

  await page.locator('#hq-search-input').fill('backup');
  await page
    .locator('#hq-search-results')
    .getByRole('button', { name: /Backups/ })
    .tap();
  await expect(page).toHaveURL(/\/help\/backups$/);
  await expect(page.getByText(/Open or reload HQ with an internet connection/)).toBeVisible();
});

test('a storage failure offers a direct backup with the unsaved task', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.addInitScript(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key === 'personal-hq-v1')
        throw new DOMException('Audit quota failure', 'QuotaExceededError');
      return write.call(this, key, value);
    };
  });
  await page.goto('/#home');
  await page
    .getByRole('region', { name: 'Today’s focus' })
    .getByRole('button', { name: '+ Add task', exact: true })
    .tap();
  const editor = page.getByRole('dialog', { name: 'Add a task to Focus' });
  await editor.getByRole('textbox', { name: 'Task', exact: true }).fill('Keep this draft');
  await editor.getByRole('button', { name: 'Create task' }).tap();
  const warning = page.locator('.workspace-save-warning');
  await expect(warning).toContainText('Your latest changes are only in this tab.');
  const requested = page.waitForEvent('download');
  await warning.getByRole('button', { name: 'Export backup' }).tap();
  const backupPath = await (await requested).path();
  expect(await readFile(backupPath!, 'utf8')).toContain('Keep this draft');
});
