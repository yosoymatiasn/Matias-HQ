import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeWorkspaceRecords,
  encodeWorkspaceRecords,
} from '../src/persistence/workspace-record-codec.ts';

const key = (...parts: string[]) => JSON.stringify(parts);
const changed = (before: ReadonlyMap<string, object>, after: ReadonlyMap<string, object>) =>
  [...new Set([...before.keys(), ...after.keys()])].filter(
    (name) => JSON.stringify(before.get(name)) !== JSON.stringify(after.get(name)),
  );

function sample() {
  return {
    version: 1,
    areas: [
      {
        id: 'spring/1',
        notes: 'area notes',
        routine: [{ id: 'first', text: 'morning' }],
        tasks: [{ id: 'first', text: 'on paper' }],
        cards: [
          {
            id: 'work',
            items: [
              { id: 'first', text: 'phone call' },
              { id: 'second', text: 'second task' },
            ],
          },
          { id: 'notebook', note: 'draft' },
        ],
        people: [{ id: 'person', reminders: [{ id: 'first', text: 'follow up' }] }],
        other: { entry: 1, earlier: 2 },
      },
      {
        id: 'summer',
        cards: [{ id: 'work', items: [{ id: 'first', text: 'same id, different scope' }] }],
      },
    ],
    tasks: [{ id: 'first', text: 'global' }],
    media: [{ id: 'photo', image: 'image', title: 'Photo', metadata: { color: 'indigo' } }],
    extension: { nullField: null, mixed: [{ id: 'extension', payload: true }, false] },
  };
}

test('workspace records preserve nested legacy snapshots, unknown values, and source order', () => {
  const legacy = {
    ...sample(),
    pinboard: [{ id: 'legacy-note', text: 'original', x: 10, y: 12 }],
    extension: JSON.parse('{"__proto__":{"polluted":true},"constructor":1,"a":"\\u0000\\ud800"}'),
  };
  const snapshot = JSON.stringify(legacy);
  const records = encodeWorkspaceRecords(snapshot);
  const persisted = new Map(
    [...records].reverse().map(([key, record]) => [key, JSON.parse(JSON.stringify(record))]),
  );
  assert.equal(decodeWorkspaceRecords(persisted), snapshot);
  assert.ok(records.has(key('media', 'photo')));
  assert.ok(records.has(key('pinboard', 'legacy-note')));
  assert.equal(Object.hasOwn(Object.prototype, 'polluted'), false);
});

test('editing a task or note updates only its stable record, while rearranging updates only order', () => {
  const data = sample();
  const baseline = encodeWorkspaceRecords(JSON.stringify(data));
  const task = data.areas[0].cards[0].items![0];
  task.text = 'call later';
  const afterTask = encodeWorkspaceRecords(JSON.stringify(data));
  assert.deepEqual(changed(baseline, afterTask), [
    key('areas', 'spring/1', 'cards', 'work', 'items', 'first'),
  ]);
  assert.deepEqual([...afterTask.keys()], [...baseline.keys()]);

  const notebook = data.areas[0].cards[1];
  assert.ok('note' in notebook && typeof notebook.note === 'string');
  notebook.note = 'rewritten quietly';
  const afterNote = encodeWorkspaceRecords(JSON.stringify(data));
  assert.deepEqual(changed(afterTask, afterNote), [key('areas', 'spring/1', 'cards', 'notebook')]);

  data.areas[0].cards[0].items!.reverse();
  const afterMove = encodeWorkspaceRecords(JSON.stringify(data));
  assert.deepEqual(changed(afterNote, afterMove), [
    key('areas', 'spring/1', 'cards', 'work', 'items'),
  ]);
  assert.equal(decodeWorkspaceRecords(afterMove), JSON.stringify(data));
});

