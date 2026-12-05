import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkspaceSyncSession } from '../src/persistence/workspace-sync-session.ts';
import type { WorkspaceSyncClient } from '../src/persistence/workspace-sync-session.ts';
import type { WorkspaceSave, WorkspaceSaveResult } from '../src/persistence/supabase-workspace.ts';
import type { WorkspaceSyncRecord } from '../src/persistence/workspace-sync-store.ts';

const head = (note: string) => JSON.stringify({ version: 1, areas: [], note });
const confirmed = head('Confirmed copy');
const backup = head('Backup');
const localEdit = head('New local edit');
const cloud = head('Cloud copy');
const account = {
  userId: 'owner',
  accessToken: 'test-token',
  refreshToken: 'test-refresh',
  expiresAt: Number.MAX_SAFE_INTEGER,
};
const initial: WorkspaceSyncRecord = {
  enabled: true,
  workspaceId: 'workspace',
  ownerId: account.userId,
  revision: 2,
  confirmed,
  session: account,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function openSession(
  settings: Partial<WorkspaceSyncRecord> = {},
  network: Partial<Pick<WorkspaceSyncClient, 'read' | 'refreshSession' | 'save'>> = {},
  canReceive = () => false,
) {
  const starting = { ...initial, ...settings };
  let stored = structuredClone(starting);
  let nextWrite: ((record: WorkspaceSyncRecord) => Promise<void> | undefined) | undefined;
  const saved: WorkspaceSyncRecord[] = [];
  const applied: { snapshot: string; stored: WorkspaceSyncRecord }[] = [];
  const unused = async () => {
    throw new Error('Unexpected call to sync transport');
  };
  const client: WorkspaceSyncClient = {
    setPassword: unused,
    signInWithPassword: unused,
    requestEmailCode: unused,
    requestEmailLink: unused,
    exchangeEmailLink: unused,
    verifyEmailCode: unused,
    refreshSession: unused,
    signOut: unused,
    save: unused,
    read: async () => ({
      workspaceId: initial.workspaceId,
      schemaVersion: 1,
      revision: 4,
      snapshot: cloud,
      updatedAt: null,
    }),
    ...network,
  };
  const receive = (snapshot: string) => applied.push({ snapshot, stored });
  const session = createWorkspaceSyncSession({
    client,
    initial: starting,
    store: {
      read: async () => stored,
      async write(record) {
        await nextWrite?.(record);
        stored = structuredClone(record);
        saved.push(stored);
      },
    },
    canReceive,
    receive,
    prepareReceive: (snapshot) => () => receive(snapshot),
  });

  function holdWrite(matches: (record: WorkspaceSyncRecord) => boolean) {
    const started = deferred<WorkspaceSyncRecord>();
    const finished = deferred<void>();
    nextWrite = (record) => {
      if (!matches(record)) return;
      nextWrite = undefined;
      started.resolve(record);
      return finished.promise;
    };
    return {
      started: started.promise,
      commit: () => finished.resolve(),
      abort: () => finished.reject(new Error('Synthetic IndexedDB abort')),
    };
  }

  return { session, holdWrite, stored: () => stored, saved, applied };
}

test('a refresh response cannot publish a rejected backup during its storage write', async (t) => {
  const refreshing = deferred<void>();
  const renewed = deferred<typeof account>();
  const uploads: WorkspaceSave[] = [];
  const { session, holdWrite, stored, saved } = openSession(
    { session: { ...account, expiresAt: 0 } },
    {
      refreshSession: () => {
        refreshing.resolve();
        return renewed.promise;
      },
      async save(_token, write) {
        uploads.push(write);
        return { status: 'saved', revision: write.expectedRevision + 1 };
      },
    },
  );
  t.after(() => session.close());
  const polling = session.sync();
  await refreshing.promise;

  const write = holdWrite((record) => record.draft === backup);
  const replacement = session.stageReplacement(backup);
  const failed = assert.rejects(replacement, /Synthetic IndexedDB abort/);
  await write.started;
  assert.equal(session.read(), confirmed);
  renewed.resolve({ ...account, accessToken: 'renewed' });
  await Promise.resolve();
  write.abort();
  await failed;
  await polling;

  assert.equal(session.read(), confirmed);
  assert.equal(stored().session?.accessToken, 'renewed');
  assert.equal(stored().revision, 2);
  assert.equal(stored().draft, undefined);
  assert.equal(session.status(), 'synced');
  assert.ok(saved.every((record) => record.draft !== backup && record.confirmed !== backup));
  assert.deepEqual(uploads, []);
});

for (const succeeds of [false, true]) {
  test(`in-flight upload acknowledgment preserves the ${succeeds ? 'committed backup' : 'prior draft'}`, async (t) => {
    const inFlight: WorkspaceSave = {
      workspaceId: initial.workspaceId,
      schemaVersion: 1,
      expectedRevision: initial.revision,
      operationId: 'pending-upload',
      snapshot: head('Pending upload'),
    };
    const sending = deferred<void>();
    const ack = deferred<WorkspaceSaveResult>();
    const uploads: WorkspaceSave[] = [];
    const { session, holdWrite, stored, saved } = openSession(
      { inFlight, draft: localEdit },
      {
        save(_token, write) {
          uploads.push(write);
          if (write.operationId === inFlight.operationId) {
            sending.resolve();
            return ack.promise;
          }
          return Promise.resolve({ status: 'saved', revision: write.expectedRevision + 1 });
        },
      },
    );
    t.after(() => session.close());
    const polling = session.sync();
    await sending.promise;

    const write = holdWrite((record) => record.draft === backup);
    const replacement = session.stageReplacement(backup);
    const settled = succeeds
      ? replacement
      : assert.rejects(replacement, /Synthetic IndexedDB abort/);
    await write.started;
    assert.equal(session.read(), localEdit);
    const lateDraft = succeeds ? session.stage(head('Late edit from the old view')) : undefined;
    ack.resolve({ status: 'saved', revision: 3 });
    await Promise.resolve();
    assert.equal(session.read(), localEdit);
    if (succeeds) write.commit();
    else write.abort();
    await settled;
    await lateDraft;
    await polling;

    const expected = succeeds ? backup : localEdit;
    assert.deepEqual(
      uploads.map((write) => write.snapshot),
      [inFlight.snapshot, expected],
    );
    assert.deepEqual(
      uploads.map((write) => write.expectedRevision),
      [2, 3],
    );
    assert.equal(stored().confirmed, expected);
    assert.equal(session.read(), expected);
    if (!succeeds) assert.ok(saved.every((record) => record.draft !== backup));
  });
}

test('opening the synced copy changes view and recovery state only after a durable write', async (t) => {
  const conflict = {
    ...initial,
    conflict: true,
    draft: localEdit,
    recovered: head('Old recovery'),
  };
  const { session, holdWrite, stored, applied } = openSession(conflict);
  t.after(() => session.close());

  const rejected = holdWrite((record) => record.confirmed === cloud);
  const failure = assert.rejects(session.useLatest(), /Synthetic IndexedDB abort/);
  await rejected.started;
  assert.equal(session.read(), localEdit);
  assert.equal(applied.length, 0);
  rejected.abort();
  await failure;
  assert.deepEqual(stored(), conflict);
  assert.equal(session.read(), localEdit);
  assert.equal(session.recovered(), conflict.recovered);
  assert.equal(session.status(), 'conflict');
  assert.equal(applied.length, 0);

  const accepted = holdWrite((record) => record.confirmed === cloud);
  const opening = session.useLatest();
  await accepted.started;
  assert.equal(applied.length, 0);
  accepted.commit();
  await opening;
  assert.deepEqual(applied, [{ snapshot: cloud, stored: stored() }]);
  assert.equal(applied[0].stored.confirmed, cloud);
  assert.equal(session.recovered(), localEdit);
  assert.equal(stored().draft, undefined);
  assert.equal(session.status(), 'synced');
});

test('a background pull activates only after storage commits and retries a failed commit', async (t) => {
  const { session, holdWrite, stored, applied } = openSession({}, {}, () => true);
  t.after(() => session.close());

  const rejected = holdWrite((record) => record.confirmed === cloud);
  const first = session.sync();
  await rejected.started;
  assert.equal(session.read(), confirmed);
  assert.equal(applied.length, 0);
  rejected.abort();
  await first;
  assert.equal(session.status(), 'storage-error');
  assert.equal(stored().confirmed, confirmed);
  assert.equal(applied.length, 0);

  await session.sync();
  assert.equal(applied.length, 1);
  assert.equal(applied[0].stored.confirmed, cloud);
  assert.equal(session.status(), 'synced');
});

test('a local edit that starts during a pull is retained for review', async (t) => {
  const { session, holdWrite, stored, applied } = openSession({}, {}, () => true);
  t.after(() => session.close());

  const transaction = holdWrite((record) => record.confirmed === cloud);
  const syncing = session.sync();
  await transaction.started;
  const saving = session.stage(localEdit);
  transaction.commit();
  await Promise.all([syncing, saving]);
  assert.equal(applied.length, 0);
  assert.equal(session.read(), localEdit);
  assert.equal(stored().confirmed, cloud);
  assert.equal(stored().draft, localEdit);
  assert.equal(session.status(), 'conflict');
});

test('ordinary saves remain optimistic and a failed draft is available for retry', async (t) => {
  const { session, holdWrite, stored } = openSession();
  t.after(() => session.close());
  const write = holdWrite((record) => record.draft === localEdit);
  const failure = assert.rejects(session.stage(localEdit), /Synthetic IndexedDB abort/);
  assert.equal(session.read(), localEdit);
  await write.started;
  write.abort();
  await failure;
  assert.equal(stored().draft, undefined);
  assert.equal(session.read(), localEdit);
  assert.equal(session.status(), 'storage-error');
  await session.stage(localEdit);
  assert.equal(stored().draft, localEdit);
  assert.equal(session.status(), 'pending');
});
