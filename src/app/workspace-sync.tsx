import { flushSync } from 'react-dom';
import { createRoot } from './react-root';
import { WorkspaceSyncDialog } from '../features/workspace-sync/WorkspaceSyncDialog';
import type { WorkspaceConnectChoice } from '../features/workspace-sync/WorkspaceSyncDialog';
import {
  createSupabaseWorkspaceClient,
  SupabaseWorkspaceError,
  workspaceSnapshotExceedsLimit,
  workspaceSnapshotLimitMessage,
} from '../persistence/supabase-workspace';
import type { CloudWorkspace, SupabaseWorkspaceSession } from '../persistence/supabase-workspace';
import {
  acquireWorkspaceSyncLock,
  openWorkspaceSyncStore,
} from '../persistence/workspace-sync-store';
import type { WorkspaceSyncRecord } from '../persistence/workspace-sync-store';
import {
  createWorkspaceSyncSession,
  validatedCloudSnapshot,
} from '../persistence/workspace-sync-session';
import {
  canApplySyncedWorkspace,
  prepareSyncedWorkspace,
  setWorkspaceStorage,
  validateSyncedWorkspace,
  workspaceSnapshot,
} from '../runtime/app.js';
import { exportHqBackup, exportWorkspaceCopy } from '../runtime/backup.js';
import { beginWorkspaceEmailLink, readWorkspaceEmailReturn } from './workspace-email-link';

const foregroundSyncInterval = 30_000;

