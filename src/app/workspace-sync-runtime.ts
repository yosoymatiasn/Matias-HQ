import type { WorkspaceSyncSession } from '../persistence/workspace-sync-session';
import { setWorkspaceStorage } from '../runtime/app.js';

const foregroundSyncInterval = 30_000;

export function mountSyncedWorkspace(
  active: Pick<WorkspaceSyncSession, 'read' | 'stage' | 'stageReplacement' | 'sync' | 'close'>,
  release: () => void,
  start: () => void,
) {
  setWorkspaceStorage({
    read: active.read,
    write(data, options) {
      const snapshot = JSON.stringify(data);
      return options?.replace ? active.stageReplacement(snapshot) : active.stage(snapshot);
    },
  });
  start();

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
      void active.close().finally(release);
    },
    { once: true },
  );
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload();
  });
  checkForUpdates();
}
