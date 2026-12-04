import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeWorkspaceTaskAdditions } from '../src/persistence/workspace-task-merge.ts';

const task = (id: string) => ({ id, text: id, done: false });
const workspace = (...ids: string[]) => ({
  version: 1,
  areas: [{ id: 'a', cards: [{ type: 'tasks', id: 'nice', items: ids.map(task) }] }],
  restoreId: 'base',
});
const merge = (...snapshots: [unknown, unknown, unknown]) =>
  mergeWorkspaceTaskAdditions(
    JSON.stringify(snapshots[0]),
    JSON.stringify(snapshots[1]),
    JSON.stringify(snapshots[2]),
  );

test('appends local tasks after the cloud tasks and preserves other cloud fields', () => {
  const base = workspace('original');
  const local = { ...workspace('original', 'phone'), restoreId: 'device-local' };
  const cloud = { ...workspace('original', 'mac'), restoreId: 'device-cloud', extension: ['keep'] };
  const merged = merge(base, local, cloud);
  assert.ok(merged);
  assert.deepEqual(JSON.parse(merged), {
    ...workspace('original', 'mac', 'phone'),
    restoreId: 'device-cloud',
    extension: ['keep'],
  });
});

test('keeps conflicts for duplicate IDs, edits, deletes, and other local changes', () => {
  const base = workspace('original');
  const local = workspace('original', 'phone');
  const editedCloud = workspace('original', 'mac');
  editedCloud.areas[0].cards[0].items[0].text = 'updated';
  assert.equal(merge(base, local, editedCloud), undefined);
  assert.equal(merge(base, local, workspace('phone')), undefined);
  assert.equal(merge(base, local, workspace('original', 'phone')), undefined);
  assert.equal(merge(base, { ...local, unknown: true }, workspace('original', 'mac')), undefined);
  assert.equal(merge(base, workspace('edited'), workspace('original', 'mac')), undefined);
});
