import { flushSync } from 'react-dom';
import { createRoot } from './react-root';
import { AccountSignIn } from '../features/workspace-account/AccountSignIn';
import { WorkspaceSyncDialog } from '../features/workspace-sync/WorkspaceSyncDialog';
import { emptyHqState } from '../persistence/workspace-defaults';
import { workspaceAccountClient as client } from '../persistence/workspace-account-client';
import { SupabaseWorkspaceError } from '../persistence/supabase-workspace';
import { deviceSnapshot } from '../persistence/workspace-sync-session';
import { workspaceRecordsClient } from '../persistence/workspace-record-migration';
import {
  collectWorkspaceRecords,
  createWorkspaceRecordSession,
  recordsSnapshot,
} from '../persistence/workspace-record-session';
import type { WorkspaceRecordSession } from '../persistence/workspace-record-session';
import { openWorkspaceRecordStore } from '../persistence/workspace-record-store';
import { registerWorkspaceAccountShell } from './workspace-account-shell';
import {
  acquireWorkspaceSyncLock,
  openWorkspaceSyncStore,
} from '../persistence/workspace-sync-store';
import { readAppearance } from '../runtime/account.js';
import {
  canApplySyncedWorkspace,
  prepareSyncedWorkspace,
  validateSyncedWorkspace,
  workspaceSnapshot,
} from '../runtime/app.js';
import { defaultSidebar, exportHqBackup, exportWorkspaceCopy } from '../runtime/backup.js';
import { toast } from '../runtime/browser-feedback.js';
import { mountSyncedWorkspace } from './workspace-sync-runtime';
import { mountWorkspaceNoteSync } from './workspace-note-sync';
import type { SavedWorkspaceEdit } from '../persistence/workspace-record-store';
import { initializeRuntimeServices } from './start-runtime';

const accountChanges = 'personal-hq-account';
const offlineOwnerKey = 'personal-hq-last-authorized-account';

