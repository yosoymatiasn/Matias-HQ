export const workspaceStorageKey = 'personal-hq-v1';
export const hqBackupFormat = 'matias-hq-backup';
export const hqBackupVersion = 1;

/** Parsing and writes deliberately throw: startup, ordinary saves and restore have different recovery rules. */
export function readStoredWorkspace(storage: Pick<Storage, 'getItem'>): unknown {
  const saved = storage.getItem(workspaceStorageKey);
  return saved ? JSON.parse(saved) : undefined;
}
export function writeStoredWorkspace(storage: Pick<Storage, 'setItem'>, data: unknown): void {
  storage.setItem(workspaceStorageKey, JSON.stringify(data));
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
