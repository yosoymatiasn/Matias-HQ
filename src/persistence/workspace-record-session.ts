import { decodeWorkspaceRecords, encodeWorkspaceRecords } from './workspace-record-codec.ts';
import { SupabaseWorkspaceError } from './supabase-workspace.ts';
import type { RecordPage, RecordReceipt } from './workspace-record-http.ts';
import type {
  RecordCheckpoint,
  RecordMutation,
  WorkspaceRecord,
  WorkspaceRecordEdit,
  WorkspaceRecordStore,
} from './workspace-record-store.ts';
import type { WorkspaceSyncStatus } from './workspace-sync-session.ts';

export interface WorkspaceRecordTransport {
  pull(cursor: number, limit?: number): Promise<RecordPage>;
  save(
    workspaceId: string,
    operationId: string,
    changes: WorkspaceRecordEdit[],
  ): Promise<RecordReceipt>;
}

// Render and restore guards belong to the current device, not to a synced record.
export function accountWorkspaceSnapshot(snapshot: string): string {
  const data = JSON.parse(snapshot);
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new Error('HQ could not read this workspace.');
  if (!Object.hasOwn(data, 'restoreId')) return snapshot;
  delete data.restoreId;
  return JSON.stringify(data);
}

export function recordsSnapshot(
  records: Iterable<WorkspaceRecord>,
  pending: RecordMutation[] = [],
) {
  const values = new Map<string, object>();
  for (const { key, value } of [...records, ...pending.flatMap((mutation) => mutation.changes)]) {
    if (value === null) values.delete(key);
    else values.set(key, value);
  }
  return decodeWorkspaceRecords(values);
}

export async function collectWorkspaceRecords(
  client: Pick<WorkspaceRecordTransport, 'pull'>,
  workspaceId: string,
  cursor: number,
) {
  const changes = new Map<string, WorkspaceRecord>();
  for (;;) {
    const page = await client.pull(cursor);
    if (
      page.workspaceId !== workspaceId ||
      page.migrationRevision !== null ||
      page.headCursor < cursor ||
      page.cursor < cursor ||
      (page.hasMore && page.cursor === cursor)
    )
      throw new Error('HQ could not verify the workspace.');
    for (const row of page.records) changes.set(row.key, row);
    cursor = page.cursor;
    if (!page.hasMore) return { cursor, changes: [...changes.values()] };
  }
}

function equivalent(left: object | null | undefined, right: object | null | undefined) {
  const normalize = (value: object | null | undefined) =>
    JSON.stringify(value ?? null, (_key, data) =>
      data && typeof data === 'object' && !Array.isArray(data)
        ? Object.fromEntries(
            Object.keys(data)
              .sort()
              .map((key) => [key, data[key]]),
          )
        : data,
    );
  return left === right || normalize(left) === normalize(right);
}

export type WorkspaceRecordSession = ReturnType<typeof createWorkspaceRecordSession>;

