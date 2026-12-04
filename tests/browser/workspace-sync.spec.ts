import { expect, test } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { workspaceStorageKey } from '../../src/persistence/workspace-storage';
import type { WorkspaceV1 } from '../../src/persistence/workspace-v1';

const require = createRequire(import.meta.url);
const { mediaLibraryFixture } = require('../helpers/fixtures.cjs');
const testDate = '2026-12-02';
const endpoint = '/__hq-test-workspace';
const taskTitle = 'Review the self-tape and send the strongest take';
const draftNote = 'A different rehearsal note saved on the phone.';

interface SaveRequest {
  operationId: string;
  expectedRevision: number;
  workspace: string;
}

function createTestBackend(workspace: string) {
  let head = { revision: 1, workspace };
  let dropNextReceipt = false;
  const receipts = new Map<string, { request: string; revision: number }>();

  return {
    read: () => head,
    dropReceipt() {
      dropNextReceipt = true;
    },
    async handle(route: Route) {
      if (route.request().method() === 'GET') {
        await route.fulfill({ json: head });
        return;
      }
      const request = route.request().postDataJSON() as SaveRequest;
      const requestText = JSON.stringify(request);
      const original = receipts.get(request.operationId);
      if (original) {
        await route.fulfill(
          original.request === requestText
            ? { status: 200, json: { revision: original.revision } }
            : { status: 400, json: { error: 'Operation ID already used' } },
        );
        return;
      }
      if (request.expectedRevision !== head.revision) {
        await route.fulfill({ status: 409, json: { revision: head.revision } });
        return;
      }
      head = { revision: head.revision + 1, workspace: request.workspace };
      receipts.set(request.operationId, { request: requestText, revision: head.revision });
      if (dropNextReceipt) {
        dropNextReceipt = false;
        await route.abort();
        return;
      }
      await route.fulfill({ json: { revision: head.revision } });
    },
  };
}

function installedWorkspace(page: Page): Promise<string> {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    if (!raw) throw new Error('The test workspace was not saved.');
    return raw;
  }, workspaceStorageKey);
}

// Drive the proposed transport explicitly in the test. Account setup and durable retries
// belong to opt-in sync. The application still saves through its normal local path here.
function sendWorkspace(page: Page, expectedRevision: number, operationId: string) {
  return page.evaluate(
    async ({ endpoint, key, expectedRevision, operationId }) => {
      const workspace = localStorage.getItem(key);
      if (!workspace) throw new Error('The test workspace was not saved.');
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId, expectedRevision, workspace }),
      });
      return { status: response.status, revision: (await response.json()).revision };
    },
    { endpoint, key: workspaceStorageKey, expectedRevision, operationId },
  );
}

test.use({ timezoneId: 'America/New_York' });

test('a normal Focus save reaches a second browser and a stale draft stays recoverable', async ({
  page,
  browser,
  baseURL,
}) => {
  const fixture = mediaLibraryFixture() as WorkspaceV1;
  const focusDay = Object.values(fixture.dayHistory ?? {}).find((entry) => entry.plan);
  if (!focusDay) throw new Error('The fixture needs a Focus plan.');
  fixture.dayHistory = { [testDate]: focusDay };
  fixture.futureField = { preserve: ['extension'] };
  const backend = createTestBackend(JSON.stringify(fixture));
  const phoneContext = await browser.newContext({
    baseURL,
    timezoneId: 'America/New_York',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });

  try {
    const phone = await phoneContext.newPage();
    for (const browserPage of [page, phone]) {
      await browserPage.context().route('https://**', (route) => route.abort());
      await browserPage.context().route(`**${endpoint}`, (route) => backend.handle(route));
      await browserPage.clock.setFixedTime(new Date(`${testDate}T17:00:00Z`));
      await browserPage.addInitScript(
        ({ key, workspace }) => {
          if (window.top === window && !localStorage.getItem(key))
            localStorage.setItem(key, workspace);
        },
        { key: workspaceStorageKey, workspace: backend.read().workspace },
      );
    }

    await page.goto('/#home');
    await phone.goto('/#sandbox-example');
    const note = phone.getByRole('textbox', { name: 'Rehearsal notes', exact: true });
    await note.fill(draftNote);
    await expect
      .poll(async () => JSON.parse(await installedWorkspace(phone)).areas[0].notes)
      .toBe(draftNote);

    const focus = page.locator('[data-focus-panel]');
    await focus.getByRole('checkbox', { name: `Complete ${taskTitle}` }).check();
    expect(JSON.parse(await installedWorkspace(page)).areas[0].tasks[0].done).toBe(true);

    backend.dropReceipt();
    await expect(sendWorkspace(page, 1, 'complete-task')).rejects.toThrow();
    expect(backend.read().revision).toBe(2);
    expect(await sendWorkspace(phone, 1, 'edit-stale-note')).toEqual({ status: 409, revision: 2 });
    expect(await sendWorkspace(page, 1, 'complete-task')).toEqual({ status: 200, revision: 2 });
    expect(backend.read().revision).toBe(2);

    await phone.reload();
    await expect(note).toHaveValue(draftNote);
    const download = phone.waitForEvent('download');
    await phone.evaluate(() => window.hqBridge.exportBackup());
    const draft = JSON.parse(readFileSync((await (await download).path())!, 'utf8'));
    expect(draft.data.areas[0].notes).toBe(draftNote);
    expect(draft.data.futureField).toEqual(fixture.futureField);
    expect(draft.data.media).toEqual(fixture.media);

    // Simulate an explicit decision to open the latest shared copy after exporting the draft.
    await phone.evaluate(
      async ({ endpoint, key }) => {
        const response = await fetch(endpoint);
        const { workspace } = await response.json();
        localStorage.setItem(key, workspace);
      },
      { endpoint, key: workspaceStorageKey },
    );
    await phone.goto('/#home');
    await phone.reload();

    const syncedFocus = phone.locator('[data-focus-panel]');
    await expect(syncedFocus.getByRole('checkbox')).toBeChecked();
    const synced = JSON.parse(await installedWorkspace(phone)) as WorkspaceV1;
    expect(synced.areas[0].tasks[0]).toMatchObject({ id: 'submit', done: true });
    expect(synced.areas[0].notes).toBe(fixture.areas[0].notes);
    const completions = synced.dayHistory?.[testDate].tasks.filter(
      (task) => task.text === taskTitle,
    );
    expect(completions).toHaveLength(1);
    await phone.locator('[data-open-daily-history]').click();
    await expect(
      phone.locator('#daily-history-dialog .history-completed-list li').filter({
        hasText: taskTitle,
      }),
    ).toHaveCount(1);
  } finally {
    await phoneContext.close();
  }
});
