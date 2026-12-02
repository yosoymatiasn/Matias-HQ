const assert = require('node:assert/strict');
const { test } = require('node:test');
const { openHq, stateKey } = require('./helpers/hq.cjs');
const { migrationFixture } = require('./helpers/fixtures.cjs');

function openFixture() {
  return openHq(new Map([[stateKey, JSON.stringify(migrationFixture())]]), '#sandbox-example');
}

test('React snapshots are stable immutable projections of the existing source', () => {
  const hq = openFixture();
  const first = hq.run("window.hqBridge.getNote('sandbox-example', 'notes')");
  assert.ok(Object.isFrozen(first));
  assert.equal(hq.run("window.hqBridge.getNote('sandbox-example', 'notes')"), first);
  hq.run("window.hqBridge.updateNote('sandbox-example', 'notes', 'A new choice')");
  const next = hq.run("window.hqBridge.getNote('sandbox-example', 'notes')");
  assert.notEqual(next, first);
  assert.equal(next.text, 'A new choice');
  assert.notEqual(first.text, next.text);
  assert.equal(hq.state().areas[0].notes, next.text);
  assert.equal(hq.run("window.hqBridge.getNote('missing', 'notes')"), null);
  assert.equal(hq.run("window.hqBridge.getNote('sandbox-example', 'tasks')"), null);
});

test('note commands publish before debounce and save into the existing backup schema', async () => {
  const hq = openFixture();
  hq.run(
    'let notifications = 0; const unsubscribe = window.hqBridge.subscribe(() => notifications++);',
  );
  const original = hq.storage.get(stateKey);
  hq.run("window.hqBridge.updateNote('sandbox-example', 'notes', 'Pending text')");
  assert.equal(hq.run('notifications'), 1);
  assert.equal(hq.storage.get(stateKey), original);
  hq.run('saveInlineEdits(); unsubscribe();');
  assert.equal(JSON.parse(hq.storage.get(stateKey)).areas[0].notes, 'Pending text');
  assert.equal(hq.run('notifications'), 2);
  hq.run("window.hqBridge.updateNote('#pinboard', 'independent-note', 'Oats')");
  assert.equal(hq.run('notifications'), 2);
  assert.equal(hq.run("window.hqBridge.getNote('#pinboard', 'independent-note').text"), 'Oats');
  const backup = JSON.parse(await hq.export());
  assert.equal(backup.format, 'matias-hq-backup');
  assert.equal(backup.version, 1);
  assert.equal(backup.data.dashboard.cards.find((card) => card.id === 'note-pin').cardId, 'notes');
  assert.equal(
    backup.data.pinboard.cards.find((card) => card.id === 'independent-note').note,
    'Oats',
  );
});

test('pending React edits survive ordinary cross-tab updates but not a backup replacement', () => {
  const hq = openFixture();
  hq.run("window.hqBridge.updateNote('sandbox-example', 'notes', 'Local pending edit')");
  hq.run(`
    const incoming = structuredClone(state);
    incoming.areas[0].notes = 'Other tab edit';
    window.dispatch('storage', {key: KEY, newValue: JSON.stringify(incoming)});
  `);
  assert.equal(
    hq.run("window.hqBridge.getNote('sandbox-example', 'notes').text"),
    'Local pending edit',
  );
  hq.run(`
    incoming.restoreId = 'replacement';
    window.dispatch('storage', {key: KEY, newValue: JSON.stringify(incoming)});
  `);
  assert.equal(
    hq.run("window.hqBridge.getNote('sandbox-example', 'notes').text"),
    'Other tab edit',
  );
  assert.equal(hq.run('pendingInlineEdits.size'), 0);
});

test('React roots are torn down before replacement and renderer attachment is disposable', () => {
  const hq = openFixture();
  hq.run(`
    const lifecycle = [];
    const disposeRenderer = window.hqBridge.attachRenderer({
      mount: () => lifecycle.push('mount'), unmount: () => lifecycle.push('unmount'),
    });
    render(); disposeRenderer(); render();
  `);
  assert.equal(hq.run("lifecycle.join(',')"), 'mount,unmount,mount,unmount');
});

test('legacy input delegation skips React-owned inputs', () => {
  const hq = openFixture();
  const before = hq.state().areas[0].notes;
  hq.run(`document.dispatch('input', {target: {
    value: 'Must not apply twice', dataset: {inlineNote: 'sandbox-example', card: 'notes'},
    closest: () => ({}),
  }});`);
  assert.equal(hq.state().areas[0].notes, before);
});
