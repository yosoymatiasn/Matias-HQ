import { expect, test } from '@playwright/test';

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
  await expect(help.locator('input[type=file]')).toBeHidden();
  await help.getByRole('button', { name: 'Done' }).tap();
  await expect(page.getByRole('button', { name: 'Start here' })).toBeFocused();

  await page.locator('#account-menu summary').tap();
  await expect(page.getByRole('button', { name: 'Workspace sync' })).toHaveCount(0);
  await page.locator('#account-menu summary').tap();

  const focus = page.getByRole('region', { name: 'Today’s focus' });
  await focus.getByRole('button', { name: 'Add task' }).tap();
  const taskEditor = page.getByRole('dialog', { name: 'Add a task to Focus' });
  await taskEditor.getByRole('textbox', { name: 'Task', exact: true }).fill('Water the basil');
  await taskEditor.getByRole('button', { name: 'Create task' }).tap();
  await focus.getByRole('checkbox', { name: /Water the basil/ }).tap();
  await expect(page.getByRole('button', { name: 'Start here' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Show sidebar' }).tap();
  await expect(page.getByRole('button', { name: 'Dev', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Around Town' })).toHaveAttribute(
    'href',
    '#around-nyc',
  );
  await page.getByRole('button', { name: 'Help', exact: true }).tap();
  const download = page.waitForEvent('download');
  await help.getByRole('button', { name: 'Export backup' }).tap();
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
    await restored.goto('/#home');
    await restored.getByRole('button', { name: 'Start here' }).tap();
    const restoreHelp = restored.getByRole('dialog', { name: 'Getting started' });
    const chooser = restored.waitForEvent('filechooser');
    await restoreHelp.getByRole('button', { name: 'Restore backup' }).tap();
    await (await chooser).setFiles(backup!);
    await restored.getByRole('button', { name: 'Restore backup', exact: true }).tap();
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
