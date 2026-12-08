import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import {
  defaultAreaGroups,
  migrateAreaGroups,
  pruneUnusedStarterAreaGroups,
  validAreaGroups,
} from '../src/domain/area-groups.ts';
import type { WorkspaceV1 } from '../src/persistence/workspace-v1';
const require = createRequire(import.meta.url);
const { openHq } = require('./helpers/hq.cjs');
const { migrationFixture } = require('./helpers/fixtures.cjs');

test('area-group migration preserves explicit assignments and runs only once', () => {
  const data = {
    areas: [
      { id: 'acting', name: 'Acting' },
      { id: 'custom-music', name: ' Music ' },
      { id: 'health', name: 'Health', groupId: 'custom' },
      { id: 'other', name: 'Other' },
    ],
  } as WorkspaceV1;
  assert.equal(migrateAreaGroups(data), true);
  assert.deepEqual(
    data.areas.map((area) => area.groupId),
    ['practice', 'practice', 'custom', undefined],
  );
  data.areaGroups![0].name = 'My practice';
  assert.equal(migrateAreaGroups(data), false);
  assert.equal(data.areaGroups![0].name, 'My practice');
  assert.equal(defaultAreaGroups()[0].name, 'Practice');
  assert.equal(validAreaGroups(undefined), true);
  assert.equal(
    validAreaGroups([
      { id: 'a', name: 'A', collapsed: false },
      { id: 'a', name: 'B', collapsed: true },
    ]),
    false,
  );
});

test('only unchanged empty starter groups are pruned once', () => {
  const stored = { areaGroups: defaultAreaGroups(), areas: [] } as unknown as WorkspaceV1;
  assert.equal(pruneUnusedStarterAreaGroups(stored), true);
  assert.deepEqual(stored.areaGroups, []);
  const existing = {
    areaGroups: [...defaultAreaGroups(), { id: 'other', name: 'Personal', collapsed: false }],
    areas: [{ groupId: 'practice' }],
  } as unknown as WorkspaceV1;
  assert.equal(pruneUnusedStarterAreaGroups(existing), true);
  assert.deepEqual(
    existing.areaGroups!.map(({ id }) => id),
    ['practice', 'other'],
  );
  existing.areas = [];
  assert.equal(pruneUnusedStarterAreaGroups(existing), false);
  assert.deepEqual(
    existing.areaGroups!.map(({ id }) => id),
    ['practice', 'other'],
  );
  const customized = { areaGroups: defaultAreaGroups(), areas: [] } as unknown as WorkspaceV1;
  customized.areaGroups![0].name = 'Studio';
  customized.areaGroups![1].collapsed = true;
  assert.equal(pruneUnusedStarterAreaGroups(customized), true);
  assert.equal(customized.areaGroups!.length, 2);
  const reordered = {
    areaGroups: defaultAreaGroups().reverse(),
    areas: [],
  } as unknown as WorkspaceV1;
  assert.equal(pruneUnusedStarterAreaGroups(reordered), true);
  assert.deepEqual(
    reordered.areaGroups!.map(({ id }) => id),
    ['personal', 'practice'],
  );
});

test('workspace validation is read-only and retains legacy unchecked fields and unknown extensions', () => {
  const hq = openHq();
  const data = migrationFixture();
  data.future = { preserve: ['unknown', 1] };
  data.tasks.push({
    id: 'legacy-done',
    text: 'Imported task',
    done: { legacy: true },
    future: 'keep',
  });
  hq.run(`globalThis.candidateWorkspace = ${JSON.stringify(data)}`);
  const before = hq.run('JSON.stringify(candidateWorkspace)');
  assert.equal(hq.run('valid(candidateWorkspace)'), true);
  assert.equal(hq.run('JSON.stringify(candidateWorkspace)'), before);
  for (const change of [
    'version = 2',
    'preferences = null',
    'completions = {day: [1]}',
    "nycLayout = {slots: {'3': []}}",
  ])
    assert.equal(
      hq.run(
        `(() => { const value = structuredClone(candidateWorkspace); value.${change}; return valid(value); })()`,
      ),
      false,
    );
  assert.equal(hq.run('JSON.stringify(candidateWorkspace)'), before);
});

test('legacy raw backup preparation preserves content and becomes idempotent without replacing the live workspace', () => {
  const hq = openHq();
  const active = hq.run('JSON.stringify(state)');
  hq.run(
    `globalThis.preparedWorkspace = prepareHqBackup({version:1,areas:[makeArea('custom','Old area','○','')],priorities:[],tasks:[],completions:{},future:{keep:true}},state.preferences)`,
  );
  assert.equal(hq.run('valid(preparedWorkspace)'), true);
  assert.equal(hq.run('preparedWorkspace.areas[0].name'), 'Old area');
  assert.equal(hq.run('preparedWorkspace.future.keep'), true);
  const normalized = hq.run('JSON.stringify(preparedWorkspace)');
  assert.equal(hq.run('initializeHqState(preparedWorkspace, state.preferences)'), false);
  assert.equal(hq.run('JSON.stringify(preparedWorkspace)'), normalized);
  assert.equal(hq.run('JSON.stringify(state)'), active);
  hq.run(
    'globalThis.preparedAgain = prepareHqBackup(JSON.parse(serializeHqBackup(preparedWorkspace)),state.preferences)',
  );
  assert.equal(hq.run('JSON.stringify(preparedAgain)'), normalized);
});