export async function startWorkspaceSync(
  config: { url: string; key: string; linkSignIn: boolean; passwordSignIn: boolean },
  start: () => void,
) {
  const dialog = document.createElement('dialog');
  dialog.dataset.workspaceSync = '';
  dialog.className = 'workspace-sync-dialog';
  dialog.setAttribute('aria-labelledby', 'workspace-sync-title');
  document.body.append(dialog);
  const root = createRoot(dialog);
  let opener: HTMLElement | undefined;
  dialog.addEventListener('close', () => {
    root.render(null);
    if (opener?.isConnected) opener.focus();
  });

  function blocked(message: string) {
    flushSync(() =>
      root.render(
        <>
          <h2 id="workspace-sync-title">Workspace sync</h2>
          <p role="status">{message}</p>
          <div className="dialog-actions">
            <button type="button" className="primary" onClick={() => location.reload()}>
              Reload HQ
            </button>
          </div>
        </>,
      ),
    );
    dialog.addEventListener('cancel', (event) => event.preventDefault());
    dialog.showModal();
  }

  const scope = new URL(config.url).origin;
  const client = createSupabaseWorkspaceClient(config.url, config.key);
  const store = await openWorkspaceSyncStore(scope);
  let cached = await store.read();
  let release: (() => void) | null = null;

  if (cached?.enabled) {
    if (!navigator.locks) {
      blocked('Open HQ in a secure browser that supports workspace sync.');
      return;
    }
    release = await acquireWorkspaceSyncLock(scope);
    if (!release) {
      blocked('The synced workspace is open in another tab. Close that tab, then reload here.');
      return;
    }
    cached = await store.read();
  }

  const active = cached?.enabled
    ? createWorkspaceSyncSession({
        initial: cached,
        client,
        store,
        canReceive: canApplySyncedWorkspace,
        prepareReceive: prepareSyncedWorkspace,
      })
    : undefined;

  if (active) {
    setWorkspaceStorage({
      read: active.read,
      write: (data, options) => {
        const snapshot = JSON.stringify(data);
        return options?.replace ? active.stageReplacement(snapshot) : active.stage(snapshot);
      },
    });
  } else {
    release?.();
    release = null;
  }

  const emailReturn = config.linkSignIn ? readWorkspaceEmailReturn(scope) : undefined;
  start();
  if (active) {
    let interval: number | undefined;
    const listeners = new AbortController();
    const { signal } = listeners;
    const stopPolling = () => {
      window.clearInterval(interval);
      interval = undefined;
    };
    const checkForUpdates = () => {
      if (document.hidden || !navigator.onLine) {
        stopPolling();
        return;
      }
      void active.sync();
      interval ??= window.setInterval(checkForUpdates, foregroundSyncInterval);
    };
    document.addEventListener('visibilitychange', checkForUpdates, { signal });
    window.addEventListener('online', checkForUpdates, { signal });
    window.addEventListener('offline', stopPolling, { signal });
    window.addEventListener('focus', checkForUpdates, { signal });
    window.addEventListener(
      'pagehide',
      () => {
        stopPolling();
        listeners.abort();
        void active.close().finally(() => release?.());
      },
      { once: true },
    );
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) location.reload();
    });
    checkForUpdates();
  }

  let opening = false;
  async function openDialog(trigger?: HTMLElement, returning?: typeof emailReturn) {
    if (dialog.open || opening) return;
    opening = true;
    opener = trigger;
    let selection:
      | {
          session: SupabaseWorkspaceSession;
          head: CloudWorkspace;
          choice: Exclude<WorkspaceConnectChoice, 'reauthorize'>;
        }
      | undefined;

    async function finishSignIn(
      session: SupabaseWorkspaceSession,
    ): Promise<WorkspaceConnectChoice> {
      if (active) {
        await active.authorize(session);
        return 'reauthorize';
      }
      const head = await client.read(session.accessToken);
      if (head.schemaVersion !== 1) throw new Error('This workspace needs a newer version of HQ.');
      if (head.snapshot !== null) validateSyncedWorkspace(head.snapshot);
      const choice =
        cached?.ownerId === session.userId &&
        cached.workspaceId === head.workspaceId &&
        (cached.draft || cached.inFlight)
          ? 'resume'
          : head.snapshot === null
            ? 'upload'
            : 'open';
      selection = { session, head, choice };
      return choice;
    }

    async function connect() {
      if (!selection) return;
      const { session, head, choice } = selection;
      if (!navigator.locks)
        throw new Error('Open HQ in a secure browser that supports workspace sync.');
      const lock = await acquireWorkspaceSyncLock(scope);
      if (!lock) throw new Error('Close the other sync tab first.');
      let connected = false;
      try {
        cached = await store.read();
        if (cached?.enabled) throw new Error('Sync is already set up. Reload HQ to continue.');
        const matchingCache =
          cached?.workspaceId === head.workspaceId && cached.ownerId === session.userId
            ? cached
            : undefined;
        const record: WorkspaceSyncRecord = {
          enabled: true,
          workspaceId: head.workspaceId,
          ownerId: session.userId,
          revision: head.revision,
          confirmed: head.snapshot ?? '',
          session,
          recovered: matchingCache?.recovered,
          rejected: matchingCache?.rejected,
        };
        if (choice === 'resume' && matchingCache) {
          await store.write({ ...matchingCache, enabled: true, session });
        } else if (choice === 'upload') {
          const snapshot = workspaceSnapshot();
          validateSyncedWorkspace(snapshot);
          if (workspaceSnapshotExceedsLimit(snapshot))
            throw new Error(workspaceSnapshotLimitMessage);
          const write =
            matchingCache?.inFlight?.snapshot === snapshot
              ? matchingCache.inFlight
              : {
                  workspaceId: head.workspaceId,
                  schemaVersion: 1,
                  expectedRevision: 0,
                  operationId: crypto.randomUUID(),
                  snapshot,
                };
          await store.write({ ...record, enabled: false, session: null, inFlight: write });
          const result = await client.save(session.accessToken, write);
          const created = await client.read(session.accessToken);
          const confirmed = validatedCloudSnapshot(created, head.workspaceId);
          if (result.status !== 'saved' || confirmed !== snapshot)
            throw new Error(
              'The synced workspace changed. Close this dialog and sign in again to review it.',
            );
          await store.write({ ...record, revision: created.revision, confirmed });
        } else {
          await store.write(record);
        }
        connected = true;
        window.addEventListener('pagehide', lock, { once: true });
        location.reload();
      } finally {
        if (!connected) lock();
      }
    }

    let initialChoice: Exclude<WorkspaceConnectChoice, 'reauthorize'> | undefined;
    let initialMessage = '';
    if (returning) {
      try {
        if ('message' in returning) throw new Error(returning.message);
        const session = await client.exchangeEmailLink(returning.code, returning.verifier);
        const choice = await finishSignIn(session);
        if (choice !== 'reauthorize') initialChoice = choice;
      } catch (error) {
        initialMessage =
          error instanceof SupabaseWorkspaceError
            ? 'Could not verify this link or open this account’s workspace. Request a new link.'
            : error instanceof Error
              ? error.message
              : 'Could not finish signing in.';
      }
    }

    flushSync(() =>
      root.render(
        <WorkspaceSyncDialog
          host={dialog}
          session={active}
          linkSignIn={config.linkSignIn}
          passwordSignIn={config.passwordSignIn}
          initialChoice={initialChoice}
          initialMessage={initialMessage}
          actions={{
            signInWithPassword: async (email, password) =>
              finishSignIn(await client.signInWithPassword(email, password)),
            setPassword: async (password) => {
              if (!active) throw new Error('Open your synced workspace first.');
              await active.setPassword(password);
            },
            requestSignIn: config.linkSignIn
              ? async (email) => {
                  const { redirect, challenge } = await beginWorkspaceEmailLink(scope);
                  await client.requestEmailLink(email, redirect, challenge);
                }
              : client.requestEmailCode,
            verify: async (email, code) => finishSignIn(await client.verifyEmailCode(email, code)),
            connect,
            exportCurrent: exportHqBackup,
            exportRecovered: () => {
              const raw = active?.recovered();
              if (raw) exportWorkspaceCopy(raw);
            },
            exportRejected: () => {
              const rejected = active?.rejected();
              if (rejected) exportWorkspaceCopy(rejected.snapshot);
            },
            refresh: async () => {
              if (active?.needsLocalSave()) await active.stage(workspaceSnapshot());
              await active?.sync();
            },
            openLatest: async () => {
              if (!active) return;
              await active.stage(workspaceSnapshot());
              await active.useLatest();
            },
            signOut: async () => {
              if (!active) return;
              workspaceSnapshot();
              await active.signOut();
              location.reload();
            },
            close: () => dialog.close(),
          }}
        />,
      ),
    );
    dialog.showModal();
    opening = false;
  }

  document.addEventListener('hq-workspace-sync', (event) => {
    void openDialog((event as CustomEvent<HTMLElement | undefined>).detail);
  });
  if (emailReturn) void openDialog(undefined, emailReturn);
}
