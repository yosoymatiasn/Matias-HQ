import { decodeWorkspaceRecords, encodeWorkspaceRecords } from './workspace-record-codec.ts';
import {
  changedNoteText,
  equivalent,
  noteText,
  rebaseRecordValue,
  withNoteText,
} from './workspace-record-merge.ts';
import { SupabaseWorkspaceError } from './supabase-workspace.ts';
import type { RecordPage, RecordReceipt } from './workspace-record-http.ts';
import type {
  LocalWorkspaceRecordEdit,
  RecordCheckpoint,
  RecordMutation,
  RejectedRecordSave,
  SavedWorkspaceEdit,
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
    restoreCursor?: number,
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

function acknowledgedCursor(cursor: number, records: WorkspaceRecord[]) {
  for (const version of records.map((record) => record.version).sort((a, b) => a - b)) {
    if (version > cursor + 1) break;
    if (version === cursor + 1) cursor = version;
  }
  return cursor;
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
  let visibleCursor = initial.cursor;
  let visibleRecords = encodeWorkspaceRecords(visible);
  let visibleVersions = new Map(records.map(({ key, version }) => [key, version]));
  let writes = Promise.resolve();
  let queuedStages = 0;
  let running: Promise<void> | undefined;
  let scheduled: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let waitingForEditor = false;
  let issue: WorkspaceSyncStatus | undefined;
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) listener();
  }

  function status(): WorkspaceSyncStatus {
    if (issue) return issue;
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
    if (closed || scheduled || waitingForEditor || !checkpoint.pending.length) return;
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

  function stage(next: string, replacement?: true) {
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
          previous: visibleRecords.get(key) ?? null,
        }));
      if (changes.length || replacement || issue === 'storage-error') {
        const pending = [...checkpoint.pending];
        const last = pending.at(-1);
        if (changes.length || replacement) {
          // Repeated edits to the same fields can replace the previous unsent operation.
          const sameKeys =
            !replacement &&
            last &&
            !last.replacement &&
            (!checkpoint.conflict || pending.length > 1) &&
            last.changes.length === changes.length &&
            last.changes.every(({ key }) => changes.some((edit) => edit.key === key));
          if (sameKeys && last.operationId !== checkpoint.inFlight) {
            pending.pop();
            const original = new Map(last.changes.map((edit) => [edit.key, edit]));
            for (const edit of changes) {
              const prior = original.get(edit.key);
              if (prior?.previous !== undefined) edit.previous = prior.previous;
            }
          }
          pending.push({
            operationId: crypto.randomUUID(),
            changes,
            ...(replacement
              ? { replacement, restoreCursor: visibleCursor, replacementSnapshot: normalized }
              : {}),
          });
        }
        await commit({ ...checkpoint, pending });
        if (issue === 'storage-error') issue = undefined;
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
    if (submitted.replacement && submitted.restoreCursor === undefined) {
      // A restore queued by an older build has no way to verify an unchanged workspace.
      await serialize(() => commit({ ...checkpoint, conflict: true, inFlight: undefined }));
      return;
    }
    let response: RecordReceipt;
    try {
      response = await client.save(
        checkpoint.workspaceId,
        submitted.operationId,
        submitted.changes,
        submitted.restoreCursor,
      );
    } catch (error) {
      if (!(error instanceof SupabaseWorkspaceError) || ![400, 413].includes(error.status))
        throw error;
      if (closed) return;
      await serialize(() =>
        commit({
          ...checkpoint,
          conflict: true,
          inFlight: undefined,
          rejectedHead: error.status === 413 ? 'too-large' : 'rejected',
        }),
      );
      return;
    }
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
          ...(mutation.restoreCursor !== undefined
            ? {
                restoreCursor: acknowledgedCursor(mutation.restoreCursor, response.records),
              }
            : {}),
          changes: mutation.changes.map((edit) => {
            const row = acknowledged.get(edit.key);
            return row ? { ...edit, expectedVersion: row.version } : edit;
          }),
        }));
      const cursor = acknowledgedCursor(checkpoint.cursor, response.records);
      await commit({ ...checkpoint, cursor, pending, inFlight: undefined }, response.records);
      visibleCursor = acknowledgedCursor(visibleCursor, response.records);
      for (const row of response.records) visibleVersions.set(row.key, row.version);
    });
  }

  function prepareView(
    rows: Map<string, WorkspaceRecord>,
    pending: RecordMutation[],
    cursor: number,
  ) {
    const following = recordsSnapshot(rows.values(), pending);
    const activate = following !== visible ? prepareReceive(following) : undefined;
    return () => {
      if (closed || queuedStages || !canReceive()) return;
      visible = following;
      visibleCursor = cursor;
      visibleRecords = encodeWorkspaceRecords(following);
      visibleVersions = new Map([...rows].map(([key, row]) => [key, row.version]));
      activate?.();
    };
  }

  async function pull() {
    if (checkpoint.pending.length || !canReceive() || queuedStages) return;
    const { cursor, changes } = await collectWorkspaceRecords(
      client,
      checkpoint.workspaceId,
      checkpoint.cursor,
    );
    await serialize(async () => {
      if (closed || queuedStages || checkpoint.pending.length || !canReceive()) return;
      const fresh = changes.filter((row) => (base.get(row.key)?.version ?? 0) < row.version);
      const next = new Map(base);
      for (const row of fresh) next.set(row.key, row);
      const activate = prepareView(next, [], cursor);
      await commit({ ...checkpoint, cursor }, fresh);
      activate();
    });
  }

  async function reconcile() {
    if (!canReceive() || queuedStages) return false;
    const { cursor, changes } = await collectWorkspaceRecords(
      client,
      checkpoint.workspaceId,
      checkpoint.cursor,
    );
    let applied = false;
    await serialize(async () => {
      if (closed || queuedStages || !canReceive()) return;
      const fresh = changes.filter((row) => (base.get(row.key)?.version ?? 0) < row.version);
      const latest = new Map(base);
      for (const row of fresh) latest.set(row.key, row);
      const projected = new Map(latest);
      const pending: RecordMutation[] = [];
      const savedEdits = [...(checkpoint.savedEdits ?? [])];

      const rejectedHead = checkpoint.rejectedHead;
      const rejectedChanges = new Map(
        rejectedHead ? checkpoint.pending[0]?.changes.map((edit) => [edit.key, edit]) : [],
      );
      function saveForReview(mutation: RecordMutation, index: number, reason?: RejectedRecordSave) {
        let backup = mutation.replacementSnapshot ?? visible;
        if (!mutation.replacementSnapshot) {
          try {
            backup = recordsSnapshot(base.values(), checkpoint.pending.slice(0, index + 1));
          } catch {
            // Old queued changes can depend on records already removed from this cache.
          }
        }
        savedEdits.push({ mutation, backup, reason });
      }
      for (const [index, mutation] of checkpoint.pending.entries()) {
        if (mutation.replacement || (index === 0 && rejectedHead)) {
          saveForReview(mutation, index, index === 0 ? rejectedHead : undefined);
          continue;
        }
        const edits: LocalWorkspaceRecordEdit[] = [];
        let safe = true;
        for (const edit of mutation.changes) {
          if (!safe) break;
          const row = projected.get(edit.key);
          const current = row?.value ?? null;
          const version = row?.version ?? 0;
          const prior = base.get(edit.key);
          const original =
            edit.previous !== undefined
              ? edit.previous
              : (prior?.version ?? 0) === edit.expectedVersion
                ? (prior?.value ?? null)
                : undefined;
          const rejected = rejectedChanges.get(edit.key);
          const beforeRejected =
            rejected && equivalent(original, rejected.value) ? rejected.previous : undefined;
          const value =
            original === undefined && version === edit.expectedVersion
              ? edit.value
              : rebaseRecordValue(original, edit.value, current, beforeRejected);
          if (value === undefined) {
            safe = false;
          } else if (!equivalent(value, current)) {
            edits.push({ key: edit.key, value, expectedVersion: version, previous: current });
          }
        }
        // Keep a whole user action together, including dependent task and History records.
        if (!safe) {
          saveForReview(mutation, index);
          continue;
        }
        const candidate = new Map(projected);
        for (const edit of edits)
          candidate.set(edit.key, {
            key: edit.key,
            value: edit.value,
            version: edit.expectedVersion,
          });
        try {
          recordsSnapshot(candidate.values());
        } catch {
          saveForReview(mutation, index);
          continue;
        }
        for (const edit of edits) projected.set(edit.key, candidate.get(edit.key)!);
        if (edits.length)
          pending.push({ ...mutation, operationId: crypto.randomUUID(), changes: edits });
      }

      // Validate the complete projection before updating the durable checkpoint. When an
      // unknown inter-record invariant cannot merge, keep each original action recoverable.
      let activate: () => void;
      try {
        activate = prepareView(latest, pending, cursor);
      } catch {
        activate = prepareView(latest, [], cursor);
        pending.length = 0;
        savedEdits.splice(checkpoint.savedEdits?.length ?? 0);
        for (const [index, mutation] of checkpoint.pending.entries())
          saveForReview(mutation, index, index === 0 ? rejectedHead : undefined);
      }
      await commit(
        {
          ...checkpoint,
          cursor,
          pending,
          conflict: false,
          inFlight: undefined,
          rejectedHead: undefined,
          savedEdits,
        },
        fresh,
      );
      activate();
      applied = true;
    });
    return applied;
  }

  function syncedNote(key: string, field: string) {
    const row = base.get(key);
    const text = noteText(row?.value ?? null, field);
    if (!row || text === undefined) return;
    const pending = checkpoint.pending.some((mutation) =>
      mutation.changes.some((edit) => edit.key === key),
    );
    return { version: row.version, pending, text };
  }

  async function resolveSavedNote(
    operationId: string,
    key: string,
    field: string,
    version: number,
    useDeviceEdit: boolean,
  ) {
    if (closed) return;
    await serialize(async () => {
      if (closed) return;
      const current = checkpoint.savedEdits ?? [];
      if (!current.some(({ mutation }) => mutation.operationId === operationId)) return;
      function draft({ mutation, reason }: SavedWorkspaceEdit) {
        const [edit] = mutation.changes;
        if (reason || mutation.replacement || mutation.changes.length !== 1 || edit.key !== key)
          return;
        return changedNoteText(edit.previous, edit.value, field);
      }
      const matching = current.filter((saved) => draft(saved) !== undefined);
      const latest = matching.at(-1);
      const synced = syncedNote(key, field);
      const text = latest && draft(latest);
      if (
        latest?.mutation.operationId !== operationId ||
        text === undefined ||
        synced?.version !== version
      )
        throw new Error('This note has a newer version. Review it before choosing.');
      if (synced.pending)
        throw new Error('Another edit to this note is still syncing. Try again when it finishes.');
      if (queuedStages || !canReceive()) throw new Error('Finish editing, then try again.');
      const savedEdits = current.filter((saved) => !matching.includes(saved));
      if (!useDeviceEdit || synced.text === text) {
        await commit({ ...checkpoint, savedEdits });
        return;
      }
      const previous = base.get(key)?.value ?? null;
      const value = withNoteText(previous, field, text);
      if (!value) throw new Error('The saved edit is still available in Workspace sync.');
      const pending = [
        ...checkpoint.pending,
        {
          operationId: crypto.randomUUID(),
          changes: [{ key, value, previous, expectedVersion: version }],
        },
      ];
      const activate = prepareView(base, pending, checkpoint.cursor);
      await commit({ ...checkpoint, pending, savedEdits });
      activate();
    });
    notify();
    schedule();
  }

  function sync() {
    if (running) return running;
    if (closed || !canSync() || issue === 'sign-in' || issue === 'storage-error')
      return Promise.resolve();
    running = (async () => {
      await writes;
      issue = undefined;
      waitingForEditor = false;
      for (let sent = 0; sent < 20 && !closed; sent++) {
        if (checkpoint.conflict && !(await reconcile())) {
          waitingForEditor = true;
          return;
        }
        const next = checkpoint.pending[0];
        if (!next) break;
        await push();
        if (!checkpoint.conflict && checkpoint.pending[0]?.operationId === next.operationId) break;
      }
      if (!closed && !checkpoint.conflict) await pull();
    })()
      .catch((error: unknown) => {
        if (issue === 'storage-error') return;
        if (error instanceof SupabaseWorkspaceError && [401, 409].includes(error.status)) {
          issue = 'sign-in';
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
    stageReplacement: (next: string) => stage(next, true),
    sync,
    savedEdits: () => checkpoint.savedEdits,
    syncedNote,
    resolveSavedNote,
    recovered: () => checkpoint.recovered,
    rejected: () => undefined,
    close() {
      closed = true;
      clearTimeout(scheduled);
      return writes;
    },
  };
}
