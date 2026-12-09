import type { SupabaseWorkspaceSession, WorkspaceSave } from './supabase-workspace';

export interface ManagedWorkspaceSession {
  userId: string;
  kind: 'account';
}

export interface WorkspaceSyncRecord {
  enabled: boolean;
  workspaceId: string;
  ownerId: string;
  revision: number;
  confirmed: string;
  session: SupabaseWorkspaceSession | ManagedWorkspaceSession | null;
  inFlight?: WorkspaceSave;
  draft?: string;
  conflict?: boolean;
  recovered?: string;
  rejected?: { snapshot: string; reason: 'too-large' | 'rejected' };
}

export interface WorkspaceSyncStore {
  read(): Promise<WorkspaceSyncRecord | undefined>;
  write(record: WorkspaceSyncRecord): Promise<void>;
}

const storeName = 'workspace';
const recordKey = 'current';

export function openWorkspaceSyncStore(scope: string): Promise<WorkspaceSyncStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(`personal-hq-sync-v1:${scope}`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve({
        read: () =>
          new Promise((success, failure) => {
            const read = database.transaction(storeName).objectStore(storeName).get(recordKey);
            read.onsuccess = () => success(read.result);
            read.onerror = () => failure(read.error);
          }),
        write: (record) =>
          new Promise((success, failure) => {
            const transaction = database.transaction(storeName, 'readwrite', {
              durability: 'strict',
            });
            transaction.oncomplete = () => success();
            transaction.onabort = () =>
              failure(transaction.error ?? new Error('Sync data was not saved.'));
            transaction.objectStore(storeName).put(record, recordKey);
          }),
      });
    };
  });
}

// A synced workspace has one editor per browser origin; other devices use server revisions.
export function acquireWorkspaceSyncLock(scope: string): Promise<(() => void) | null> {
  if (!navigator.locks) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    void navigator.locks
      .request(`personal-hq-sync-v1:${scope}`, { ifAvailable: true }, (lock) => {
        if (!lock) return resolve(null);
        return new Promise<void>((release) => resolve(release));
      })
      .catch(reject);
  });
}
