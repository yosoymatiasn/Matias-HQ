const assert = require('node:assert/strict');
const { test } = require('node:test');
const { duplicateRoutineFixture } = require('./helpers/fixtures.cjs');
const { openHq, stateKey } = require('./helpers/hq.cjs');

const areaId = 'sandbox-example';
const current = '2026-12-02';
const known = '2026-11-30';
const mixed = '2026-11-29';
const bareOnly = '2026-11-28';

function areaOf(workspace) {
  return workspace.areas.find(({ id }) => id === areaId);
}

function cardOf(workspace, cardId) {
  return areaOf(workspace).cards.find(({ id }) => id === cardId);
}

function restoredIds(workspace) {
  return ['routine-a', 'routine-b'].map((id) => cardOf(workspace, id).items[0].id);
}

function status(hq, card, date) {
  return hq.run(
    `actionDone(collection('routine', '${areaId}', '${card}')[0], 'routine', '${areaId}', '${card}', '${date}')`,
  );
}

test('v1 restore repairs routine IDs, preserves source evidence, and keeps Focus references separate', async () => {
  const input = duplicateRoutineFixture();
  const legacy = JSON.stringify(input);
  const first = openHq();
  const second = openHq();
  await first.restore(legacy);
  await second.restore(legacy);

  const saved = first.state();
  const [a, b] = restoredIds(saved);
  assert.notEqual(a, b);
  assert.notEqual(a, 'shared-step');
  assert.notEqual(b, 'shared-step');
  assert.deepEqual(restoredIds(second.state()), [a, b]);
  assert.equal(cardOf(saved, 'routine-a').items[1].id, 'already-unique');
  assert.equal(cardOf(saved, 'routine-b').items[0].text, cardOf(saved, 'routine-a').items[0].text);

  const knownDay = saved.dayHistory[known];
  assert.deepEqual(saved.completions[known], [b]);
  assert.deepEqual(knownDay.routines[0], {
    ...input.dayHistory[known].routines[0],
    id: b,
    legacyRoutineStepId: 'shared-step',
  });
  assert.equal(knownDay.highlights[0].source.id, b);
  assert.equal(status(first, 'routine-a', known), false);
  assert.equal(status(first, 'routine-b', known), true);

  assert.deepEqual(saved.completions[mixed], ['shared-step']);
  assert.deepEqual(
    saved.dayHistory[mixed].routines.map(({ id }) => id),
    [a, 'shared-step'],
  );
  const activity = first.run(
    `JSON.stringify(historyActivity('${mixed}', state.dayHistory['${mixed}']))`,
  );
  assert.match(activity, /Saved wording/);
  assert.match(activity, /Unattributed snapshot/);
  assert.equal(status(first, 'routine-a', mixed), false);
  assert.equal(status(first, 'routine-b', mixed), false);

  assert.deepEqual(saved.completions[bareOnly], ['shared-step']);
  assert.equal(saved.dayHistory[bareOnly], undefined);
  assert.equal(first.run(`historyHasEntry('${bareOnly}')`), true);
  assert.equal(first.run(`routineHistory('${bareOnly}', []).length`), 0);
  assert.equal(status(first, 'routine-a', bareOnly), false);
  assert.equal(status(first, 'routine-b', bareOnly), false);

  const plan = saved.dayHistory[current].plan;
  assert.equal(plan.priorities[0].source.id, a);
  assert.equal(plan.priorities[0].source.taskKey, cardOf(saved, 'routine-a').items[0].taskKey);
  assert.deepEqual(plan, second.state().dayHistory[current].plan);
  assert.deepEqual(plan.priorities[1].source, input.dayHistory[current].plan.priorities[1].source);
  assert.equal(
    first.run(`resolveTodayTask(todayPlan('${current}').priorities[1].source)`),
    undefined,
  );

  const reloaded = openHq(first.storage);
  assert.deepEqual(reloaded.state().completions, saved.completions);
  assert.deepEqual(reloaded.state().dayHistory, saved.dayHistory);
  assert.deepEqual(restoredIds(reloaded.state()), [a, b]);
  const exportedAgain = openHq();
  await exportedAgain.restore(await reloaded.export());
  assert.deepEqual(restoredIds(exportedAgain.state()), [a, b]);
  assert.deepEqual(exportedAgain.state().dayHistory, saved.dayHistory);

  const onStartup = openHq(new Map([[stateKey, legacy]]));
  assert.deepEqual(restoredIds(onStartup.state()), [a, b]);
  assert.deepEqual(onStartup.state().completions, saved.completions);
});