export function createWorkspaceRecordSession({
  initial,
  records,
  store,
  client,
  canReceive,
  prepareReceive,
  canSync = () => navigator.onLine,
}: {
  initial: RecordCheckpoint;
  records: WorkspaceRecord[];
  store: WorkspaceRecordStore;
  client: WorkspaceRecordTransport;
  canReceive(): boolean;
  prepareReceive(snapshot: string): () => void;
  canSync?(): boolean;
}) {
  let checkpoint = initial;
  let base = new Map(records.map((record) => [record.key, record]));
  let visible = recordsSnapshot(records, checkpoint.pending);
  let visibleRecords = encodeWorkspaceRecords(visible);
  let visibleVersions = new Map(records.map(({ key, version }) => [key, version]));
  let writes = Promise.resolve();
  let queuedStages = 0;
  let running: Promise<void> | undefined;
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let issue: WorkspaceSyncStatus | undefined;
  let rejected: { snapshot: string; reason: 'too-large' | 'rejected' } | undefined;
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  function status(): WorkspaceSyncStatus {
    if (issue) return issue;
    if (checkpoint.conflict) return 'conflict';
    if (queuedStages) return 'saving';
    if (!canSync()) return 'offline';
    return checkpoint.pending.length ? 'pending' : 'synced';
  }

  function serialize(work: () => Promise<void>) {
    const result = writes.then(work);
    writes = result.catch(() => {});
    return result;
  }

  function schedule() {
    if (closed || scheduled || checkpoint.conflict || !checkpoint.pending.length) return;
    scheduled = setTimeout(() => {
      scheduled = undefined;
      void sync();
    }, 350);
  }

  async function commit(next: RecordCheckpoint, rows: WorkspaceRecord[] = []) {
    try {
      await store.write(next, rows);
    } catch (error) {
      issue = 'storage-error';
      throw error;
    }
    checkpoint = next;
    for (const row of rows) base.set(row.key, row);
  }

  function stage(next: string) {
    if (closed) return Promise.reject(new Error('The sync session ended.'));
    queuedStages++;
    notify();
    return serialize(async () => {
      const normalized = accountWorkspaceSnapshot(next);
      const snapshot = encodeWorkspaceRecords(normalized);
      const keys = new Set([...visibleRecords.keys(), ...snapshot.keys()]);
      const changes = [...keys]
        .filter((key) => !equivalent(visibleRecords.get(key), snapshot.get(key)))
        .map((key) => ({
          key,
          value: snapshot.get(key) ?? null,
          expectedVersion: visibleVersions.get(key) ?? 0,
        }));
      if (changes.length || issue === 'storage-error') {
        const pending = [...checkpoint.pending];
        const last = pending.at(-1);
        if (changes.length) {
          // Repeated edits to the same fields can replace the previous unsent operation.
          const sameKeys =
            last &&
            last.changes.length === changes.length &&
            last.changes.every(({ key }) => changes.some((edit) => edit.key === key));
          if (sameKeys && last.operationId !== checkpoint.inFlight) pending.pop();
          pending.push({ operationId: crypto.randomUUID(), changes });
        }
        await commit({ ...checkpoint, pending });
        if (issue === 'storage-error' || issue === 'upload-rejected') issue = undefined;
        rejected = undefined;
      }
      visibleRecords = snapshot;
      visible = normalized;
    }).finally(() => {
      queuedStages--;
      notify();
      schedule();
    });
  }

  async function push() {
    await serialize(async () => {
      if (checkpoint.inFlight || !checkpoint.pending.length || queuedStages) return;
      await commit({ ...checkpoint, inFlight: checkpoint.pending[0].operationId });
    });
    const submitted = checkpoint.pending.find(
      ({ operationId }) => operationId === checkpoint.inFlight,
    );
    if (!submitted || closed) return;
    const response = await client.save(
      checkpoint.workspaceId,
      submitted.operationId,
      submitted.changes,
    );
    if (closed) return;
    await serialize(async () => {
      if (response.status === 'conflict') {
        await commit({ ...checkpoint, conflict: true, inFlight: undefined });
        return;
      }
      const acknowledged = new Map(response.records.map((row) => [row.key, row]));
      const pending = checkpoint.pending
        .filter(({ operationId }) => operationId !== submitted.operationId)
        .map((mutation) => ({
          ...mutation,
          changes: mutation.changes.map((edit) => {
            const row = acknowledged.get(edit.key);
            return row ? { ...edit, expectedVersion: row.version } : edit;
          }),
        }));
      await commit({ ...checkpoint, pending, inFlight: undefined }, response.records);
      for (const row of response.records) visibleVersions.set(row.key, row.version);
    });
  }

  async function pull(recover = false) {
    if (!recover && (checkpoint.pending.length || !canReceive() || queuedStages)) return;
    const { cursor, changes } = await collectWorkspaceRecords(
      client,
      checkpoint.workspaceId,
      checkpoint.cursor,
    );
    await serialize(async () => {
      if (closed || queuedStages || (!recover && (checkpoint.pending.length || !canReceive())))
        return;
      const fresh = changes.filter((row) => (base.get(row.key)?.version ?? 0) < row.version);
      const next = new Map(base);
      for (const row of fresh) next.set(row.key, row);
      const following = recordsSnapshot(next.values());
      const activate = recover || following !== visible ? prepareReceive(following) : undefined;
      await commit(
        {
          ...checkpoint,
          cursor,
          ...(recover
            ? { recovered: visible, pending: [], inFlight: undefined, conflict: false }
            : {}),
        },
        fresh,
      );
      if (!closed && !queuedStages && (recover || canReceive())) {
        visible = following;
        visibleRecords = encodeWorkspaceRecords(following);
        visibleVersions = new Map([...next].map(([key, row]) => [key, row.version]));
        activate?.();
      }
    });
  }

  function sync() {
    if (running) return running;
    if (
      closed ||
      !canSync() ||
      checkpoint.conflict ||
      issue === 'sign-in' ||
      issue === 'storage-error'
    )
      return Promise.resolve();
    running = (async () => {
      await writes;
      issue = undefined;
      for (let sent = 0; sent < 20 && !closed && !checkpoint.conflict; sent++) {
        const next = checkpoint.pending[0];
        if (!next) break;
        await push();
        if (checkpoint.pending[0]?.operationId === next.operationId) break;
      }
      if (!closed && !checkpoint.conflict) await pull();
    })()
      .catch((error: unknown) => {
        if (issue === 'storage-error') return;
        if (error instanceof SupabaseWorkspaceError && [401, 409].includes(error.status)) {
          issue = 'sign-in';
        } else if (error instanceof SupabaseWorkspaceError && [400, 413].includes(error.status)) {
          issue = 'upload-rejected';
          rejected = { snapshot: visible, reason: error.status === 413 ? 'too-large' : 'rejected' };
        } else if (
          error instanceof SupabaseWorkspaceError &&
          error.status < 500 &&
          error.status !== 429
        ) {
          issue = 'invalid';
        } else {
          issue = 'offline';
        }
      })
      .finally(() => {
        running = undefined;
        notify();
        if (!issue) schedule();
      });
    return running;
  }

  return {
    read: () => visible,
    status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    needsLocalSave: () => issue === 'storage-error',
    stage,
    stageReplacement: stage,
    sync,
    async useLatest() {
      await running;
      if (!checkpoint.conflict) return;
      await pull(true);
      issue = undefined;
      notify();
    },
    recovered: () => checkpoint.recovered,
    rejected: () => rejected,
    close() {
      closed = true;
      clearTimeout(scheduled);
      return writes;
    },
  };
}
