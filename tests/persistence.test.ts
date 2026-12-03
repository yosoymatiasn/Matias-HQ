import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  backupPayload,
  readStoredWorkspace,
  serializeHqBackup,
  writeStoredWorkspace,
  workspaceStorageKey,
} from '../src/persistence/workspace-storage.ts';
import { createInlineEditQueue } from '../src/state/inline-edit-queue.ts';

test('workspace codec preserves the v1 key, unknown fields and backup contents while omitting only restoreId', () => {
  const data = {
    version: 1,
    restoreId: 'session',
    futureField: { nested: ['keep'] },
    media: { photos: [] },
  };
  const calls: [string, string][] = [];
  writeStoredWorkspace(
    {
      setItem: (key, value) => {
        calls.push([key, value]);
      },
    },
    data,
  );
  assert.deepEqual(calls, [[workspaceStorageKey, JSON.stringify(data)]]);
  const backup = JSON.parse(serializeHqBackup(data));
  assert.deepEqual(backup, {
    format: 'matias-hq-backup',
    version: 1,
    data: { version: 1, futureField: { nested: ['keep'] }, media: { photos: [] } },
  });
  assert.equal(data.restoreId, 'session');
  assert.deepEqual(backupPayload(backup), backup.data);
});
test('storage read retains missing, empty and invalid distinctions and propagates access/quota failures to the owning workflow', () => {
  for (const saved of [null, ''])
    assert.equal(readStoredWorkspace({ getItem: () => saved }), undefined);
  assert.equal(readStoredWorkspace({ getItem: () => 'null' }), null);
  assert.deepEqual(readStoredWorkspace({ getItem: () => '{"version":1}' }), { version: 1 });
  assert.throws(() => readStoredWorkspace({ getItem: () => '{broken' }), SyntaxError);
  const error = new Error('Synthetic storage failure');
  assert.throws(
    () =>
      readStoredWorkspace({
        getItem: () => {
          throw error;
        },
      }),
    (value) => value === error,
  );
  assert.throws(
    () =>
      writeStoredWorkspace(
        {
          setItem: () => {
            throw error;
          },
        },
        { version: 1 },
      ),
    (value) => value === error,
  );
});
test('backup envelopes accept only the existing version and raw legacy payloads remain untouched for validation', () => {
  const raw = { version: 1, areas: [], custom: 'preserve' };
  assert.equal(backupPayload(raw), raw);
  assert.equal(backupPayload({ format: 'matias-hq-backup', version: 1, data: raw }), raw);
  assert.equal(backupPayload({ format: 'matias-hq-backup', version: 2, data: raw }), undefined);
  assert.equal(backupPayload({ format: 'matias-hq-backup', version: '1', data: raw }), undefined);
  assert.equal(backupPayload(null), null);
  assert.equal(backupPayload('invalid'), 'invalid');
});
function clock() {
  const callbacks = new Map<number, () => void>();
  let id = 0;
  return {
    callbacks,
    schedule(callback: () => void, delay: number) {
      assert.equal(delay, 300);
      const key = ++id;
      callbacks.set(key, callback);
      return () => {
        callbacks.delete(key);
      };
    },
    fire() {
      const ready = [...callbacks.values()];
      callbacks.clear();
      for (const callback of ready) callback();
    },
  };
}
test('inline edits apply and notify immediately, coalesce by source, and save once after idle', () => {
  const timer = clock();
  let value = '',
    changes = 0,
    saves = 0;
  const queue = createInlineEditQueue({
    schedule: timer.schedule,
    changed: () => {
      changes++;
    },
    save: () => {
      saves++;
      queue.clear();
    },
  });
  queue.add('note', () => {
    value = 'first';
    return true;
  });
  assert.equal(value, 'first');
  assert.equal(saves, 0);
  assert.equal(changes, 1);
  queue.add('note', () => {
    value = 'second';
    return true;
  });
  assert.equal(queue.size, 1);
  assert.equal(timer.callbacks.size, 1);
  assert.equal(changes, 2);
  timer.fire();
  assert.equal(saves, 1);
  assert.equal(value, 'second');
  assert.equal(queue.size, 0);
  queue.flush();
  assert.equal(saves, 1);
});
test('cross-tab reapplication resolves current targets, removes deleted sources and clearing discards pending callbacks', () => {
  const timer = clock();
  let exists = true,
    value = 'remote',
    saves = 0;
  const queue = createInlineEditQueue({
    schedule: timer.schedule,
    changed: () => {},
    save: () => {
      saves++;
    },
  });
  queue.add('missing', () => false);
  assert.equal(queue.size, 0);
  assert.equal(timer.callbacks.size, 0);
  queue.add('note', () => {
    if (!exists) return false;
    value = 'local';
    return true;
  });
  value = 'remote';
  queue.reapply();
  assert.equal(value, 'local');
  exists = false;
  queue.reapply();
  assert.equal(queue.size, 0);
  timer.fire();
  assert.equal(saves, 0);
  exists = true;
  queue.add('note', () => {
    value = 'next';
    return true;
  });
  const stale = [...timer.callbacks.values()][0];
  queue.clear();
  stale();
  assert.equal(saves, 0);
  assert.equal(timer.callbacks.size, 0);
});
test('failed saves retain pending in-memory edits for later retry without duplicate notifications', () => {
  let failed = true,
    saves = 0,
    changes = 0,
    value = '';
  const timer = clock();
  const queue = createInlineEditQueue({
    schedule: timer.schedule,
    changed: () => {
      changes++;
    },
    save: () => {
      saves++;
      if (!failed) queue.clear();
    },
  });
  queue.add('note', () => {
    value = 'keep';
    return true;
  });
  timer.fire();
  assert.equal(value, 'keep');
  assert.equal(queue.size, 1);
  assert.equal(saves, 1);
  failed = false;
  queue.flush();
  assert.equal(queue.size, 0);
  assert.equal(saves, 2);
  assert.equal(changes, 1);
});
