import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serializeHqBackup, workspaceStorageKey } from '../../src/persistence/workspace-storage';
import type { WorkspaceV1 } from '../../src/persistence/workspace-v1';

const require = createRequire(import.meta.url);
const { mediaLibraryFixture } = require('../helpers/fixtures.cjs');
const day = '2026-12-02';
const taskTitle = 'Review the self-tape and send the strongest take';
const ownDraft = 'Phone note saved during a connection loss.';
const sharedNote = 'Mac edit after the phone went offline.';
const deviceNote = 'Phone workspace before opting in.';
const offline = { text: 'Connection unavailable. Saved edits stay on this device.' };
const synced = { text: 'Synced' };

test.skip(
  process.env.HQ_SYNC_BROWSER !== '1',
  'Requires the disposable Supabase and configured app.',
);

const loopback = (address?: string) => {
  const url = new URL(address ?? '');
  expect(url.protocol).toBe('http:');
  expect(url.hostname).toBe('127.0.0.1');
  return url.origin;
};
const note = (page: Page) => page.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Workspace sync' });

async function showSync(page: Page) {
  if (await dialog(page).isVisible()) return dialog(page);
  const menu = page.locator('#account-menu');
  await menu.locator('summary').click();
  await menu.getByRole('button', { name: 'Workspace', exact: true }).click();
  await menu.getByRole('button', { name: 'Workspace sync', exact: true }).click();
  return dialog(page);
}

async function expectStatus(page: Page, { text }: { text: string }) {
  const sync = await showSync(page);
  await expect(sync.locator('[data-workspace-sync-status]')).toHaveText(text);
  return sync;
}

async function seed(page: Page, fixture: WorkspaceV1) {
  await page.clock.setFixedTime(new Date(`${day}T17:00:00Z`));
  await page.addInitScript(
    ({ key, fixture }) => {
      if (window.top === window && !localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(fixture));
    },
    { key: workspaceStorageKey, fixture },
  );
}

async function clickAndReload(page: Page, label: string) {
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    dialog(page).getByRole('button', { name: label, exact: true }).click(),
  ]);
}

test.use({ timezoneId: 'America/New_York' });

