import { mergeWorkspaceTaskAdditions } from './workspace-task-merge.ts';
import { SupabaseWorkspaceError } from './supabase-workspace.ts';
import type {
  CloudWorkspace,
  SupabaseWorkspaceSession,
  createSupabaseWorkspaceClient,
} from './supabase-workspace';
import type { WorkspaceSyncRecord, WorkspaceSyncStore } from './workspace-sync-store';

export type WorkspaceSyncClient = ReturnType<typeof createSupabaseWorkspaceClient>;
export type WorkspaceSyncStatus =
  | 'synced'
  | 'saving'
  | 'pending'
  | 'offline'
  | 'conflict'
  | 'sign-in'
  | 'storage-error'
  | 'invalid';

interface WorkspaceSyncOptions {
  client: WorkspaceSyncClient;
  store: WorkspaceSyncStore;
  initial: WorkspaceSyncRecord;
  canReceive(): boolean;
  receive(snapshot: string): void;
  prepareReceive(snapshot: string): () => void;
}

export function deviceSnapshot(record: WorkspaceSyncRecord) {
  return record.draft ?? record.inFlight?.snapshot ?? record.confirmed;
}

function hasPending(record: WorkspaceSyncRecord) {
  return Boolean(record.draft || record.inFlight);
}

export function validatedCloudSnapshot(head: CloudWorkspace, workspaceId: string): string {
  if (head.workspaceId !== workspaceId || head.schemaVersion !== 1 || head.snapshot === null)
    throw new Error('HQ could not open the synced workspace.');
  return head.snapshot;
}

