import { recordBatchSize, workspaceRecordHttp } from './workspace-record-http.ts';
import { workspaceRecordMedia } from './workspace-record-media.ts';
import { encodeWorkspaceRecords } from './workspace-record-codec.ts';
import { SupabaseWorkspaceError } from './supabase-workspace.ts';
import type { WorkspaceRecordEdit } from './workspace-record-store.ts';
import { accountWorkspaceSnapshot } from './workspace-record-session.ts';
import type { WorkspaceRecordTransport } from './workspace-record-session.ts';

const batchBytes = 3_000_000;

export function workspaceRecordBatches<T extends object>(entries: T[]): T[][] {
  const batches: T[][] = [];
  let batch: T[] = [];
  let size = 2;
  for (const entry of entries) {
    const bytes = new TextEncoder().encode(JSON.stringify(entry)).byteLength + 1;
    if (bytes >= batchBytes) throw new SupabaseWorkspaceError(413);
    if (size + bytes > batchBytes || batch.length === recordBatchSize) {
      batches.push(batch);
      batch = [];
      size = 2;
    }
    batch.push(entry);
    size += bytes;
  }
  if (batch.length || !batches.length) batches.push(batch);
  return batches;
}

export function workspaceRecordsClient(ownerId: string) {
  const http = workspaceRecordHttp(ownerId);
  const media = workspaceRecordMedia(http);
  const client: WorkspaceRecordTransport & {
    migrate(workspaceId: string, legacyRevision: number, snapshot: string): Promise<void>;
  } = {
    async pull(cursor, limit) {
      const page = await http.pull(cursor, limit);
      const records = [];
      for (const record of page.records) {
        records.push({ ...record, value: record.value && (await media.unpack(record.value)) });
      }
      return { ...page, records };
    },
    async save(workspaceId, operationId, changes, restoreCursor) {
      const packed: WorkspaceRecordEdit[] = [];
      for (const { key, expectedVersion, value } of changes)
        packed.push({ key, expectedVersion, value: value && (await media.pack(value)) });
      const batches = workspaceRecordBatches(packed);
      if (batches.length === 1) {
        const receipt = await http.save(workspaceId, operationId, packed, restoreCursor);
        if (receipt.status === 'conflict') return { status: 'conflict', records: [] };
        const values = new Map(changes.map(({ key, value }) => [key, value]));
        return {
          status: 'saved',
          records: receipt.records.map(({ key, version }) => ({
            key,
            version,
            value: values.get(key)!,
          })),
        };
      }
      for (const [batchIndex, batch] of batches.entries()) {
        const final = batchIndex === batches.length - 1;
        const receipt = await http.stageSave(
          workspaceId,
          operationId,
          batchIndex,
          final,
          batch,
          restoreCursor,
        );
        if (receipt.status === 'conflict') return { status: 'conflict', records: [] };
        if (!final) continue;
        if (receipt.status !== 'saved') throw new Error('HQ could not confirm the staged save.');
        const values = new Map(changes.map(({ key, value }) => [key, value]));
        if (
          receipt.stamps.length !== values.size ||
          receipt.stamps.some(({ key }) => !values.has(key))
        )
          throw new Error('HQ received an incomplete staged save receipt.');
        return {
          status: 'saved',
          records: receipt.stamps.map(({ key, version }) => ({
            key,
            version,
            value: values.get(key)!,
          })),
        };
      }
      throw new Error('HQ could not finish the staged save.');
    },
    async migrate(workspaceId, legacyRevision, snapshot) {
      const entries = [];
      for (const [key, value] of encodeWorkspaceRecords(accountWorkspaceSnapshot(snapshot)))
        entries.push({ key, value: await media.pack(value) });
      const operationId = crypto.randomUUID();
      const batches = workspaceRecordBatches(entries);
      for (const [batchIndex, records] of batches.entries()) {
        const final = batchIndex === batches.length - 1;
        const status = await http.importBatch({
          workspaceId,
          legacyRevision,
          operationId,
          batchIndex,
          final,
          records,
        });
        if (status === 'conflict')
          throw new Error('The original workspace changed. Reload HQ to retry safely.');
        if (status === 'ready') return;
      }
      throw new Error('HQ could not finish preparing the workspace.');
    },
  };
  return client;
}