test('daily notes, planned tasks, and completion markers stay scoped to an individual date', () => {
  const history = {
    completions: { '2026-12-08': ['shared'], '2026-12-09': [] as string[] },
    dayHistory: {
      '2026-12-08': {
        note: 'Monday',
        routines: [],
        tasks: [{ id: 'shared', text: 'source' }],
        inputs: { sleep: 8 },
        plan: { intention: 'Focus', priorities: [{ id: 'shared', text: 'Housework' }] },
      },
      '2026-12-09': {
        note: 'Tuesday',
        routines: [],
        tasks: [],
        inputs: {},
        checkInNotes: { physical: 'Ran' },
      },
      extension: { view: 'weekly' },
    },
  };
  const before = encodeWorkspaceRecords(JSON.stringify(history));
  history.dayHistory['2026-12-09'].note = 'updated note';
  history.completions['2026-12-09'].push('shared');
  history.dayHistory['2026-12-08'].plan.priorities[0].text = 'Sweep';
  const after = encodeWorkspaceRecords(JSON.stringify(history));
  assert.deepEqual(
    new Set(changed(before, after)),
    new Set([
      key('completions', '2026-12-09'),
      key('dayHistory', '2026-12-09'),
      key('dayHistory', '2026-12-08', 'plan', 'priorities', 'shared'),
    ]),
  );
  assert.equal(decodeWorkspaceRecords(after), JSON.stringify(history));
});

test('anonymous, duplicate, and oversized IDs stay inline without loss or positional IDs', () => {
  const input = {
    tasks: [
      { id: 'duplicate', text: 'first' },
      { id: 'duplicate', text: 'second' },
    ],
    areas: [{ id: 'area', cards: [{ id: 'é'.repeat(70), items: [{ id: 'nested' }] }] }],
    priorities: [{ text: 'no persisted id' }],
    dashboard: { cards: null },
  };
  const snapshot = JSON.stringify(input);
  const records = encodeWorkspaceRecords(snapshot);
  assert.equal(decodeWorkspaceRecords(records), snapshot);
  assert.equal(records.has(key('tasks')), false);
  assert.equal(records.has(key('areas', 'area', 'cards')), false);
  assert.equal(records.has(key('priorities')), false);
  assert.equal(records.has(key('dashboard', 'cards')), false);
});

test('a large regular workspace still splits nested UUID-based tasks into separate records', () => {
  const areaId = '1e621b17-1165-41d0-b798-c92ccdb9186a';
  const cardId = '2e621b17-1165-41d0-b798-c92ccdb9186a';
  const items = Array.from({ length: 300 }, (_, index) => ({
    id: '3e621b17-1165-41d0-b798-' + String(index).padStart(12, '0'),
    text: 'Task ' + index,
  }));
  const data = { areas: [{ id: areaId, cards: [{ id: cardId, items }] }] };
  const before = encodeWorkspaceRecords(JSON.stringify(data));
  assert.ok(before.size > 300);
  items[125].text = 'Modified task';
  const snapshot = JSON.stringify(data);
  const after = encodeWorkspaceRecords(snapshot);
  const taskRecord = key('areas', areaId, 'cards', cardId, 'items', items[125].id);
  assert.deepEqual(changed(before, after), [taskRecord]);
  assert.ok([...after.keys()].every((name) => new TextEncoder().encode(name).byteLength <= 160));
  assert.equal(decodeWorkspaceRecords(after), snapshot);
});

test('deleted records stay hidden even when stale descendants survive, but missing live items fail closed', () => {
  const old = encodeWorkspaceRecords('{"tasks":[{"id":"removed"},{"id":"kept"}]}');
  const snapshot = '{"tasks":[{"id":"kept"}]}';
  const after = encodeWorkspaceRecords(snapshot);
  const stale = new Map([...old, ...after]);
  assert.equal(decodeWorkspaceRecords(stale), snapshot);
  stale.delete(key('tasks', 'kept'));
  assert.throws(() => decodeWorkspaceRecords(stale), /workspace records are incomplete or invalid/);
  assert.throws(() => encodeWorkspaceRecords('[1, 2]'), /workspace snapshot must be a JSON object/);
});
