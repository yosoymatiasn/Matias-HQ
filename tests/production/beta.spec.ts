import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.skip(process.env.VITE_HQ_BETA !== 'true', 'Requires the browser-only beta build');

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('a beta visitor can find Help, keep a backup, and restore it in another browser', async ({
  page,
  browser,
  baseURL,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.goto('/#home');
  await expect(page.getByText('Your workspace is saved in this browser.')).toBeVisible();
  await expect(page.locator('#dev-open')).toBeHidden();

  await page.getByRole('button', { name: 'Start here' }).tap();
  const help = page.getByRole('dialog', { name: 'Getting started' });
  await expect(help.getByText('Today’s Focus', { exact: true })).toBeVisible();
  await expect(help.getByRole('link', { name: 'Open Help Center' })).toHaveAttribute(
    'href',
    '#help/getting-started',
  );
  await help.getByRole('button', { name: 'Done' }).tap();
  await expect(page.getByRole('button', { name: 'Start here' })).toBeFocused();

  await page.locator('#account-menu summary').tap();
  await page.getByRole('button', { name: 'Workspace', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Workspace sync' })).toHaveCount(0);
  await page.locator('#account-menu summary').tap();

  const focus = page.getByRole('region', { name: 'Today’s focus' });
  await page.getByRole('button', { name: 'Add your first task' }).tap();
  const taskEditor = page.getByRole('dialog', { name: 'Add a task to Focus' });
  await taskEditor.getByRole('textbox', { name: 'Task', exact: true }).fill('Water the basil');
  await taskEditor.getByRole('button', { name: 'Create task' }).tap();
  await focus.getByRole('checkbox', { name: /Water the basil/ }).tap();
  await expect(page.getByRole('button', { name: 'Add your first task' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Getting started' })).toBeVisible();

  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await expect(page.getByRole('button', { name: 'Dev', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Around Town' })).toHaveAttribute(
    'href',
    '#around-nyc',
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
  await expect(page).toHaveURL(/#help\/backups$/);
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
    await restored.goto('/#home');
    await restored.reload();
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
    await expect(page).toHaveURL(new RegExp(`#help/${slug}$`));
    await expect(page.getByRole('heading', { name, exact: true })).toBeFocused();
    await expect(topics.getByRole('link', { name, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  }
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Backups', exact: true })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/#help\/backups$/);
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

test('beta feedback is searchable and turns typed notes into an explicit reply', async ({
  page,
  context,
}) => {
  await context.route('https://**', (route) => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: async (text: string) => {
        document.body.dataset.auditClipboard = text;
      },
    });
  });
  await page.goto('/#home');
  await page.locator('#account-menu summary').tap();
  await page.getByRole('link', { name: 'Give feedback', exact: true }).tap();
  const notes = page.getByRole('textbox', { name: 'Feedback notes' });
  await notes.fill('I had trouble finding the checklist.');
  await page.getByRole('button', { name: 'Copy feedback' }).tap();
  await expect(page.locator('body')).toHaveAttribute(
    'data-audit-clipboard',
    'I had trouble finding the checklist.',
  );
  await expect(
    page.getByRole('status').filter({ hasText: 'Paste your notes into a reply' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Search HQ', exact: true }).tap();
  await page.locator('#hq-search-input').fill('backup');
  await page
    .locator('#hq-search-results')
    .getByRole('button', { name: /Backups/ })
    .tap();
  await expect(page).toHaveURL(/#help\/backups$/);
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
  await page.getByRole('button', { name: 'Start here' }).tap();
  await page
    .getByRole('dialog', { name: 'Getting started' })
    .getByRole('button', { name: 'Add a task' })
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