export async function startWorkspaceAccount(start: () => void) {
  void registerWorkspaceAccountShell();
  let leaving = false;
  const channel = new BroadcastChannel(accountChanges);
  const reload = () => {
    leaving = true;
    document.body.dataset.hqAccountGate = '';
    location.reload();
  };
  channel.onmessage = reload;
  window.addEventListener(
    'pagehide',
    () => {
      leaving = true;
      channel.close();
    },
    { once: true },
  );
  const accountChanged = () => {
    channel.postMessage('changed');
    reload();
  };
  const host = document.createElement('main');
  host.className = 'account-sign-in';
  const loading = document.createElement('p');
  loading.setAttribute('role', 'status');
  loading.textContent = 'Opening Personal HQ…';
  host.append(loading);
  document.body.append(host);

  let ownerId: string | null;
  let offline = !navigator.onLine;
  if (offline) {
    ownerId = offlineOwner();
    if (!ownerId) {
      renderAccountMessage(
        host,
        'Connect to open Personal HQ',
        'Sign in once online to use your workspace on this device.',
      );
      return;
    }
  } else {
    try {
      ({ userId: ownerId } = await client.session());
    } catch (error) {
      if (connectionUnavailable(error)) {
        offline = true;
        ownerId = offlineOwner();
        if (!ownerId) throw error;
      } else {
        if (!(error instanceof SupabaseWorkspaceError && error.status === 401)) throw error;
        rememberOfflineOwner(null);
        host.className = '';
        createRoot(host).render(
          <AccountSignIn
            requestCode={client.requestCode}
            verifyCode={async (email, code) => {
              await client.verifyCode(email, code);
              rememberOfflineOwner(null);
              accountChanged();
            }}
          />,
        );
        return;
      }
    }
  }

  const scope = 'account:' + ownerId;
  const release = await acquireWorkspaceSyncLock(scope);
  if (!release) {
    createRoot(host).render(
      <section className="account-sign-in-panel" aria-labelledby="account-open-title">
        <h1 id="account-open-title">
          {navigator.locks ? 'HQ is open in another tab' : 'This browser can’t open your account'}
        </h1>
        <p>
          {navigator.locks
            ? 'Close the other tab, then reload here.'
            : 'Open HQ over HTTPS in a browser that supports workspace sync.'}
        </p>
        <button type="button" onClick={() => location.reload()}>
          Reload HQ
        </button>
      </section>,
    );
    return;
  }
  try {
    const store = await openWorkspaceRecordStore(ownerId);
    const remote = workspaceRecordsClient(ownerId);
    let { checkpoint, records } = await store.load();
    initializeRuntimeServices();
    if (!offline) {
      let head = await remote.pull(0, 1);
      if (leaving) {
        release();
        return;
      }
      if (
        checkpoint &&
        (checkpoint.workspaceId !== head.workspaceId ||
          checkpoint.cursor > head.headCursor ||
          head.migrationRevision !== null)
      ) {
        release();
        renderRecovery(
          host,
          recordsSnapshot(records, checkpoint.pending),
          checkpoint.recovered,
          checkpoint.savedEdits,
        );
        return;
      }
      if (!checkpoint) {
        // Keep the old device cache available until the new record cache commits.
        const legacy = await (await openWorkspaceSyncStore(scope)).read();
        const previous = legacy?.ownerId === ownerId ? legacy : undefined;
        const recovered =
          previous?.draft || previous?.inFlight
            ? deviceSnapshot(previous)
            : (previous?.rejected?.snapshot ?? previous?.recovered);
        if (head.migrationRevision !== null) {
          const snapshot = await client.open(ownerId);
          if (
            snapshot.workspaceId !== head.workspaceId ||
            snapshot.revision !== head.migrationRevision ||
            snapshot.schemaVersion !== 1 ||
            (snapshot.snapshot === null && snapshot.revision !== 0)
          )
            throw new Error('The original workspace changed. Reload HQ to retry safely.');
          const data = snapshot.snapshot ?? initialWorkspace();
          validateSyncedWorkspace(data);
          loading.textContent = 'Preparing your workspace…';
          await remote.migrate(head.workspaceId, snapshot.revision, data);
          head = await remote.pull(0, 1);
        }
        const synced = await collectWorkspaceRecords(remote, head.workspaceId, 0);
        records = synced.changes;
        validateSyncedWorkspace(recordsSnapshot(records));
        checkpoint = {
          workspaceId: head.workspaceId,
          cursor: synced.cursor,
          pending: [],
          recovered,
        };
        await store.write(checkpoint, records);
      }
    }
    if (leaving || !checkpoint) {
      release();
      if (!leaving)
        renderAccountMessage(
          host,
          'Connect to open Personal HQ',
          'This device does not have a saved workspace yet.',
        );
      return;
    }
    validateSyncedWorkspace(recordsSnapshot(records, checkpoint.pending));
    if (!offline) rememberOfflineOwner(ownerId);
    const active = createWorkspaceRecordSession({
      initial: checkpoint,
      records,
      client: remote,
      store,
      canReceive: canApplySyncedWorkspace,
      prepareReceive: prepareSyncedWorkspace,
    });
    const unsubscribe = active.subscribe(() => {
      if (active.status() === 'sign-in') {
        rememberOfflineOwner(null);
        reload();
      }
    });
    window.addEventListener('pagehide', unsubscribe, { once: true });
    mountWorkspaceNoteSync(active);
    attachWorkspaceControls(active, ownerId, accountChanged);
    mountSyncedWorkspace(active, release, () => {
      host.remove();
      delete document.body.dataset.hqAccountGate;
      start();
    });
  } catch (error) {
    release();
    if (error instanceof SupabaseWorkspaceError && [401, 409].includes(error.status)) {
      rememberOfflineOwner(null);
      reload();
      return;
    }
    throw error;
  }
}

function connectionUnavailable(error: unknown) {
  return (
    error instanceof TypeError ||
    (error instanceof DOMException && ['NetworkError', 'TimeoutError'].includes(error.name)) ||
    (error instanceof SupabaseWorkspaceError && error.status >= 500)
  );
}

