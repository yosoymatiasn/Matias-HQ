import { SupabaseWorkspaceError } from './supabase-workspace.ts';
import type { WorkspaceRecord, WorkspaceRecordEdit } from './workspace-record-store.ts';

export const recordBatchSize = 128;

export interface RecordPage {
  workspaceId: string;
  cursor: number;
  headCursor: number;
  hasMore: boolean;
  migrationRevision: number | null;
  records: WorkspaceRecord[];
}

export interface RecordReceipt {
  status: 'saved' | 'conflict';
  records: WorkspaceRecord[];
}

export interface ImportBatch {
  workspaceId: string;
  legacyRevision: number;
  operationId: string;
  batchIndex: number;
  final: boolean;
  records: { key: string; value: object }[];
}

async function request(action: string, ownerId: string, fields: object): Promise<Response> {
  const response = await fetch('/api/workspace-account', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ownerId, ...fields }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!response.ok) throw new SupabaseWorkspaceError(response.status);
  return response;
}

function safeVersion(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function parseRecords(value: unknown): WorkspaceRecord[] {
  if (!Array.isArray(value) || value.length > recordBatchSize)
    throw new Error('HQ received invalid sync records.');
  const seen = new Set<string>();
  for (const entry of value) {
    if (
      !entry ||
      typeof entry.key !== 'string' ||
      !entry.key ||
      seen.has(entry.key) ||
      !safeVersion(entry.version) ||
      (entry.value !== null && (typeof entry.value !== 'object' || Array.isArray(entry.value)))
    )
      throw new Error('HQ received an invalid sync record.');
    seen.add(entry.key);
  }
  return value;
}

export function workspaceRecordHttp(ownerId: string) {
  return {
    async pull(cursor: number, limit = recordBatchSize): Promise<RecordPage> {
      const body = await (await request('records-read', ownerId, { cursor, limit })).json();
      if (
        typeof body?.workspaceId !== 'string' ||
        !safeVersion(body.cursor) ||
        body.cursor < cursor ||
        !safeVersion(body.headCursor) ||
        typeof body.hasMore !== 'boolean' ||
        (body.hasMore && body.cursor === cursor) ||
        (body.migrationRevision !== null && !safeVersion(body.migrationRevision))
      )
        throw new Error('HQ received an invalid workspace cursor.');
      const records = parseRecords(body.records);
      if (records.some((record) => record.version <= cursor || record.version > body.cursor))
        throw new Error('HQ received records outside the workspace cursor.');
      return { ...body, records };
    },
    async save(
      workspaceId: string,
      operationId: string,
      changes: WorkspaceRecordEdit[],
      expectedCursor?: number,
    ): Promise<RecordReceipt> {
      const body = await (
        await request('records-save', ownerId, {
          workspaceId,
          operationId,
          changes,
          expectedCursor,
        })
      ).json();
      if (!['saved', 'conflict'].includes(body?.status))
        throw new Error('HQ received an invalid save receipt.');
      const records = parseRecords(body.records);
      const keys = new Set(records.map(({ key }) => key));
      if (
        body.status === 'saved' &&
        (keys.size !== changes.length || changes.some(({ key }) => !keys.has(key)))
      )
        throw new Error('HQ received an incomplete save receipt.');
      return { status: body.status, records };
    },
    async stageSave(
      workspaceId: string,
      operationId: string,
      batchIndex: number,
      final: boolean,
      changes: WorkspaceRecordEdit[],
      expectedCursor?: number,
    ): Promise<
      | { status: 'pending' | 'conflict' }
      | { status: 'saved'; stamps: { key: string; version: number }[] }
    > {
      const body = await (
        await request('records-save-batch', ownerId, {
          workspaceId,
          operationId,
          batchIndex,
          final,
          changes,
          expectedCursor,
        })
      ).json();
      if (body?.status === 'pending' || body?.status === 'conflict') return { status: body.status };
      if (
        body?.status !== 'saved' ||
        !Array.isArray(body.stamps) ||
        new Set(body.stamps.map((stamp: { key?: unknown }) => stamp?.key)).size !==
          body.stamps.length ||
        body.stamps.some(
          (stamp: { key?: unknown; version?: unknown }) =>
            typeof stamp?.key !== 'string' || !safeVersion(stamp.version) || stamp.version === 0,
        )
      )
        throw new Error('HQ received an invalid staged save receipt.');
      return { status: 'saved', stamps: body.stamps };
    },
    async importBatch(batch: ImportBatch): Promise<'pending' | 'ready' | 'conflict'> {
      const body = await (await request('records-import', ownerId, batch)).json();
      if (!['pending', 'ready', 'conflict'].includes(body?.status))
        throw new Error('HQ received an invalid migration receipt.');
      return body.status;
    },
    async putMedia(hash: string, dataUrl: string) {
      const body = await (await request('media-put', ownerId, { hash, dataUrl })).json();
      if (body?.hash !== hash) throw new Error('HQ received an invalid media receipt.');
    },
    async getMedia(hash: string) {
      const response = await request('media-get', ownerId, { hash });
      if (response.headers.get('Content-Type')?.split(';')[0] !== 'image/jpeg')
        throw new Error('HQ received an invalid image.');
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}