export function createWorkspaceSyncSession({
  client,
  store,
  initial,
  canReceive,
  receive,
  prepareReceive,
}: WorkspaceSyncOptions) {
  let record = initial;
  let queuedWrites = Promise.resolve();
  let latestWrite = queuedWrites;
  let writeCount = 0;
  let deferredWrites = 0;
  let replacementWrite: Promise<void> | undefined;
  let storageError = false;
  let pullStorageError = false;
  let pendingPull: { revision: number; activate(): void } | undefined;
  let connection: 'offline' | 'invalid' | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;
  let running: Promise<void> | undefined;
  let closed = false;
  let waitingForEditor = false;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());

  function status(): WorkspaceSyncStatus {
    if (storageError) return 'storage-error';
    if (!record.session) return 'sign-in';
    if (record.conflict) return 'conflict';
    if (pullStorageError) return 'storage-error';
    if (writeCount) return 'saving';
    if (connection) return connection;
    return hasPending(record) ? 'pending' : 'synced';
  }

  function persist(
    update: (current: WorkspaceSyncRecord) => WorkspaceSyncRecord,
    { durable = false, replacement = durable }: { durable?: boolean; replacement?: boolean } = {},
  ) {
    // A replacement is invisible until committed. Updates already awaiting a network response
    // must derive their records after the replacement settles, so they cannot publish it early.
    const defer = durable || deferredWrites > 0;
    const optimistic = defer ? undefined : update(record);
    if (optimistic) record = optimistic;
    if (defer) deferredWrites++;
    writeCount++;
    const written = queuedWrites.then(async () => {
      try {
        const next = optimistic ?? update(record);
        if (!durable && !optimistic) {
          record = next;
          latestWrite = written;
        }
        await store.write(next);
        if (durable) {
          record = next;
          latestWrite = written;
        }
        storageError = false;
      } catch (error) {
        if (!durable) storageError = true;
        throw error;
      } finally {
        if (defer) deferredWrites--;
        writeCount--;
        notify();
      }
    });
    if (optimistic) latestWrite = written;
    queuedWrites = written.catch(() => {});
    if (replacement) {
      replacementWrite = written;
      const clearReplacement = () => {
        if (replacementWrite === written) replacementWrite = undefined;
      };
      void written.then(clearReplacement, clearReplacement);
    }
    notify();
    return written;
  }

  function schedule(delay = 350) {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(() => void sync(), delay);
  }

  function scheduleAfterWrite(saved: Promise<void>) {
    void saved.then(
      () => schedule(),
      () => {},
    );
    return saved;
  }

  function stage(snapshot: string): Promise<void> {
    if (closed) return Promise.reject(new Error('The sync session ended.'));
    // A timer may flush an edit from the still-visible workspace while a backup is being saved.
    // Retry that edit only if the replacement failed and the original workspace stays active.
    if (replacementWrite)
      return replacementWrite.then(
        () => {},
        () => stage(snapshot),
      );
    const unapplied = pendingPull;
    if (unapplied) pendingPull = undefined;
    if (!unapplied && !storageError && !deferredWrites && deviceSnapshot(record) === snapshot)
      return latestWrite;
    return scheduleAfterWrite(
      persist((current) => ({
        ...current,
        draft: snapshot,
        // The edit was made on the earlier visible revision. Keep it for conflict review.
        conflict: current.conflict || (unapplied && current.revision === unapplied.revision),
      })),
    );
  }

  async function withAccessToken(action: (token: string) => Promise<void>) {
    const session = record.session;
    if (!session || closed) return;
    const refresh = async () => {
      let renewed;
      try {
        renewed = await client.refreshSession(session.refreshToken);
      } catch (error) {
        if (error instanceof SupabaseWorkspaceError && [400, 401, 403].includes(error.status)) {
          if (!closed) await persist((current) => ({ ...current, session: null }));
          return;
        }
        throw error;
      }
      if (closed) return;
      if (renewed.userId !== record.ownerId) {
        await persist((current) => ({ ...current, session: null }));
        return;
      }
      await persist((current) => ({ ...current, session: renewed }));
      if (!closed) await action(renewed.accessToken);
    };
    if (session.expiresAt <= Date.now() / 1000 + 20) {
      await refresh();
      return;
    }
    try {
      await action(session.accessToken);
    } catch (error) {
      if (!(error instanceof SupabaseWorkspaceError && error.status === 401)) throw error;
      await refresh();
    }
  }

  async function resolveSaveConflict(token: string) {
    const head = await client.read(token);
    if (replacementWrite) await queuedWrites;
    if (closed || storageError) return;
    const { snapshot } = head;
    const merged =
      head.workspaceId === record.workspaceId &&
      head.schemaVersion === 1 &&
      head.revision > record.revision &&
      snapshot !== null
        ? mergeWorkspaceTaskAdditions(record.confirmed, deviceSnapshot(record), snapshot)
        : undefined;
    if (!merged || snapshot === null) {
      await persist((current) => ({ ...current, conflict: true }));
      return;
    }
    if (!canReceive()) {
      waitingForEditor = true;
      return;
    }
    try {
      receive(merged);
    } catch {
      await persist((current) => ({ ...current, conflict: true }));
      return;
    }
    await persist((current) => ({
      ...current,
      revision: head.revision,
      confirmed: snapshot,
      inFlight: undefined,
      draft: merged,
    }));
  }

  async function send(token: string) {
    if (waitingForEditor && !canReceive()) return;
    waitingForEditor = false;
    while (!closed && !storageError && hasPending(record) && !record.conflict) {
      if (!record.inFlight) {
        await persist((current) => ({
          ...current,
          draft: undefined,
          inFlight: {
            workspaceId: current.workspaceId,
            schemaVersion: 1,
            expectedRevision: current.revision,
            operationId: crypto.randomUUID(),
            snapshot: current.draft!,
          },
        }));
      }
      if (closed) return;
      const write = record.inFlight!;
      const result = await client.save(token, write);
      if (closed) return;
      if (result.status === 'conflict') {
        await resolveSaveConflict(token);
        return;
      }
      if (result.revision !== write.expectedRevision + 1) {
        connection = 'invalid';
        return;
      }
      await persist((current) => ({
        ...current,
        revision: result.revision,
        confirmed: write.snapshot,
        inFlight: undefined,
      }));
    }
  }

  async function pull(token: string) {
    if (closed || replacementWrite || hasPending(record) || record.conflict || !canReceive())
      return;
    if (pendingPull) {
      const { activate } = pendingPull;
      pendingPull = undefined;
      activate();
    }
    const revision = record.revision;
    const head = await client.read(token, revision);
    if (
      closed ||
      replacementWrite ||
      hasPending(record) ||
      record.revision !== revision ||
      !canReceive()
    )
      return;
    if (
      head.workspaceId !== record.workspaceId ||
      head.schemaVersion !== 1 ||
      head.revision < revision
    ) {
      connection = 'invalid';
      return;
    }
    if (head.revision === revision) {
      pullStorageError = false;
      return;
    }
    let snapshot;
    let activate;
    try {
      snapshot = validatedCloudSnapshot(head, record.workspaceId);
      activate = prepareReceive(snapshot);
    } catch {
      connection = 'invalid';
      return;
    }
    const incoming = { revision: head.revision, activate };
    pendingPull = incoming;
    try {
      await persist((current) => ({ ...current, revision: head.revision, confirmed: snapshot }), {
        durable: true,
        replacement: false,
      });
      pullStorageError = false;
    } catch {
      if (pendingPull === incoming) pendingPull = undefined;
      pullStorageError = true;
      return;
    }
    if (pendingPull === incoming && !closed && !replacementWrite && canReceive()) {
      pendingPull = undefined;
      activate();
    }
  }

  function sync() {
    if (running) return running;
    clearTimeout(timer);
    running = (async () => {
      await queuedWrites;
      if (closed || storageError || !record.session || record.conflict) return;
      connection = undefined;
      await withAccessToken(async (token) => {
        await send(token);
        if (!connection) await pull(token);
      });
      failures = 0;
    })()
      .catch((error: unknown) => {
        if (closed || storageError) return;
        if (error instanceof SupabaseWorkspaceError && error.status >= 400 && error.status < 500) {
          connection = 'invalid';
        } else {
          connection = 'offline';
          if (hasPending(record)) schedule(Math.min(30_000, 1000 * 2 ** Math.min(++failures, 5)));
        }
      })
      .finally(() => {
        running = undefined;
        notify();
        if (
          !closed &&
          !storageError &&
          !record.conflict &&
          !connection &&
          record.session &&
          hasPending(record)
        )
          schedule();
      });
    return running;
  }

  return {
    read: () => deviceSnapshot(record),
    status,
    needsLocalSave: () => storageError,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stage,
    stageReplacement(snapshot: string) {
      if (closed) return Promise.reject(new Error('The sync session ended.'));
      if (replacementWrite)
        return Promise.reject(new Error('A workspace replacement is already being saved.'));
      const unapplied = pendingPull;
      return scheduleAfterWrite(
        persist((current) => ({ ...current, draft: snapshot }), { durable: true }),
      ).then(() => {
        if (pendingPull === unapplied) pendingPull = undefined;
      });
    },
    sync,
    async setPassword(password: string) {
      if (running) await running;
      let saved = false;
      const update = withAccessToken(async (token) => {
        await client.setPassword(token, password);
        saved = true;
      });
      running = update.catch(() => {});
      try {
        await update;
        if (!saved) throw new Error('Sign in again to set a password.');
      } finally {
        running = undefined;
        schedule(0);
      }
    },
    async authorize(session: SupabaseWorkspaceSession) {
      if (session.userId !== record.ownerId)
        throw new Error('Sign in with the workspace owner’s account.');
      await persist((current) => ({ ...current, session }));
      schedule(0);
    },
    async useLatest() {
      if (!record.conflict || !record.session) return;
      await withAccessToken(async (token) => {
        const head = await client.read(token);
        if (closed || !record.conflict) return;
        if (replacementWrite) throw new Error('A workspace replacement is already being saved.');
        const snapshot = validatedCloudSnapshot(head, record.workspaceId);
        if (head.revision < record.revision)
          throw new Error('HQ could not open the synced workspace.');
        const activate = prepareReceive(snapshot);
        await persist(
          (current) => ({
            ...current,
            revision: head.revision,
            confirmed: snapshot,
            draft: undefined,
            inFlight: undefined,
            conflict: false,
            recovered: deviceSnapshot(current),
          }),
          { durable: true },
        );
        if (!closed) activate();
      });
    },
    recovered: () => record.recovered,
    close() {
      closed = true;
      clearTimeout(timer);
      return queuedWrites;
    },
    async signOut() {
      closed = true;
      clearTimeout(timer);
      let previous = record;
      try {
        await persist((current) => {
          previous = current;
          return { ...current, enabled: false, session: null };
        });
      } catch (error) {
        record = previous;
        closed = false;
        notify();
        throw error;
      }
      if (previous.session) await client.signOut(previous.session.accessToken).catch(() => {});
    },
  };
}

export type WorkspaceSyncSession = ReturnType<typeof createWorkspaceSyncSession>;
