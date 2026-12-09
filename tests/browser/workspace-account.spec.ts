import { expect, test, devices, webkit } from '@playwright/test';
import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { emptyHqState } from '../../src/persistence/workspace-defaults';

test.skip(process.env.HQ_ACCOUNT_BROWSER !== '1', 'Requires isolated Supabase and account build');

function localUrl(value: string | undefined) {
  if (!value) throw new Error('Missing test service URL');
  const url = new URL(value);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1')
    throw new Error('The account test requires a loopback Supabase instance.');
  return url;
}

async function receivedCode(search: URL, existing: Set<string>) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const { messages } = await fetch(search).then((response) => response.json());
    const fresh = messages.find(({ ID }: { ID: string }) => !existing.has(ID));
    if (fresh) {
      const { HTML } = await fetch(new URL('/api/v1/message/' + fresh.ID, search)).then(
        (response) => response.json(),
      );
      const code = HTML?.match(/<strong>\s*(\d{6})\s*<\/strong>/)?.[1];
      if (code) return code as string;
    }
    await delay(200);
  }
  throw new Error('The test did not receive a sign-in code.');
}

async function signIn(page: Page, email: string, mail: URL) {
  await page.goto('/');
  const gate = page.getByRole('heading', { name: 'Sign in to Personal HQ' });
  await expect(gate).toBeVisible();
  await expect(page.locator('#main')).toBeHidden();
  const inbox = new URL('/api/v1/search', mail);
  inbox.searchParams.set('query', 'to:' + email);
  const { messages } = await fetch(inbox).then((response) => response.json());
  const existing = new Set<string>(messages.map(({ ID }: { ID: string }) => ID));
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(email);
  await page.getByRole('button', { name: 'Send sign-in code' }).click();
  await page
    .getByRole('textbox', { name: 'Sign-in code' })
    .fill(await receivedCode(inbox, existing));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.locator('#main')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Today’s focus' })).toBeVisible();
  await expect(gate).toHaveCount(0);
}

