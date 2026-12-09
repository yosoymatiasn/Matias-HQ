import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeWorkspaceRecords } from '../src/persistence/workspace-record-codec.ts';
import {
  createWorkspaceRecordSession,
  recordsSnapshot,
} from '../src/persistence/workspace-record-session.ts';
import type { WorkspaceRecordTransport } from '../src/persistence/workspace-record-session.ts';
import type {
  RecordCheckpoint,
  WorkspaceRecord,
  WorkspaceRecordStore,
} from '../src/persistence/workspace-record-store.ts';
import type { RecordReceipt } from '../src/persistence/workspace-record-http.ts';

const workspaceId = 'synthetic-workspace';
const snapshot = (first = 'one', second = 'two') =>
  JSON.stringify({
    version: 1,
    tasks: [
      { id: 'a', text: first },
      { id: 'b', text: second },
    ],
  });

function harness(initial = snapshot()) {
  let headCursor = 0;
  const remote = new Map<string, WorkspaceRecord>(
    [...encodeWorkspaceRecords(initial)].map(
      ([key, value]) => [key, { key, version: ++headCursor, value }] as const,
    ),
  );
  const receipts = new Map<string, RecordReceipt>();
  const delivered: string[] = [];
  function createDevice() {
    let dropNext = false;
    const local = new Map<string, WorkspaceRecord>(remote);
    let checkpoint: RecordCheckpoint = { workspaceId, cursor: headCursor, pending: [] };
    const store: WorkspaceRecordStore = {
      async load() {
        return {
          checkpoint: structuredClone(checkpoint),
          records: structuredClone([...local.values()]),
        };
      },
      async write(next, changes) {
        checkpoint = structuredClone(next);
        for (const change of changes) local.set(change.key, structuredClone(change));
      },
    };
    const client: WorkspaceRecordTransport = {
      async pull(cursor) {
        return {
          workspaceId,
          cursor: headCursor,
          headCursor,
          migrationRevision: null,
          hasMore: false,
          records: [...remote.values()].filter((row) => row.version > cursor),
        };
      },
      async save(_workspace, id, changes) {
        delivered.push(id);
        const prior = receipts.get(id);
        if (prior) return prior;
        if (
          changes.some(
            ({ key, expectedVersion }) => (remote.get(key)?.version ?? 0) !== expectedVersion,
          )
        )
          return { status: 'conflict', records: [] };
        const records = changes.map(({ key, value }) => ({ key, value, version: ++headCursor }));
        for (const row of records) remote.set(row.key, row);
        const receipt = { status: 'saved', records } as const;
        receipts.set(id, receipt);
        if (dropNext) {
          dropNext = false;
          throw new TypeError('The acknowledgement was lost.');
        }
        return receipt;
      },
    };
    return {
      session() {
        return createWorkspaceRecordSession({
          initial: checkpoint,
          records: [...local.values()],
          store,
          client,
          canSync: () => true,
          canReceive: () => true,
          prepareReceive: () => () => {},
        });
      },
      dropNextReceipt() {
        dropNext = true;
      },
      simulateOldPausedCheckpoint() {
        checkpoint = {
          ...checkpoint,
          conflict: true,
          pending: checkpoint.pending.map(({ operationId, changes }) => ({
            operationId,
            changes: changes.map(({ key, value, expectedVersion }) => ({
              key,
              value,
              expectedVersion,
            })),
          })),
        };
      },
    };
  }
  return { createDevice, delivered, remote: () => recordsSnapshot(remote.values()) };
}

test('different records converge without a conflict across a durable restart and lost receipt', async () => {
  const { createDevice, delivered, remote } = harness();
  const first = createDevice();
  const other = createDevice();
  const phone = first.session();
  const desktop = other.session();
  await phone.stage(
    JSON.stringify({ ...JSON.parse(snapshot('from phone')), restoreId: 'phone-local' }),
  );
  await desktop.stage(
    JSON.stringify({ ...JSON.parse(snapshot('one', 'from desktop')), restoreId: 'desktop-local' }),
  );
  first.dropNextReceipt();
  await phone.sync();
  await phone.close();
  const restarted = first.session();
  try {
    assert.equal(restarted.read(), snapshot('from phone'));
    await restarted.sync();
    assert.equal(delivered[0], delivered[1], 'A retry uses its original durable operation ID');
    await desktop.sync();
    assert.equal(desktop.status(), 'synced');
    await restarted.sync();
    assert.equal(restarted.read(), snapshot('from phone', 'from desktop'));
    assert.equal(remote(), restarted.read());
  } finally {
    await Promise.all([restarted.close(), desktop.close()]);
  }
});