function offlineOwner() {
  try {
    const value = localStorage.getItem(offlineOwnerKey);
    return value && /^[a-f0-9-]{36}$/i.test(value) ? value : null;
  } catch {
    return null;
  }
}

function rememberOfflineOwner(ownerId: string | null) {
  try {
    if (ownerId) localStorage.setItem(offlineOwnerKey, ownerId);
    else localStorage.removeItem(offlineOwnerKey);
  } catch {
    // Access remains available online when the browser blocks this device hint.
  }
}

function renderAccountMessage(host: HTMLElement, title: string, message: string) {
  createRoot(host).render(
    <section className="account-sign-in-panel">
      <h1>{title}</h1>
      <p>{message}</p>
      <button type="button" onClick={() => location.reload()}>
        Reload HQ
      </button>
    </section>,
  );
}

function renderRecovery(
  host: HTMLElement,
  snapshot: string,
  recovered?: string,
  savedEdits?: SavedWorkspaceEdit[],
) {
  createRoot(host).render(
    <section className="account-sign-in-panel" aria-labelledby="account-recovery-title">
      <h1 id="account-recovery-title">HQ found an earlier account copy</h1>
      <p>This device still has your workspace. Download a backup before reconnecting.</p>
      <button type="button" onClick={() => exportWorkspaceCopy(snapshot)}>
        Download this device’s copy
      </button>
      {recovered && (
        <button type="button" onClick={() => exportWorkspaceCopy(recovered)}>
          Download previous recovery copy
        </button>
      )}
      {savedEdits?.map(({ backup, mutation }, index) => (
        <button
          type="button"
          key={mutation.operationId}
          onClick={() => exportWorkspaceCopy(backup)}
        >
          Download saved edits{savedEdits.length > 1 ? ' ' + (index + 1) : ''}
        </button>
      ))}
      <button type="button" onClick={() => location.reload()}>
        Reload HQ
      </button>
    </section>,
  );
}

function initialWorkspace() {
  return JSON.stringify({
    ...emptyHqState({
      appearance: { palette: readAppearance(null).palette, mode: 'light' },
      sidebar: { ...defaultSidebar },
      obsidian: null,
    }),
    firstActionPending: true,
  });
}

function attachWorkspaceControls(
  active: WorkspaceRecordSession,
  ownerId: string,
  accountChanged: () => void,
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
  document.addEventListener('hq-workspace-sync', (event) => {
    if (dialog.open) return;
    opener = (event as CustomEvent<HTMLElement | undefined>).detail;
    flushSync(() =>
      root.render(
        <WorkspaceSyncDialog
          host={dialog}
          session={active}
          linkSignIn={false}
          passwordSignIn={false}
          initialMessage=""
          actions={{
            exportCurrent: exportHqBackup,
            exportRecovered() {
              const raw = active.recovered();
              if (raw) exportWorkspaceCopy(raw);
            },
            exportRejected() {
              const raw = active.rejected();
              if (raw) exportWorkspaceCopy(raw.snapshot);
            },
            async refresh() {
              if (active.needsLocalSave()) await active.stage(workspaceSnapshot());
              await active.sync();
            },
            openLatest: active.sync,
            savedEdits: active.savedEdits,
            exportSavedEdit(backup) {
              exportWorkspaceCopy(backup);
            },
            async signOutOtherDevices() {
              await client.signOutOtherDevices(ownerId);
              toast('Signed out on other devices.');
            },
            async signOut() {
              await active.stage(workspaceSnapshot());
              try {
                await client.signOut(ownerId);
              } catch (error) {
                const current = await client.session().catch((statusError: unknown) => {
                  if (statusError instanceof SupabaseWorkspaceError && statusError.status === 401)
                    return null;
                  throw error;
                });
                if (current?.userId === ownerId) throw error;
              }
              rememberOfflineOwner(null);
              accountChanged();
            },
            close: () => dialog.close(),
          }}
        />,
      ),
    );
    dialog.showModal();
  });
}
