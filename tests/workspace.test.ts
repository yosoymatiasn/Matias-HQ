import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import {
  defaultAreaGroups,
  migrateAreaGroups,
  pruneUnusedStarterAreaGroups,
  validAreaGroups,
} from '../src/domain/area-groups.ts';
import type { PersonV1, WorkspaceV1 } from '../src/persistence/workspace-v1';
const require = createRequire(import.meta.url);
const { openHq, stateKey } = require('./helpers/hq.cjs');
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

test('legacy person references move to Links cards once on startup and restore', async () => {
  const data: WorkspaceV1 = migrationFixture();
  const directory = (data: WorkspaceV1) =>
    data.areas.find((area) => area.id === 'relationships')!.people!;
  const [sam] = directory(data);
  const reference = 'https://example.com/sam';
  const obsidian = 'obsidian://open?vault=Example&file=People%2FSam';
  sam.referenceLink = reference;
  sam.obsidian = obsidian;
  sam.futureDetails = { favorite: 'Coffee' };
  const existingReference = { id: 'site', name: 'Sam’s site', url: ` ${reference} ` };
  sam.cards!.push(
    { id: 'resources', type: 'links', title: 'Resources', items: [] },
    { id: 'websites', type: 'links', title: 'Websites', items: [existingReference] },
  );
  const legacy = {
    id: 'legacy-person',
    name: 'New friend',
    notes: 'Keep these notes',
    reminders: [{ id: 'reminder', text: 'Say hello' }],
    referenceLink: 'https://example.com/friend',
    obsidian,
  };
  const extension: PersonV1 = {
    id: 'extension',
    name: 'Another friend',
    cards: [],
    obsidian: '',
  };
  Object.assign(extension, { referenceLink: { saved: 'future data' } });
  directory(data).push(legacy, extension);
  const raw = JSON.stringify(data);

  const hq = openHq(new Map([[stateKey, raw]]));
  const people = (workspace: typeof hq) => directory(workspace.state());
  const linkItems = (person: PersonV1) =>
    person.cards!.find((card) => card.type === 'links')!.items!;
  const [savedSam, savedLegacy, savedExtension] = people(hq);
  assert.equal(savedSam.obsidian, '');
  assert.equal(Object.hasOwn(savedSam, 'referenceLink'), false);
  assert.deepEqual(savedSam.futureDetails, sam.futureDetails);
  const samLinks = savedSam.cards!.filter((card) => card.type === 'links');
  assert.deepEqual(
    samLinks.map((card) => card.id),
    ['resources', 'websites'],
  );
  assert.deepEqual(samLinks[1].items, [existingReference]);
  assert.deepEqual(
    samLinks[0].items!.map(({ name, url }) => ({ name, url })),
    [{ name: 'Obsidian note', url: obsidian }],
  );
  const [notes, reminders, links] = savedLegacy.cards!;
  assert.equal(notes.note, legacy.notes);
  assert.equal(reminders.legacyReminderId, legacy.id);
  assert.deepEqual(reminders.items, legacy.reminders);
  assert.equal(links.type, 'links');
  assert.equal(links.title, 'Links');
  assert.deepEqual(
    linkItems(savedLegacy).map((item) => item.url),
    [legacy.referenceLink, obsidian],
  );
  assert.deepEqual(savedExtension, extension);
  assert.deepEqual(people(openHq(hq.storage)), people(hq));

  const restoredLegacy = openHq();
  await restoredLegacy.restore(raw);
  const restoredPerson = people(restoredLegacy)[1];
  assert.deepEqual(
    linkItems(restoredPerson).map((item) => item.url),
    [legacy.referenceLink, obsidian],
  );

  hq.run(
    `personById(${JSON.stringify(legacy.id)}).cards.find(card => card.type === 'links').items.shift(); save()`,
  );
  const [remainingLink] = linkItems(people(openHq(hq.storage))[1]);
  assert.equal(remainingLink.url, obsidian);
  const restoredAfterDeletion = openHq();
  await restoredAfterDeletion.restore(await hq.export());
  assert.deepEqual(linkItems(people(restoredAfterDeletion)[1]), [remainingLink]);
});

test('Person membership normalizes older and restored workspaces without creating Area rosters', async () => {
  const data: WorkspaceV1 = migrationFixture();
  const area = data.areas.find(({ id }) => id === 'sandbox-example')!;
  const directory = data.areas.find(({ id }) => id === 'relationships')!;
  const [person] = directory.people!;
  person.areaIds = ['missing-area', area.id, 'relationships', area.id];
  const raw = JSON.stringify(data);
  const hq = openHq(new Map([[stateKey, raw]]));
  const saved = hq.state() as WorkspaceV1;
  const people = saved.areas.find(({ id }) => id === 'relationships')!.people!;
  assert.equal(people[0].id, person.id);
  assert.equal(people[0].cards?.[0].note, person.cards?.[0].note);
  assert.deepEqual(people[0].areaIds, [area.id, 'relationships']);
  assert.equal(saved.areas.find(({ id }) => id === area.id)?.peopleTab, undefined);
  assert.equal(hq.run('initializePeopleCards(state)'), false);
  const backup = await hq.export();
  const restored = openHq();
  await restored.restore(backup);
  const [restoredPerson] = (restored.state() as WorkspaceV1).areas.find(
    ({ id }) => id === 'relationships',
  )!.people!;
  assert.equal(restoredPerson.id, person.id);
  assert.deepEqual(restoredPerson.areaIds, [area.id, 'relationships']);

  directory.peopleHome = true;
  const directoryOnly = openHq(new Map([[stateKey, JSON.stringify(data)]]));
  assert.deepEqual(Array.from(directoryOnly.run('personAreaIds(personById("sample-person"))')), [
    area.id,
  ]);
});

test('Area routes reserve existing and retired slugs and preserve Area IDs through restore', async () => {
  const data: WorkspaceV1 = migrationFixture();
  const base = data.areas[0];
  base.name = 'Jázź!';
  delete base.routeSlug;
  data.retiredAreaRouteSlugs = ['jazz'];
  data.areas.push({
    ...structuredClone(base),
    id: 'another-jazz-id',
    name: 'Jazz?',
  });
  data.areas.push({
    ...structuredClone(base),
    id: 'existing-jazz-id',
    name: 'Previously renamed',
    routeSlug: 'jazz-2',
  });
  const workspace = openHq(new Map([[stateKey, JSON.stringify(data)]]));
  const routes = (hq: typeof workspace) =>
    (hq.state() as WorkspaceV1).areas.map(({ id, routeSlug }) => [id, routeSlug]);
  assert.deepEqual(routes(workspace), [
    ['sandbox-example', 'jazz-3'],
    ['spanish', 'spanish'],
    ['relationships', 'relationships'],
    ['routines', 'routines'],
    ['another-jazz-id', 'jazz-4'],
    ['existing-jazz-id', 'jazz-2'],
  ]);
  assert.equal(workspace.run('initializeHqState(state)'), false);
  const restored = openHq();
  await restored.restore(await workspace.export());
  assert.deepEqual(routes(restored), routes(workspace));
  assert.deepEqual(restored.state().retiredAreaRouteSlugs, ['jazz']);
});