test('opt-in sync recovers drafts and handles an offline device, tab lock, restore, and sign-out', async ({
  page: mac,
  browser,
  baseURL,
}, testInfo) => {
  test.setTimeout(150_000);
  const api = loopback(process.env.API_URL);
  const mail = loopback(process.env.MAILPIT_URL);
  const secret = process.env.SECRET_KEY;
  const cli = process.env.HQ_SUPABASE_TEST_CLI;
  const stack = process.env.HQ_SUPABASE_TEST_STACK ?? 'hq-sync-check';
  const project = process.env.HQ_SUPABASE_TEST_PROJECT ?? process.cwd();
  expect(secret?.startsWith('sb_secret_')).toBe(true);
  expect(cli && process.env.SUPABASE_HOME).toBeTruthy();
  const email = `hq-browser-${randomUUID()}@example.test`;
  const mailIds = new Set<string>();
  const admin = (path: string, method: string, body?: object) =>
    fetch(new URL(`/auth/v1/admin/users${path}`, api), {
      method,
      headers: { apikey: secret!, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  const created = await admin('', 'POST', { email, email_confirm: true });
  expect(created.status).toBe(200);
  const { id } = await created.json();
  expect(id).toMatch(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);
  const phoneContext = await browser.newContext({
    baseURL,
    timezoneId: 'America/New_York',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  async function signIn(page: Page, button: string) {
    const sync = await showSync(page);
    const linkSignIn = process.env.HQ_SYNC_BROWSER_AUTH === 'link';
    await sync.getByLabel('Email', { exact: true }).fill(email);
    await sync
      .getByRole('button', { name: linkSignIn ? 'Send sign-in link' : 'Send code' })
      .click();
    if (linkSignIn) await expect(sync.getByText(/Open the latest sign-in link/)).toBeVisible();
    else await expect(sync.getByLabel('Sign-in code')).toBeVisible();

    let proof = '';
    await expect
      .poll(async () => {
        const search = new URL('/api/v1/search', mail);
        search.searchParams.set('query', `to:${email}`);
        const response = await fetch(search);
        const messages = (await response.json()).messages as { ID: string }[];
        const match = messages.find((entry) => !mailIds.has(entry.ID));
        if (!match) return false;
        const message = await fetch(new URL(`/api/v1/message/${match.ID}`, mail));
        const html = (await message.json()).HTML as string;
        proof = linkSignIn
          ? (html.match(/href="([^"]+)">Open Personal HQ/)?.[1]?.replaceAll('&amp;', '&') ?? '')
          : (html.match(/<strong>\s*(\d{6})\s*<\/strong>/)?.[1] ?? '');
        if (proof) mailIds.add(match.ID);
        return Boolean(proof);
      })
      .toBe(true);

    if (linkSignIn) {
      expect(new URL(proof).origin).toBe(api);
      await page.goto(proof);
      await expect(sync.getByRole('button', { name: button, exact: true })).toBeVisible();
      expect(new URL(page.url()).search).toBe('');
    } else {
      await sync.getByLabel('Sign-in code').fill(proof);
      await sync.getByRole('button', { name: 'Verify code' }).click();
    }
    await clickAndReload(page, button);
    await (await expectStatus(page, synced)).getByRole('button', { name: 'Close' }).click();
  }

  async function closeContext(context: BrowserContext) {
    await context.close();
  }

  try {
    execFileSync(
      cli!,
      [
        'db',
        'query',
        '--stack',
        stack,
        `insert into hq_sync.workspace (owner_id) values ('${id}'::uuid);`,
      ],
      { cwd: project },
    );
    const fixture = mediaLibraryFixture() as WorkspaceV1;
    fixture.areas[0].cards!.push({
      id: 'parallel-tasks',
      type: 'tasks',
      tabId: 'work',
      title: 'Do nice things',
      items: Array.from({ length: 24 }, (_, i) => ({
        id: `scroll-task-${i}`,
        text: `Example task ${i + 1}`,
        done: false,
      })),
    });
    const focusDay = Object.values(fixture.dayHistory ?? {}).find((entry) => entry.plan);
    if (!focusDay) throw new Error('The fixture needs a Focus plan.');
    fixture.dayHistory = { [day]: focusDay };
    await mac.context().route('https://**', (route) => route.abort());
    await phoneContext.route('https://**', (route) => route.abort());
    const phone = await phoneContext.newPage();
    let phoneConnected = true;
    await phoneContext.route(`${api}/**`, (route) =>
      phoneConnected ? route.continue() : route.abort(),
    );
    await seed(mac, fixture);
    const localPhone = structuredClone(fixture);
    localPhone.areas[0].notes = deviceNote;
    await seed(phone, localPhone);
    await phone.addInitScript(() => {
      let abortRebase = false;
      window.addEventListener('abort-next-task-rebase', () => {
        abortRebase = true;
      });
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        const request = put.call(this, value, key);
        if (
          abortRebase &&
          this.transaction.db.name.startsWith('personal-hq-sync-v1:') &&
          typeof value?.draft === 'string' &&
          value.draft.includes('Mac task added while the phone was offline') &&
          value.draft.includes('Phone task added offline') &&
          !value.inFlight
        ) {
          abortRebase = false;
          this.transaction.abort();
        }
        return request;
      };
    });
    await mac.goto('/#home');
    await signIn(mac, 'Upload this workspace');

    const locked = await mac.context().newPage();
    await locked.goto('/#home');
    await expect(locked.getByText(/open in another tab/)).toBeVisible();
    const previewRequests: string[] = [];
    locked.on('request', (request) => {
      if (new URL(request.url()).origin === api) previewRequests.push(request.url());
    });
    await locked.goto('/sandbox.html?sandbox-preview=tasks#sandbox-example');
    await expect(locked.locator('[data-react-task-body]')).toBeVisible();
    await expect(locked.locator('[data-workspace-sync]')).toHaveCount(0);
    await expect(
      locked.getByRole('button', { name: 'Workspace sync', includeHidden: true }),
    ).toHaveCount(0);
    expect(previewRequests).toHaveLength(0);
    await locked.close();

    await phone.goto('/#sandbox-example');
    await expect(note(phone)).toHaveValue(deviceNote);
    await signIn(phone, 'Open synced workspace');
    await expect(note(phone)).toHaveValue(fixture.areas[0].notes);

    // Two appends to the same task card converge when the offline phone returns.
    const macTask = 'Mac task added while the phone was offline';
    const phoneTask = 'Phone task added offline';
    const input = (page: Page) => page.locator('[data-add][data-card="parallel-tasks"] input');
    await mac.goto('/#sandbox-example');
    phoneConnected = false;
    await input(phone).fill(phoneTask);
    await input(phone).press('Enter');
    await expect(phone.getByText(phoneTask, { exact: true })).toBeVisible();
    await input(mac).fill(macTask);
    await input(mac).press('Enter');
    await (await expectStatus(mac, synced)).getByRole('button', { name: 'Close' }).click();

    // Sync must keep the active inline input intact while it waits to apply the merge.
    const editorDraft = 'An unsaved task';
    await input(phone).fill(editorDraft);
    const conflictRead = phone.waitForResponse(
      (response) => response.url() === `${api}/rest/v1/rpc/get_hq_workspace` && response.ok(),
    );
    phoneConnected = true;
    await phone.evaluate(() => window.dispatchEvent(new Event('online')));
    await conflictRead;
    await expect(input(phone)).toHaveValue(editorDraft);
    await expect(phone.getByText(macTask, { exact: true })).toHaveCount(0);
    await phone.evaluate(() => window.dispatchEvent(new Event('abort-next-task-rebase')));
    await input(phone).fill('');
    await input(phone).blur();
    const failedRebase = await expectStatus(phone, {
      text: 'Could not save on this device. Export a backup to keep your edits.',
    });
    await expect(phone.getByText(macTask, { exact: true })).toHaveCount(0);
    await expect(phone.getByText(phoneTask, { exact: true })).toHaveCount(1);
    await failedRebase.getByRole('button', { name: 'Retry saving' }).click();
    await expect(phone.getByText(macTask, { exact: true })).toBeVisible();
    await expect(phone.getByText(phoneTask, { exact: true })).toHaveCount(1);
    await (await expectStatus(phone, synced)).getByRole('button', { name: 'Close' }).click();

    await mac.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(mac.getByText(phoneTask, { exact: true })).toBeVisible();
    await expect(mac.getByText(macTask, { exact: true })).toHaveCount(1);

    // Keep the receiving page open. A scheduled check should pick up updates
    // without a manual sync, tab focus, reconnect, or page reload.
    await phone.reload();
    await expect(phone.getByText(macTask, { exact: true })).toBeVisible();
    await expect(phone.getByText(phoneTask, { exact: true })).toBeVisible();
    expect(await phone.evaluate(() => document.visibilityState)).toBe('visible');
    const scrollBefore = await phone.locator('#main').evaluate((element) => {
      element.scrollTo({ top: 380, behavior: 'instant' });
      return element.scrollTop;
    });
    expect(scrollBefore).toBeGreaterThan(300);
    const renamed = 'Renamed from the Mac';
    const row = (text: string) =>
      mac.locator('[data-task-row]').filter({ has: mac.getByText(text, { exact: true }) });
    const title = row(macTask).locator('[data-task-field="text"]');
    await title.getByRole('button').click();
    await title.getByRole('textbox').fill(renamed);
    await title.getByRole('textbox').press('Enter');
    const detailsButton = row(phoneTask).locator('[data-inline-task-details]');
    await detailsButton.focus();
    await detailsButton.press('Enter');
    await mac.locator('[data-delete-edited-task]').press('Enter');
    await (await expectStatus(mac, synced)).getByRole('button', { name: 'Close' }).click();
    await expect(phone.getByText(macTask, { exact: true })).toBeVisible();
    await expect(phone.getByText(renamed, { exact: true })).toBeVisible({ timeout: 38_000 });
    await expect(phone.getByText(phoneTask, { exact: true })).toHaveCount(0);
    const scrollAfter = await phone.locator('#main').evaluate((element) => element.scrollTop);
    expect(scrollAfter).toBeCloseTo(scrollBefore, 0);
    await mac.goto('/#home');

    phoneConnected = false;
    await note(phone).fill(ownDraft);
    await note(phone).blur();
    await (await expectStatus(phone, offline)).getByRole('button', { name: 'Close' }).click();
    await phone.reload();
    await expect(note(phone)).toHaveValue(ownDraft);

    let lostAck = false;
    let holdMacWrites = true;
    const rejectedNote = 'Rejected draft. '.repeat(256).trim();
    let rejectedAt: number | undefined;
    let rejectedAttempts = 0;
    const replacementRevisions: number[] = [];
    await mac.context().route(`${api}/rest/v1/rpc/save_hq_workspace`, async (route) => {
      if (!holdMacWrites) {
        const { p_snapshot, p_expected_revision } = route.request().postDataJSON();
        const draftNote = JSON.parse(p_snapshot).areas[0].notes;
        if (draftNote === rejectedNote) {
          rejectedAt = p_expected_revision;
          rejectedAttempts++;
          return route.fulfill({ status: 400, json: { message: 'Synthetic upload rejection' } });
        }
        if (draftNote === 'Smaller restored copy') {
          const response = await route.fetch();
          const receipt = await response.json();
          expect(receipt.status).toBe('saved');
          replacementRevisions.push(receipt.revision);
          return route.fulfill({ response });
        }
        return route.continue();
      }
      if (!lostAck) {
        const response = await route.fetch();
        const receipt = await response.json();
        expect(receipt.status).toBe('saved');
        lostAck = true;
      }
      await route.abort();
    });
    const focus = mac.locator('[data-focus-panel]');
    await focus.getByRole('checkbox', { name: `Complete ${taskTitle}` }).check();
    await (await expectStatus(mac, offline)).getByRole('button', { name: 'Close' }).click();
    expect(lostAck).toBe(true);
    await mac.reload();
    await expect(focus.getByRole('checkbox')).toBeChecked();
    holdMacWrites = false;
    await (await showSync(mac)).getByRole('button', { name: 'Sync now' }).click();
    await (await expectStatus(mac, synced)).getByRole('button', { name: 'Close' }).click();
    await mac.goto('/#sandbox-example');
    await note(mac).fill(sharedNote);
    await note(mac).blur();
    await (await expectStatus(mac, synced)).getByRole('button', { name: 'Close' }).click();

    phoneConnected = true;
    const sync = await showSync(phone);
    if (
      (await sync.locator('[data-workspace-sync-status]').textContent()) !==
      'Changes on both devices'
    )
      await sync.getByRole('button', { name: 'Sync now' }).click();
    await expect(sync.locator('[data-workspace-sync-status]')).toHaveText(
      'Changes on both devices',
    );
    await expect(sync.getByRole('button', { name: 'Open latest synced copy' })).toHaveCount(0);
    await sync.getByRole('button', { name: 'Review sync options' }).click();
    await expect(sync.getByRole('heading', { name: 'Choose which copy to open' })).toBeFocused();
    await expect(sync.getByRole('button', { name: 'Open latest synced copy' })).toBeEnabled();
    await phone.screenshot({ path: testInfo.outputPath('mobile-conflict.png') });
    await sync.getByText('Download a backup', { exact: true }).click();
    const download = phone.waitForEvent('download');
    await sync.getByRole('button', { name: 'Download this device’s copy' }).click();
    const backup = JSON.parse(readFileSync((await (await download).path())!, 'utf8'));
    expect(backup.data.areas[0].notes).toBe(ownDraft);
    await sync.getByRole('button', { name: 'Close' }).click();
    const latestDraft = 'The last change before opening the synced copy.';
    await note(phone).fill(latestDraft);
    await showSync(phone);
    await sync.getByRole('button', { name: 'Review sync options' }).click();
    await sync.getByRole('button', { name: 'Keep working here' }).click();
    await expect(sync.getByRole('button', { name: 'Review sync options' })).toBeFocused();
    await sync.getByRole('button', { name: 'Review sync options' }).click();
    await sync.getByRole('button', { name: 'Open latest synced copy' }).click();
    const recoveredDownload = phone.waitForEvent('download');
    await sync.getByRole('button', { name: 'Download recovery copy' }).click();
    const recovered = JSON.parse(readFileSync((await (await recoveredDownload).path())!, 'utf8'));
    expect(recovered.data.areas[0].notes).toBe(latestDraft);
    await sync.getByRole('button', { name: 'Close' }).click();
    await expect(note(phone)).toHaveValue(sharedNote);

    await phone.goto('/#home');
    await expect(phone.locator('[data-focus-panel]').getByRole('checkbox')).toBeChecked();
    await phone.locator('[data-open-daily-history]').click();
    await expect(
      phone.locator('#daily-history-dialog .history-completed-list li').filter({
        hasText: taskTitle,
      }),
    ).toHaveCount(1);
    await phone.getByRole('button', { name: 'Close daily history' }).click();

    // Apply a standard backup in sync mode, then check it propagates as a new revision.
    const restored = structuredClone(fixture);
    restored.areas[0].notes = 'Restored workspace';
    await phone.locator('#file').setInputFiles({
      name: 'workspace.json',
      mimeType: 'application/json',
      buffer: Buffer.from(serializeHqBackup(restored)),
    });
    await phone.getByRole('button', { name: 'Restore backup', exact: true }).click();
    await (await expectStatus(phone, synced)).getByRole('button', { name: 'Close' }).click();

    // A focused note defers the new snapshot until the editor loses focus.
    await note(mac).focus();
    await mac.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(note(mac)).toHaveValue(sharedNote);
    await note(mac).blur();
    await (await showSync(mac)).getByRole('button', { name: 'Sync now' }).click();
    await dialog(mac).getByRole('button', { name: 'Close' }).click();
    await expect(note(mac)).toHaveValue('Restored workspace');

    await note(mac).fill(rejectedNote);
    await note(mac).blur();
    const rejectedStatus = {
      text: 'Sync could not upload this copy. Download it, then make a change or restore a backup to try again.',
    };
    await (await expectStatus(mac, rejectedStatus)).getByRole('button', { name: 'Close' }).click();
    await mac.reload();
    await expect(note(mac)).toHaveValue(rejectedNote);
    const rejectedSync = await expectStatus(mac, rejectedStatus);
    const rejectedDownload = mac.waitForEvent('download');
    await rejectedSync.getByRole('button', { name: 'Download rejected copy' }).click();
    const rejectedBackup = JSON.parse(
      readFileSync((await (await rejectedDownload).path())!, 'utf8'),
    );
    expect(rejectedBackup.data.areas[0].notes).toBe(rejectedNote);
    await rejectedSync.getByRole('button', { name: 'Close' }).click();

    restored.areas[0].notes = 'Smaller restored copy';
    await mac.locator('#file').setInputFiles({
      name: 'smaller-workspace.json',
      mimeType: 'application/json',
      buffer: Buffer.from(serializeHqBackup(restored)),
    });
    await mac.getByRole('button', { name: 'Restore backup', exact: true }).click();
    await expect(note(mac)).toHaveValue('Smaller restored copy');
    const restoredSync = await expectStatus(mac, synced);
    await restoredSync.getByRole('button', { name: 'Sync now' }).click();
    await expect(restoredSync.getByRole('button', { name: 'Sync now' })).toBeEnabled();
    await expect(
      restoredSync.getByRole('button', { name: 'Download rejected copy' }),
    ).toBeVisible();
    await restoredSync.getByRole('button', { name: 'Close' }).click();
    expect(rejectedAttempts).toBe(1);
    expect(rejectedAt).toBeDefined();
    expect(replacementRevisions).toEqual([rejectedAt! + 1]);

    // Exercise the ordinary deletion/Undo commands in the synced workspace.
    await mac.goto('/#home');
    const details = mac.locator('.focus-panel [data-task-row] [data-inline-task-details]').first();
    await details.focus();
    await details.press('Enter');
    await mac.locator('[data-delete-edited-task]').press('Enter');
    await expect(mac.locator('#toast-undo')).toBeFocused();
    await mac.locator('#toast-undo').click();
    await expect(mac.locator('.focus-panel [data-task-row]')).toHaveCount(1);
    await (await expectStatus(mac, synced)).getByRole('button', { name: 'Close' }).click();

    await phone.goto('/#sandbox-example');
    await (await showSync(phone)).getByRole('button', { name: 'Sync now' }).click();
    await (await expectStatus(phone, synced)).getByRole('button', { name: 'Close' }).click();
    const beforeSignOut = 'Phone note kept through sign-out.';
    phoneConnected = false;
    await note(phone).fill(beforeSignOut);
    await note(phone).blur();
    await expectStatus(phone, offline);
    await (await showSync(phone)).getByText('Backups and account', { exact: true }).click();
    await clickAndReload(phone, 'Sign out');
    await phone.goto('/#sandbox-example');
    await expect(note(phone)).toHaveValue(deviceNote);
    await (
      await expectStatus(phone, { text: 'Local only' })
    )
      .getByRole('button', { name: 'Close' })
      .click();
    phoneConnected = true;
    await signIn(phone, 'Resume saved edits');
    await expect(note(phone)).toHaveValue(beforeSignOut);

    const macAccount = await showSync(mac);
    await macAccount.getByText('Backups and account', { exact: true }).click();
    await clickAndReload(mac, 'Sign out');
    const localSync = await expectStatus(mac, { text: 'Local only' });
    await expect(localSync.getByRole('button', { name: 'Download rejected copy' })).toHaveCount(0);
    await localSync.getByRole('button', { name: 'Close' }).click();
    await signIn(mac, 'Open synced workspace');
    const reopenedSync = await expectStatus(mac, synced);
    const reopenedDownload = mac.waitForEvent('download');
    await reopenedSync.getByRole('button', { name: 'Download rejected copy' }).click();
    const reopenedBackup = JSON.parse(
      readFileSync((await (await reopenedDownload).path())!, 'utf8'),
    );
    expect(reopenedBackup.data).toEqual(rejectedBackup.data);
    await testInfo.attach('verified-workflow', {
      body: 'Two browser sessions, one at phone width, using local Supabase and Mailpit.',
      contentType: 'text/plain',
    });
  } finally {
    await closeContext(phoneContext);
    await closeContext(mac.context());
    execFileSync(
      cli!,
      [
        'db',
        'query',
        '--stack',
        stack,
        `delete from hq_sync.workspace where owner_id = '${id}'::uuid;`,
      ],
      { cwd: project },
    );
    await admin(`/${id}`, 'DELETE');
  }
});
