export const workspaceStorageKey = 'personal-hq-v1';
export const hqBackupFormat = 'matias-hq-backup';
export const hqBackupVersion = 1;

/** The startup caller retains the original text until parsing and validation succeed. */
export function parseStoredWorkspace(saved: string | null): unknown {
  return saved ? JSON.parse(saved) : undefined;
}
export function writeStoredWorkspace(storage: Pick<Storage, 'setItem'>, data: unknown): string {
  const snapshot = JSON.stringify(data);
  storage.setItem(workspaceStorageKey, snapshot);
  return snapshot;
}
export interface ActiveWorkspaceStorage {
  read(): string | null;
  write(data: unknown, options?: { replace?: boolean }): void | Promise<void>;
}
/** Read or commit the v1 slot. Resolve browser storage lazily so access failures stay recoverable. */
export function createWorkspaceStorage(access: () => Pick<Storage, 'getItem' | 'setItem'>) {
  return {
    read: () => access().getItem(workspaceStorageKey),
    write(data: unknown): void {
      writeStoredWorkspace(access(), data);
    },
  };
}
export function serializeHqBackup<T extends { restoreId?: unknown }>(data: T): string {
  const { restoreId, ...content } = data;
  return JSON.stringify({ format: hqBackupFormat, version: hqBackupVersion, data: content });
}
/** Runtime validators and ordered migrations still decide whether this payload is usable. */
export function backupPayload(backup: unknown): unknown {
  const envelope = backup as
    { format?: unknown; version?: unknown; data?: unknown } | null | undefined;
  if (envelope?.format !== hqBackupFormat) return backup;
  return envelope.version === hqBackupVersion ? envelope.data : undefined;
}
