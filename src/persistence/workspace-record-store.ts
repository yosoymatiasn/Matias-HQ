export interface WorkspaceRecord {
  key: string;
  version: number;
  value: object | null;
}

export interface WorkspaceRecordEdit {
  key: string;
  expectedVersion: number;
  value: object | null;
}

export interface LocalWorkspaceRecordEdit extends WorkspaceRecordEdit {
  previous?: object | null;
}

export interface RecordMutation {
  operationId: string;
  changes: LocalWorkspaceRecordEdit[];
  replacement?: true;
  restoreCursor?: number;
  replacementSnapshot?: string;
}

export type RejectedRecordSave = 'too-large' | 'rejected';

export interface SavedWorkspaceEdit {
  mutation: RecordMutation;
  backup: string;
  reason?: RejectedRecordSave;
}

export interface RecordCheckpoint {
  workspaceId: string;
  cursor: number;
  pending: RecordMutation[];
  inFlight?: string;
  conflict?: boolean;
  rejectedHead?: RejectedRecordSave;
  recovered?: string;
  savedEdits?: SavedWorkspaceEdit[];
}

export interface WorkspaceRecordStore {
  load(): Promise<{ checkpoint: RecordCheckpoint | undefined; records: WorkspaceRecord[] }>;
  write(checkpoint: RecordCheckpoint, records: WorkspaceRecord[]): Promise<void>;
}

export function openWorkspaceRecordStore(ownerId: string): Promise<WorkspaceRecordStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('personal-hq-records:' + ownerId, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('records', { keyPath: 'key' });
      request.result.createObjectStore('checkpoints');
    };
    request.onblocked = () => reject(new Error('Close the other HQ tabs, then reload.'));
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      const stores = ['records', 'checkpoints'];
      resolve({
        load: () =>
          new Promise((success, failure) => {
            const transaction = database.transaction(stores);
            const rows = transaction.objectStore('records').getAll();
            const checkpoint = transaction.objectStore('checkpoints').get('current');
            transaction.oncomplete = () =>
              success({ records: rows.result, checkpoint: checkpoint.result });
            transaction.onabort = () => failure(transaction.error);
          }),
        write: (checkpoint, records) =>
          new Promise((success, failure) => {
            const transaction = database.transaction(stores, 'readwrite', { durability: 'strict' });
            transaction.oncomplete = () => success();
            transaction.onabort = () => failure(transaction.error);
            const rows = transaction.objectStore('records');
            for (const record of records) rows.put(record);
            transaction.objectStore('checkpoints').put(checkpoint, 'current');
          }),
      });
    };
  });
}