test('competing edits to the same record preserve the losing visible copy for recovery', async () => {
  const { createDevice, remote } = harness();
  const desktop = createDevice().session();
  const phone = createDevice().session();
  try {
    await desktop.stage(snapshot('from desktop'));
    await phone.stage(snapshot('from phone'));
    await desktop.sync();
    await phone.sync();
    assert.equal(phone.status(), 'synced');
    assert.equal(phone.read(), snapshot('from desktop'));
    assert.equal(phone.savedEdits()?.[0]?.backup, snapshot('from phone'));
    await phone.stage(snapshot('from desktop', 'a later phone edit'));
    await phone.sync();
    await desktop.sync();
    assert.equal(desktop.read(), snapshot('from desktop', 'a later phone edit'));
    assert.equal(phone.savedEdits()?.[0]?.backup, snapshot('from phone'));
    assert.equal(desktop.read(), remote());
  } finally {
    await Promise.all([phone.close(), desktop.close()]);
  }
});

test('independent Focus additions merge when both devices create the same day and order', async () => {
  const { createDevice, remote } = harness(JSON.stringify({ version: 1, dayHistory: {} }));
  const desktop = createDevice().session();
  const phone = createDevice().session();
  const plan = (id: string) =>
    JSON.stringify({
      version: 1,
      dayHistory: { '2026-12-09': { plan: { intention: '', priorities: [{ id, text: id }] } } },
    });
  try {
    await desktop.stage(plan('Mac task'));
    await phone.stage(plan('Phone task'));
    await desktop.sync();
    await phone.sync();
    await desktop.sync();
    assert.deepEqual(JSON.parse(remote()).dayHistory['2026-12-09'].plan.priorities, [
      { id: 'Mac task', text: 'Mac task' },
      { id: 'Phone task', text: 'Phone task' },
    ]);
    assert.equal(phone.read(), desktop.read());
    assert.equal(phone.savedEdits()?.length, 0);
  } finally {
    await Promise.all([phone.close(), desktop.close()]);
  }
});

test('a saved note version survives reload and can be applied without replacing other edits', async () => {
  const state = (note: string, task = 'original task') =>
    JSON.stringify({
      version: 1,
      dashboard: { cards: [{ id: 'note', type: 'notes', note }] },
      tasks: [{ id: 'task', text: task }],
    });
  const { createDevice, remote } = harness(state('original note'));
  const desktop = createDevice().session();
  const device = createDevice();
  let phone = device.session();
  try {
    await desktop.stage(state('desktop note'));
    await phone.stage(state('phone note'));
    await desktop.sync();
    await phone.sync();
    await phone.close();
    phone = device.session();
    const saved = phone.savedEdits()![0];
    assert.equal(saved.backup, state('phone note'));

    await desktop.stage(state('desktop note', 'a later desktop task'));
    await desktop.sync();
    await phone.sync();
    assert.equal(phone.read(), state('desktop note', 'a later desktop task'));
    await phone.resolveSavedNote(
      saved.mutation.operationId,
      '["dashboard","cards","note"]',
      'note',
      'phone note',
    );
    await phone.resolveSavedNote(
      saved.mutation.operationId,
      '["dashboard","cards","note"]',
      'note',
      'already resolved',
    );
    await phone.sync();
    assert.equal(remote(), state('phone note', 'a later desktop task'));
    assert.deepEqual(phone.savedEdits(), []);
  } finally {
    await Promise.all([phone.close(), desktop.close()]);
  }
});

test('an overlapping restore is saved for review without breaking its atomic boundary', async () => {
  const { createDevice, remote } = harness();
  const desktop = createDevice().session();
  const phone = createDevice().session();
  try {
    await desktop.stage(snapshot('new note'));
    await phone.stageReplacement(snapshot('old export', 'a restored task'));
    await desktop.sync();
    await phone.sync();
    assert.equal(remote(), snapshot('new note'));
    assert.equal(phone.savedEdits()?.[0]?.backup, snapshot('old export', 'a restored task'));
    await phone.stage(snapshot('new note', 'a new phone task'));
    await phone.sync();
    assert.equal(remote(), snapshot('new note', 'a new phone task'));
  } finally {
    await Promise.all([phone.close(), desktop.close()]);
  }
});

test('a device paused on the prior build resumes and keeps its original edit', async () => {
  const { createDevice, remote } = harness();
  const desktop = createDevice().session();
  const device = createDevice();
  let phone = device.session();
  try {
    await phone.stage(snapshot('old phone edit'));
    await phone.close();
    await desktop.stage(snapshot('desktop edit'));
    await desktop.sync();
    device.simulateOldPausedCheckpoint();
    phone = device.session();
    await phone.sync();
    assert.equal(phone.read(), snapshot('desktop edit'));
    assert.equal(phone.savedEdits()?.[0]?.backup, snapshot('old phone edit'));
    await phone.stage(snapshot('desktop edit', 'a different task'));
    await phone.sync();
    assert.equal(remote(), snapshot('desktop edit', 'a different task'));
  } finally {
    await Promise.all([phone.close(), desktop.close()]);
  }
});
