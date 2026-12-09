import { flushSync } from 'react-dom';
import { createRoot } from './react-root';
import { AccountSignIn } from '../features/workspace-account/AccountSignIn';
import { WorkspaceSyncDialog } from '../features/workspace-sync/WorkspaceSyncDialog';
import { emptyHqState } from '../persistence/workspace-defaults';
import { workspaceAccountClient as client } from '../persistence/workspace-account-client';
import { SupabaseWorkspaceError } from '../persistence/supabase-workspace';
import { createWorkspaceSyncSession, deviceSnapshot } from '../persistence/workspace-sync-session';
import type { WorkspaceSyncSession } from '../persistence/workspace-sync-session';
import {
  acquireWorkspaceSyncLock,
  openWorkspaceSyncStore,
} from '../persistence/workspace-sync-store';
import type {
  ManagedWorkspaceSession,
  WorkspaceSyncRecord,
} from '../persistence/workspace-sync-store';
import { readAppearance } from '../runtime/account.js';
import {
  canApplySyncedWorkspace,
  prepareSyncedWorkspace,
  validateSyncedWorkspace,
  workspaceSnapshot,
} from '../runtime/app.js';
import { defaultSidebar, exportHqBackup, exportWorkspaceCopy } from '../runtime/backup.js';
import { mountSyncedWorkspace } from './workspace-sync-runtime';
import { initializeRuntimeServices } from './start-runtime';

const accountChanges = 'personal-hq-account';

export async function startWorkspaceAccount(start: () => void) {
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

  let session: ManagedWorkspaceSession;
  try {
    session = await client.session();
  } catch (error) {
    if (!(error instanceof SupabaseWorkspaceError && error.status === 401)) throw error;
    host.className = '';
    createRoot(host).render(
      <AccountSignIn
        requestCode={client.requestCode}
        verifyCode={async (email, code) => {
          await client.verifyCode(email, code);
          accountChanged();
        }}
      />,
    );
    return;
  }

  const scope = 'account:' + session.userId;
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
    const store = await openWorkspaceSyncStore(scope);
    const head = await client.open(session.userId);
    if (leaving) {
      release();
      return;
    }
    if (head.schemaVersion !== 1 || (head.snapshot === null && head.revision !== 0))
      throw new Error('HQ could not open this account’s workspace.');
    // Saved data uses the same validators as normal startup. Initialize their services first.
    initializeRuntimeServices();
    if (head.snapshot !== null) validateSyncedWorkspace(head.snapshot);
    const cached = await store.read();
    const matching = cached?.ownerId === session.userId ? cached : undefined;
    if (
      matching &&
      (matching.workspaceId !== head.workspaceId || matching.revision > head.revision)
    ) {
      release();
      renderRecovery(host, matching);
      return;
    }

    const initial: WorkspaceSyncRecord =
      matching && (matching.draft || matching.inFlight)
        ? { ...matching, enabled: true, session }
        : {
            enabled: true,
            ownerId: session.userId,
            workspaceId: head.workspaceId,
            revision: head.revision,
            confirmed: head.snapshot ?? initialWorkspace(),
            session,
            recovered: matching?.recovered,
            rejected: matching?.rejected,
          };
    validateSyncedWorkspace(initial.draft ?? initial.inFlight?.snapshot ?? initial.confirmed);
    await store.write(initial);
    if (leaving) {
      release();
      return;
    }
    const active = createWorkspaceSyncSession({
      initial,
      client,
      store,
      canReceive: canApplySyncedWorkspace,
      prepareReceive: prepareSyncedWorkspace,
    });
    const unsubscribe = active.subscribe(() => {
      if (active.status() === 'sign-in') reload();
    });
    window.addEventListener('pagehide', unsubscribe, { once: true });
    attachWorkspaceControls(active, session.userId, accountChanged);
    mountSyncedWorkspace(active, release, () => {
      host.remove();
      delete document.body.dataset.hqAccountGate;
      start();
    });
  } catch (error) {
    release();
    if (error instanceof SupabaseWorkspaceError && [401, 409].includes(error.status)) {
      reload();
      return;
    }
    throw error;
  }
}

function renderRecovery(host: HTMLElement, record: WorkspaceSyncRecord) {
  createRoot(host).render(
    <section className="account-sign-in-panel" aria-labelledby="account-recovery-title">
      <h1 id="account-recovery-title">HQ found an earlier account copy</h1>
      <p>This device still has your workspace. Download a backup before reconnecting.</p>
      <button type="button" onClick={() => exportWorkspaceCopy(deviceSnapshot(record))}>
        Download this device’s copy
      </button>
      {record.recovered && (
        <button type="button" onClick={() => exportWorkspaceCopy(record.recovered!)}>
          Download previous recovery copy
        </button>
      )}
      {record.rejected && (
        <button type="button" onClick={() => exportWorkspaceCopy(record.rejected!.snapshot)}>
          Download rejected copy
        </button>
      )}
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
  active: WorkspaceSyncSession,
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
            async openLatest() {
              await active.stage(workspaceSnapshot());
              await active.useLatest();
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