async function syncDialog(page: Page) {
  await page.locator('#account-menu summary').click();
  await page.getByRole('button', { name: 'Workspace', exact: true }).click();
  await page.getByRole('button', { name: 'Workspace sync', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Workspace sync' });
  await expect(dialog).toBeVisible();
  return dialog;
}

test('one sign-in opens the same tasks and notes across devices and isolates another account', async ({
  browser,
  context,
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const api = localUrl(process.env.API_URL);
  const mail = localUrl(process.env.MAILPIT_URL ?? process.env.INBUCKET_URL);
  const secret = process.env.SECRET_KEY;
  const cli = process.env.HQ_SUPABASE_TEST_CLI;
  const stack = process.env.HQ_SUPABASE_TEST_STACK ?? 'hq-sync-check';
  const project = process.env.HQ_SUPABASE_TEST_PROJECT ?? process.cwd();
  if (!secret?.startsWith('sb_secret_') || !cli)
    throw new Error('Use the disposable account stack environment.');

  async function admin(method: string, route: string, body?: object) {
    const response = await fetch(new URL(route, api), {
      method,
      headers: { apikey: secret!, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    expect(response.ok, 'Synthetic account admin request').toBe(true);
    return response;
  }
  const owners: { id: string; email: string }[] = [];
  async function addOwner() {
    const email = `hq-browser-${randomUUID()}@example.test`;
    const { id } = await (
      await admin('POST', '/auth/v1/admin/users', { email, email_confirm: true })
    ).json();
    expect(id).toMatch(/^[a-f0-9-]{36}$/i);
    const owner = { id, email };
    owners.push(owner);
    return owner;
  }

  const phoneBrowser =
    process.env.HQ_ACCOUNT_TEST_WEBKIT === '1'
      ? await webkit.launch({ channel: undefined })
      : browser;
  const phoneContext = await phoneBrowser.newContext({ ...devices['iPhone 13'], baseURL });
  const noteTitle = 'Weekend note';
  const taskTitle = 'Water the basil';
  const locateNote = (device: Page) =>
    device.getByRole('textbox', { name: noteTitle, exact: true });
  try {
    const owner = await addOwner();
    const other = await addOwner();
    for (const deviceContext of [context, phoneContext])
      await deviceContext.route('https://**', (route) => route.abort());

    const shell = await page.goto('/');
    expect(shell?.headers()['content-security-policy']).toContain("script-src 'self'");
    const preview = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 4;
      canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
      return canvas.toDataURL('image/jpeg');
    });
    const legacy = {
      ...emptyHqState({
        appearance: { palette: 'forest', mode: 'light' },
        sidebar: { pinned: true, open: true },
        obsidian: null,
      }),
      media: [{ id: 'legacy-preview', title: 'Legacy account image', image: preview }],
      legacyMarker: { preserve: ['future extension'] },
    };
    execFileSync(
      cli,
      [
        'db',
        'query',
        '--stack',
        stack,
        `insert into hq_sync.workspace (owner_id, revision, snapshot, updated_at) values ('${owner.id}'::uuid, 1, $legacy$${JSON.stringify(legacy)}$legacy$::json, now());`,
      ],
      { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] },
    );

    await signIn(page, owner.email, mail);
    const wireRecords = await page.evaluate(async (ownerId) => {
      const response = await fetch('/api/workspace-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'records-read', ownerId, cursor: 0, limit: 128 }),
      });
      return response.json();
    }, owner.id);
    expect(wireRecords.migrationRevision).toBeNull();
    expect(JSON.stringify(wireRecords)).toContain('mediaRefs');
    expect(JSON.stringify(wireRecords)).not.toContain('data:image/jpeg;base64,');
    const sessions = (await context.cookies()).filter((cookie) => cookie.httpOnly);
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((cookie) => cookie.expires > Date.now() / 1000)).toBe(true);
    await expect(page.locator('#main').getByRole('heading', { level: 1 })).toBeVisible();

    const focus = page.getByRole('region', { name: 'Today’s focus' });
    await focus.getByRole('button', { name: 'Add task' }).click();
    const taskEditor = page.getByRole('dialog', { name: 'Add a task to Focus' });
    await taskEditor.getByRole('textbox', { name: 'Task', exact: true }).fill(taskTitle);
    await taskEditor.getByRole('button', { name: 'Create task' }).click();

    await page.getByRole('button', { name: 'Add card', exact: true }).click();
    const editor = page.locator('#editor');
    await editor.getByRole('combobox', { name: 'Type', exact: true }).selectOption('notes');
    await editor.getByRole('textbox', { name: 'Title', exact: true }).fill(noteTitle);
    await editor.getByRole('button', { name: 'Add card', exact: true }).click();
    await locateNote(page).fill('Bring a raincoat.');
    await locateNote(page).blur();
    let dialog = await syncDialog(page);
    await expect(dialog.locator('[data-workspace-sync-status]')).toHaveText('Synced');
    await dialog.getByRole('button', { name: 'Close' }).click();

    const phone = await phoneContext.newPage();
    await signIn(phone, owner.email, mail);
    await expect(locateNote(phone)).toHaveValue('Bring a raincoat.');
    const phoneTask = phone
      .getByRole('region', { name: 'Today’s focus' })
      .getByRole('checkbox', { name: new RegExp(taskTitle) });
    await expect(phoneTask).toBeVisible();
    // The same account can reopen offline and replay unrelated edits from two devices.
    await expect
      .poll(
        () =>
          phone.evaluate(
            async () => (await navigator.serviceWorker.getRegistration())?.active?.state,
          ),
        { timeout: 12_000 },
      )
      .toBe('activated');
    await expect
      .poll(() => phone.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    await phoneContext.setOffline(true);
    await context.setOffline(true);
    await locateNote(phone).fill('Bring a raincoat and a map.');
    await locateNote(phone).blur();
    dialog = await syncDialog(phone);
    await expect(dialog.locator('[data-workspace-sync-status]')).toHaveAttribute(
      'data-state',
      'offline',
    );
    await dialog.getByRole('button', { name: 'Close' }).click();
    await phone.reload();
    await expect(locateNote(phone)).toHaveValue('Bring a raincoat and a map.');
    const desktopTask = focus.getByRole('checkbox', { name: new RegExp(taskTitle) });
    await desktopTask.check();
    await desktopTask.blur();

    await phoneContext.setOffline(false);
    dialog = await syncDialog(phone);
    await expect(dialog.locator('[data-workspace-sync-status]')).toHaveText('Synced');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await context.setOffline(false);
    // Receiving a changed record can remount page chrome. Wait for the data before opening the menu.
    await expect(locateNote(page)).toHaveValue('Bring a raincoat and a map.');
    dialog = await syncDialog(page);
    await expect(dialog.locator('[data-workspace-sync-status]')).toHaveText('Synced');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(locateNote(page)).toHaveValue('Bring a raincoat and a map.');
    await page.locator('[data-open-daily-history]').click();
    const history = page.getByRole('dialog', { name: 'Daily history' });
    await history.getByText('Completed', { exact: true }).click();
    await expect(
      history.getByRole('button', { name: 'Remove from History: ' + taskTitle }),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    dialog = await syncDialog(page);
    await dialog.getByText('Backups and account', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Sign out other devices', exact: true }).click();
    await expect(page.locator('#toast-message')).toHaveText('Signed out on other devices.');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await phone.reload();
    await expect(phone.getByRole('heading', { name: 'Sign in to Personal HQ' })).toBeVisible();
    await expect(locateNote(phone)).toHaveCount(0);
    await signIn(phone, owner.email, mail);
    await expect(locateNote(phone)).toHaveValue('Bring a raincoat and a map.');

    const sameBrowserTab = await context.newPage();
    await sameBrowserTab.goto('/');
    await expect(
      sameBrowserTab.getByRole('heading', { name: 'HQ is open in another tab' }),
    ).toBeVisible();

    dialog = await syncDialog(page);
    await dialog.getByText('Backups and account', { exact: true }).click();
    await dialog.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Sign in to Personal HQ' })).toBeVisible();
    await expect(locateNote(page)).toHaveCount(0);
    await expect(
      sameBrowserTab.getByRole('heading', { name: 'Sign in to Personal HQ' }),
    ).toBeVisible();
    await sameBrowserTab.close();
    await signIn(page, other.email, mail);
    await expect(locateNote(page)).toHaveCount(0);
    await expect(page.getByText(taskTitle, { exact: true })).toHaveCount(0);

    const largeBackup = {
      format: 'matias-hq-backup',
      version: 1,
      data: {
        ...legacy,
        media: [],
        dashboard: {
          cards: Array.from({ length: 129 }, (_, index) => ({
            id: 'imported-note-' + index,
            type: 'notes',
            title: 'Imported note ' + index,
            note: 'Recovered local content',
            items: [],
          })),
        },
      },
    };
    const lastBatch = page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/workspace-account') &&
        response.request().postDataJSON()?.action === 'records-save-batch' &&
        response.request().postDataJSON()?.final === true,
    );
    await page.locator('#file').setInputFiles({
      name: 'legacy-backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(largeBackup)),
    });
    await page.getByRole('button', { name: 'Restore backup', exact: true }).last().click();
    expect((await (await lastBatch).json()).status).toBe('saved');
    await expect(page.getByRole('textbox', { name: 'Imported note 128' })).toHaveValue(
      'Recovered local content',
    );
    await phone.reload();
    await expect(locateNote(phone)).toHaveValue('Bring a raincoat and a map.');

    // Rehearse a restored server cursor on this synthetic account only.
    const setupSql = (sql: string) =>
      execFileSync(cli, ['db', 'query', '--stack', stack, sql], {
        cwd: project,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    setupSql(
      `update hq_sync.workspace set records_cursor = 0 where owner_id = '${owner.id}'::uuid;`,
    );
    try {
      await phone.reload();
      await expect(
        phone.getByRole('heading', { name: 'HQ found an earlier account copy' }),
      ).toBeVisible();
      const downloadPending = phone.waitForEvent('download');
      await phone.getByRole('button', { name: 'Download this device’s copy' }).click();
      const download = await downloadPending;
      const backup = await readFile((await download.path())!, 'utf8');
      const restored = JSON.parse(backup).data;
      expect(backup).toContain('Bring a raincoat and a map.');
      expect(restored.media).toEqual(legacy.media);
      expect(restored.legacyMarker).toEqual(legacy.legacyMarker);
    } finally {
      setupSql(`update hq_sync.workspace as w set records_cursor =
        (select max(version) from hq_sync.workspace_record where workspace_id = w.id)
        where owner_id = '${owner.id}'::uuid;`);
    }
    await phone.reload();
    await expect(locateNote(phone)).toHaveValue('Bring a raincoat and a map.');
  } finally {
    await phoneContext.close();
    if (phoneBrowser !== browser) await phoneBrowser.close();
    for (const owner of owners) {
      execFileSync(
        cli,
        [
          'db',
          'query',
          '--stack',
          stack,
          `delete from hq_sync.workspace where owner_id = '${owner.id}'::uuid;`,
        ],
        { cwd: project, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      await admin('DELETE', '/auth/v1/admin/users/' + owner.id);
    }
  }
});
