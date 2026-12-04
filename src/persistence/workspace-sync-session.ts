import { mergeWorkspaceTaskAdditions } from './workspace-task-merge';
import { SupabaseWorkspaceError } from './supabase-workspace';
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
}: WorkspaceSyncOptions) {
  let record = initial;
  let queuedWrites = Promise.resolve();
  let latestWrite = queuedWrites;
  let writeCount = 0;
  let storageError = false;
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
    if (writeCount) return 'saving';
    if (connection) return connection;
    return hasPending(record) ? 'pending' : 'synced';
  }

  function persist(next: WorkspaceSyncRecord) {
    record = next;
    writeCount++;
    notify();
    const written = queuedWrites.then(async () => {
      try {
        await store.write(next);
        storageError = false;
      } catch (error) {
        storageError = true;
        throw error;
      } finally {
        writeCount--;
        notify();
      }
    });
    latestWrite = written;
    queuedWrites = written.catch(() => {});
    return written;
  }

  function schedule(delay = 350) {
    clearTimeout(timer);
    if (!closed) timer = setTimeout(() => void sync(), delay);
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
          if (!closed) await persist({ ...record, session: null });
          return;
        }
        throw error;
      }
      if (closed) return;
      if (renewed.userId !== record.ownerId) {
        await persist({ ...record, session: null });
        return;
      }
      await persist({ ...record, session: renewed });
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
    if (closed || storageError) return;
    const merged =
      head.workspaceId === record.workspaceId &&
      head.schemaVersion === 1 &&
      head.revision > record.revision &&
      head.snapshot !== null
        ? mergeWorkspaceTaskAdditions(record.confirmed, deviceSnapshot(record), head.snapshot)
        : undefined;
    if (!merged || head.snapshot === null) {
      await persist({ ...record, conflict: true });
      return;
    }
    if (!canReceive()) {
      waitingForEditor = true;
      return;
    }
    try {
      receive(merged);
    } catch {
      await persist({ ...record, conflict: true });
      return;
    }
    await persist({
      ...record,
      revision: head.revision,
      confirmed: head.snapshot,
      inFlight: undefined,
      draft: merged,
    });
  }

  async function send(token: string) {
    if (waitingForEditor && !canReceive()) return;
    waitingForEditor = false;
    while (!closed && !storageError && hasPending(record) && !record.conflict) {
      if (!record.inFlight) {
        await persist({
          ...record,
          draft: undefined,
          inFlight: {
            workspaceId: record.workspaceId,
            schemaVersion: 1,
            expectedRevision: record.revision,
            operationId: crypto.randomUUID(),
            snapshot: record.draft!,
          },
        });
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
      await persist({
        ...record,
        revision: result.revision,
        confirmed: write.snapshot,
        inFlight: undefined,
      });
    }
  }

  async function pull(token: string) {
    if (closed || hasPending(record) || record.conflict || !canReceive()) return;
    const revision = record.revision;
    const head = await client.read(token, revision);
    if (closed || hasPending(record) || record.revision !== revision || !canReceive()) return;
    if (
      head.workspaceId !== record.workspaceId ||
      head.schemaVersion !== 1 ||
      head.revision < revision
    ) {
      connection = 'invalid';
      return;
    }
    if (head.revision === revision) return;
    let snapshot;
    try {
      snapshot = validatedCloudSnapshot(head, record.workspaceId);
      receive(snapshot);
    } catch {
      connection = 'invalid';
      return;
    }
    await persist({ ...record, revision: head.revision, confirmed: snapshot });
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
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    stage(snapshot: string) {
      if (closed) return Promise.reject(new Error('The sync session ended.'));
      if (!storageError && deviceSnapshot(record) === snapshot) return latestWrite;
      const saved = persist({ ...record, draft: snapshot });
      void saved.then(
        () => schedule(),
        () => {},
      );
      return saved;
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
      await persist({ ...record, session });
      schedule(0);
    },
    async useLatest() {
      if (!record.conflict || !record.session) return;
      await withAccessToken(async (token) => {
        const head = await client.read(token);
        if (closed) return;
        const snapshot = validatedCloudSnapshot(head, record.workspaceId);
        const recovered = deviceSnapshot(record);
        receive(snapshot);
        await persist({
          ...record,
          revision: head.revision,
          confirmed: snapshot,
          draft: undefined,
          inFlight: undefined,
          conflict: false,
          recovered,
        });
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
      const previous = record;
      try {
        await persist({ ...previous, enabled: false, session: null });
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
