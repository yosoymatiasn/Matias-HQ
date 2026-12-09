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

function harness() {
  let headCursor = 0;
  const remote = new Map<string, WorkspaceRecord>(
    [...encodeWorkspaceRecords(snapshot())].map(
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
    assert.equal(phone.status(), 'conflict');
    assert.equal(phone.read(), snapshot('from phone'));
    await phone.useLatest();
    assert.equal(phone.read(), remote());
    assert.equal(phone.recovered(), snapshot('from phone'));
  } finally {
    await Promise.all([phone.close(), desktop.close()]);
  }
});