test('step IDs and old sources are repaired before legacy routine cards move or get new IDs', async () => {
  const input = duplicateRoutineFixture();
  const area = areaOf(input);
  area.name = 'Routines';
  const oldCard = area.cards.find((card) => card.id === 'routine-b');
  area.cards = area.cards.filter((card) => card !== oldCard);
  input.daily = { cards: [{ ...oldCard, id: 'routine-a' }] };
  delete input.routineAreasMigrated;
  const source = input.dayHistory[current].plan.priorities[0].source;
  source.area = '#daily';
  source.card = 'routine-a';
  input.dayHistory[current].plan.priorities[1].source.area = '#daily';
  input.dayHistory[known].routines[0].completionSource.boardId = '#daily';
  input.dayHistory[known].routines[0].completionSource.cardId = 'routine-a';
  const boardOnlyDate = '2026-11-27';
  const boardOnly = {
    id: 'shared-step',
    text: 'Only a board was recorded',
    area: 'Routines',
    completionSource: { boardId: areaId, boardName: 'Routines' },
  };
  input.completions[boardOnlyDate] = ['shared-step'];
  input.dayHistory[boardOnlyDate] = { routines: [boardOnly], tasks: [], inputs: {} };

  const legacy = JSON.stringify(input);
  const first = openHq();
  const second = openHq();
  await first.restore(legacy);
  await second.restore(legacy);
  const describe = (hq) => {
    const saved = hq.state();
    const moved = areaOf(saved).cards.find(
      ({ legacyRoutineId }) => legacyRoutineId === 'routine-a',
    );
    const id = moved.items[0].id;
    const focus = saved.dayHistory[current].plan.priorities[0].source;
    assert.notEqual(moved.id, 'routine-a');
    assert.notEqual(id, cardOf(saved, 'routine-a').items[0].id);
    assert.equal(focus.area, areaId);
    assert.equal(focus.card, moved.id);
    assert.equal(focus.id, id);
    assert.equal(saved.dayHistory[current].plan.priorities[1].source.id, id);
    assert.equal(saved.dayHistory[current].plan.priorities[1].source.card, moved.id);
    assert.equal(saved.dayHistory[known].routines[0].id, id);
    assert.deepEqual(saved.completions[known], [id]);
    assert.deepEqual(saved.completions[boardOnlyDate], ['shared-step']);
    assert.deepEqual(saved.dayHistory[boardOnlyDate].routines, [boardOnly]);
    assert.equal(status(hq, 'routine-a', boardOnlyDate), false);
    assert.equal(status(hq, moved.id, boardOnlyDate), false);
    return [id, focus.taskKey];
  };
  assert.deepEqual(describe(first), describe(second));
});

test('a previously saved marker or History row cannot claim a generated repair ID', async () => {
  const input = duplicateRoutineFixture();
  const original = openHq();
  await original.restore(JSON.stringify(input));
  const [fromMarker, fromHistory] = restoredIds(original.state());
  input.completions['2026-11-26'] = [fromMarker];
  const orphanedRow = { id: fromHistory, text: 'Past snapshot', area: 'Saved board' };
  input.dayHistory['2026-11-25'] = { inputs: {}, tasks: [], routines: [orphanedRow] };

  const restored = openHq();
  await restored.restore(JSON.stringify(input));
  for (const id of restoredIds(restored.state())) {
    assert.notEqual(id, fromMarker);
    assert.notEqual(id, fromHistory);
  }
  assert.deepEqual(restored.state().completions['2026-11-26'], [fromMarker]);
  assert.deepEqual(restored.state().dayHistory['2026-11-25'].routines, [orphanedRow]);
  assert.equal(status(restored, 'routine-a', '2026-11-26'), false);
  assert.equal(status(restored, 'routine-b', '2026-11-26'), false);
});

test('archived duplicates remain visible and resolved markers clear when their step is unchecked', async () => {
  const input = duplicateRoutineFixture();
  delete input.dayHistory[known].highlights;
  const archived = '2026-11-27';
  const firstRow = { id: 'shared-step', text: 'First source-less snapshot', area: 'Saved board' };
  const secondRow = { ...firstRow, text: 'Second source-less snapshot' };
  input.dayHistory[archived] = { inputs: {}, tasks: [], routines: [firstRow, secondRow] };
  input.completions[archived] = ['shared-step'];
  const legacy = JSON.stringify(input);

  const first = openHq();
  const second = openHq();
  await first.restore(legacy);
  await second.restore(legacy);
  const saved = first.state();
  const [raw, moved] = saved.dayHistory[archived].routines;
  assert.deepEqual(raw, firstRow);
  assert.notEqual(moved.id, 'shared-step');
  assert.deepEqual(
    { ...moved, id: moved.legacyRoutineStepId },
    {
      ...secondRow,
      legacyRoutineStepId: 'shared-step',
    },
  );
  assert.deepEqual(saved.dayHistory[archived], second.state().dayHistory[archived]);
  assert.deepEqual(saved.completions[archived], ['shared-step']);
  assert.equal(status(first, 'routine-a', archived), false);
  assert.equal(status(first, 'routine-b', archived), false);
  const activity = first.run(
    `JSON.stringify(historyActivity('${archived}', state.dayHistory['${archived}']))`,
  );
  assert.match(activity, /First source-less snapshot/);
  assert.match(activity, /Second source-less snapshot/);

  assert.equal(first.run(`historyHasEntry('${known}')`), true);
  assert.equal(
    first.run(
      `setTaskDone('routine', '${areaId}', 'routine-b', collection('routine', '${areaId}', 'routine-b')[0], false, '${known}')`,
    ),
    true,
  );
  assert.deepEqual(first.state().completions[known], []);
  assert.deepEqual(first.state().dayHistory[known].routines, []);
  assert.equal(first.run(`historyHasEntry('${known}')`), false);
});
