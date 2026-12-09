import { isRecord, RequestError, revision, uuid } from './workspace-account-request.ts';

const batchLimit = 128;
export type RecordAction =
  'records-read' | 'records-save' | 'records-save-batch' | 'records-import';

function cursor(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function validKey(key: unknown): key is string {
  return (
    typeof key === 'string' && key !== '' && !key.includes('\0') && Buffer.byteLength(key) <= 160
  );
}

function batch(value: unknown, allowEmpty: boolean): unknown[] {
  if (!Array.isArray(value) || value.length > batchLimit || (!allowEmpty && !value.length))
    throw new RequestError(400, 'Invalid workspace record batch.');
  return value;
}

function accountChanges(value: unknown, allowEmpty = false) {
  return batch(value, allowEmpty).map((change) => {
    if (
      !isRecord(change) ||
      !validKey(change.key) ||
      !cursor(change.expectedVersion) ||
      (change.value !== null && !isRecord(change.value))
    )
      throw new RequestError(400, 'Invalid workspace record change.');
    return { key: change.key, expectedVersion: change.expectedVersion, value: change.value };
  });
}

export function accountRecordAction(
  body: Record<string, unknown>,
): { path: string; body: object; kind: RecordAction } | undefined {
  switch (body.action) {
    case 'records-read':
      if (
        !cursor(body.cursor) ||
        !revision(body.limit) ||
        body.limit < 1 ||
        body.limit > batchLimit
      )
        throw new RequestError(400, 'Invalid workspace record page.');
      return {
        path: '/rest/v1/rpc/get_hq_workspace_records',
        body: { p_cursor: body.cursor, p_limit: body.limit },
        kind: body.action,
      };
    case 'records-save': {
      if (
        !uuid(body.workspaceId) ||
        !uuid(body.operationId) ||
        (body.expectedCursor !== undefined && !cursor(body.expectedCursor))
      )
        throw new RequestError(400, 'Invalid workspace record save.');
      return {
        path: '/rest/v1/rpc/save_hq_workspace_records',
        body: {
          p_workspace_id: body.workspaceId,
          p_operation_id: body.operationId,
          p_changes: accountChanges(body.changes, body.expectedCursor !== undefined),
          p_expected_cursor: body.expectedCursor,
        },
        kind: body.action,
      };
    }
    case 'records-save-batch': {
      if (
        !uuid(body.workspaceId) ||
        !uuid(body.operationId) ||
        !revision(body.batchIndex) ||
        typeof body.final !== 'boolean' ||
        (body.expectedCursor !== undefined && !cursor(body.expectedCursor))
      )
        throw new RequestError(400, 'Invalid workspace record save batch.');
      return {
        path: '/rest/v1/rpc/save_hq_workspace_record_batch',
        body: {
          p_workspace_id: body.workspaceId,
          p_operation_id: body.operationId,
          p_batch_index: body.batchIndex,
          p_final: body.final,
          p_changes: accountChanges(body.changes),
          p_expected_cursor: body.expectedCursor,
        },
        kind: body.action,
      };
    }
    case 'records-import': {
      if (
        !uuid(body.workspaceId) ||
        !uuid(body.operationId) ||
        !revision(body.legacyRevision) ||
        !revision(body.batchIndex) ||
        typeof body.final !== 'boolean'
      )
        throw new RequestError(400, 'Invalid workspace record import.');
      const records = batch(body.records, true).map((record) => {
        if (!isRecord(record) || !validKey(record.key) || !isRecord(record.value))
          throw new RequestError(400, 'Invalid imported workspace record.');
        return { key: record.key, value: record.value };
      });
      return {
        path: '/rest/v1/rpc/import_hq_workspace_records',
        body: {
          p_workspace_id: body.workspaceId,
          p_legacy_revision: body.legacyRevision,
          p_operation_id: body.operationId,
          p_batch_index: body.batchIndex,
          p_final: body.final,
          p_records: records,
        },
        kind: body.action,
      };
    }
    default:
      return;
  }
}

function resultRecords(value: unknown, allowMissing = false) {
  if (!Array.isArray(value) || value.length > batchLimit)
    throw new RequestError(502, 'HQ received an invalid workspace records response.');
  return value.map((record: unknown) => {
    if (
      !isRecord(record) ||
      !validKey(record.key) ||
      !cursor(record.version) ||
      (!record.version && (!allowMissing || record.value !== null)) ||
      (record.value !== null && !isRecord(record.value))
    )
      throw new RequestError(502, 'HQ received an invalid workspace record.');
    return { key: record.key, version: record.version, value: record.value };
  });
}

export function accountRecordResult(value: unknown, kind: RecordAction) {
  if (isRecord(value)) {
    if (
      kind === 'records-read' &&
      uuid(value.workspaceId) &&
      cursor(value.cursor) &&
      cursor(value.headCursor) &&
      typeof value.hasMore === 'boolean' &&
      (value.migrationRevision === null || revision(value.migrationRevision))
    ) {
      const { workspaceId, cursor, headCursor, hasMore, migrationRevision } = value;
      return {
        workspaceId,
        cursor,
        headCursor,
        hasMore,
        migrationRevision,
        records: resultRecords(value.records),
      };
    }
    if (kind === 'records-save' && (value.status === 'saved' || value.status === 'conflict'))
      return {
        status: value.status,
        records: resultRecords(value.records, value.status === 'conflict'),
      };
    if (kind === 'records-save-batch') {
      if (value.status === 'pending' || value.status === 'conflict')
        return { status: value.status };
      if (value.status === 'saved' && Array.isArray(value.stamps) && value.stamps.length <= 8_192) {
        return {
          status: value.status,
          stamps: value.stamps.map((stamp: unknown) => {
            if (
              !isRecord(stamp) ||
              !validKey(stamp.key) ||
              !cursor(stamp.version) ||
              !stamp.version
            )
              throw new RequestError(502, 'HQ received an invalid workspace save stamp.');
            return { key: stamp.key, version: stamp.version };
          }),
        };
      }
    }
    if (
      kind === 'records-import' &&
      (value.status === 'pending' || value.status === 'ready' || value.status === 'conflict')
    )
      return { status: value.status };
  }
  throw new RequestError(502, 'HQ received an invalid workspace records response.');
}
