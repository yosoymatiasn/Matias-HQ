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

test('link snapshots preserve legacy owners, freeze nested data and reuse unchanged projections', () => {
  const hq = openFixture();
  hq.run(`state.areas[0].links[0].visual = {icon: '↗', hideFavicon: true};`);
  const first = hq.run("window.hqBridge.getLinks({ownerId:'sandbox-example',cardId:'links'})");
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.source));
  assert.ok(Object.isFrozen(first.items));
  assert.ok(Object.isFrozen(first.items[0]));
  assert.ok(Object.isFrozen(first.items[0].visual));
  assert.equal(first.items[0].name, hq.state().areas[0].links[0].name);
  hq.run("window.hqBridge.updateNote('sandbox-example','notes','Unrelated note edit');");
  assert.equal(
    hq.run("window.hqBridge.getLinks({ownerId:'sandbox-example',cardId:'links'})"),
    first,
  );
  hq.run("state.areas[0].links[0].visual.icon = '★'; save();");
  const next = hq.run("window.hqBridge.getLinks({ownerId:'sandbox-example',cardId:'links'})");
  assert.notEqual(next, first);
  assert.equal(first.items[0].visual.icon, '↗');
  assert.equal(next.items[0].visual.icon, '★');
  assert.equal(next.items[1], first.items[1]);
});

test('typed link commands resolve the named source rather than the current route', () => {
  const hq = openFixture();
  hq.run(`
    state.pinboard.cards.push({id:'resources',type:'links',title:'Other resources',items:[
      {id:'calendar',name:'An independent link',url:'https://example.com/independent'},
    ]});
    window.hqBridge.openLinkEditor({ownerId:'#pinboard',cardId:'resources'}, 'calendar');
  `);
  assert.equal(hq.select('#edit-title').textContent, 'Edit link');
  hq.submitEditor({ name: 'Changed at source', url: 'https://example.com/changed' });
  assert.equal(
    hq.state().pinboard.cards.find((card) => card.id === 'resources').items[0].name,
    'Changed at source',
  );
  assert.equal(hq.state().areas[0].links[0].name, 'Rehearsal calendar');
  hq.run(
    "window.hqBridge.openLinkEditor({ownerId:'#pinboard',cardId:'resources'}, 'deleted-link');",
  );
  assert.equal(hq.select('#editor').open, false);
  hq.run("window.hqBridge.openLinkEditor({ownerId:'#pinboard',cardId:'resources'});");
  hq.submitEditor({ name: 'New resource', url: 'https://example.com/new' });
  assert.equal(hq.state().pinboard.cards.find((card) => card.id === 'resources').items.length, 2);
});

test('link projections follow media changes and settings without changing stored shapes', async () => {
  const hq = openFixture();
  hq.run(`
    state.media = [{id:'image',title:'Photo',image:'data:image/jpeg;base64,AA=='}];
    state.areas[0].links[0].visual = {mediaId:'image'};
    state.areas[0].cards.find(card => card.id === 'links').linkLayout = 'grid';
    state.areas[0].cards.find(card => card.id === 'links').appearance = 'compact';
  `);
  const first = hq.run("window.hqBridge.getLinks({ownerId:'sandbox-example',cardId:'links'})");
  assert.equal(first.layout, 'grid');
  assert.equal(first.compact, true);
  assert.equal(first.items[0].image, 'data:image/jpeg;base64,AA==');
  hq.run("state.media[0].image='data:image/jpeg;base64,AQ==';save();");
  const second = hq.run("window.hqBridge.getLinks({ownerId:'sandbox-example',cardId:'links'})");
  assert.equal(second.items[0].image, 'data:image/jpeg;base64,AQ==');
  assert.equal(first.items[0].image, 'data:image/jpeg;base64,AA==');
  const backup = JSON.parse(await hq.export());
  assert.deepEqual(backup.data.areas[0].links[0].visual, { mediaId: 'image' });
  assert.equal(Object.hasOwn(backup.data.areas[0].links[0], 'image'), false);
  const restored = openFixture();
  await restored.restore(JSON.stringify(backup));
  assert.equal(
    restored.run(
      "window.hqBridge.getLinks({ownerId:'sandbox-example',cardId:'links'}).items[0].image",
    ),
    'data:image/jpeg;base64,AQ==',
  );
});

test('Reading projections are frozen, cached and contain only the selected presentation', () => {
  const hq = openFixture();
  const get = () =>
    hq.run("window.hqBridge.getReading({ownerId:'sandbox-example',cardId:'reading'})");
  const first = get();
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.item));
  assert.ok(Object.isFrozen(first.copy));
  assert.equal(first.item.id, 'scene-note');
  assert.equal(first.item.hasText, true);
  assert.equal(first.item.meta, 'Practice note · 2 min');
  assert.equal(Object.hasOwn(first.item, 'text'), false);
  hq.run("window.hqBridge.updateNote('sandbox-example','notes','Unrelated')");
  assert.equal(get(), first);
  hq.run("readingCardAt('sandbox-example','reading').items[0].minutes='3'");
  assert.equal(get().item.meta, 'Practice note · 3 min');
  assert.equal(first.item.meta, 'Practice note · 2 min');
  const spanish = hq.run("window.hqBridge.getReading({ownerId:'spanish',cardId:'cuentos'})");
  assert.equal(spanish.copy.read, 'Leer');
  assert.match(spanish.item.meta, /min aprox/);
  assert.equal(hq.run("window.hqBridge.getReading({ownerId:'missing',cardId:'reading'})"), null);
});

test('Reading commands rotate once, reject stale items and preserve persisted read progress', () => {
  const hq = openFixture();
  hq.run(
    "window.hqBridge.readingAction({ownerId:'sandbox-example',cardId:'reading'},'another','scene-note')",
  );
  assert.equal(hq.run("currentReading(readingCardAt('sandbox-example','reading')).id"), 'script');
  hq.run(
    "window.hqBridge.readingAction({ownerId:'sandbox-example',cardId:'reading'},'read','scene-note')",
  );
  assert.equal(
    hq.run("readingCardAt('sandbox-example','reading').items.filter(item=>item.read).length"),
    0,
  );
  hq.run(
    "window.hqBridge.readingAction({ownerId:'sandbox-example',cardId:'reading'},'read','script')",
  );
  const reopened = openHq(hq.storage);
  const view = reopened.run(
    "window.hqBridge.getReading({ownerId:'sandbox-example',cardId:'reading'})",
  );
  assert.equal(view.item.id, 'scene-note');
  assert.equal(view.unread, 1);
});

test('routine completion and restore reach the same Reading snapshot without new stored fields', async () => {
  const hq = openFixture();
  hq.run(`
    const rotation = readingCardAt('sandbox-example','reading');
    const routineStep = {id:'reading-step',text:'Read',readingRotation:{areaId:'sandbox-example',cardId:'reading'}};
    completeRoutineReading(routineStep,day()); save();
  `);
  assert.equal(
    hq.run("window.hqBridge.getReading({ownerId:'sandbox-example',cardId:'reading'}).item.id"),
    'script',
  );
  const backup = JSON.parse(await hq.export());
  const card = backup.data.areas[0].cards.find((card) => card.id === 'reading');
  assert.equal(card.items[0].read, true);
  assert.equal(Object.hasOwn(card, 'copy'), false);
  const restored = openFixture();
  await restored.restore(JSON.stringify(backup));
  assert.equal(
    restored.run("window.hqBridge.getReading({ownerId:'sandbox-example',cardId:'reading'}).unread"),
    1,
  );
});

test('header snapshots distinguish source from placement and retain stable frozen metadata', () => {
  const hq = openFixture();
  const source = "{ownerId:'sandbox-example',cardId:'notes'}";
  const direct = hq.run(`window.hqBridge.getCardHeader(${source})`);
  const pinned = hq.run(`window.hqBridge.getCardHeader(${source},'note-pin')`);
  assert.ok(Object.isFrozen(pinned));
  assert.ok(Object.isFrozen(pinned.origin));
  assert.equal(direct.origin, undefined);
  assert.equal(pinned.origin.label, 'Creative practice');
  assert.match(pinned.origin.href, /#\/areas\/creative-practice/);
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source},'missing')`), null);
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source})`), direct);
  hq.run(`window.hqBridge.renameCard(${source},'  A new\\n title  ',state.restoreId)`);
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source},'note-pin').title`), 'A new  title');
  assert.equal(direct.title, 'Rehearsal notes');
  const oldTitle = hq.state().areas[0].cards.find((card) => card.id === 'notes').title;
  hq.run(
    `state.restoreId='replacement';window.hqBridge.renameCard(${source},'Stale title',undefined)`,
  );
  assert.equal(hq.state().areas[0].cards.find((card) => card.id === 'notes').title, oldTitle);
});

test('title sessions finish once before renderer teardown and detach safely', () => {
  const hq = openFixture();
  hq.run(`
    const events=[];
    const dispose=window.hqBridge.attachRenderer({mount:()=>events.push('mount'),unmount:()=>events.push('unmount')});
    window.hqBridge.attachTitleEdit(options=>events.push('first:'+Boolean(options.rendering)));
    const detach=window.hqBridge.attachTitleEdit(options=>events.push('second:'+Boolean(options.rendering)));
    render(); detach(); finishCardTitleEdit(); dispose();
  `);
  assert.equal(hq.run("events.join(',')"), 'mount,first:false,second:true,unmount,mount,unmount');
});

test('settings commands resolve explicit card owners and reject stale pin placements', () => {
  const hq = openFixture();
  hq.run(
    "window.hqBridge.openCardSettings({ownerId:'#pinboard',cardId:'independent-note'},undefined,undefined)",
  );
  assert.equal(hq.select('#edit-title').textContent, 'Card settings');
  hq.run(
    "dialog.close();window.hqBridge.openCardSettings({ownerId:'sandbox-example',cardId:'notes'},'missing',undefined)",
  );
  assert.equal(hq.select('#editor').open, false);
});

function settingsFixture(cardId = 'links') {
  const hq = openFixture();
  hq.run(`
    let settingsSession;
    let settingsUnmounts = 0;
    const disposeSettings = window.hqBridge.attachSettingsRenderer({
      mount(hosts, session) { settingsSession = session; },
      unmount() { settingsUnmounts++; }
    });
    window.hqBridge.tryCardSettings({ownerId:'sandbox-example', cardId:${JSON.stringify(cardId)}});
  `);
  return hq;
}

test('settings projections are immutable and board refreshes retain the dialog session', () => {
  const hq = settingsFixture();
  const initial = hq.run('settingsSession.initial');
  assert.ok(Object.isFrozen(initial));
  assert.ok(Object.isFrozen(initial.colors));
  assert.ok(Object.isFrozen(initial.colors[0]));
  const count = hq.run('settingsUnmounts');
  hq.run(
    `settingsSession.change('cardView','compact'); settingsSession.change('cardTint','sage');`,
  );
  assert.equal(hq.run('settingsUnmounts'), count);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'links').tint, 'sage');
  hq.run(`portalEditor('Replacement', '<input>', null);`);
  assert.ok(hq.run('settingsUnmounts') > count);
  hq.run(`settingsSession.change('cardTint','rose');`);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'links').tint, 'sage');
});

test('settings commands reject invalid values and drafts from a replaced workspace', () => {
  const hq = settingsFixture();
  const before = hq.storage.get(stateKey);
  hq.run(
    `settingsSession.change('cardWidth','wide'); settingsSession.change('cardTint','bad'); settingsSession.change('cardTab','missing');`,
  );
  assert.equal(hq.storage.get(stateKey), before);
  hq.run(
    `state.restoreId = 'replacement'; settingsSession.change('cardView','compact'); settingsSession.changeVisual('X',''); settingsSession.setPinned(true);`,
  );
  assert.equal(hq.storage.get(stateKey), before);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'links').appearance, undefined);
});

test('settings visual commands reuse validation without mutating the opening projection', () => {
  const hq = settingsFixture();
  hq.run(`settingsSession.changeVisual('  ★  ', 'missing');`);
  assert.deepEqual(hq.state().areas[0].cards.find((c) => c.id === 'links').visual, { icon: '★' });
  assert.equal(hq.run('settingsSession.initial.icon'), '');
  hq.run(
    `settingsSession.changeVisual('', ''); settingsSession.close(); settingsSession.changeVisual('stale', '');`,
  );
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'links').visual, undefined);
});

test('settings renderer disposal closes the transaction and restores the vanilla fallback', () => {
  const hq = settingsFixture('notes');
  hq.run(`settingsSession.change('cardView','compact'); disposeSettings();`);
  assert.equal(hq.select('#editor').open, false);
  assert.equal(
    hq.run(`window.hqBridge.tryCardSettings({ownerId:'sandbox-example',cardId:'notes'})`),
    false,
  );
  hq.run(`settingsSession.change('cardView','');`);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'notes').appearance, 'compact');
});

test('task header progress follows completion while People and empty lists omit it', () => {
  const hq = openFixture();
  const source = "{ownerId:'sandbox-example',cardId:'tasks'}";
  const first = hq.run(`window.hqBridge.getCardHeader(${source})`);
  assert.equal(first.progress, '1/4 complete');
  hq.run(`state.areas[0].tasks.find(item=>item.id==='call').done=true;save();`);
  const next = hq.run(`window.hqBridge.getCardHeader(${source})`);
  assert.equal(next.progress, '2/4 complete');
  assert.notEqual(first, next);
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source})`), next);
  assert.equal(
    hq.run(
      `window.hqBridge.getCardHeader({ownerId:'#relationships/person/sample-person',cardId:'reminders'}).progress`,
    ),
    '',
  );
  hq.run('state.areas[0].tasks=[];save();');
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source}).progress`), '');
});

test('gallery header actions follow existing Compact, preview and shared-source rules', () => {
  const hq = openFixture();
  const source = "{ownerId:'sandbox-example',cardId:'gallery'}";
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source}).addPhotoLabel`), 'photo');
  hq.run(`state.areas[0].cards.find(c=>c.id==='gallery').appearance='compact';save();`);
  assert.equal(hq.run(`window.hqBridge.getCardHeader(${source}).addPhotoLabel`), undefined);
  hq.run(`state.areas[0].cards.find(c=>c.id==='gallery').appearance=undefined;
    state.profile.areaId='sandbox-example';
    state.areas[1].cards.push({id:'shared-gallery',type:'photos',title:'Shared gallery',sharedPhotoId:'gallery',items:[]});
  `);
  hq.run(`window.hqBridge.addCardPhoto({ownerId:'spanish',cardId:'shared-gallery'});`);
  assert.equal(hq.select('#edit-title').textContent, 'Add photo');
  hq.run(`dialog.close();window.hqBridge.addCardPhoto(${source},'missing-pin');`);
  assert.equal(hq.select('#editor').open, false);
});

test('scheduled routine header variants retain source links and explicit editor commands', () => {
  const hq = openFixture();
  const source = "{ownerId:'routines',cardId:'sample-daily'}";
  const normal = hq.run(`window.hqBridge.getCardHeader(${source})`);
  const scheduled = hq.run(
    `window.hqBridge.getCardHeader(${source},undefined,'scheduled-routine')`,
  );
  assert.equal(normal.origin, undefined);
  assert.equal(scheduled.origin.href, '#/areas/routines');
  assert.equal(scheduled.variant, 'scheduled-routine');
  assert.equal(
    hq.run(
      `window.hqBridge.getCardHeader({ownerId:'sandbox-example',cardId:'tasks'},undefined,'scheduled-routine')`,
    ),
    null,
  );
  hq.run(`window.hqBridge.openRoutineSchedule(${source});`);
  assert.equal(hq.select('#edit-title').textContent, 'Morning on Dashboard');
});

test('Task and Favorites settings expose only their supported controls and commands', () => {
  const tasks = settingsFixture('tasks');
  assert.equal(tasks.run('settingsSession.initial.compactAvailable'), false);
  assert.equal(tasks.run('settingsSession.initial.widthOptions.length'), 2);
  assert.equal(
    tasks.run(`settingsSession.initial.destinations.some(o=>o.value==='spanish')`),
    true,
  );
  const before = tasks.storage.get(stateKey);
  tasks.run(
    `settingsSession.change('cardView','compact');settingsSession.move('sandbox-example');`,
  );
  assert.equal(tasks.storage.get(stateKey), before);
  const favorites = settingsFixture('favorites');
  assert.equal(favorites.run('settingsSession.initial.compactAvailable'), false);
  assert.equal(favorites.run('settingsSession.initial.widthOptions.length'), 0);
  assert.equal(
    favorites.run(`settingsSession.initial.destinations.some(o=>o.value==='spanish')`),
    true,
  );
  const saved = favorites.storage.get(stateKey);
  favorites.run(
    `settingsSession.change('cardWidth','half');settingsSession.close();settingsSession.move('spanish');`,
  );
  assert.equal(favorites.storage.get(stateKey), saved);
});

test('Moving legacy Note and Links cards makes them independent and restorable', () => {
  const hq = settingsFixture('notes');
  const before = hq.state().areas[0];
  hq.run(`
    settingsSession.move('spanish');
    window.hqBridge.tryCardSettings({ownerId:'sandbox-example', cardId:'links'});
    settingsSession.move('spanish');
  `);
  const restored = openHq(hq.storage).state();
  const [source, target] = restored.areas;
  assert.equal(source.notes, '');
  assert.deepEqual(source.links, []);
  const note = target.cards.find((c) => c.type === 'notes');
  const links = target.cards.find((c) => c.type === 'links');
  assert.notEqual(note.id, 'notes');
  assert.notEqual(links.id, 'links');
  assert.equal(note.note, before.notes);
  assert.deepEqual(links.items, before.links);
});

test('Pinboard and Dashboard accept portable routines, reading rotations and Favorites', () => {
  const hq = openFixture();
  hq.run(`
    const [creative, spanish, , routines] = state.areas;
    const reading = spanish.cards.find(card => card.type === 'reading');
    const morning = routines.cards.find(card => card.type === 'routine');
    const favorites = creative.cards.find(card => card.type === 'music-favorites');
    const readingStep = morning.items.find(item => item.readingRotation?.cardId === reading.id);
    movePortalCard(reading, spanish, state.pinboard);
    movePortalCard(morning, routines, state.pinboard);
    movePortalCard(favorites, creative, state.pinboard);
  `);
  assert.equal(hq.run('valid(state)'), true);
  assert.equal(hq.run('readingStep.readingRotation.areaId'), '#pinboard');
  assert.equal(hq.run('musicFavoritesCard() === favorites'), true);
  assert.equal(
    hq.run("scheduledDashboardRoutines().some(r => r.id === '#pinboard' && r.card === morning)"),
    true,
  );
  hq.run(`
    for (const card of [reading, morning, favorites]) movePortalCard(card, state.pinboard, state.dashboard);
    save();
  `);
  const restored = openHq(hq.storage);
  assert.equal(restored.run('valid(state)'), true);
  assert.equal(
    restored
      .state()
      .dashboard.cards.filter((c) => ['routine', 'reading', 'music-favorites'].includes(c.type))
      .length,
    3,
  );
  assert.equal(hq.run('readingStep.readingRotation.areaId'), '#home');
});

test('Moving a gallery source and its linked view keeps the gallery editable across boards', () => {
  const { galleryFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(galleryFixture())]]));
  hq.run(`
    const area = state.areas[0];
    const source = area.cards.find(card => card.id === 'gallery');
    const alias = area.cards.find(card => card.id === 'linked-gallery');
    movePortalCard(source, area, state.pinboard);
    movePortalCard(alias, area, state.dashboard);
    save();
  `);
  const restored = openHq(hq.storage);
  assert.equal(restored.run('valid(state)'), true);
  assert.equal(
    restored.run(`
    const alias = state.dashboard.cards.find(card => card.id === 'linked-gallery');
    galleryCardSource('#home', alias).ownerId;
  `),
    '#pinboard',
  );
  assert.ok(restored.run('portalCardItems(state.dashboard, alias).length') > 0);
  assert.equal(restored.run('portalCardItems(state.dashboard, alias)[0].galleryCrop.x'), 22);
});

test('Favorites settings moves preserve tracks and pin identity through ID collisions', () => {
  const hq = settingsFixture('favorites');
  hq.run(`
    const favorite = state.areas[0].cards.find(c=>c.id==='favorites');
    const tracksBefore = JSON.stringify(favorite.items);
    state.areas[1].cards.push({...favorite,items:[],title:'Existing destination'});
    state.dashboard.cards.push({id:'favorite-pin',type:'pinned',areaId:'sandbox-example',cardId:favorite.id});
    state.areas[0].slots={4:[{id:favorite.id,start:0,row:1}],2:[{id:favorite.id,start:0,row:1}]};
    settingsSession.move('sandbox-example');
  `);
  assert.equal(hq.run(`favorite.id`), 'favorites');
  hq.run(`settingsSession.move('spanish');`);
  assert.equal(hq.run('state.areas[0].cards.includes(favorite)'), false);
  assert.notEqual(hq.run('favorite.id'), 'favorites');
  assert.equal(hq.run('JSON.stringify(favorite.items)'), hq.run('tracksBefore'));
  const pin = hq.state().dashboard.cards.find((c) => c.id === 'favorite-pin');
  assert.equal(pin.areaId, 'spanish');
  assert.equal(pin.cardId, hq.run('favorite.id'));
  assert.deepEqual(hq.state().areas[0].slots, { 4: [], 2: [] });
  assert.equal(hq.run('favorite.tabId'), undefined);
  hq.run(`settingsSession.change('cardTint','rose');`);
  assert.equal(hq.run('favorite.tint'), undefined);
});

test('Dashboard Task settings moves preserve Focus identity and completion History', () => {
  const hq = settingsFixture('tasks');
  hq.run(`
    createTodayTask();
    onEdit({taskText:{value:'Moved task from settings'},taskList:{value:''}});
    const dashboardTaskCard = state.dashboard.cards.find(c=>c.type==='tasks');
    const movedTask = dashboardTaskCard.items[0];
    const taskKeyBefore = movedTask.taskKey;
    const priority = todayPlan().priorities.find(p=>p.text==='Moved task from settings');
    state.areas[0].cards.push({...makePortalCard('tasks','ID collision'),id:dashboardTaskCard.id});
    setTaskDone('area-task',DASHBOARD_PORTAL_ID,dashboardTaskCard.id,movedTask,true);
    window.hqBridge.tryCardSettings({ownerId:DASHBOARD_PORTAL_ID,cardId:dashboardTaskCard.id});
    settingsSession.move('sandbox-example');
  `);
  assert.equal(hq.run('resolveTodayTask(priority.source).task === movedTask'), true);
  assert.equal(hq.run('movedTask.taskKey'), hq.run('taskKeyBefore'));
  assert.equal(hq.run('movedTask.done'), true);
  assert.equal(
    hq.run(
      `dailyEntry(day()).tasks.some(t=>t.id===taskLogId('area-task','sandbox-example',dashboardTaskCard.id,movedTask.id))`,
    ),
    true,
  );
  const reloaded = openHq(hq.storage);
  assert.equal(reloaded.run(`state.areas[0].cards.find(c=>c.title==='Tasks').items[0].done`), true);
});

test('Routine settings keep reset, pin and completion rules and reject stale sessions', () => {
  const hq = settingsFixture('routine');
  assert.equal(hq.run('settingsSession.initial.canPin'), false);
  const before = hq.storage.get(stateKey);
  hq.run("settingsSession.changeRoutine({mode:'window',start:'22:00',end:'22:00'})");
  assert.equal(hq.storage.get(stateKey), before);
  hq.run(
    "settingsSession.changeRoutine({mode:'window',start:'22:00',end:'03:00'});settingsSession.change('routineNote','  Keep this  ')",
  );
  assert.equal(
    hq.run("routineDate('sandbox-example','routine',new Date(2026,11,2,1))"),
    '2026-12-01',
  );
  assert.equal(
    hq.run("portalById('sandbox-example').cards.find(c=>c.id==='routine').note"),
    'Keep this',
  );
  assert.ok(hq.run("dashboardCardPin('sandbox-example','routine')"));
  hq.run('settingsSession.close()');
  const saved = hq.storage.get(stateKey);
  hq.run(
    "settingsSession.changeRoutine({mode:'off'});settingsSession.change('routineNote','late')",
  );
  assert.equal(hq.storage.get(stateKey), saved);
});

test('Upcoming settings retain saved scopes and categories and reject empty or stale changes', () => {
  const hq = settingsFixture('upcoming');
  assert.ok(Object.isFrozen(hq.run('settingsSession.initial.upcoming.sources.tasks[0]')));
  const before = hq.storage.get(stateKey);
  assert.equal(hq.run('settingsSession.changeUpcoming({tasks:null,nyc:null},7)'), false);
  assert.equal(hq.storage.get(stateKey), before);
  hq.run(
    "settingsSession.changeUpcoming({tasks:[['sandbox-example','tasks','area-task']],nyc:['missing-category']},14)",
  );
  const description = hq.run(
    "settingsSession.describeUpcoming({tasks:[['sandbox-example','tasks','area-task']],nyc:['missing-category']},14)",
  );
  assert.ok(
    description.groups[0].options.some(
      (o) => o.value === '["sandbox-example","tasks","area-task"]',
    ),
  );
  assert.ok(description.groups[1].options.some((o) => o.label === 'Unavailable category'));
  hq.run("state.restoreId='different';");
  const saved = hq.storage.get(stateKey);
  assert.equal(hq.run('settingsSession.changeUpcoming({tasks:[],nyc:null},30)'), false);
  assert.equal(hq.storage.get(stateKey), saved);
});

test('Gallery settings expose immutable previews and retain photo references through changes', () => {
  const hq = settingsFixture('gallery');
  const before = hq.run(
    "JSON.stringify(portalCardItems(state.areas[0],state.areas[0].cards.find(c=>c.id==='gallery')))",
  );
  assert.ok(Object.isFrozen(hq.run('settingsSession.initial.gallery.photos')));
  hq.run(
    "settingsSession.change('galleryFrame','portrait');settingsSession.change('galleryThumbnailSize','large');settingsSession.change('cardView','compact');",
  );
  assert.equal(hq.run('settingsSession.getGallery().shape'), 'portrait');
  assert.equal(hq.run('settingsSession.getGallery().strip'), true);
  assert.equal(
    hq.run(
      "JSON.stringify(portalCardItems(state.areas[0],state.areas[0].cards.find(c=>c.id==='gallery')))",
    ),
    before,
  );
  const saved = hq.storage.get(stateKey);
  hq.run(
    "settingsSession.change('galleryFrame','invalid');settingsSession.change('galleryThumbnailSize','invalid');",
  );
  assert.equal(hq.storage.get(stateKey), saved);
});

test('feature settings commands do not retain caller-owned mutable objects', () => {
  const routine = settingsFixture('routine');
  routine.run(
    "const nextSchedule={mode:'window',start:'22:00',end:'03:00'};settingsSession.changeRoutine(nextSchedule);nextSchedule.start='08:00';",
  );
  assert.equal(
    routine.run("state.areas[0].cards.find(c=>c.id==='routine').dashboardRoutine.start"),
    '22:00',
  );
  const upcoming = settingsFixture('upcoming');
  upcoming.run(
    "const scopes={tasks:[['spanish']],nyc:[]};settingsSession.changeUpcoming(scopes,14);scopes.tasks[0][0]='changed';scopes.nyc.push('changed');",
  );
  assert.equal(
    upcoming.run("state.areas[0].cards.find(c=>c.id==='upcoming').upcoming.taskScopes[0][0]"),
    'spanish',
  );
  assert.equal(
    upcoming.run("state.areas[0].cards.find(c=>c.id==='upcoming').upcoming.nycCategories.length"),
    0,
  );
});

test('sidebar snapshots are cached immutable projections without workspace content', () => {
  const hq = openFixture();
  const first = hq.run('window.hqBridge.getSidebar()');
  assert.equal(hq.run('window.hqBridge.getSidebar()'), first);
  assert.equal(first.activeHref, '#/areas/creative-practice');
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.sections));
  assert.ok(Object.isFrozen(first.sections[0].links[0]));
  assert.deepEqual(Object.keys(first.sections[0].links[0]).sort(), ['href', 'icon', 'id', 'label']);
  hq.run("state.areas[0].notes='Unrelated edit';save();");
  assert.equal(hq.run('window.hqBridge.getSidebar()'), first);
  hq.run("state.areas[0].name='New name';save();");
  const next = hq.run('window.hqBridge.getSidebar()');
  assert.notEqual(next, first);
  assert.equal(
    first.sections.flatMap((section) => section.links).find((link) => link.id === 'sandbox-example')
      .label,
    'Creative practice',
  );
  assert.equal(
    next.sections.flatMap((section) => section.links).find((link) => link.id === 'sandbox-example')
      .label,
    'New name',
  );
});

test('sidebar renderer survives board refresh and detaches to the vanilla path', () => {
  const hq = openFixture();
  hq.run(
    'let sidebarRenders=0;const detachSidebar=window.hqBridge.attachSidebarRenderer(()=>sidebarRenders++);',
  );
  const before = hq.run('sidebarRenders');
  hq.run('render();');
  assert.equal(hq.run('sidebarRenders'), before + 1);
  hq.run("window.hqBridge.renderSidebar('#spanish');");
  assert.equal(hq.run('window.hqBridge.getSidebar().activeHref'), '#spanish');
  hq.run('detachSidebar();');
  assert.equal(hq.run("window.hqBridge.renderSidebar('#home')"), false);
});

test('sidebar commands preserve storage keys and publish failed-save changes', () => {
  const hq = openFixture();
  hq.run('let sidebarNotices=0;window.hqBridge.subscribe(()=>sidebarNotices++);');
  const before = hq.storage.get(stateKey);
  hq.run("window.hqBridge.toggleSidebarGroup('missing');");
  assert.equal(hq.storage.get(stateKey), before);
  hq.run("window.hqBridge.toggleSidebarGroup('practice');window.hqBridge.toggleSidebarPin();");
  const saved = hq.state();
  assert.equal(saved.areaGroups.find((group) => group.id === 'practice').collapsed, true);
  assert.equal(saved.preferences.sidebar.pinned, false);
  assert.equal(hq.run('sidebarNotices'), 2);
  const stored = hq.storage.get(stateKey);
  hq.run(
    "localStorage.setItem=()=>{throw new Error('Synthetic quota failure')};window.hqBridge.toggleSidebarPin();",
  );
  assert.equal(hq.run('window.hqBridge.getSidebar().pinned'), true);
  assert.equal(hq.storage.get(stateKey), stored);
  assert.equal(hq.run('sidebarNotices'), 3);
});

test('tab projections preserve saved route identity and synthetic People tabs', () => {
  const hq = openFixture();
  const tabs = hq.run("window.hqBridge.getPortalTabs('sandbox-example')");
  assert.ok(Object.isFrozen(tabs));
  assert.ok(Object.isFrozen(tabs.links[0]));
  assert.equal(tabs.activeId, 'work');
  assert.equal(tabs.links[1].href, '#/areas/creative-practice/tab/references');
  hq.location.hash = '#relationships/people';
  const people = hq.run("window.hqBridge.getPortalTabs('relationships')");
  assert.equal(people.people, true);
  assert.equal(people.canRename, false);
  assert.equal(people.links.find((link) => link.current).title, 'People');
  hq.location.hash = '#relationships';
  const overview = hq.run("window.hqBridge.getPortalTabs('relationships')");
  assert.equal(overview.canRename, false);
  assert.equal(overview.activeId, 'overview');
  assert.equal(hq.run("window.hqBridge.getPortalTabs('missing')"), null);
});

test('React tab rename commands preserve content and reject stale or invalid sources', () => {
  const hq = openFixture();
  hq.run(
    "const tabSource=window.hqBridge.getPortalTabs('sandbox-example');const cardData=JSON.stringify(state.areas[0].cards);",
  );
  assert.equal(hq.run("window.hqBridge.renamePortalTab(tabSource,'  ')"), false);
  assert.equal(hq.run("window.hqBridge.renamePortalTab(tabSource,'Practice')"), true);
  assert.equal(hq.run('state.areas[0].tabs[0].title'), 'Practice');
  assert.equal(hq.run('JSON.stringify(state.areas[0].cards)===cardData'), true);
  const saved = hq.storage.get(stateKey);
  hq.run("state.restoreId='changed';");
  assert.equal(hq.run("window.hqBridge.renamePortalTab(tabSource,'Late')"), false);
  hq.run("window.hqBridge.portalTabAction('add',tabSource)");
  assert.equal(hq.storage.get(stateKey), saved);
});

test('top bar commands preserve existing theme storage and reject stale page actions', () => {
  const hq = openFixture();
  hq.run(
    "const topBarSource={ownerId:'missing',personId:''};window.hqBridge.topBarAction('area',topBarSource);",
  );
  assert.notEqual(hq.select('#editor').open, true);
  const before = hq.state().preferences.appearance.mode;
  hq.run("window.hqBridge.topBarAction('theme',topBarSource);");
  assert.notEqual(hq.state().preferences.appearance.mode, before);
  hq.run("window.hqBridge.topBarAction('theme',topBarSource);");
  assert.equal(hq.state().preferences.appearance.mode, before);
});

test('action text snapshots are stable, source-bound and immutable', () => {
  const hq = openFixture();
  hq.run(
    "const actionRow={dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:state.areas[0].tasks[0].id}};const actionSource=window.hqBridge.getActionSource(actionRow);",
  );
  const source = hq.run('actionSource');
  const first = hq.run('window.hqBridge.getActionText(actionSource)');
  assert.ok(Object.isFrozen(source));
  assert.ok(Object.isFrozen(first));
  assert.equal(hq.run('window.hqBridge.getActionText(actionSource)'), first);
  assert.equal(
    hq.run(
      "window.hqBridge.commitActionText(actionSource,'text','  Revised\\n title  ',window.hqBridge.getActionText(actionSource).text)",
    ),
    true,
  );
  assert.equal(hq.run('window.hqBridge.getActionText(actionSource).text'), 'Revised  title');
  assert.notEqual(hq.run('window.hqBridge.getActionText(actionSource)'), first);
  assert.notEqual(first.text, 'Revised  title');
  assert.equal(
    hq.run("window.hqBridge.getActionSource({dataset:{taskRow:'bad',area:'',card:'',id:''}})"),
    null,
  );
});

test('action text commands reject stale restore, changed identity, blank and oversized titles', () => {
  const hq = openFixture();
  hq.run(
    "const actionSource=window.hqBridge.getActionSource({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:state.areas[0].tasks[0].id}});const originalText=state.areas[0].tasks[0].text;",
  );
  for (const raw of ['', '  \n ', 'x'.repeat(251)])
    assert.equal(
      hq.run(
        `window.hqBridge.commitActionText(actionSource,'text',${JSON.stringify(raw)},originalText)`,
      ),
      false,
    );
  hq.run("state.areas[0].tasks[0].taskKey='replaced-source';");
  assert.equal(
    hq.run("window.hqBridge.commitActionText(actionSource,'text','Late',originalText)"),
    false,
  );
  hq.run("state.restoreId='replacement-workspace';");
  assert.equal(hq.run('window.hqBridge.getActionText(actionSource)'), null);
});

test('action text edits preserve schedules and publish failed-save notes with one session', () => {
  const hq = openFixture();
  hq.run(
    "const actionSource=window.hqBridge.getActionSource({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:state.areas[0].tasks[0].id}});const beforeTask=JSON.stringify(state.areas[0].tasks[0]);let actionNotices=0;window.hqBridge.subscribe(()=>actionNotices++);",
  );
  const before = JSON.parse(hq.run('beforeTask'));
  hq.run(
    "window.hqBridge.commitActionText(actionSource,'text','New action',state.areas[0].tasks[0].text);",
  );
  const next = hq.state().areas[0].tasks[0];
  assert.deepEqual({ ...next, text: before.text }, before);
  const saved = hq.storage.get(stateKey);
  hq.run(
    "localStorage.setItem=()=>{throw new Error('Synthetic quota')};window.hqBridge.commitActionText(actionSource,'notes','  Updated note  ',state.areas[0].tasks[0].notes);",
  );
  assert.equal(hq.run('window.hqBridge.getActionText(actionSource).notes'), 'Updated note');
  assert.equal(hq.storage.get(stateKey), saved);
  assert.equal(hq.run('actionNotices'), 2);
  hq.run(
    'let finished=0;window.hqBridge.attachActionTextEdit(()=>finished++);window.hqBridge.attachActionTextEdit(()=>finished++);finishTaskTextEdit();finishTaskTextEdit();',
  );
  assert.equal(hq.run('finished'), 2);
});

test('completion projections are immutable and source changes preserve History', () => {
  const hq = openFixture();
  hq.run(
    "const task=state.areas[0].tasks[0];const completion=window.hqBridge.getCompletionTarget({dataset:{toggle:'area-task'},id:'c-'+task.id,closest:()=>({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:task.id}})});",
  );
  hq.change(
    {
      toggle: 'area-task',
      area: 'sandbox-example',
      card: 'tasks',
      id: hq.run('task.id'),
      reactCompletionInput: '',
    },
    true,
  );
  assert.equal(hq.run('Boolean(task.done)'), false);
  const first = hq.run('window.hqBridge.getCompletion(completion)');
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(hq.run('completion')));
  assert.equal(hq.run('window.hqBridge.getCompletion(completion)'), first);
  assert.equal(hq.run('window.hqBridge.completeAction(completion,true)'), true);
  assert.equal(hq.run('task.done'), true);
  assert.equal(hq.run('window.hqBridge.getCompletion(completion).checked'), true);
  assert.equal(hq.run('dailyEntry(day()).tasks.filter(entry=>entry.text===task.text).length'), 1);
  hq.run('window.hqBridge.completeAction(completion,false)');
  assert.equal(hq.run('dailyEntry(day()).tasks.filter(entry=>entry.text===task.text).length'), 0);
});

test('completion rejects replaced sources and storage failures keep in-memory completion', () => {
  const hq = openFixture();
  hq.run(
    "const task=state.areas[0].tasks[0];const target={kind:'task',source:window.hqBridge.getActionSource({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:task.id}})};",
  );
  const saved = hq.storage.get(stateKey);
  hq.run("localStorage.setItem=()=>{throw new Error('Synthetic quota')};");
  assert.equal(hq.run('window.hqBridge.completeAction(target,true)'), true);
  assert.equal(hq.storage.get(stateKey), saved);
  assert.equal(hq.run('task.done'), true);
  hq.run("task.taskKey='replacement-identity';");
  assert.equal(hq.run('window.hqBridge.completeAction(target,false)'), false);
  hq.run("state.restoreId='replacement-workspace';");
  assert.equal(hq.run('window.hqBridge.getCompletion(target)'), null);
});

test('Focus completion distinguishes standalone, missing and replaced links', () => {
  const hq = openFixture();
  hq.run(
    "getTodayPlan().priorities.push({id:'standalone',text:'Standalone',area:'',status:'pending'},{id:'missing',text:'Missing',area:'',status:'pending',source:{type:'area-task',area:'missing',card:'tasks',id:'lost'}});const standalone=window.hqBridge.getCompletionTarget({dataset:{todayPriority:'standalone'}});const missing=window.hqBridge.getCompletionTarget({dataset:{todayPriority:'missing'}});",
  );
  assert.equal(hq.run('window.hqBridge.completeAction(standalone,true)'), true);
  assert.equal(hq.run('window.hqBridge.getCompletion(standalone).checked'), true);
  assert.equal(hq.run('window.hqBridge.getCompletion(missing).disabled'), true);
  assert.equal(hq.run('window.hqBridge.completeAction(missing,true)'), false);
  hq.run(
    "getTodayPlan().priorities.find(item=>item.id==='standalone').source={type:'area-task',area:'missing',card:'tasks',id:'changed'};",
  );
  assert.equal(hq.run('window.hqBridge.completeAction(standalone,false)'), false);
});

test('routine completion retains the overnight occurrence and rejects an expired checkbox', () => {
  const hq = openFixture();
  hq.run(`
    const NativeDate=Date;let clock=new NativeDate(2026,11,3,0,5);
    Date=class extends NativeDate {constructor(...args){super(...(args.length?args:[clock.getTime()]));}};
    const card=state.areas[0].cards.find(card=>card.type==='routine');
    card.dashboardRoutine={mode:'window',start:'21:00',end:'01:00'};
    const step=portalCardItems(state.areas[0],card)[0];
    const target={kind:'task',source:window.hqBridge.getActionSource({dataset:{taskRow:'routine',area:'sandbox-example',card:card.id,id:step.id}}),occurrence:actionDate('routine','sandbox-example',card.id)};
  `);
  assert.equal(hq.run('target.occurrence'), '2026-12-02');
  assert.equal(hq.run('window.hqBridge.completeAction(target,true)'), true);
  assert.equal(hq.run("state.completions['2026-12-02'].includes(step.id)"), true);
  hq.run('clock=new NativeDate(2026,11,3,21,0)');
  assert.equal(hq.run('window.hqBridge.completeAction(target,false)'), false);
  assert.equal(hq.run("state.completions['2026-12-02'].includes(step.id)"), true);
});

test('action buttons retain immutable labels and guard stale source commands', () => {
  const hq = openFixture();
  hq.run(
    "const task=state.areas[0].tasks.find(item=>item.id==='call');const source=window.hqBridge.getActionSource({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:task.id}});const target={kind:'source',source,allowFocus:true};",
  );
  const initial = hq.run('window.hqBridge.getActionButtons(target)');
  assert.ok(Object.isFrozen(initial));
  assert.equal(hq.run('window.hqBridge.getActionButtons(target)'), initial);
  assert.equal(initial.selected, false);
  assert.equal(hq.run("window.hqBridge.actionButton(target,'focus')"), true);
  assert.equal(
    hq.run("getTodayPlan().priorities.filter(item=>item.source?.id==='call').length"),
    1,
  );
  hq.run(
    "const currentButtonsTarget={...target,source:window.hqBridge.getActionSource({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:task.id}})};",
  );
  assert.equal(hq.run('window.hqBridge.getActionButtons(currentButtonsTarget).selected'), true);
  hq.run("state.restoreId='replaced-workspace';");
  assert.equal(hq.run("window.hqBridge.actionButton(currentButtonsTarget,'focus')"), false);
  assert.equal(hq.run("window.hqBridge.actionButton(currentButtonsTarget,'details')"), false);
});

test('Focus removal rejects changed links and restores standalone priorities through shared undo', () => {
  const hq = openFixture();
  hq.run(
    "getTodayPlan().priorities.push({id:'standalone',text:'Standalone',area:'',status:'pending'});const target={kind:'focus',priority:window.hqBridge.getCompletionTarget({dataset:{todayPriority:'standalone'}})};",
  );
  assert.equal(hq.run("window.hqBridge.actionButton(target,'details')"), false);
  assert.equal(hq.run("window.hqBridge.actionButton(target,'remove')"), true);
  assert.equal(hq.run("getTodayPlan().priorities.some(item=>item.id==='standalone')"), false);
  hq.select('#toast-undo').onclick();
  assert.equal(hq.run("getTodayPlan().priorities.some(item=>item.id==='standalone')"), true);
  hq.run(
    "getTodayPlan().priorities.find(item=>item.id==='standalone').source={type:'area-task',area:'missing',card:'tasks',id:'lost'};",
  );
  assert.equal(hq.run("window.hqBridge.actionButton(target,'remove')"), false);
});

test('quick date renderer replacement keeps the active renderer and supports native fallback', () => {
  const hq = openFixture();
  hq.run(
    'const form={};const session={dueDate:"2026-12-02",save:()=>true};let first=0;let second=0;',
  );
  assert.equal(hq.run('window.hqBridge.mountQuickDate(form,session)'), false);
  hq.run(
    'const disposeFirst=window.hqBridge.attachQuickDateRenderer({mount:()=>first++,unmount:()=>first--});const disposeSecond=window.hqBridge.attachQuickDateRenderer({mount:()=>second++,unmount:()=>second--});disposeFirst();',
  );
  assert.equal(hq.run('window.hqBridge.mountQuickDate(form,session)'), true);
  assert.equal(hq.run('first'), 0);
  assert.equal(hq.run('second'), 1);
  hq.run('window.hqBridge.unmountQuickDate(form);disposeSecond();');
  assert.equal(hq.run('second'), 0);
  assert.equal(hq.run('window.hqBridge.mountQuickDate(form,session)'), false);
});

test('action details expose immutable drafts without freezing workspace data', () => {
  const hq = openFixture();
  hq.run("const opening=actionDetailsOpening('area-task','sandbox-example','tasks','submit');");
  const opening = hq.run('opening');
  assert.ok(Object.isFrozen(opening));
  assert.ok(Object.isFrozen(opening.initial.links[0]));
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0])'), false);
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0].links)'), false);
  assert.equal(hq.run("actionDetailsOpening('area-task','missing','tasks','submit')"), null);
});

test('action detail validation rejects invalid drafts without partial source writes', () => {
  const hq = openFixture();
  hq.run(
    "const opening=actionDetailsOpening('area-task','sandbox-example','tasks','submit');const before=JSON.stringify(state);",
  );
  for (const [patch, field] of [
    [{ schedule: { repeat: 'weekly', days: [] } }, 'schedule'],
    [{ dueDate: '2026-02-30' }, 'schedule'],
    [{ links: [{ name: 'Bad', url: 'javascript:alert(1)' }] }, 'links'],
    [{ readingRotation: 'missing' }, 'rotation'],
    [{ destinationId: 'missing' }, 'destination'],
    [{ text: '   ' }, 'text'],
    [{ music: 'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO' }, 'music'],
  ]) {
    const result = hq.run(
      `commitActionDetails(opening,{...opening.initial,text:'Changed',...${JSON.stringify(patch)}})`,
    );
    assert.equal(result.ok, false);
    assert.equal(result.field, field);
    assert.equal(hq.run('JSON.stringify(state)'), hq.run('before'));
  }
});

test('action details copy draft data and preserve an untouched note changed elsewhere', () => {
  const hq = openFixture();
  hq.run(
    "const opening=actionDetailsOpening('area-task','sandbox-example','tasks','submit');state.areas[0].tasks[0].notes='Later note';const draft={...opening.initial,text:'Changed',schedule:{repeat:'weekly',days:[1,3]},links:[{name:'Notes',url:'https://example.org/notes'}]};",
  );
  assert.equal(hq.run('commitActionDetails(opening,draft).ok'), true);
  hq.run("draft.schedule.days.push(5);draft.links[0].name='Caller mutation';");
  const task = hq.state().areas[0].tasks[0];
  assert.equal(task.notes, 'Later note');
  assert.deepEqual(task.schedule.days, [1, 3]);
  assert.equal(task.links[0].name, 'Notes');
  hq.run("state.restoreId='replaced';");
  assert.equal(hq.run('commitActionDetails(opening,draft).field'), 'source');
});

test('action details sessions reject late commands after replacement, close and restore', () => {
  const hq = openFixture();
  hq.run(
    "let session;let unmounts=0;const dispose=window.hqBridge.attachActionDetailsRenderer({mount(hosts,next){session=next;return ()=>true;},unmount(){unmounts++;}});editTaskDate('area-task','sandbox-example','tasks','submit');const oldSession=session;",
  );
  hq.run("portalEditor('Replacement','',null);");
  assert.equal(hq.run('oldSession.commit(oldSession.opening.initial).ok'), false);
  hq.run(
    "editTaskDate('area-task','sandbox-example','tasks','submit');const restoredSession=session;state.restoreId='replaced';",
  );
  assert.equal(hq.run('restoredSession.commit(restoredSession.opening.initial).ok'), false);
  const before = hq.state();
  hq.run('restoredSession.remove(false)');
  assert.deepEqual(hq.state(), before);
  hq.run(
    "editTaskDate('area-task','sandbox-example','tasks','submit');const closedSession=session;dispose();",
  );
  assert.equal(hq.run('closedSession.commit(closedSession.opening.initial).ok'), false);
  assert.equal(hq.run('dialog.open'), false);
  assert.ok(hq.run('unmounts') >= 3);
  hq.run("editTaskDate('area-task','sandbox-example','tasks','submit');");
  assert.match(hq.select('#fields').innerHTML, /name="taskText"/);
});

test('action rows project stable immutable source data without freezing live items', () => {
  const hq = openFixture();
  hq.run(
    "state.areas[0].tasks[0].links[0].extra={label:'Retained metadata'};const rowTarget=window.hqBridge.getActionRowTarget({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:'submit',actionRowView:'null'}});",
  );
  const first = hq.run('window.hqBridge.getActionRow(rowTarget)');
  assert.equal(hq.run('window.hqBridge.getActionRow(rowTarget)'), first);
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.links[0]));
  assert.ok(Object.isFrozen(first.completion));
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0].links[0])'), false);
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0].links[0].extra)'), false);
  hq.run("state.areas[0].tasks[0].text='Changed title';");
  assert.equal(hq.run('window.hqBridge.getActionRow(rowTarget).text'), 'Changed title');
  assert.notEqual(first.text, 'Changed title');
  hq.run("state.restoreId='changed';");
  assert.equal(hq.run('window.hqBridge.getActionRow(rowTarget)'), null);
});

test('Upcoming row projections retain explicit occurrence and omit future actions', () => {
  const hq = openFixture();
  hq.run(`
    const next=localDateOffset(day(),1);const weekday=new Date(next+'T12:00:00Z').getUTCDay();
    const task=state.areas[0].tasks[0];task.schedule={repeat:'weekly',days:[weekday]};
    const target=window.hqBridge.getActionRowTarget({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:task.id,actionRowView:JSON.stringify({date:next,today:day(),name:'Creative practice',href:'#sandbox-example'})}});
  `);
  const row = hq.run('window.hqBridge.getActionRow(target)');
  assert.equal(row.occurrence, hq.run('next'));
  assert.equal(row.completion, null);
  assert.equal(row.buttons.allowFocus, false);
  assert.equal(row.timing.kind, 'deadline');
  assert.equal(row.timing.urgency, 'tomorrow');
  assert.equal(row.dateButton, false);
  assert.equal(hq.run('Object.isFrozen(target.upcoming)'), true);
});

test('music projections publish live changes separately and preserve snapshot identity', () => {
  const hq = openFixture();
  hq.run(`
    const task=state.areas[0].tasks[0];task.spotify='spotify:album:4LH4d3cOWNNsVw41Gqt2kv';task.spotifyProgress={finished:true};
    const source=window.hqBridge.getActionSource({dataset:{taskRow:'area-task',area:'sandbox-example',card:'tasks',id:task.id}});
    let workspaceNotices=0,musicNotices=0;const offWorkspace=window.hqBridge.subscribe(()=>workspaceNotices++);const offMusic=window.hqBridge.subscribeActionMusic(()=>musicNotices++);
  `);
  const data = hq.run('window.hqBridge.getActionMusic(source)');
  assert.equal(data.text, 'Replay');
  assert.equal(data.progress.finished, true);
  assert.ok(Object.isFrozen(data.progress));
  assert.equal(hq.run('window.hqBridge.getActionMusic(source)'), data);
  hq.run('window.hqBridge.notifyActionMusic();');
  assert.equal(hq.run('workspaceNotices'), 0);
  assert.equal(hq.run('musicNotices'), 1);
  hq.run('save();');
  assert.equal(hq.run('workspaceNotices'), 1);
  assert.equal(hq.run('musicNotices'), 2);
  hq.run('offWorkspace();offMusic();window.hqBridge.notifyActionMusic();save();');
  assert.equal(hq.run('musicNotices'), 2);
  hq.run(
    `let sampledPosition=0;musicTaskBookmark=()=>({position:++sampledPosition,duration:1000,title:'Tick'});window.hqBridge.notifyActionMusic();`,
  );
  const tick = hq.run('window.hqBridge.getActionMusic(source)');
  assert.equal(hq.run('window.hqBridge.getActionMusic(source)'), tick);
  assert.equal(hq.run('sampledPosition'), 1);
  hq.run('window.hqBridge.notifyActionMusic();');
  assert.equal(hq.run('window.hqBridge.getActionMusic(source).progress.position'), 2);
});

test('Focus row projections preserve source occurrence and short-version identity guards', () => {
  const hq = openFixture();
  hq.run(`const target=focusTarget('sample-focus'); const priority=completionPriority(target);
    priority.cue='After lunch';priority.short='Read a paragraph';
    state.areas[0].tasks[0].links[0].extra={value:'live'};`);
  const row = hq.run('readFocusRow(target)');
  assert.equal(hq.run('readFocusRow(target)'), row);
  assert.ok(Object.isFrozen(row.links[0]));
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0].links[0].extra)'), false);
  assert.equal(row.cue, 'After lunch');
  assert.equal(hq.run("runFocusRow(target,'short')"), true);
  assert.equal(hq.run('readFocusRow(target).status'), 'short');
  assert.equal(hq.run('state.areas[0].tasks[0].done'), false);
  hq.run("priority.source.occurrence='2000-01-01'");
  assert.equal(hq.run('readFocusRow(target)'), null);
  assert.equal(hq.run("runFocusRow(target,'short')"), false);
});

test('standalone Focus edits validate before writes, preserve later notes and copy links', () => {
  const hq = openFixture();
  hq.run(`getTodayPlan().priorities.push({id:'solo',text:'Original',area:'',status:'pending',notes:'Opening'});
    const opening=focusEditorOpening('solo');
    const draft={text:' Revised ',notes:'Opening',links:[{name:'Note',url:'javascript:bad'}]};`);
  const before = hq.state();
  assert.equal(hq.run('commitFocusEditor(opening,draft).field'), 'links');
  assert.deepEqual(hq.state(), before);
  assert.equal(hq.run('Object.isFrozen(opening.initial.links)'), true);
  hq.run(
    "completionPriority(opening.target).notes='Later note';draft.links[0].url='obsidian://open?vault=Example&file=Scene';",
  );
  assert.equal(hq.run('commitFocusEditor(opening,draft).ok'), true);
  hq.run("draft.links[0].name='Caller change'");
  assert.equal(hq.run('completionPriority(opening.target).links[0].name'), 'Note');
  assert.equal(hq.run('completionPriority(opening.target).notes'), 'Later note');
  assert.equal(hq.run('completionPriority(opening.target).text'), 'Revised');
  hq.run("state.restoreId='replacement'");
  assert.equal(hq.run('commitFocusEditor(opening,draft).field'), 'source');
});

test('Focus editor sessions reject replacement, day changes and disposal then restore native editing', () => {
  const hq = openFixture();
  hq.run(`getTodayPlan().priorities.push({id:'solo',text:'Original',area:'',status:'pending'});
    let session;let unmounts=0;
    const dispose=window.hqBridge.attachFocusEditorRenderer({mount(fields,next){session=next;return ()=>true;},unmount(){unmounts++;}});
    editStandalonePriority('solo');const first=session;
    portalEditor('Replacement','',null);`);
  assert.equal(hq.run('first.commit(first.opening.initial).ok'), false);
  hq.run("editStandalonePriority('solo');const second=session;dispose();");
  assert.equal(hq.run('second.commit(second.opening.initial).ok'), false);
  assert.equal(hq.run('dialog.open'), false);
  assert.ok(hq.run('unmounts') >= 2);
  hq.run(
    "editStandalonePriority('solo');const opening=focusEditorOpening('solo');const staleOpening={...opening,target:{...opening.target,day:'2000-01-01'}};",
  );
  assert.equal(hq.run('commitFocusEditor(staleOpening,opening.initial).field'), 'source');
  assert.match(hq.select('#fields').innerHTML, /name="taskText"/);
});

test('Focus panel intention updates share the inline queue and reject replaced targets', () => {
  const hq = openFixture();
  hq.run('const target=focusPanelTarget();');
  const first = hq.run('readFocusPanel(target)');
  assert.equal(hq.run('readFocusPanel(target)'), first);
  assert.ok(Object.isFrozen(first.priorities));
  const saved = hq.storage.get(stateKey);
  hq.run("updateFocusIntention(target,'One intention');");
  assert.equal(hq.run('todayPlan().intention'), 'One intention');
  assert.equal(hq.storage.get(stateKey), saved);
  hq.run(
    "const incoming=structuredClone(state);incoming.dayHistory[day()].plan.intention='Other tab';window.dispatch('storage',{key:KEY,newValue:JSON.stringify(incoming)});",
  );
  assert.equal(hq.run('todayPlan().intention'), 'One intention');
  hq.run("saveInlineEdits();state.restoreId='replacement';updateFocusIntention(target,'Stale');");
  assert.equal(hq.run('readFocusPanel(target)'), null);
  assert.equal(hq.run('todayPlan().intention'), 'One intention');
  assert.equal(hq.run("readFocusPanel({...focusPanelTarget(),day:'2000-01-01'})"), null);
});

test('Focus picker sessions retain immutable options and revalidate selections before linking', () => {
  const hq = openFixture();
  hq.run(`let session;const dispose=window.hqBridge.attachFocusDialogRenderer({mount(hosts,next){session=next;return ()=>true;},unmount(){}});
    chooseTodayTask();const picker=session;const option=focusTaskChoices()[0];`);
  assert.equal(hq.run('Object.isFrozen(picker.opening.choices[0])'), true);
  assert.equal(hq.run('picker.pick(0)'), true);
  assert.equal(hq.run('picker.pick(0)'), false);
  hq.run('picker.switchMode("Draft");const creation=session;');
  assert.equal(hq.run('picker.pick(1)'), false);
  assert.equal(hq.run('creation.opening.draft'), 'Draft');
  hq.run("portalEditor('Replacement','',null)");
  assert.equal(hq.run("creation.create('Stale','')"), false);
  hq.run("createTodayTask();const restored=session;state.restoreId='replaced';");
  assert.equal(hq.run("restored.create('Stale','')"), false);
  hq.run('dispose();');
  assert.equal(hq.run('dialog.open'), false);
  hq.run('createTodayTask();');
  assert.match(hq.select('#fields').innerHTML, /name="taskList"/);
});

test('Focus creation validates destinations before writes and preserves source identity', () => {
  const hq = openFixture();
  const before = hq.state();
  assert.equal(hq.run("commitFocusTaskCreation('  ','').ok"), false);
  assert.equal(hq.run("commitFocusTaskCreation('Draft','missing').unavailable"), true);
  assert.deepEqual(hq.state(), before);
  hq.run(
    `const selection=JSON.stringify(['area-task','sandbox-example','tasks']);commitFocusTaskCreation(' Created task ',selection);`,
  );
  assert.equal(hq.state().areas[0].tasks.at(-1).text, 'Created task');
  assert.equal(
    hq.run('todayPlan().priorities.at(-1).source.taskKey'),
    hq.state().areas[0].tasks.at(-1).taskKey,
  );
  assert.equal(
    hq.run('resolveTodayTask(todayPlan().priorities.at(-1).source).task.text'),
    'Created task',
  );
});

function scheduleFixture() {
  const hq = openFixture();
  hq.run(`
    let scheduleSession, scheduleUnmounts = 0;
    const scheduleSource = {areaId:'sandbox-example',cardId:'routine'};
    const disposeSchedule = window.hqBridge.attachRoutineScheduleRenderer({
      mount(host, session) { scheduleSession = session; },
      unmount() { scheduleUnmounts++; }
    });
    window.hqBridge.tryRoutineSchedule(scheduleSource);
  `);
  return hq;
}

test('standalone routine schedule copies its inputs and retains the existing pin/reset/undo transaction', () => {
  const hq = scheduleFixture();
  const before = hq.state().areas[0].cards.find((c) => c.id === 'routine');
  const saved = hq.storage.get(stateKey);
  assert.ok(Object.isFrozen(hq.run('scheduleSession.initial')));
  assert.equal(
    hq.run("scheduleSession.change({mode:'window',start:'22:00',end:'22:00'})"),
    'Choose two different times to apply this window.',
  );
  assert.equal(hq.storage.get(stateKey), saved);
  const unmounts = hq.run('scheduleUnmounts');
  hq.run(`
    scheduleSource.cardId = 'tasks';
    const next = {mode:'window',start:'22:00',end:'03:00'};
    scheduleSession.change(next); next.start = '08:00';
  `);
  assert.equal(hq.run('scheduleUnmounts'), unmounts);
  assert.equal(
    hq.run("routineDate('sandbox-example','routine',new Date(2026,11,2,1))"),
    '2026-12-01',
  );
  assert.equal(
    hq.run("state.areas[0].cards.find(c=>c.id==='routine').dashboardRoutine.start"),
    '22:00',
  );
  assert.ok(hq.run("dashboardCardPin('sandbox-example','routine')"));
  hq.run("state.areas[0].routine[0].text='Concurrent contents';save();scheduleSession.close();");
  hq.select('#toast-undo').onclick();
  assert.deepEqual(
    hq.state().areas[0].cards.find((c) => c.id === 'routine'),
    before,
  );
  assert.equal(hq.state().areas[0].routine[0].text, 'Concurrent contents');
  assert.equal(hq.run("dashboardCardPin('sandbox-example','routine')"), undefined);
});

test('standalone routine schedule rejects closed, replaced, removed and restored sources', () => {
  for (const invalidate of [
    'scheduleSession.close()',
    "portalEditor('Replacement','',null)",
    "state.areas[0].cards=state.areas[0].cards.filter(c=>c.id!=='routine')",
    "state.restoreId='replacement'",
  ]) {
    const hq = scheduleFixture();
    hq.run(invalidate);
    const saved = hq.storage.get(stateKey);
    hq.run("scheduleSession.change({mode:'always'})");
    assert.equal(hq.storage.get(stateKey), saved, invalidate);
  }
});

test('standalone routine renderer disposal and replacement close sessions and restore native fallback', () => {
  const hq = scheduleFixture();
  hq.run("scheduleSession.change({mode:'always'});disposeSchedule();");
  assert.equal(hq.select('#editor').open, false);
  assert.equal(
    hq.run("window.hqBridge.tryRoutineSchedule({areaId:'sandbox-example',cardId:'routine'})"),
    false,
  );
  const saved = hq.storage.get(stateKey);
  hq.run("scheduleSession.change({mode:'off'});editDashboardRoutine('sandbox-example','routine')");
  assert.equal(hq.storage.get(stateKey), saved);
  assert.match(hq.select('#fields').innerHTML, /name="routineMode"/);
  hq.run(`dialog.close();
    const newer = window.hqBridge.attachRoutineScheduleRenderer({mount(){},unmount(){}});
    window.hqBridge.tryRoutineSchedule({areaId:'sandbox-example',cardId:'routine'});
    disposeSchedule();
  `);
  assert.equal(hq.select('#editor').open, true);
  hq.run('window.hqBridge.attachRoutineScheduleRenderer({mount(){},unmount(){}})');
  assert.equal(hq.select('#editor').open, false);
});

test('Routine body projections are cached, deeply immutable and keep legacy list ownership', () => {
  const hq = openFixture();
  hq.run("const target=routineCardTarget({dataset:{owner:'sandbox-example',card:'routine'}})");
  const first = hq.run('readRoutineCard(target)');
  assert.equal(hq.run('readRoutineCard(target)'), first);
  assert.ok(Object.isFrozen(first.rows[0].source));
  assert.equal(first.rows[0].source.itemId, hq.state().areas[0].routine[0].id);
  assert.equal(hq.run('Object.isFrozen(state.areas[0].routine[0])'), false);
  hq.run("updateRoutineNote(target,'  First line\\nSecond line  ')");
  assert.notEqual(hq.run('readRoutineCard(target)'), first);
  assert.equal(hq.run('readRoutineCard(target).note'), '  First line\nSecond line  ');
});
test('Routine note queue preserves pending cross-tab text and rejects restored or removed sources', () => {
  const hq = openFixture();
  hq.run(`const target=routineCardTarget({dataset:{owner:'sandbox-example',card:'routine'}});
    updateRoutineNote(target,'Pending note');
    const incoming=structuredClone(state);incoming.areas[0].cards.find(c=>c.id==='routine').note='Remote note';
    window.dispatch('storage',{key:KEY,newValue:JSON.stringify(incoming)});
  `);
  assert.equal(hq.run('readRoutineCard(target).note'), 'Pending note');
  hq.run('saveInlineEdits()');
  assert.equal(
    JSON.parse(hq.storage.get(stateKey)).areas[0].cards.find((c) => c.id === 'routine').note,
    'Pending note',
  );
  hq.run(
    "updateRoutineNote(target,'Old draft');incoming.restoreId='replacement';window.dispatch('storage',{key:KEY,newValue:JSON.stringify(incoming)});updateRoutineNote(target,'Late note');saveInlineEdits();",
  );
  assert.equal(hq.run('readRoutineCard(target)'), null);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'routine').note, 'Remote note');
  hq.run(
    "const currentRoutineTarget=routineCardTarget({dataset:{owner:'sandbox-example',card:'routine'}});state.areas[0].cards=state.areas[0].cards.filter(c=>c.id!=='routine');updateRoutineNote(currentRoutineTarget,'Removed');",
  );
  assert.equal(hq.run('pendingInlineEdits.size'), 0);
});
test('Routine Add uses the shared transaction once and rejects blank, scheduled or stale targets', () => {
  const hq = openFixture();
  hq.run("const target=routineCardTarget({dataset:{owner:'sandbox-example',card:'routine'}})");
  const before = hq.state().areas[0].routine.length;
  assert.equal(hq.run("addRoutineStep(target,'   ')"), false);
  assert.equal(hq.run("addRoutineStep({...target,scheduled:true},'Not offered')"), false);
  assert.equal(hq.run("addRoutineStep({...target,restoreId:'stale'},'Late')"), false);
  assert.equal(hq.run("addRoutineStep(target,'  New step  ')"), true);
  assert.equal(hq.state().areas[0].routine.length, before + 1);
  assert.equal(hq.state().areas[0].routine.at(-1).text, 'New step');
  hq.submitInline(
    { add: 'routine', area: 'sandbox-example', card: 'routine', reactAdd: '' },
    'Must not duplicate',
  );
  assert.equal(hq.state().areas[0].routine.length, before + 1);
  const loaded = openHq(hq.storage);
  assert.deepEqual(loaded.state(), hq.state());
});
test('Routine blank-note removal waits for pointer release and ignores detached fields', () => {
  const timers = [];
  const hq = openHq(undefined, undefined, undefined, { setTimeout: (fn) => timers.push(fn) });
  hq.run(
    "let collapsed=0;const noteField={value:'',isConnected:true};pointerDown=true;finishRoutineNoteEdit(noteField,()=>collapsed++);",
  );
  assert.equal(hq.run('collapsed'), 0);
  hq.run('finishRoutineNotePointerInteraction({isPrimary:true})');
  assert.equal(hq.run('collapsed'), 0);
  timers.at(-1)();
  assert.equal(hq.run('collapsed'), 1);
  hq.run(
    'pointerDown=true;finishRoutineNoteEdit(noteField,()=>collapsed++);finishRoutineNotePointerInteraction({isPrimary:true});noteField.isConnected=false;',
  );
  timers.at(-1)();
  assert.equal(hq.run('collapsed'), 1);
});

test('Upcoming view snapshots share occurrence selection and freeze only projected data', () => {
  const hq = openFixture();
  hq.run(`const upcomingTarget=upcomingViewTarget({dataset:{owner:'sandbox-example',card:'upcoming',
    upcomingContext:JSON.stringify({now:new Date().toISOString(),viewKey:'test',fixed:false,hideFocused:false,currentDailyOnly:false})}});`);
  const first = hq.run('readUpcomingView(upcomingTarget)');
  assert.equal(hq.run('readUpcomingView(upcomingTarget)'), first);
  assert.ok(Object.isFrozen(first));
  assert.ok(Object.isFrozen(first.sections[0].rows[0].source));
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0])'), false);
  const selected =
    hq.run(`upcomingTaskEntries(upcomingTaskScopes(currentUpcomingConfig(upcomingTarget)),
    day(new Date(upcomingTarget.now)),7,{now:new Date(upcomingTarget.now),routines:false}).map(e=>e.item.id).join(',')`);
  assert.equal(first.sections[0].rows.map((r) => r.source.itemId).join(','), selected);
  hq.run("state.restoreId='restored'");
  assert.equal(hq.run('readUpcomingView(upcomingTarget)'), null);
});
test('Upcoming view projections preserve birthdays, NYC presentation and missing-calendar rules', () => {
  const hq = openFixture();
  hq.run(`relationshipsArea().people[0].birthday={month:12,day:2};
    const config=state.areas[0].cards.find(c=>c.id==='upcoming');
    config.upcoming={kinds:['birthdays','nyc'],days:7,taskScopes:[],nycCategories:[]};
    state.nyc=[{id:'event',name:'Saved event',url:'https://example.org/',section:'events',note:'',neighborhood:'',tags:'',flags:[],schedules:[{repeat:'daily',since:'2026-12-02',until:'2026-12-02',time:'13:00',endTime:'14:00',label:'Matinee'}]}];
    const upcomingTarget=upcomingViewTarget({dataset:{owner:'sandbox-example',card:'upcoming',upcomingContext:JSON.stringify({now:'2026-12-02T17:00:00Z',viewKey:'test',fixed:false})}});
  `);
  const data = hq.run('readUpcomingView(upcomingTarget)');
  assert.equal(data.sections[0].kind, 'birthdays');
  assert.equal(data.sections[0].rows[0].label, 'Today');
  const event = data.sections[1].rows[0];
  assert.ok(Object.isFrozen(event));
  assert.equal(event.name, 'Matinee');
  assert.equal(event.ends, '2026-12-02T19:00:00.000Z');
  assert.equal(
    new URL(event.calendar).searchParams.get('dates'),
    '20261202T180000Z/20261202T190000Z',
  );
  assert.equal(
    hq.run(
      `nycUpcomingView({date:new Date('2026-03-08T00:00:00Z'),offset:0,entry:state.nyc[0],schedule:{time:'02:30'}}).calendar`,
    ),
    undefined,
  );
  hq.run("state.areas[0].cards=state.areas[0].cards.filter(c=>c.id!=='upcoming')");
  assert.equal(hq.run('readUpcomingView(upcomingTarget)'), null);
});

test('Task-card projections preserve source groups without freezing live tasks', () => {
  const hq = openFixture();
  hq.run(
    "const taskTarget=taskCardTarget({dataset:{owner:'sandbox-example',card:'tasks',transferable:'true'}});",
  );
  const first = hq.run('readTaskCard(taskTarget)');
  assert.equal(hq.run('readTaskCard(taskTarget)'), first);
  assert.equal(first.type, 'area-task');
  assert.equal(first.prompt, 'Add an item…');
  assert.equal(first.completed[0].source.itemId, 'print');
  assert.ok(Object.isFrozen(first.active[0].source));
  assert.equal(hq.run('Object.isFrozen(state.areas[0].tasks[0])'), false);
  hq.run('state.areas[0].tasks[0].done=true;');
  const next = hq.run('readTaskCard(taskTarget)');
  assert.notEqual(first, next);
  assert.equal(next.completed.length, 2);
  hq.run("state.restoreId='replaced'");
  assert.equal(hq.run('readTaskCard(taskTarget)'), null);
});
test('Task-card identity retains People legacy lists and independent owners', () => {
  const hq = openFixture();
  hq.run(
    "const person=relationshipsArea().people[0];person.cards.find(c=>c.id==='reminders').legacyReminderId=person.id;const personTarget=taskCardTarget({dataset:{owner:personURL(person.id),card:'reminders'}});",
  );
  const person = hq.run('readTaskCard(personTarget)');
  assert.equal(person.type, 'person-task');
  assert.equal(person.areaId, 'relationships');
  assert.equal(person.cardId, 'sample-person');
  assert.equal(person.prompt, 'Add an item…');
  assert.equal(hq.run("addCardTask(personTarget,'  New reminder  ')"), true);
  assert.equal(hq.run("personReminderList('sample-person').items.at(-1).text"), 'New reminder');
  hq.run(
    "state.pinboard.cards.push({id:'independent-tasks',type:'tasks',title:'Reminders',items:[]});const boardTarget=taskCardTarget({dataset:{owner:'#pinboard',card:'independent-tasks'}});",
  );
  assert.equal(hq.run('readTaskCard(boardTarget).prompt'), 'Add an item…');
  assert.equal(hq.run("addCardTask(boardTarget,'Board only')"), true);
  assert.equal(hq.run('state.pinboard.cards.at(-1).items[0].text'), 'Board only');
  assert.equal(hq.run('valid(state)'), true);
});
test('Task-card Add and disclosure commands reject stale or invalid sources', () => {
  const hq = openFixture();
  hq.run("const taskTarget=taskCardTarget({dataset:{owner:'sandbox-example',card:'tasks'}});");
  assert.equal(hq.run("addCardTask(taskTarget,'   ')"), false);
  assert.equal(hq.run("addCardTask(taskTarget,'x'.repeat(251))"), false);
  hq.run('setTaskCardExpanded(taskTarget,true)');
  assert.equal(hq.run('expandedTaskDetails.has(readTaskCard(taskTarget).disclosureKey)'), true);
  hq.run('setTaskCardExpanded(taskTarget,false)');
  assert.equal(hq.run('expandedTaskDetails.size'), 0);
  hq.run(
    "state.areas[0].cards=state.areas[0].cards.filter(c=>c.id!=='tasks');setTaskCardExpanded(taskTarget,true);",
  );
  assert.equal(hq.run('expandedTaskDetails.size'), 0);
  assert.equal(hq.run("addCardTask(taskTarget,'Missing')"), false);
  assert.equal(hq.run('readTaskCard(taskTarget)'), null);
});

test('History projections keep saved versus live Focus, groups and immutable detached records', () => {
  const { historyFixture } = require('./helpers/fixtures.cjs');
  const fixture = historyFixture();
  const hq = openHq(new Map([[stateKey, JSON.stringify(fixture)]]));
  assert.equal(hq.run('storageOK'), true);
  hq.run("historyDate='2026-12-01'");
  const past = hq.run("createHistoryViewSnapshot('2026-12-02')");
  assert.equal(past.priorities[0].text, 'Original saved title');
  assert.equal(past.intention, '  Saved intention  ');
  assert.equal(past.logged, true);
  assert.equal(past.calendar.days[0].date, '2026-11-30');
  assert.ok(Object.isFrozen(past.priorities[0]));
  assert.equal(past, hq.run("createHistoryViewSnapshot('2026-12-02')"));
  assert.equal(hq.run("Object.isFrozen(state.dayHistory['2026-12-01'].plan.priorities[0])"), false);
  hq.run("historyDate='2026-12-02'");
  const current = hq.run("createHistoryViewSnapshot('2026-12-02')");
  assert.equal(current.activity.count, 4);
  assert.equal(current.activity.boards.find((board) => board.title === 'Practice').count, 2);
  assert.equal(current.review.length, 3);
  assert.equal(current.review[0].active, true);
  assert.equal(current.review.at(-1).available, false);
});

test('new completion names survive moving or renaming a card and restoring an older day from backup', async () => {
  const hq = openFixture();
  hq.run(`
    const board = state.areas[0];
    const original = board.cards.find(card => card.id === 'tasks');
    historyDate = localDateOffset(day(), -2);
    rememberCompletion('area-task', board.id, original.id, board.tasks[0], true, historyDate);
    movePortalCard(original, board, state.pinboard);
    original.title = 'Renamed checklist';
    board.name = 'Renamed area';
    save();
  `);
  const restored = openHq();
  await restored.restore(await hq.export());
  const data = restored.run(
    'historyDate = localDateOffset(day(), -2); createHistoryViewSnapshot(day())',
  );
  assert.equal(data.activity.count, 1);
  assert.equal(data.activity.boards[0].title, 'Creative practice');
  assert.equal(data.activity.boards[0].cards[0].title, 'Next actions');
  assert.equal(data.activity.boards[0].collapsed, false);
  assert.equal(data.activity.boards[0].cards[0].collapsed, false);
});

test('History marker updates publish only explicitly and commands reject closed, restored and old-date targets', () => {
  const { historyFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(historyFixture())]]));
  hq.run(`historyDate='2026-12-02';historyViewSnapshot=createHistoryViewSnapshot(historyDate);
    let historyMounts=0, historyUpdates=0, historyUnmounts=0;
    const historyRenderer={mount(){historyMounts++},update(){historyUpdates++},unmount(){historyUnmounts++}};
    const disposeHistory=window.hqBridge.attachHistoryViewRenderer(historyRenderer);`);
  assert.equal(hq.run('historyMounts'), 0);
  hq.run("window.hqBridge.historyViewAction(historyViewSnapshot,{historyDay:'2026-12-01'})");
  assert.equal(hq.run('historyDate'), '2026-12-02');
  hq.run(`dailyHistoryDialog.showModal(); const oldHistoryTarget=historyViewSnapshot;
    window.hqBridge.mountHistoryView(historyViewSnapshot);save();`);
  assert.equal(hq.run('historyMounts'), 1);
  assert.equal(hq.run('historyUpdates'), 0);
  hq.run("updateHistoryViewMarker('2026-12-02',false)");
  assert.equal(hq.run('historyUpdates'), 1);
  assert.equal(hq.run('historyViewSnapshot.logged'), false);
  assert.equal(hq.run('oldHistoryTarget.logged'), true);
  hq.run(
    "window.hqBridge.historyViewAction({...oldHistoryTarget,restoreId:'stale'},{historyDay:'2026-12-01'})",
  );
  assert.equal(hq.run('historyDate'), '2026-12-02');
  hq.run("window.hqBridge.historyViewAction(oldHistoryTarget,{historyDay:'2026-12-01'})");
  assert.equal(hq.run('historyDate'), '2026-12-01');
  hq.run("window.hqBridge.historyViewAction(oldHistoryTarget,{historyDay:'2026-11-30'})");
  assert.equal(hq.run('historyDate'), '2026-12-01');
  hq.run('disposeHistory()');
  assert.ok(hq.run('historyUnmounts') >= 1);
});

// The VM harness has no DOM parser; provide calendar labels used by native marker updates.
function openHistoryLogFixture() {
  const hq = openFixture();
  for (const date of [hq.run('day()'), hq.run('localDateOffset(day(),-1)')]) {
    hq.select(`[data-history-day="${date}"]`).getAttribute = () => 'Synthetic day';
  }
  return hq;
}

test('History log projections detach scalar fields and commands preserve No, zero, trimming and validation', () => {
  const hq = openHistoryLogFixture();
  hq.run(`state.dailyInputs=structuredClone(defaultDailyInputs);
    state.dailyInputs[0].extra={mutable:true};openDailyHistory();const logTarget=historyViewSnapshot;`);
  const data = hq.run('historyViewSnapshot.log');
  assert.ok(Object.isFrozen(data.inputs[0]));
  assert.equal(hq.run('Object.isFrozen(state.dailyInputs[0].extra)'), false);
  assert.equal(data.inputs[0].extra, undefined);
  assert.equal(hq.run("historyLogAction(logTarget,{kind:'number',id:'missing',value:0})"), false);
  assert.equal(
    hq.run("historyLogAction(logTarget,{kind:'number',id:'spanish-speaking',value:Infinity})"),
    false,
  );
  hq.run(
    "historyLogAction(logTarget,{kind:'number',id:'spanish-speaking',value:0});historyLogAction(logTarget,{kind:'choice',id:'voice-work',value:false});",
  );
  assert.deepEqual(JSON.parse(hq.run('JSON.stringify(dailyEntry(day()).inputs)')), {
    'spanish-speaking': 0,
    'voice-work': false,
  });
  assert.equal(hq.run("historyLogAction(logTarget,{kind:'add',name:'Stretch'})"), false);
  assert.equal(hq.state().dailyInputs.length, 2);
  hq.run(`state.pinboard.cards.push({id:'stretch-card',type:'notes',title:'Voice work',
    items:[],checkInIds:['voice-work']});renderDailyHistory();`);
  assert.equal(
    hq.run("historyViewSnapshot.log.inputs.find(input=>input.id==='voice-work').legacy"),
    false,
  );
  assert.equal(
    hq.run(
      "historyLogAction(historyViewSnapshot,{kind:'visibility',id:'voice-work',visible:false})",
    ),
    false,
  );
  hq.run(
    "state.dailyInputs.push({id:'note',name:'Note count',type:'number',unit:''});renderDailyHistory();historyLogAction(historyViewSnapshot,{kind:'number',id:'note',value:3})",
  );
  assert.equal(hq.run("historyViewSnapshot.log.inputs.find(input=>input.id==='note').value"), 3);
  assert.equal(typeof hq.run('historyViewSnapshot.log.note'), 'string');
  hq.run(
    "state.dailyInputs.push({id:'__proto__',name:'Imported ID',type:'number',unit:''});renderDailyHistory();",
  );
  assert.equal(
    hq.run("historyViewSnapshot.log.inputs.find(input=>input.id==='__proto__').value"),
    undefined,
  );
  assert.equal(hq.run('Object.isFrozen(Object.prototype)'), false);
  hq.run("historyLogAction(historyViewSnapshot,{kind:'number',id:'__proto__',value:2})");
  assert.equal(hq.run("dailyEntry(day()).inputs['__proto__']"), 2);
  assert.equal(
    hq.run(
      "historyLogAction(historyViewSnapshot,{kind:'checkInNote',id:'spanish-speaking',value:'Legacy number'})",
    ),
    false,
  );
  hq.run(
    "historyLogAction(historyViewSnapshot,{kind:'checkInNote',id:'voice-work',value:'  Read it aloud  '});saveInlineEdits();",
  );
  assert.equal(
    hq.state().dayHistory[hq.run('day()')].checkInNotes['voice-work'],
    '  Read it aloud  ',
  );
  assert.equal(
    hq.run("historyViewSnapshot.log.inputs.find(input=>input.id==='voice-work').note"),
    '  Read it aloud  ',
  );
  hq.run("historyLogAction(historyViewSnapshot,{kind:'checkInNote',id:'voice-work',value:''})");
  assert.equal(hq.run('dailyEntry(day()).checkInNotes'), undefined);
});

test('History pending edits keep their original date and cannot replay into a restored workspace', () => {
  const hq = openHistoryLogFixture();
  hq.run('openDailyHistory();const targetLog=historyViewSnapshot;save();');
  const before = hq.storage.get(stateKey);
  hq.run(
    "historyLogAction(targetLog,{kind:'note',value:'  raw note  '});historyLogAction(targetLog,{kind:'number',id:'spanish-speaking',value:0});",
  );
  assert.equal(hq.storage.get(stateKey), before);
  assert.equal(hq.run('dailyEntry(targetLog.date).note'), '  raw note  ');
  hq.run('historyDate=localDateOffset(day(),-1);restorePendingInlineEdits();');
  assert.equal(hq.run('dailyEntry(targetLog.date).inputs["spanish-speaking"]'), 0);
  assert.equal(hq.run("historyLogAction(targetLog,{kind:'note',value:'old date'})"), false);
  hq.run(
    "state=structuredClone(state);state.restoreId='replacement';delete dailyEntry(targetLog.date).note;dailyEntry(targetLog.date).inputs={};restorePendingInlineEdits();",
  );
  assert.equal(hq.run('dailyEntry(targetLog.date).note'), undefined);
  assert.equal(hq.run('Object.keys(dailyEntry(targetLog.date).inputs).length'), 0);
  assert.equal(hq.run('pendingInlineEdits.size'), 0);
});

test('History delete confirmation guards the opening workspace and Undo restores all dated values', async () => {
  const hq = openHistoryLogFixture();
  hq.run(
    "openDailyHistory();const firstLog=historyViewSnapshot;writeHistoryInput(day(),'voice-work',false);writeHistoryInput(localDateOffset(day(),-1),'voice-work',true);save();",
  );
  const confirm = hq.select('#hq-confirm');
  confirm.onShow = () => {
    hq.run("state.restoreId='replacement'");
    confirm.close('confirm');
  };
  assert.equal(await hq.run("removeHistoryLogInput(firstLog,'voice-work')"), false);
  assert.ok(hq.state().dailyInputs.some((input) => input.id === 'voice-work'));
  confirm.onShow = () => confirm.close('confirm');
  assert.equal(
    await hq.run("removeHistoryLogInput(createHistoryViewSnapshot(day()),'voice-work')"),
    true,
  );
  assert.equal(hq.run("dailyEntry(day()).inputs['voice-work']"), undefined);
  hq.select('#toast-undo').onclick();
  assert.equal(hq.run("dailyEntry(day()).inputs['voice-work']"), false);
  assert.equal(hq.run("dailyEntry(localDateOffset(day(),-1)).inputs['voice-work']"), true);
});

function upcomingFilterFixture() {
  const hq = openFixture();
  hq.run(`let filterSession;let filterUnmounts=0;
    const disposeFilters=window.hqBridge.attachUpcomingFilterRenderer({mount(host,session){filterSession=session},unmount(){filterUnmounts++}});
    window.hqBridge.tryUpcomingFilters(DASHBOARD_PORTAL_ID);`);
  return hq;
}
test('Standalone Upcoming filters share immutable projections, validate before writes and copy caller input', () => {
  const hq = upcomingFilterFixture();
  assert.ok(Object.isFrozen(hq.run('filterSession.initial.upcoming.sources.tasks')));
  assert.equal(hq.run('filterSession.changeUpcoming({tasks:null,nyc:null},7)'), false);
  assert.equal(hq.run('filterSession.changeUpcoming({tasks:[],nyc:null},3)'), false);
  assert.equal(hq.run('state.dashboard.upcoming'), undefined);
  hq.run(
    "const incomingFilters={tasks:[['missing-area']],nyc:['missing-category']};filterSession.changeUpcoming(incomingFilters,14);incomingFilters.tasks[0][0]='mutated';incomingFilters.nyc.push('changed');",
  );
  assert.deepEqual(hq.state().dashboard.upcoming, {
    days: 14,
    kinds: ['tasks', 'nyc'],
    taskScopes: [['missing-area']],
    nycCategories: ['missing-category'],
  });
  hq.run("state.areas[0].tasks[0].text='Later task';save();filterSession.close()");
  hq.select('#toast-undo').onclick();
  assert.equal(hq.state().dashboard.upcoming, undefined);
  assert.equal(hq.state().areas[0].tasks[0].text, 'Later task');
});
test('Standalone Upcoming filter sessions reject close, replacement and restore and retain the native fallback', () => {
  for (const invalidate of [
    'filterSession.close()',
    "portalEditor('Replacement','',null)",
    "state.restoreId='replacement'",
  ]) {
    const hq = upcomingFilterFixture();
    hq.run(invalidate);
    const before = hq.storage.get(stateKey);
    assert.equal(hq.run('filterSession.changeUpcoming({tasks:[],nyc:null},30)'), false);
    assert.equal(hq.storage.get(stateKey), before);
  }
  const hq = upcomingFilterFixture();
  hq.run('filterSession.changeUpcoming({tasks:[],nyc:null},14);disposeFilters();');
  assert.equal(hq.select('#editor').open, false);
  assert.equal(hq.run('window.hqBridge.tryUpcomingFilters(DASHBOARD_PORTAL_ID)'), false);
  hq.run('editUpcomingSettings(DASHBOARD_PORTAL_ID)');
  assert.match(hq.select('#fields').innerHTML, /name="upcomingDays" value="14"[^>]*checked/);
});
test('Replacing Upcoming filter renderers closes only their own active session', () => {
  const hq = upcomingFilterFixture();
  hq.run(
    'const disposeNewFilters=window.hqBridge.attachUpcomingFilterRenderer({mount(){},unmount(){}})',
  );
  assert.equal(hq.select('#editor').open, false);
  hq.run('window.hqBridge.tryUpcomingFilters(DASHBOARD_PORTAL_ID);disposeFilters()');
  assert.equal(hq.select('#editor').open, true);
  hq.run('disposeNewFilters()');
  assert.equal(hq.select('#editor').open, false);
});

function cardCreationFixture(owner = 'sandbox-example') {
  const hq = openFixture();
  hq.run(`let creationSession;let creationUnmounts=0;
    const disposeCreation=window.hqBridge.attachCardCreationRenderer({mount(hosts,session){creationSession=session;return ()=>false},unmount(){creationUnmounts++}});
    window.hqBridge.tryCardCreation(${JSON.stringify(owner)});
    const creationDraft={type:'notes',title:'  New note  ',width:'half',tint:'sage',sources:{tasks:[],nyc:null},days:7};`);
  return hq;
}
test('Card creation projects immutable owner choices and validates before appending a copied draft', () => {
  const hq = cardCreationFixture();
  assert.ok(Object.isFrozen(hq.run('creationSession.opening.choices[0]')));
  assert.ok(Object.isFrozen(hq.run('creationSession.opening.upcoming.sources.tasks[0]')));
  const before = hq.state();
  for (const overrides of [
    "{type:'music-favorites'}",
    "{width:'wide'}",
    "{type:'upcoming',sources:{tasks:null,nyc:null}}",
    "{type:'upcoming',days:3}",
  ]) {
    assert.equal(hq.run(`creationSession.create({...creationDraft,...${overrides}})`), false);
    assert.deepEqual(hq.state(), before);
  }
  hq.run(
    "creationDraft.type='upcoming';creationDraft.sources={tasks:[['sandbox-example']],nyc:null}",
  );
  assert.equal(hq.run('creationSession.create(creationDraft)'), true);
  hq.run("creationDraft.sources.tasks[0][0]='changed'");
  const card = hq.state().areas[0].cards.at(-1);
  assert.equal(card.title, 'New note');
  assert.deepEqual(card.upcoming, {
    days: 7,
    kinds: ['tasks'],
    taskScopes: [['sandbox-example']],
    nycCategories: [],
  });
  assert.equal(card.width, undefined);
  assert.equal(hq.run('creationSession.create(creationDraft)'), false);
});
test('Card creation uses explicit owners, retains ordinary board updates and rejects stale sessions', () => {
  const hq = cardCreationFixture();
  hq.run("location.hash='#home';state.areas[0].tasks[0].text='Later';save();render()");
  assert.equal(hq.run('creationSession.create(creationDraft)'), true);
  assert.equal(hq.state().areas[0].cards.at(-1).title, 'New note');
  for (const action of [
    'creationSession.close()',
    "portalEditor('Replacement','',null)",
    "state.restoreId='replaced'",
    'state.areas=[]',
  ]) {
    const hq = cardCreationFixture();
    hq.run(action);
    const before = hq.state();
    assert.equal(hq.run('creationSession.create(creationDraft)'), false);
    assert.deepEqual(hq.state(), before);
  }
});
test('Card creation renderer replacement and disposal invalidate only their own session and retain fallback', () => {
  const hq = cardCreationFixture('#home');
  assert.equal(hq.run("creationSession.opening.choices.some(c=>c.value==='routine')"), true);
  hq.run(
    'const disposeNewCreation=window.hqBridge.attachCardCreationRenderer({mount(){return ()=>false},unmount(){}})',
  );
  assert.equal(hq.select('#editor').open, false);
  assert.equal(hq.run('creationSession.create(creationDraft)'), false);
  hq.run("window.hqBridge.tryCardCreation('#home');disposeCreation()");
  assert.equal(hq.select('#editor').open, true);
  hq.run('disposeNewCreation()');
  assert.equal(hq.select('#editor').open, false);
  assert.equal(hq.run("window.hqBridge.tryCardCreation('#home')"), false);
  hq.run("editPortalCard(state.dashboard,undefined,'#home')");
  hq.submitEditor({ cardType: 'notes', cardTitle: '', cardWidth: 'half', cardTint: 'sage' });
  assert.equal(hq.state().dashboard.cards.at(-1).width, 'half');
});

function linkEditorFixture(id = 'calendar') {
  const hq = openFixture();
  const linkId = hq.state().areas[0].links[0].id;
  hq.run(`state.media=[{id:'image',title:'Photo',image:'data:image/jpeg;base64,AA=='}];let linkSession;const linkSource={ownerId:'sandbox-example',cardId:'links'};
    const disposeLinkEditor=window.hqBridge.attachLinkEditorRenderer({mount(hosts,session){linkSession=session;return ()=>false},unmount(){}});
    window.hqBridge.tryLinkEditor(linkSource,${id ? JSON.stringify(linkId) : 'undefined'});
    const linkDraft={name:'  Edited link  ',url:'  obsidian://open?vault=Example&file=Scene  ',icon:'  ★  ',mediaId:'',hideFavicon:true};`);
  return hq;
}
test('Link editor projects immutable scalar drafts and validates before updating the source', () => {
  const hq = linkEditorFixture();
  assert.ok(Object.isFrozen(hq.run('linkSession.opening.initial')));
  assert.ok(Object.isFrozen(hq.run('linkSession.opening.media[0]')));
  const before = hq.state();
  for (const overrides of [
    "{name:'   '}",
    "{url:'javascript:alert(1)'}",
    "{url:'file:///tmp/example'}",
  ]) {
    assert.equal(hq.run(`linkSession.commit({...linkDraft,...${overrides}})`), false);
    assert.deepEqual(hq.state(), before);
  }
  hq.run("linkSource.ownerId='#home';location.hash='#pinboard'");
  assert.equal(hq.run('linkSession.commit(linkDraft)'), true);
  const link = hq.state().areas[0].links[0];
  assert.equal(link.name, 'Edited link');
  assert.equal(link.url, 'obsidian://open?vault=Example&file=Scene');
  assert.deepEqual(link.visual, { icon: '★', hideFavicon: true });
  assert.equal(hq.run('linkSession.commit(linkDraft)'), false);
});
test('Link editor resolves media at commit, retains IDs/other fields and creates exactly once', () => {
  const hq = linkEditorFixture();
  const id = hq.state().areas[0].links[0].id;
  hq.run(
    "state.areas[0].links[0].extra='Retained';linkDraft.mediaId=state.media[0].id;state.media=[];linkDraft.icon='';linkDraft.hideFavicon=undefined",
  );
  assert.equal(hq.run('linkSession.commit(linkDraft)'), true);
  assert.deepEqual(hq.state().areas[0].links[0], {
    id,
    name: 'Edited link',
    url: 'obsidian://open?vault=Example&file=Scene',
    extra: 'Retained',
  });
  const add = linkEditorFixture(null);
  const before = add.state().areas[0].links.length;
  assert.equal(add.run('linkSession.commit(linkDraft)'), true);
  assert.equal(add.run('linkSession.commit(linkDraft)'), false);
  assert.equal(add.state().areas[0].links.length, before + 1);
});
test('Link editor rejects closed, replaced, restored or missing sources for saves and deletion', () => {
  for (const action of [
    'linkSession.close()',
    "portalEditor('Replacement','',null)",
    "state.restoreId='new'",
    'state.areas=[]',
    'state.areas[0].links=[]',
    "state.areas[0].cards.find(c=>c.id==='links').type='notes'",
  ]) {
    const hq = linkEditorFixture();
    hq.run(action);
    const before = hq.state();
    assert.equal(hq.run('linkSession.commit(linkDraft)'), false);
    assert.equal(hq.run('linkSession.remove(true)'), false);
    assert.deepEqual(hq.state(), before);
  }
});
test('Link editor deletion undo survives close and preserves later edits; disposal retains native fallback', () => {
  const hq = linkEditorFixture();
  const original = hq.state().areas[0].links[0];
  assert.equal(hq.run('linkSession.remove(true)'), true);
  hq.run("state.areas[0].links[0].name='Later edit'");
  hq.select('#toast-undo').onclick();
  assert.deepEqual(hq.state().areas[0].links[0], original);
  assert.equal(hq.state().areas[0].links[1].name, 'Later edit');
  hq.run(
    "window.hqBridge.tryLinkEditor({ownerId:'sandbox-example',cardId:'links'});disposeLinkEditor()",
  );
  assert.equal(hq.select('#editor').open, false);
  assert.equal(
    hq.run("window.hqBridge.tryLinkEditor({ownerId:'sandbox-example',cardId:'links'})"),
    false,
  );
  hq.run("editPortalLink('sandbox-example','links')");
  hq.submitEditor({ name: 'Native', url: 'https://example.org', linkIcon: '★' });
  assert.equal(hq.state().areas[0].links.at(-1).name, 'Native');
});

function readingDialogFixture(kind = 'edit', itemId = 'scene-note') {
  const hq = openFixture();
  hq.run(String.raw`let latestReadingSession;const readingSource={ownerId:'sandbox-example',cardId:'reading'};
    const disposeReadingDialog=window.hqBridge.attachReadingDialogRenderer({mount(hosts,session){latestReadingSession=session;if(session.opening.kind==='pool')document.querySelector('#editor[open] .reading-pool').dataset={readingArea:'sandbox-example',readingCard:'reading'};return ()=>false},unmount(){}});
    window.hqBridge.tryReadingDialog({source:readingSource,kind:${JSON.stringify(kind)},itemId:${JSON.stringify(itemId)}});
    const readingSession=latestReadingSession;
    const readingDraft={title:'  New title  ',url:'',text:'  First line\nSecond line  ',source:'  Source  ',kind:'  Essay  ',minutes:'  3–5  ',read:false};`);
  return hq;
}
test('Reading dialog projections are immutable, detached and include full text only where needed', () => {
  const hq = readingDialogFixture('pool', undefined);
  assert.ok(Object.isFrozen(hq.run('readingSession.opening.items[0]')));
  assert.ok(Object.isFrozen(hq.run('readingSession.opening.copy')));
  assert.equal(hq.run('readingSession.opening.items[0].text'), undefined);
  hq.run(
    "readingSource.ownerId='changed';readingCardAt('sandbox-example','reading').items[0].title='Later title'",
  );
  assert.equal(hq.run('readingSession.opening.items[0].title'), 'The first read');
  assert.equal(hq.run('readingSession.opening.source.ownerId'), 'sandbox-example');
  assert.ok(readingDialogFixture('document').run('readingSession.opening.item.text').length > 0);
});
test('Reading editor validates before writes, trims fields, keeps IDs and returns to its own pool once', () => {
  const hq = readingDialogFixture();
  const before = hq.state();
  for (const overrides of [
    "{title:' '}",
    "{text:' ',url:''}",
    "{url:'javascript:alert(1)'}",
    "{text:'x'.repeat(20001)}",
  ]) {
    assert.equal(hq.run(`readingSession.commit({...readingDraft,...${overrides}})`), false);
    assert.deepEqual(hq.state(), before);
  }
  hq.run("location.hash='#home'");
  assert.equal(hq.run('readingSession.commit(readingDraft)'), true);
  const card = hq.state().areas[0].cards.find((c) => c.id === 'reading');
  assert.deepEqual(card.items[0], {
    id: 'scene-note',
    title: 'New title',
    url: '',
    text: 'First line\nSecond line',
    source: 'Source',
    kind: 'Essay',
    minutes: '3–5',
  });
  assert.equal(hq.run('latestReadingSession.opening.kind'), 'pool');
  assert.equal(hq.run('readingSession.commit(readingDraft)'), false);
  const added = readingDialogFixture('edit', null);
  assert.equal(added.run('readingSession.commit({...readingDraft,read:true})'), true);
  assert.equal(
    added
      .state()
      .areas[0].cards.find((c) => c.id === 'reading')
      .items.at(-1).read,
    true,
  );
});
test('Reading drafts preserve concurrent read changes and progress commands keep the existing unread pick', () => {
  const hq = readingDialogFixture();
  hq.run(
    "const replacementReading=structuredClone(readingCardAt('sandbox-example','reading').items);replacementReading[0].read=true;readingCardAt('sandbox-example','reading').items=replacementReading",
  );
  assert.equal(hq.run('readingSession.commit(readingDraft)'), true);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'reading').items[0].read, true);
  const pool = readingDialogFixture('pool', null);
  assert.equal(pool.run("readingSession.toggle('scene-note',true)"), true);
  assert.equal(pool.run("readingCardAt('sandbox-example','reading').readingPickId"), 'script');
  assert.equal(pool.run("readingSession.toggle('scene-note',false)"), true);
  assert.equal(pool.run("readingCardAt('sandbox-example','reading').readingPickId"), 'script');
});
test('Reading dialogs reject stale edits/progress/deletion after close, replacement, restore or source removal', () => {
  for (const kind of ['edit', 'pool', 'document'])
    for (const action of [
      'readingSession.close()',
      "portalEditor('Replacement','',null)",
      "state.restoreId='replacement'",
      'state.areas=[]',
      "readingCardAt('sandbox-example','reading').items=[]",
    ]) {
      const hq = readingDialogFixture(kind);
      hq.run(action);
      const before = hq.state();
      assert.equal(hq.run('readingSession.commit(readingDraft)'), false);
      assert.equal(hq.run("readingSession.toggle('scene-note',true)"), false);
      assert.equal(hq.run('readingSession.remove(true)'), false);
      assert.deepEqual(hq.state(), before);
    }
});
test('Reading removal and undo retain selection, pool refresh and unrelated later edits', () => {
  const hq = readingDialogFixture();
  assert.equal(hq.run('readingSession.remove(true)'), true);
  assert.equal(hq.run("readingCardAt('sandbox-example','reading').readingPickId"), 'script');
  assert.equal(hq.run('latestReadingSession.opening.items.length'), 1);
  hq.run("readingCardAt('sandbox-example','reading').items[0].title='Later title'");
  hq.select('#toast-undo').onclick();
  assert.equal(hq.run("readingCardAt('sandbox-example','reading').readingPickId"), 'scene-note');
  assert.equal(hq.run('latestReadingSession.opening.items[1].title'), 'Later title');
});
test('Reading renderer replacement/disposal invalidates sessions and leaves native dialogs usable', () => {
  const hq = readingDialogFixture();
  hq.run(
    'const disposeNewReading=window.hqBridge.attachReadingDialogRenderer({mount(){return ()=>false},unmount(){}})',
  );
  assert.equal(hq.select('#editor').open, false);
  assert.equal(hq.run('readingSession.commit(readingDraft)'), false);
  hq.run(
    "window.hqBridge.tryReadingDialog({source:readingSource,kind:'pool'});disposeReadingDialog()",
  );
  assert.equal(hq.select('#editor').open, true);
  hq.run('disposeNewReading()');
  assert.equal(hq.select('#editor').open, false);
  hq.run("editReading('sandbox-example',readingCardAt('sandbox-example','reading'))");
  assert.match(hq.select('#fields').innerHTML, /name="readingTitle"/);
  hq.submitEditor({
    readingTitle: 'Native reading',
    readingURL: 'https://example.org',
    readingText: '',
    readingSource: '',
    readingKind: '',
    readingMinutes: '',
    readingRead: false,
  });
  assert.equal(
    hq
      .state()
      .areas[0].cards.find((c) => c.id === 'reading')
      .items.at(-1).title,
    'Native reading',
  );
});

test('Gallery projections retain source media, independent crops and immutable snapshot identity', () => {
  const { galleryFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(galleryFixture())]]));
  hq.run(
    "const galleryTarget = {ownerId:'sandbox-example',cardId:'gallery',restoreId:state.restoreId};",
  );
  const first = hq.run('readGalleryCard(galleryTarget)');
  assert.equal(hq.run('readGalleryCard(galleryTarget)'), first);
  assert.ok(Object.isFrozen(first.items[0].frame));
  assert.equal(first.strip, true);
  assert.equal(first.items[0].frame.x, 22);
  hq.run(
    "state.media.push({id:'gallery-media',title:'Preview',image:'data:image/jpeg;base64,YWJj'}); state.areas[0].cards.find(c=>c.id==='gallery').items[0].mediaId='gallery-media';",
  );
  const next = hq.run('readGalleryCard(galleryTarget)');
  assert.notEqual(first, next);
  assert.equal(next.items[0].preview, 'data:image/jpeg;base64,YWJj');
  hq.run("state.areas[0].cards.find(c=>c.id==='gallery').items.splice(1);");
  const single = hq.run('readGalleryCard(galleryTarget)');
  assert.equal(single.featured, true);
  assert.equal(single.items[0].frame.x, 81);
  assert.equal(single.strip, false);
  hq.run(
    "state.pinboard.cards.find(c=>c.id==='independent-gallery').items[1].url='javascript:alert(1)'",
  );
  assert.equal(
    hq.run(
      "readGalleryCard({ownerId:'#pinboard',cardId:'independent-gallery',restoreId:state.restoreId}).items[1].url",
    ),
    '',
  );
});
test('Gallery commands guard restored, removed, relinked and unpinned sources', () => {
  const { galleryFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(galleryFixture())]]));
  hq.run(
    "let photoCalls=[];editProfileItem=(...args)=>photoCalls.push(args);viewGalleryPhoto=(...args)=>photoCalls.push(args); const target={ownerId:'sandbox-example',cardId:'linked-gallery',sharedPhotoId:'gallery',restoreId:state.restoreId};",
  );
  hq.run("openGalleryItem(target,'sample-image-0','edit')");
  assert.equal(hq.run('photoCalls[0][1].id'), 'gallery');
  assert.equal(hq.run('photoCalls[0][3].id'), 'linked-gallery');
  hq.run(
    "openGalleryItem(target,'missing','view');openGalleryItem({...target,restoreId:'stale'},undefined,'edit');openGalleryItem({...target,pinId:'missing'},undefined,'edit');state.areas[0].cards.find(c=>c.id==='linked-gallery').sharedPhotoId='photo';openGalleryItem(target,undefined,'edit');",
  );
  assert.equal(hq.run('photoCalls.length'), 1);
  assert.equal(hq.run('readGalleryCard(target)'), null);
  hq.run("delete state.areas[0].cards.find(c=>c.id==='linked-gallery').sharedPhotoId;");
  assert.equal(hq.run('readGalleryCard(target)'), null);
});
test('Gallery fallback uses current data without altering the saved workspace', async () => {
  const { galleryFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(galleryFixture())]]));
  hq.run(
    "state.areas[0].cards.find(c=>c.id==='gallery').items[0].image='data:image/jpeg;base64,YWJj';",
  );
  const before = JSON.stringify(hq.state());
  hq.run(
    "const host={innerHTML:''};restoreGalleryCard(host,{ownerId:'sandbox-example',cardId:'gallery',restoreId:state.restoreId});",
  );
  assert.match(hq.run('host.innerHTML'), /data-gallery-strip/);
  assert.match(hq.run('host.innerHTML'), /--photo-x:22%/);
  assert.equal(JSON.stringify(hq.state()), before);
  const backup = JSON.parse(await hq.export());
  assert.equal(backup.version, 1);
  assert.equal(
    backup.data.areas[0].cards.find((c) => c.id === 'gallery').items[0].singleCrop.x,
    81,
  );
});

function openGalleryDialogFixture(kind = 'edit', id = 'sample-image-0') {
  const { galleryFixture } = require('./helpers/fixtures.cjs');
  const fixture = galleryFixture();
  fixture.media = [
    { id: 'dialog-media', title: 'Saved photo', image: 'data:image/jpeg;base64,AAAA' },
  ];
  fixture.areas[0].cards.find((c) => c.id === 'gallery').items[0].mediaId = 'dialog-media';
  const hq = openHq(new Map([[stateKey, JSON.stringify(fixture)]]));
  hq.run(
    "let photoSession;const disposePhoto=window.hqBridge.attachGalleryDialogRenderer({mount(hosts,session){photoSession=session;return ()=>false;},unmount(){}});const photoSource={ownerId:'sandbox-example',cardId:'gallery'};",
  );
  hq.run(
    `window.hqBridge.tryGalleryDialog({source:photoSource,kind:${JSON.stringify(kind)},itemId:${JSON.stringify(id)}});`,
  );
  return hq;
}
test('Gallery dialogs project immutable opening metadata and keep source objects mutable', () => {
  const hq = openGalleryDialogFixture();
  const opening = hq.run('photoSession.opening');
  assert.ok(Object.isFrozen(opening.initial.crop));
  assert.ok(Object.isFrozen(opening.media[0]));
  assert.equal(opening.initial.crop.x, 22);
  assert.equal(opening.media[0].value, 'dialog-media');
  assert.equal(opening.media[0].image, undefined);
  assert.equal(hq.run('Object.isFrozen(galleryEditorCard(photoSource).items[0])'), false);
  hq.run(
    "window.hqBridge.tryGalleryDialog({source:photoSource,kind:'edit',itemId:'sample-image-0',frame:{shape:'portrait',x:18,y:82}})",
  );
  assert.equal(hq.run('photoSession.opening.frame.shape'), 'portrait');
  hq.run(
    "window.hqBridge.tryGalleryDialog({source:photoSource,kind:'view',itemId:'sample-image-0'})",
  );
  assert.equal(hq.run('photoSession.opening.kind'), 'view');
  assert.equal(hq.run('photoSession.commit({}).ok'), false);
  assert.doesNotThrow(() =>
    hq.run("viewGalleryPhoto(galleryEditorCard(photoSource),undefined,'sandbox-example')"),
  );
});
test('Gallery validation rejects bad links, missing photos, invalid crops and media capacity before writes', () => {
  const hq = openGalleryDialogFixture();
  const before = JSON.stringify(hq.state());
  assert.equal(
    hq.run("photoSession.commit({...photoSession.opening.initial,url:'javascript:alert(1)'}).ok"),
    false,
  );
  assert.equal(
    hq.run("photoSession.commit({...photoSession.opening.initial,preview:'',url:''}).error"),
    'Add a photo or a link to the original.',
  );
  assert.equal(
    hq.run('photoSession.commit({...photoSession.opening.initial,crop:{x:-1,y:50}}).ok'),
    false,
  );
  assert.equal(JSON.stringify(hq.state()), before);
  hq.run("storeHqPreview=()=>{throw new Error('Synthetic media capacity');}");
  assert.equal(
    hq.run('photoSession.commit({...photoSession.opening.initial,mediaId:undefined}).error'),
    'Synthetic media capacity',
  );
  assert.equal(JSON.stringify(hq.state()), before);
});
test('Gallery saves retain media identity, untouched single crops and copy the chosen tile crop', () => {
  const hq = openGalleryDialogFixture();
  hq.run(
    "const cropDraft={x:31,y:62};const result=photoSession.commit({...photoSession.opening.initial,title:'  Caption  ',detail:'  Note  ',url:' https://example.org/photo ',crop:cropDraft});cropDraft.x=99;",
  );
  assert.equal(hq.run('result.ok'), true);
  const item = hq.state().areas[0].cards.find((c) => c.id === 'gallery').items[0];
  assert.equal(item.id, 'sample-image-0');
  assert.equal(item.title, 'Caption');
  assert.equal(item.mediaId, 'dialog-media');
  assert.deepEqual(item.galleryCrop, { x: 31, y: 62 });
  assert.deepEqual(item.singleCrop, { x: 81, y: 14 });
  assert.equal(hq.state().media.length, 1);
  assert.equal(hq.run('photoSession.commit(photoSession.opening.initial).ok'), false);
});
test('Gallery closed, replaced, restored and deleted-item sessions reject late saves and removal', () => {
  for (const change of [
    'dialog.close()',
    "portalEditor('Replacement','',null)",
    "window.hqBridge.tryGalleryDialog({source:{ownerId:'missing',cardId:'missing'},kind:'edit'});portalEditor('Replacement','',null)",
    "state.restoreId='new-restore'",
    'galleryEditorCard(photoSource).items=[]',
    'state.areas=[]',
  ]) {
    const hq = openGalleryDialogFixture();
    hq.run('const stalePhoto=photoSession');
    hq.run(change);
    const before = JSON.stringify(hq.state());
    assert.equal(hq.run('stalePhoto.commit(stalePhoto.opening.initial).ok'), false);
    assert.equal(hq.run('stalePhoto.remove(false)'), false);
    assert.equal(JSON.stringify(hq.state()), before);
  }
});
test('Gallery preparation rejects late completion after invalidation and renderer disposal restores native use', async () => {
  const hq = openGalleryDialogFixture();
  const media = hq.run("photoSession.media('dialog-media')");
  assert.ok(Object.isFrozen(media));
  hq.run(
    "let resolvePhoto;headshotPreview=()=>new Promise(resolve=>resolvePhoto=resolve);const preparedPhoto=photoSession.prepare({});photoSession.invalidate();resolvePhoto('data:image/jpeg;base64,BBBB');",
  );
  assert.equal(await hq.run('preparedPhoto'), undefined);
  hq.run("window.hqBridge.tryGalleryDialog({source:photoSource,kind:'edit'});disposePhoto();");
  assert.equal(hq.select('#editor').open, false);
  assert.equal(hq.run("window.hqBridge.tryGalleryDialog({source:photoSource,kind:'edit'})"), false);
  hq.run("editProfileItem('sandbox-example',galleryEditorCard(photoSource))");
  assert.match(hq.select('#fields').innerHTML, /name="previewFile"/);
});
test('Gallery deletion and undo retain the source, original order, crops and media reference', () => {
  const hq = openGalleryDialogFixture();
  const before = hq.state().areas[0].cards.find((c) => c.id === 'gallery').items;
  assert.equal(hq.run('photoSession.remove(false)'), true);
  assert.equal(hq.state().areas[0].cards.find((c) => c.id === 'gallery').items.length, 2);
  hq.run("document.querySelector('#toast-undo').onclick()");
  assert.deepEqual(hq.state().areas[0].cards.find((c) => c.id === 'gallery').items, before);
});

function openMediaLibraryFixture() {
  const { mediaLibraryFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(mediaLibraryFixture())]]));
  hq.run(
    'let mediaSession;const disposeMedia=window.hqBridge.attachMediaLibraryRenderer({mount(host,session){mediaSession=session;},unmount(){}});openMediaLibrary();',
  );
  return hq;
}
test('Media Library opening projections preserve labels and all current reference protections', () => {
  const hq = openMediaLibraryFixture();
  const photos = hq.run('mediaSession.photos');
  assert.equal(photos.length, 6);
  assert.ok(Object.isFrozen(photos));
  assert.ok(Object.isFrozen(photos[0]));
  assert.deepEqual(
    Array.from(photos, (p) => p.inUse),
    [true, true, true, true, false, false],
  );
  assert.equal(photos[4].title, 'Unused <photo> & more');
  assert.equal(photos[5].title, 'Photo 6');
  assert.equal(hq.run('Object.isFrozen(state.media[0])'), false);
});
test('Media Library uploads deduplicate, retain filename-derived labels and refresh the session', async () => {
  const hq = openMediaLibraryFixture();
  hq.run('const previousMediaSession=mediaSession;headshotPreview=async()=>state.media[0].image;');
  await hq.run("mediaSession.upload({name:'same.image.png'})");
  assert.equal(hq.state().media.length, 6);
  assert.notEqual(hq.run('mediaSession'), hq.run('previousMediaSession'));
  hq.run("headshotPreview=async()=>'data:image/jpeg;base64,TkVX';");
  await hq.run("mediaSession.upload({name:'A new.photo.png'})");
  assert.equal(hq.state().media.at(-1).title, 'A new.photo');
  assert.equal(hq.state().media.length, 7);
  assert.equal(JSON.parse(hq.storage.get(stateKey)).media.length, 7);
});
test('Media Library pending uploads reject duplicates and late results after close, replacement or state changes', async () => {
  for (const change of [
    'dialog.close()',
    "portalEditor('Other','',null)",
    'state=structuredClone(state)',
    "state.restoreId='restored'",
    'disposeMedia()',
  ]) {
    const hq = openMediaLibraryFixture();
    hq.run(
      "let resolveUpload,previewCalls=0;headshotPreview=()=>{previewCalls++;return new Promise(resolve=>resolveUpload=resolve)};const pendingUpload=mediaSession.upload({name:'late.png'});",
    );
    await hq.run("mediaSession.upload({name:'duplicate.png'})");
    assert.equal(hq.run('previewCalls'), 1);
    hq.run(change);
    hq.run("resolveUpload('data:image/jpeg;base64,TkVX')");
    await hq.run('pendingUpload');
    assert.equal(hq.state().media.length, 6);
  }
});
test('Media Library preview/capacity errors leave data unchanged and allow a retry', async () => {
  const hq = openMediaLibraryFixture();
  const before = JSON.stringify(hq.state());
  hq.run("headshotPreview=async()=>{throw new Error('Decode failure')};");
  assert.equal((await hq.run("mediaSession.upload({name:'bad.png'})")).error, 'Decode failure');
  hq.run(
    "headshotPreview=async()=>'data:image/jpeg;base64,TkVX';const realStore=storeHqPreview;storeHqPreview=()=>{throw new Error('Storage cap')};",
  );
  assert.equal((await hq.run("mediaSession.upload({name:'large.png'})")).error, 'Storage cap');
  assert.equal(JSON.stringify(hq.state()), before);
  hq.run('storeHqPreview=realStore');
  await hq.run("mediaSession.upload({name:'retry.png'})");
  assert.equal(hq.state().media.length, 7);
});
test('Media Library removal rechecks references and rejects stale confirmations', async () => {
  const hq = openMediaLibraryFixture();
  hq.run(
    "let confirmRemove;confirmHqAction=()=>new Promise(resolve=>confirmRemove=resolve);const pendingRemoval=mediaSession.remove('unused-media');state.profile.avatar.mediaId='unused-media';confirmRemove(true);",
  );
  await hq.run('pendingRemoval');
  assert.equal(hq.state().media.length, 6);
  assert.equal(hq.run("mediaSession.photos.find(p=>p.id==='unused-media').inUse"), true);
  for (const change of [
    'dialog.close()',
    "portalEditor('Other','',null)",
    "state.restoreId='replacement'",
  ]) {
    const next = openMediaLibraryFixture();
    next.run(
      "let acceptRemoval;confirmHqAction=()=>new Promise(resolve=>acceptRemoval=resolve);const lateRemoval=mediaSession.remove('unused-media');",
    );
    next.run(change);
    next.run('acceptRemoval(true)');
    await next.run('lateRemoval');
    assert.equal(next.state().media.length, 6);
  }
  const removable = openMediaLibraryFixture();
  removable.run('confirmHqAction=async()=>true');
  await removable.run("mediaSession.remove('unused-media')");
  assert.equal(removable.state().media.length, 5);
  assert.equal(removable.state().profile.avatar.mediaId, 'avatar-media');
});
test('Media Library disposal invalidates its session and retains the native fallback', async () => {
  const hq = openMediaLibraryFixture();
  hq.run('const staleMedia=mediaSession;disposeMedia();');
  assert.equal(hq.select('#editor').open, false);
  await hq.run("staleMedia.upload({name:'late.png'})");
  assert.equal(hq.state().media.length, 6);
  hq.run('openMediaLibrary()');
  assert.match(hq.select('#fields').innerHTML, /data-media-upload/);
  assert.match(hq.select('#fields').innerHTML, /In use/);
});

function openAvatarFixture() {
  const { mediaLibraryFixture } = require('./helpers/fixtures.cjs');
  const fixture = mediaLibraryFixture();
  fixture.profile.avatar = { mediaId: 'avatar-media', x: 25, y: 75, zoom: 150 };
  const hq = openHq(new Map([[stateKey, JSON.stringify(fixture)]]));
  hq.run(
    'let avatarSession;const disposeAvatar=window.hqBridge.attachAvatarEditorRenderer({mount(host,session){avatarSession=session;return ()=>false},unmount(){}});editProfileAvatar(state.profile);',
  );
  return hq;
}
test('Avatar opening choices and crops are immutable copies with literal and fallback labels', () => {
  const hq = openAvatarFixture();
  const opening = hq.run('avatarSession.opening');
  assert.equal(opening.current, 1);
  assert.equal(opening.crop.zoom, 150);
  assert.equal(opening.photos[4].label, 'Unused <photo> & more');
  assert.equal(opening.photos[5].label, 'Photo 6');
  for (const value of [
    opening,
    opening.photos,
    opening.photos[0],
    opening.crop,
    opening.defaultCrop,
  ])
    assert.ok(Object.isFrozen(value));
  assert.equal(
    hq.run('Object.isFrozen(state.profile.avatar)||Object.isFrozen(state.media[0])'),
    false,
  );
  hq.run('state.profile.avatar.x=90;state.media[1].title="Changed"');
  assert.equal(opening.crop.x, 25);
  assert.equal(opening.photos[1].label, 'avatar-media');
});
test('Avatar initial and missing-photo openings use the centered default without deleting stored data', () => {
  for (const change of ['delete state.profile.avatar', 'state.media=[]']) {
    const hq = openAvatarFixture();
    hq.run(change);
    const before = JSON.stringify(hq.state());
    hq.run('editProfileAvatar(state.profile)');
    assert.equal(hq.run('avatarSession.opening.current'), -1);
    assert.equal(hq.run('avatarSession.opening.crop.zoom'), 100);
    assert.equal(hq.run('avatarSession.opening.crop.x'), 50);
    assert.equal(JSON.stringify(hq.state()), before);
  }
});
test('Avatar commits resolve stable media IDs after cross-tab replacement/reorder and copy the crop', () => {
  const hq = openAvatarFixture();
  hq.run(
    "state=structuredClone(state);state.media.reverse();const cropDraft={x:14,y:86,zoom:175};const avatarSaved=avatarSession.commit({mediaId:'unused-media',crop:cropDraft});cropDraft.x=99;",
  );
  assert.equal(hq.run('avatarSaved'), true);
  assert.deepEqual(hq.state().profile.avatar, { mediaId: 'unused-media', x: 14, y: 86, zoom: 175 });
  assert.equal(hq.run('avatarSession.commit({crop:avatarSession.opening.defaultCrop})'), false);
});
test('Avatar rejects unavailable or unopened media and invalid crops before writing, then permits retry', () => {
  const hq = openAvatarFixture();
  hq.run(
    "state.media=state.media.filter(p=>p.id!=='unused-media');state.media.push({id:'new-media',image:'data:image/jpeg;base64,AAAA',title:'New'});",
  );
  const before = JSON.stringify(hq.state());
  for (const draft of [
    { mediaId: 'unused-media', crop: { x: 50, y: 50, zoom: 100 } },
    { mediaId: 'new-media', crop: { x: 50, y: 50, zoom: 100 } },
    { mediaId: 'avatar-media', crop: { x: -1, y: 50, zoom: 100 } },
    { mediaId: 'avatar-media', crop: { x: 50, y: 50, zoom: 301 } },
    { mediaId: 'avatar-media', crop: { x: 50.5, y: 50, zoom: 100 } },
  ])
    assert.equal(hq.run(`avatarSession.commit(${JSON.stringify(draft)})`), false);
  assert.equal(JSON.stringify(hq.state()), before);
  assert.equal(hq.run('avatarSession.commit({crop:avatarSession.opening.defaultCrop})'), true);
  assert.equal(hq.state().profile.avatar, undefined);
  assert.equal(hq.state().media.length, 6);
});
test('Avatar closed, replaced, restored and disposed sessions reject late writes', () => {
  for (const change of [
    'dialog.close()',
    "portalEditor('Replacement','',null)",
    "state.restoreId='new'",
    'disposeAvatar()',
    'avatarSession.invalidate()',
  ]) {
    const hq = openAvatarFixture();
    hq.run('const staleAvatar=avatarSession');
    hq.run(change);
    const before = JSON.stringify(hq.state());
    assert.equal(
      hq.run("staleAvatar.commit({mediaId:'unused-media',crop:{x:50,y:50,zoom:100}})"),
      false,
    );
    assert.equal(JSON.stringify(hq.state()), before);
  }
});
test('Avatar renderer disposal restores native saving and initial clearing with unchanged media', () => {
  const hq = openAvatarFixture();
  hq.run('disposeAvatar();editProfileAvatar(state.profile)');
  assert.match(hq.select('#fields').innerHTML, /name="avatarChoice"/);
  hq.submitEditor({ avatarChoice: '4', avatarX: '10', avatarY: '90', avatarZoom: '200' });
  assert.deepEqual(JSON.parse(hq.storage.get(stateKey)).profile.avatar, {
    mediaId: 'unused-media',
    x: 10,
    y: 90,
    zoom: 200,
  });
  hq.run('editProfileAvatar(state.profile)');
  hq.submitEditor({ avatarChoice: '-1', avatarX: '50', avatarY: '50', avatarZoom: '100' });
  assert.equal(hq.state().profile.avatar, undefined);
  assert.equal(hq.state().media.length, 6);
});

test('People projections sort copied scalar rows and retain legacy/multiple-list reminder counts', () => {
  const { peopleFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(peopleFixture())]]));
  hq.run("const peopleTarget=peopleViewTarget({dataset:{peopleView:'directory'}})");
  const first = hq.run('readPeopleView(peopleTarget)');
  assert.deepEqual(
    Array.from(first.people, (p) => p.name),
    ['Ada <friend> & Co', 'Sam Rivera', 'Zoë Martin'],
  );
  assert.equal(first.people[0].href, '#relationships/person/ada%20%2F%20%C3%B1');
  assert.equal(first.people[1].open, 2);
  assert.equal(first.people[2].open, 0);
  assert.ok(Object.isFrozen(first.people[1]));
  assert.equal(hq.run('Object.isFrozen(personById("sample-person"))'), false);
  assert.equal(hq.run('readPeopleView(peopleTarget)'), first);
  hq.run("personById('sample-person').cards.find(c=>c.id==='reminders').items[0].done=true");
  assert.equal(hq.run('readPeopleView(peopleTarget).people[1].open'), 1);
  assert.equal(first.people[1].open, 2);
});
test('People reminder counts share recurring occurrence completion and preserve source list identities', () => {
  const { peopleFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(peopleFixture())]]));
  hq.run(
    "const peopleTarget=peopleViewTarget({dataset:{peopleView:'directory'}});const reminder=personById('sample-person').cards.find(c=>c.id==='reminders').items[0];reminder.schedule={repeat:'daily'};setTaskDone(PERSON_TASK_TYPE,RELATIONSHIPS_ID,'sample-person',reminder,true);",
  );
  assert.equal(hq.run('readPeopleView(peopleTarget).people[1].open'), 1);
  hq.run("setTaskDone(PERSON_TASK_TYPE,RELATIONSHIPS_ID,'sample-person',reminder,false)");
  assert.equal(hq.run('readPeopleView(peopleTarget).people[1].open'), 2);
});
test('Person metadata projections preserve leap birthdays, optional years, and the added details', () => {
  const { peopleFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(peopleFixture())]]));
  hq.run(
    "const personTarget=peopleViewTarget({dataset:{peopleView:'profile',personId:'sample-person'}})",
  );
  const first = hq.run('readPeopleView(personTarget)');
  assert.equal(first.details[0].value, 'February 29, 2000');
  hq.run("delete personById('sample-person').birthday.year");
  assert.equal(hq.run('readPeopleView(personTarget).details[0].value'), 'February 29');
  hq.run(
    "delete personById('sample-person').birthday;personById('sample-person').basedIn='Queens'",
  );
  assert.equal(hq.run('readPeopleView(personTarget).details[0].key'), 'basedIn');
  assert.equal(hq.run('readPeopleView(personTarget).details[0].value'), 'Queens');
});
test('People targets reject restored/deleted sources and native restoration reads current data', () => {
  const { peopleFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(peopleFixture())]]));
  hq.run(
    "const dirTarget=peopleViewTarget({dataset:{peopleView:'directory'}});const profileTarget=peopleViewTarget({dataset:{peopleView:'profile',personId:'sample-person'}});personById('sample-person').name='New name';restorePeopleView(document.querySelector('#people-test'),dirTarget)",
  );
  assert.match(hq.select('#people-test').innerHTML, /New name/);
  hq.run(
    "relationshipsArea().people=[];restorePeopleView(document.querySelector('#people-test'),dirTarget)",
  );
  assert.match(hq.select('#people-test').innerHTML, /portal-card-footer[\s\S]*Add person/);
  assert.equal(hq.run('readPeopleView(profileTarget)'), null);
  hq.run("state.restoreId='new';addPersonFromDirectory(dirTarget)");
  assert.equal(hq.select('#editor').open, undefined);
  assert.equal(hq.run('readPeopleView(dirTarget)'), null);
  hq.run(
    "const currentTarget=peopleViewTarget({dataset:{peopleView:'directory'}});state.areas=state.areas.filter(a=>a.id!==RELATIONSHIPS_ID)",
  );
  assert.equal(hq.run('readPeopleView(currentTarget).people.length'), 0);
});

function openPersonEditorFixture(editing = true) {
  const { peopleFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(peopleFixture())]]));
  hq.run(
    'let personSession;const disposePerson=window.hqBridge.attachPersonEditorRenderer({mount(hosts,session){personSession=session;return()=>personSession.commit(personSession.opening.initial).ok},unmount(){}});',
  );
  hq.run(editing ? "editPerson('sample-person')" : 'editPerson()');
  return hq;
}
test('Person editor freezes only opening fields and describes how many optional details are saved', () => {
  const hq = openPersonEditorFixture();
  const opening = hq.run('personSession.opening');
  assert.ok(Object.isFrozen(opening.initial));
  assert.ok(Object.isFrozen(opening.months));
  assert.equal(opening.summary, '1 added');
  assert.deepEqual(Array.from(opening.enabledDetails), ['birthday']);
  assert.equal(opening.initial.month, '2');
  assert.equal(hq.run("Object.isFrozen(personById('sample-person').birthday)"), false);
  hq.run("delete personById('sample-person').birthday;editPerson('sample-person')");
  assert.equal(hq.run('personSession.opening.summary'), '');
  assert.equal(openPersonEditorFixture(false).run('personSession.opening.editing'), false);
});
test('Person validation rejects blank names and incomplete/impossible birthdays before writes', () => {
  const hq = openPersonEditorFixture();
  const before = JSON.stringify(hq.state());
  for (const change of [
    { name: '  ' },
    { month: '2', day: '30' },
    { month: '', day: '2' },
    { month: '2', day: '29', year: '2001' },
    { month: '1.5' },
  ]) {
    assert.equal(
      hq.run(
        `personSession.commit({...personSession.opening.initial,...${JSON.stringify(change)}}).ok`,
      ),
      false,
    );
    assert.equal(JSON.stringify(hq.state()), before);
  }
  assert.equal(hq.run("personSession.commit({...personSession.opening.initial,year:''}).ok"), true);
  assert.deepEqual(
    hq
      .state()
      .areas.find((a) => a.id === 'relationships')
      .people.find((p) => p.id === 'sample-person').birthday,
    { month: 2, day: 29 },
  );
});
test('Person edits copy birthday fields and preserve cards/slots and another tab reminder changes', () => {
  const hq = openPersonEditorFixture();
  hq.run(
    "state=structuredClone(state);personById('sample-person').cards[1].items[0].done=true;const draft={...personSession.opening.initial,name:'  Renamed  ',basedIn:'  Queens  ',connection:'  Improv class  ',day:'28'};const saved=personSession.commit(draft);draft.day='1';",
  );
  assert.equal(hq.run('saved.ok'), true);
  const person = hq
    .state()
    .areas.find((a) => a.id === 'relationships')
    .people.find((p) => p.id === 'sample-person');
  assert.equal(person.name, 'Renamed');
  assert.equal(person.birthday.day, 28);
  assert.equal(person.cards[1].items[0].done, true);
  assert.equal(person.basedIn, 'Queens');
  assert.equal(person.connection, 'Improv class');
  assert.equal(hq.run('personSession.commit(personSession.opening.initial).ok'), false);
});
test('Person creation gets independent default cards and later clearing optional metadata preserves them', () => {
  const hq = openPersonEditorFixture(false);
  assert.equal(
    hq.run("personSession.commit({...personSession.opening.initial,name:' New friend '}).ok"),
    true,
  );
  const person = hq
    .state()
    .areas.find((a) => a.id === 'relationships')
    .people.at(-1);
  assert.deepEqual(
    person.cards.map((c) => c.type),
    ['notes', 'tasks'],
  );
  assert.equal(hq.location.hash, '#relationships/person/' + person.id);
  hq.run(
    "editPerson('sample-person');personSession.commit({...personSession.opening.initial,month:'',day:'',year:'',basedIn:'',connection:''})",
  );
  assert.equal(hq.run("personById('sample-person').birthday"), undefined);
  assert.equal(hq.run("personById('sample-person').cards.length"), 4);
});
test('Person stale/closed/replaced/deleted sessions reject saves and invalid opens retain cleanup ownership', () => {
  for (const change of [
    'dialog.close()',
    "portalEditor('Replacement','',null)",
    "state.restoreId='new'",
    'relationshipsArea().people=[]',
    'disposePerson()',
  ]) {
    const hq = openPersonEditorFixture();
    hq.run('const stalePerson=personSession');
    hq.run(change);
    const before = JSON.stringify(hq.state());
    assert.equal(hq.run('stalePerson.commit(stalePerson.opening.initial).ok'), false);
    assert.equal(JSON.stringify(hq.state()), before);
  }
  const hq = openPersonEditorFixture();
  hq.run("editPerson('missing');disposePerson()");
  assert.equal(hq.select('#editor').open, false);
  hq.run("editPerson('sample-person')");
  assert.match(hq.select('#fields').innerHTML, /name="personName"/);
});
test('Person deletion cancels or rejects late confirmations after restore, replacement, close and disposal', async () => {
  for (const change of [
    "state.restoreId='new'",
    "portalEditor('Replacement','',null)",
    'dialog.close()',
    'disposePerson()',
    'relationshipsArea().people=[]',
  ]) {
    const hq = openPersonEditorFixture();
    hq.run(
      'let confirmPerson;confirmHqAction=()=>new Promise(resolve=>confirmPerson=resolve);const pendingPerson=personSession.remove()',
    );
    assert.equal(await hq.run('personSession.remove()'), false);
    hq.run(change);
    const before = JSON.stringify(hq.state());
    hq.run('confirmPerson(true)');
    assert.equal(await hq.run('pendingPerson'), false);
    assert.equal(JSON.stringify(hq.state()), before);
  }
  const hq = openPersonEditorFixture();
  hq.run('confirmHqAction=async()=>false');
  assert.equal(await hq.run('personSession.remove()'), false);
  assert.equal(hq.select('#editor').open, true);
  hq.run('confirmHqAction=async()=>true');
  assert.equal(await hq.run('personSession.remove()'), true);
  assert.equal(hq.location.hash, '#/people-directory');
  assert.equal(hq.run("personById('sample-person')"), undefined);
});

function openNycViewFixture() {
  const { nycFixture } = require('./helpers/fixtures.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(nycFixture())]]), '#around-nyc');
  hq.run(
    "const nycTarget=nycViewTarget({dataset:{nycView:'category',nycCategory:'live',nycFiltered:'false',nycNow:'2026-12-02T17:00:00Z'}})",
  );
  return hq;
}
test('NYC view projections are stable immutable copies with literal details and current media', () => {
  const hq = openNycViewFixture();
  const data = hq.run('readNycView(nycTarget)');
  assert.equal(hq.run('readNycView(nycTarget)'), data);
  assert.ok(Object.isFrozen(data.entries[0].visual));
  assert.equal(data.entries[0].name, 'Show <one> & more');
  assert.equal(data.entries[0].detail, 'Midtown · Theatre · Free');
  assert.equal(hq.run('Object.isFrozen(state.nyc[0].visual)'), false);
  hq.run(
    "state.media=[{id:'nyc-image',image:'data:image/jpeg;base64,AAAA'}];state.nyc[0].visual.mediaId='nyc-image'",
  );
  assert.equal(hq.run('readNycView(nycTarget).entries[0].image'), 'data:image/jpeg;base64,AAAA');
});
test('NYC filters intersect, retain collapsed preference and protect Unsorted controls', () => {
  const hq = openNycViewFixture();
  hq.run("state.nycCategories[0].collapsed=true;nycFilters.add('free');nycFilters.add('nearby')");
  assert.equal(hq.run('readNycView({...nycTarget,filtered:true}).entries.length'), 1);
  assert.equal(hq.run('readNycView({...nycTarget,filtered:true}).collapsed'), false);
  assert.equal(hq.run('readNycView(nycTarget).collapsed'), true);
  const before = JSON.stringify(hq.state());
  hq.run(
    "nycViewAction({...nycTarget,filtered:true},'collapse');nycViewAction({...nycTarget,categoryId:'unsorted'},'collapse')",
  );
  assert.equal(JSON.stringify(hq.state()), before);
});
test('NYC date projections retain Tonight/weekend selection and calendar presentation with stable time', () => {
  const hq = openNycViewFixture();
  hq.run("const eventsTarget={...nycTarget,kind:'upcoming'}");
  assert.equal(hq.run('readNycView(eventsTarget).rows.length'), 2);
  assert.equal(hq.run('readNycView(eventsTarget).rows[0].ends'), '2026-12-02T19:00:00.000Z');
  assert.match(hq.run('readNycView(eventsTarget).rows[0].calendar'), /calendar.google.com/);
  hq.run("nycEventRange='tonight'");
  assert.equal(hq.run('readNycView(eventsTarget).rows[0].name'), 'Evening show');
  hq.run("nycEventRange='weekend'");
  assert.equal(hq.run('readNycView(eventsTarget).rows[0].name'), 'Weekend visit');
});
test('NYC stale targets and removed entries reject commands while fallback uses current labels', () => {
  const hq = openNycViewFixture();
  hq.run(
    "state.nyc[0].name='Changed';restoreNycView(document.querySelector('#nyc-test'),nycTarget)",
  );
  assert.match(hq.select('#nyc-test').innerHTML, /Changed/);
  hq.run("state.nyc=[];nycViewAction(nycTarget,'edit','show')");
  assert.equal(hq.select('#editor').open, undefined);
  hq.run("state.restoreId='restored'");
  const before = JSON.stringify(hq.state());
  hq.run("nycViewAction(nycTarget,'collapse');nycViewAction(nycTarget,'add')");
  assert.equal(hq.run('readNycView(nycTarget)'), null);
  assert.equal(JSON.stringify(hq.state()), before);
});
test('NYC partial refresh unmounts before replacement and remounts before layout, disposal restores native operation', () => {
  const hq = openNycViewFixture();
  hq.run(
    "let nycMounts=0,nycUnmounts=0;const disposeNyc=window.hqBridge.attachNycRenderer({mount(){nycMounts++},unmount(){nycUnmounts++}});setNycRange('tonight')",
  );
  assert.equal(hq.run('nycMounts'), 2);
  assert.equal(hq.run('nycUnmounts'), 1);
  hq.run('disposeNyc()');
  assert.equal(hq.run('nycUnmounts'), 2);
  hq.run("toggleNycStar('show')");
  assert.equal(hq.state().nyc[0].starred, false);
  assert.equal(hq.run('nycMounts'), 2);
});

function openNycCategoryFixture(id = 'live') {
  const hq = openNycViewFixture();
  hq.run(
    'let categorySession; const disposeCategory=window.hqBridge.attachNycCategoryRenderer({mount(hosts,next){categorySession=next;return()=>next.commit(window.categoryDraft)},unmount(){}})',
  );
  hq.run(`editNycCategory(${JSON.stringify(id)})`);
  return hq;
}
test('NYC category opening is immutable and detached, with original defaults and media choices', () => {
  const hq = openNycCategoryFixture();
  const initial = hq.run('categorySession.opening');
  assert.equal(initial.initial.name, 'Live <arts>');
  assert.equal(initial.initial.layout, 'list');
  assert.equal(initial.customVisual, true);
  assert.ok(Object.isFrozen(initial.initial));
  assert.ok(Object.isFrozen(initial.media));
  assert.equal(hq.run('Object.isFrozen(state.nycCategories[0])'), false);
  hq.run("state.nycCategories[0].name='Later'");
  assert.equal(initial.initial.name, 'Live <arts>');
});
test('NYC category creation validates before writes, trims fields, clears filters and rejects repeat commits', () => {
  const hq = openNycCategoryFixture(undefined);
  hq.run(
    "editNycCategory(); nycFilters.add('starred'); window.categoryDraft={name:' ',layout:'grid',icon:' A ',mediaId:''}",
  );
  const before = JSON.stringify(hq.state());
  assert.equal(hq.run('categorySession.commit(window.categoryDraft)'), false);
  assert.equal(JSON.stringify(hq.state()), before);
  hq.run("window.categoryDraft.name=' New ';window.categoryDraft.layout='invalid'");
  assert.equal(hq.run('categorySession.commit(window.categoryDraft)'), false);
  hq.run("window.categoryDraft.layout='grid'");
  assert.equal(hq.run('categorySession.commit(window.categoryDraft)'), true);
  assert.equal(hq.run('categorySession.commit(window.categoryDraft)'), false);
  assert.equal(hq.run('state.nycCategories.at(-1).name'), 'New');
  assert.equal(hq.run('state.nycCategories.at(-1).visual.icon'), 'A');
  assert.equal(hq.run('nycFilters.size'), 0);
});
test('NYC live category changes use one grouped Undo and preserve later link edits', () => {
  const hq = openNycCategoryFixture();
  hq.run(
    "categorySession.changeName(' New name ');categorySession.changeName(' ');categorySession.changeLayout('grid');categorySession.changeVisual(' B ','missing');state.nyc[0].note='Later note'",
  );
  assert.equal(hq.run('categorySession.resetName()'), 'New name');
  assert.equal(hq.state().nycCategories[0].visual.icon, 'B');
  hq.run('dialog.close();finishLiveCardSettings?.()');
  hq.select('#toast-undo').onclick();
  assert.equal(hq.state().nycCategories[0].name, 'Live <arts>');
  assert.equal(hq.state().nycCategories[0].linkLayout, undefined);
  assert.equal(hq.state().nyc[0].note, 'Later note');
});
test('NYC category commands resolve current media and reject replaced, restored, removed and disposed sessions', () => {
  for (const invalidate of [
    "state.restoreId='replacement'",
    'state.nycCategories=[]',
    'editNycCategory()',
    'disposeCategory()',
  ]) {
    const hq = openNycCategoryFixture();
    hq.run(
      "state.media=[{id:'photo',image:'data:image/jpeg;base64,AAAA'}];categorySession.changeVisual('','photo');const oldCategorySession=categorySession",
    );
    assert.equal(hq.state().nycCategories[0].visual.mediaId, 'photo');
    hq.run("state.media=[];categorySession.changeVisual('','photo')");
    assert.equal(hq.state().nycCategories[0].visual, undefined);
    hq.run(invalidate);
    const before = JSON.stringify(hq.state());
    hq.run(
      "oldCategorySession.changeName('Late');oldCategorySession.changeLayout('grid');oldCategorySession.changeVisual('X','')",
    );
    assert.equal(JSON.stringify(hq.state()), before);
  }
});
test('NYC category removal moves active/archive links and clears layout without losing schedules', async () => {
  const hq = openNycCategoryFixture();
  hq.run(
    "state.nycArchive[0].section='live';state.nycLayout={slots:{4:[{id:'live',row:1,start:0},{id:'learn',row:1,start:2}]}};confirmHqAction=async()=>true",
  );
  const schedules = JSON.stringify(hq.state().nyc[0].schedules);
  assert.equal(await hq.run('categorySession.remove()'), true);
  assert.equal(hq.run("state.nycCategories.some(c=>c.id==='live')"), false);
  assert.equal(hq.state().nyc[0].section, 'unsorted');
  assert.equal(hq.state().nycArchive[0].section, 'unsorted');
  assert.equal(JSON.stringify(hq.state().nyc[0].schedules), schedules);
  assert.equal(hq.run("state.nycLayout.slots[4].some(s=>s.id==='live')"), false);
});
test('NYC category removal rejects duplicate and stale confirmations in React and native paths', async () => {
  for (const change of [
    'dialog.close()',
    'editNycCategory()',
    "state.restoreId='restored'",
    'state={...state}',
    'disposeCategory()',
  ]) {
    const hq = openNycCategoryFixture();
    hq.run('let acceptCategory;confirmHqAction=()=>new Promise(resolve=>acceptCategory=resolve)');
    const pending = hq.run('categorySession.remove()');
    assert.equal(await hq.run('categorySession.remove()'), false);
    hq.run(change);
    const before = JSON.stringify(hq.state());
    hq.run('acceptCategory(true)');
    assert.equal(await pending, false);
    assert.equal(JSON.stringify(hq.state()), before);
  }
  const hq = openNycCategoryFixture();
  hq.run(
    "disposeCategory();editNycCategory('live');let acceptNative;confirmHqAction=()=>new Promise(resolve=>acceptNative=resolve)",
  );
  const pending = hq.run("removeNycCategory('live')");
  hq.run("editNycCategory('learn');acceptNative(true)");
  assert.equal(await pending, false);
});

function openNycEditorFixture(id = 'show') {
  const hq = openNycViewFixture();
  hq.run(
    'let nycSession;const disposeNycEditor=window.hqBridge.attachNycEditorRenderer({mount(hosts,next){nycSession=next;return()=>next.commit(window.nycDraft).ok},unmount(){}})',
  );
  hq.run(
    `editNyc(${JSON.stringify(id)},'live');window.nycDraft=JSON.parse(JSON.stringify(nycSession.opening.initial))`,
  );
  return hq;
}
test('NYC link opening copies schedules, categories and flags without freezing the workspace', () => {
  const hq = openNycEditorFixture();
  assert.ok(hq.run('Object.isFrozen(nycSession.opening.initial.schedules[0])'));
  assert.ok(hq.run('Object.isFrozen(nycSession.opening.initial.flags)'));
  assert.equal(hq.run('Object.isFrozen(state.nyc[0].schedules[0])'), false);
  hq.run("state.nycCategories[0].name='Changed';state.nyc[0].name='Later'");
  assert.equal(hq.run('nycSession.opening.initial.name'), 'Show <one> & more');
  assert.equal(hq.run('nycSession.opening.categories[1].label'), 'Live <arts>');
});
test('NYC commit validates before writes and preserves current favorites and unrelated entry fields', () => {
  const hq = openNycEditorFixture();
  const before = JSON.stringify(hq.state());
  hq.run("window.nycDraft.url='javascript:alert(1)'");
  assert.equal(hq.run('nycSession.commit(window.nycDraft).field'), 'url');
  assert.equal(JSON.stringify(hq.state()), before);
  hq.run("window.nycDraft.url='example.org';window.nycDraft.schedules=[{repeat:'weekly',days:[]}]");
  assert.equal(
    hq.run('nycSession.commit(window.nycDraft).error'),
    'Choose at least one day for each schedule.',
  );
  assert.equal(JSON.stringify(hq.state()), before);
  hq.run(
    "window.nycDraft.schedules=[];state.nyc[0].starred=false;state.nyc[0].extra='Keep';window.nycDraft.name=' Edited '",
  );
  assert.equal(hq.run('nycSession.commit(window.nycDraft).ok'), true);
  assert.equal(hq.state().nyc[0].name, 'Edited');
  assert.equal(hq.state().nyc[0].starred, false);
  assert.equal(hq.state().nyc[0].extra, 'Keep');
  assert.equal(hq.run('nycSession.commit(window.nycDraft).ok'), false);
});
test('NYC creation retains URL fallback names, copied schedules, filter clearing and destination expansion', () => {
  const hq = openNycEditorFixture();
  hq.run(
    "editNyc(undefined,'live');nycFilters.add('free');state.nycCategories[0].collapsed=true;window.nycDraft={...nycSession.opening.initial,url:' www.example.org/visit ',name:' ',note:' Note ',schedules:[{repeat:'monthly',monthDay:'last',url:'example.org/event',label:' Event '}],icon:' N ',flags:[]}",
  );
  assert.equal(hq.run('nycSession.commit(window.nycDraft).ok'), true);
  const entry = hq.state().nyc.at(-1);
  assert.equal(entry.name, 'example.org');
  assert.equal(entry.note, 'Note');
  assert.equal(entry.schedules[0].url, 'https://example.org/event');
  assert.equal(entry.schedules[0].label, 'Event');
  assert.equal(hq.run('nycFilters.size'), 0);
  assert.equal(hq.state().nycCategories[0].collapsed, false);
  hq.run("window.nycDraft.schedules[0].label='Mutated'");
  assert.equal(hq.state().nyc.at(-1).schedules[0].label, 'Event');
});
test('NYC link sessions reject restored/replaced/closed/deleted sources and destinations', () => {
  for (const invalidate of [
    "state.restoreId='new'",
    'dialog.close()',
    'editNyc()',
    'state.nyc=[]',
    'state.nycCategories=[]',
    'disposeNycEditor()',
  ]) {
    const hq = openNycEditorFixture();
    hq.run('const oldNycSession=nycSession');
    hq.run(invalidate);
    const before = JSON.stringify(hq.state());
    assert.equal(hq.run('oldNycSession.commit(window.nycDraft).ok'), false);
    assert.equal(JSON.stringify(hq.state()), before);
  }
});
test('NYC schedules share exact validation messages and resolve current media at commit', () => {
  const hq = openNycEditorFixture();
  for (const [schedule, error] of [
    [{ repeat: 'daily', url: 'javascript:1' }, 'Enter a valid event link.'],
    [
      { repeat: 'daily', time: '20:00', endTime: '19:00' },
      'Check the schedule. End times and dates must follow their start.',
    ],
    [
      { repeat: 'daily', since: '2026-12-05', until: '2026-12-02' },
      'Check the schedule. End times and dates must follow their start.',
    ],
  ])
    assert.equal(hq.run(`normalizeNycSchedules([${JSON.stringify(schedule)}]).error`), error);
  hq.run(
    "state.media=[];window.nycDraft.mediaId='missing';window.nycDraft.icon='';window.nycDraft.hideFavicon=true",
  );
  assert.equal(hq.run('nycSession.commit(window.nycDraft).ok'), true);
  assert.deepEqual(hq.state().nyc[0].visual, { hideFavicon: true });
});
test('NYC editor archive and Undo retain source identity and reject stale repeated archive commands', () => {
  const hq = openNycEditorFixture();
  assert.equal(hq.run('nycSession.archive(true)'), true);
  assert.equal(hq.run('nycSession.archive(true)'), false);
  assert.equal(hq.run("state.nyc.some(e=>e.id==='show')"), false);
  hq.run("state.nycArchive.find(e=>e.id==='show').section='unsorted'");
  hq.select('#toast-undo').onclick();
  assert.equal(hq.run("state.nyc.find(e=>e.id==='show').section"), 'unsorted');
});

function openSearchFixture() {
  const hq = openFixture();
  hq.run(`let searchSession;const searchEvents=[];
    const disposeSearch=window.hqBridge.attachSearchRenderer({mount(host,next){searchSession=next;searchEvents.push('mount')},unmount(){searchEvents.push('unmount')}});
    hqSearchIndex=collectHqSearchResults();window.hqBridge.trySearch(currentHqSearchScope());hqSearchDialog.showModal();`);
  return hq;
}
test('Search exposes immutable display results without workspace references or private search text', () => {
  const hq = openSearchFixture();
  hq.run("const searchProjection=searchSession.read('rehearsal','')");
  assert.ok(hq.run('Object.isFrozen(searchProjection.rows[0])'));
  assert.ok(hq.run('Object.isFrozen(searchProjection.rows)'));
  assert.equal(
    hq.run("Object.keys(searchProjection.rows[0]).sort().join(',')"),
    'context,index,title,type',
  );
  assert.equal(hq.run("searchSession.read('','').status"), 'Find a card, link, task, or person.');
  assert.equal(hq.run("searchSession.read('unmatchable text','').status"), 'No matches.');
  assert.equal(hq.run('Object.isFrozen(state.areas[0])'), false);
});
test('Search preserves ranking, breadcrumb narrowing and owner-specific default card matching', () => {
  const hq = openSearchFixture();
  hq.run(`hqSearchIndex=[
    {title:'Other',context:'Page',keywords:'alvaro',scope:'a',type:'Card'},
    {title:'Álvaro person',context:'Page',scope:'a',type:'Person'},
    {title:'Álvaro',context:'Page',scope:'a',type:'Person'},
    {title:'Notes',owner:'Sam',context:'Relationships › Sam',scope:'sam',type:'Card',person:true}
  ];window.hqBridge.closeSearchView();window.hqBridge.trySearch(null);`);
  assert.equal(
    hq.run("searchSession.read('alvaro','').rows.map(e=>e.title).join('|')"),
    'Álvaro|Álvaro person|Other',
  );
  assert.equal(hq.run("searchSession.read('Page','').rows.length"), 0);
  assert.equal(hq.run("searchSession.read('notes','').rows.length"), 0);
  assert.equal(hq.run("searchSession.read('sam notes','').rows.length"), 1);
  assert.equal(hq.run("searchSession.read('notes','sam').rows.length"), 1);
});
test('Search commands reject invalid indices and sessions after close, restore, replacement or disposal', () => {
  for (const invalidation of [
    'hqSearchDialog.close()',
    "state.restoreId='new'",
    'disposeSearch()',
    'window.hqBridge.attachSearchRenderer({mount(){},unmount(){}})',
  ]) {
    const hq = openSearchFixture();
    hq.run(
      'const previousSearch=searchSession;let openedSearch=0;openHqSearchResult=()=>openedSearch++',
    );
    hq.run('previousSearch.open(-1);previousSearch.open(0.5);previousSearch.open(99999)');
    assert.equal(hq.run('openedSearch'), 0);
    hq.run(invalidation);
    hq.run('previousSearch.open(0)');
    assert.equal(hq.run('openedSearch'), 0);
  }
});

function openWeatherFixture() {
  const { weatherFixture } = require('./helpers/weather.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(weatherFixture())]]), '#home', undefined, {
    navigator: { onLine: false },
    URLSearchParams,
  });
  hq.run(
    `weatherLocationForm.reset=()=>{};let locationsSession,locationsView;const disposeLocations=window.hqBridge.attachWeatherLocationsRenderer({render(host,session,view){locationsSession=session;locationsView=view},unmount(){}});window.hqBridge.tryWeatherLocations();weatherLocationDialog.showModal();`,
  );
  return hq;
}
test('Weather display projections are immutable scalar copies and retain missing-value and date rules', () => {
  const hq = openWeatherFixture();
  const { forecastFixture } = require('./helpers/weather.cjs');
  hq.run(
    `const forecastRaw=${JSON.stringify(forecastFixture())};forecastRaw.hourly.time[2]='invalid';const forecastParsed=parseDashboardForecast(forecastRaw,0);const forecastView=weatherForecastDisplay(forecastParsed)`,
  );
  assert.equal(hq.run('forecastView.hours.length'), 5);
  assert.equal(hq.run('forecastView.hours.at(-1).precipitation'), '—');
  assert.equal(hq.run('forecastView.days[0].label'), 'Tomorrow');
  assert.ok(hq.run('Object.isFrozen(forecastView.hours[0])'));
  assert.ok(hq.run('Object.isFrozen(locationsView.saved[0])'));
  assert.equal(hq.run('Object.isFrozen(state.preferences.savedWeatherLocations[0])'), false);
  hq.run(
    "forecastRaw.hourly.temperature_2m[1]=999;state.preferences.savedWeatherLocations[0].name='Changed'",
  );
  assert.equal(hq.run('forecastView.hours[0].temperature'), '45°');
  assert.equal(hq.run('locationsView.saved[0].name'), 'New York <home>');
});
test('Weather commands copy new places, reject duplicates and resolve current saved places for removal/reorder', () => {
  const hq = openWeatherFixture();
  hq.run(
    "const candidate={name:'Madrid',latitude:40.4,longitude:-3.7,timeZone:'Europe/Madrid'};weatherLocationMatches=[candidate]",
  );
  assert.equal(hq.run('locationsSession.save(0)'), true);
  hq.run("candidate.name='Mutated';weatherLocationMatches=[{...candidate,name:'Madrid'}]");
  assert.equal(hq.run('locationsSession.save(0)'), false);
  assert.equal(hq.state().preferences.savedWeatherLocations[1].name, 'Madrid');
  hq.run(
    'locationsSession.move(weatherPlaceKey(candidate),weatherPlaceKey(savedWeatherLocations()[0]))',
  );
  assert.equal(hq.state().preferences.savedWeatherLocations[0].name, 'Madrid');
  hq.run('locationsSession.remove(weatherPlaceKey(candidate))');
  assert.equal(hq.state().preferences.savedWeatherLocations.length, 1);
});
test('Weather sessions reject commands after restore, close, replacement and disposal', () => {
  for (const invalidation of [
    "state.restoreId='new'",
    'weatherLocationDialog.close()',
    'disposeLocations()',
    'window.hqBridge.tryWeatherLocations()',
  ]) {
    const hq = openWeatherFixture();
    hq.run(
      "const previousLocations=locationsSession;weatherLocationMatches=[{name:'Madrid',latitude:40.4,longitude:-3.7,timeZone:'Europe/Madrid'}]",
    );
    hq.run(invalidation);
    const before = JSON.stringify(hq.state());
    assert.equal(hq.run('previousLocations.save(0)'), false);
    hq.run('previousLocations.remove(weatherPlaceKey(savedWeatherLocations()[0]))');
    assert.equal(JSON.stringify(hq.state()), before);
  }
});

function openMusicSettingsFixture() {
  const hq = openHq(
    new Map([[stateKey, JSON.stringify(migrationFixture())]]),
    '#home',
    'https://hq.example/',
    { navigator: { clipboard: { writeText: async () => {} } } },
  );
  hq.run(
    `let settingsSession;const disposeMusicSettings=window.hqBridge.attachMusicSettingsRenderer({mount(host,session){settingsSession=session},unmount(){}});openMusicSettings();`,
  );
  return hq;
}
test('Music settings expose immutable editable metadata without Spotify credentials or mutable preferences', () => {
  const hq = openMusicSettingsFixture();
  hq.run(
    "spotifyConnection={clientId:'a'.repeat(32),refreshToken:'private',accessToken:'private'};openMusicSettings();const musicOpening=settingsSession.opening",
  );
  assert.ok(hq.run('Object.isFrozen(musicOpening.initial)'));
  assert.equal(hq.run('musicOpening.connected'), true);
  assert.equal(hq.run("JSON.stringify(musicOpening).includes('private')"), false);
  hq.run("state.preferences.music={background:'spotify:playlist:'+'Z'.repeat(22)}");
  assert.notEqual(
    hq.run('musicOpening.initial.background'),
    hq.run('spotifyLink(backgroundMusic())'),
  );
});
test('Music settings validate before writes and preserve default playlist and save-only connection semantics', async () => {
  const hq = openMusicSettingsFixture(),
    before = JSON.stringify(hq.state());
  assert.equal(
    (await hq.run("settingsSession.submit('save',{background:'javascript:1',clientId:''})")).ok,
    false,
  );
  assert.equal(
    (await hq.run("settingsSession.submit('connect',{background:'',clientId:'wrong'})")).ok,
    false,
  );
  assert.equal(JSON.stringify(hq.state()), before);
  assert.equal(
    (await hq.run("settingsSession.submit('save',{background:' ',clientId:'unused'})")).ok,
    true,
  );
  assert.equal(hq.state().preferences.music.background, hq.run('defaultBackgroundMusic'));
  assert.equal(hq.run('spotifyConnection'), null);
  assert.equal(
    (
      await hq.run(
        "settingsSession.submit('save',{background:'spotify:playlist:'+'Z'.repeat(22),clientId:''})",
      )
    ).ok,
    false,
  );
});
test('Music settings reject stale saves/disconnection and late clipboard results', async () => {
  for (const invalidation of [
    "state.restoreId='new'",
    'musicSettings.close()',
    'openMusicSettings()',
    'disposeMusicSettings()',
  ]) {
    const hq = openMusicSettingsFixture();
    hq.run(
      'const oldSettings=settingsSession;let finishCopy;copyMusicRedirect=()=>new Promise(resolve=>finishCopy=resolve)',
    );
    const pending = hq.run('oldSettings.copyRedirect()');
    hq.run(invalidation);
    const before = JSON.stringify(hq.state());
    assert.equal(
      (
        await hq.run(
          "oldSettings.submit('save',{background:'spotify:playlist:'+'Z'.repeat(22),clientId:''})",
        )
      ).ok,
      false,
    );
    hq.run("oldSettings.disconnect();finishCopy('Copied')");
    assert.equal(await pending, undefined);
    assert.equal(JSON.stringify(hq.state()), before);
  }
});
test('Music settings send one sign-in attempt with the existing selection and ignore late UI errors', async () => {
  const hq = openMusicSettingsFixture();
  hq.run(
    "let attempts=0,rejectSignIn;musicPending={uri:'spotify:playlist:'+'Z'.repeat(22),label:'Pending'};beginSpotifySignIn=(client,selection)=>{attempts++;if(selection!==musicPending)throw Error('Wrong selection');return new Promise((resolve,reject)=>rejectSignIn=reject)};const oldSettings=settingsSession",
  );
  const pending = hq.run("oldSettings.submit('connect',{background:'',clientId:'a'.repeat(32)})");
  assert.equal(
    (await hq.run("oldSettings.submit('connect',{background:'',clientId:'a'.repeat(32)})")).ok,
    false,
  );
  assert.equal(hq.run('attempts'), 1);
  hq.run("disposeMusicSettings();rejectSignIn(Error('Late error'))");
  assert.equal((await pending).error, undefined);
});

function openMusicDockFixture() {
  const { musicFixture, setupPlayback } = require('./helpers/music.cjs');
  const session = new Map();
  const hq = openHq(
    new Map([[stateKey, JSON.stringify(musicFixture())]]),
    '#home',
    'https://hq.example/',
    {
      performance: { now: () => 0 },
      navigator: { onLine: true },
      sessionStorage: {
        getItem: (key) => session.get(key) ?? null,
        setItem: (key, value) => session.set(key, value),
        removeItem: (key) => session.delete(key),
      },
    },
  );
  hq.run(setupPlayback);
  return hq;
}
test('Music dock projects stable immutable display values without freezing player data or exposing credentials', () => {
  const hq = openMusicDockFixture();
  const view = hq.run('musicDockView()');
  assert.equal(hq.run('musicDockView()'), view);
  assert.ok(Object.isFrozen(view.progress));
  assert.equal(view.task.albumPosition, 'Track 1 of 3');
  assert.equal(view.progress.value, 60);
  assert.equal(JSON.stringify(view).includes('synthetic'), false);
  assert.equal(hq.run('Object.isFrozen(musicPlayback.track_window.current_track)'), false);
  hq.run("musicPlayback.track_window.current_track.name='Changed'");
  assert.equal(view.title, 'Scene <soundtrack>');
  assert.equal(hq.run('musicDockView().title'), 'Changed');
});
test('Music dock separates seek preview from commit and ignores completion from a replaced device', async () => {
  const hq = openMusicDockFixture();
  hq.run('previewMusicSeek(90)');
  assert.equal(hq.run('musicDockView().progress.value'), 90);
  assert.equal(hq.run('window.musicCalls.length'), 0);
  await hq.run('commitMusicSeek()');
  assert.equal(hq.run('musicPlayback.position'), 90000);
  assert.equal(hq.state().areas[0].tasks[0].spotifyProgress.position, 90000);
  hq.run('previewMusicSeek(120);cancelMusicSeek()');
  assert.equal(hq.run('musicDockView().progress.value'), 90);
  hq.run(
    'let finishSeek;musicDevice.player.seek=()=>new Promise(resolve=>finishSeek=resolve);previewMusicSeek(150)',
  );
  const pending = hq.run('commitMusicSeek()');
  hq.run('musicDevice=undefined;finishSeek()');
  await pending;
  assert.equal(hq.run('musicPlayback.position'), 90000);
});
test('Music dock renderer disposal preserves the player and current selection while cancelling only the seek preview', () => {
  const hq = openMusicDockFixture();
  hq.run(
    'const playerBefore=musicDevice,selectionBefore=musicSelection;let dockRenders=0;const disposeDock=window.hqBridge.attachMusicDockRenderer({render(){dockRenders++},unmount(){}});previewMusicSeek(90)',
  );
  assert.equal(hq.run('dockRenders'), 2);
  hq.run('disposeDock()');
  assert.equal(hq.run('musicDevice===playerBefore && musicSelection===selectionBefore'), true);
  assert.equal(hq.run('musicPreview'), undefined);
  assert.equal(hq.run('musicDockExpanded'), true);
  assert.equal(hq.run('window.musicCalls.length'), 0);
});
test('Native seek blur cannot refresh the dock while React takes DOM ownership', () => {
  const hq = openMusicDockFixture();
  hq.run("previewMusicSeek(90);musicDock.dataset.reactMusicDock='';musicSeek.dispatch('blur')");
  assert.equal(hq.run('musicPreview'), 90000);
  hq.run("delete musicDock.dataset.reactMusicDock;musicSeek.dispatch('blur')");
  assert.equal(hq.run('musicPreview'), undefined);
});

test('Favorites projections are stable, copied and reject stale source or pin commands', () => {
  const hq = openFixture();
  hq.run(
    "var favoriteCard=state.areas[0].cards.find(c=>c.type==='music-favorites');var favoriteTarget={ownerId:state.areas[0].id,cardId:favoriteCard.id,restoreId:state.restoreId};var favoriteItem=favoriteCard.items[0];",
  );
  const data = hq.run('window.hqBridge.getMusicFavorites(favoriteTarget)');
  assert.equal(data, hq.run('window.hqBridge.getMusicFavorites(favoriteTarget)'));
  assert.ok(Object.isFrozen(data.items[0]));
  assert.equal(hq.run('Object.isFrozen(favoriteItem)'), false);
  hq.run("favoriteItem.title='Changed';");
  assert.equal(
    hq.run('window.hqBridge.getMusicFavorites(favoriteTarget).items[0].title'),
    'Changed',
  );
  hq.run(
    "state.restoreId='restored';window.hqBridge.musicFavoriteAction(favoriteTarget,favoriteItem.id,'remove')",
  );
  assert.equal(hq.run('favoriteCard.items.length'), 1);
  assert.equal(hq.run('window.hqBridge.getMusicFavorites(favoriteTarget)'), null);
  hq.run(
    "favoriteTarget.restoreId=state.restoreId;favoriteTarget.pinId='missing';window.hqBridge.musicFavoriteAction(favoriteTarget,favoriteItem.id,'remove')",
  );
  assert.equal(hq.run('favoriteCard.items.length'), 1);
});
test('Favorites placement snapshots and track data are copied, validate current destinations and commit once', () => {
  const hq = openFixture();
  hq.run(
    "state.areas[0].cards=state.areas[0].cards.filter(c=>c.type!=='music-favorites');var trackDraft={id:'spotify:track:0000000000000000000001',title:'Original',artist:'Artist'};var placement=createFavoritePlacementSession({mount(){return ()=>false},unmount(){}},trackDraft);trackDraft.title='Mutated';",
  );
  assert.ok(hq.run('Object.isFrozen(placement.opening.choices[0])'));
  assert.equal(hq.run("placement.commit('missing')"), false);
  assert.equal(hq.run('placement.commit(state.areas[0].id)'), true);
  assert.equal(hq.run('placement.commit(state.areas[0].id)'), false);
  assert.equal(hq.run('musicFavoritesCard().items[0].title'), 'Original');
  assert.equal(hq.run('musicFavoritesCard().tabId'), hq.run('activePortalTab(state.areas[0]).id'));
  hq.run(
    "var late=createFavoritePlacementSession({mount(){return ()=>false},unmount(){}},trackDraft);state.restoreId='replacement'",
  );
  assert.equal(hq.run('late.commit(state.areas[0].id)'), false);
});
test('Favorites placement uses current existing card, avoids duplicates and rejects closed sessions', () => {
  const hq = openFixture();
  hq.run(
    'var favorite=musicFavoritesCard();var track={...favorite.items[0]};var placement=createFavoritePlacementSession({mount(){return ()=>false},unmount(){}},track)',
  );
  assert.equal(hq.run('placement.commit(DASHBOARD_PORTAL_ID)'), true);
  assert.equal(hq.run('favorite.items.length'), 1);
  hq.run(
    'var closed=createFavoritePlacementSession({mount(){return ()=>false},unmount(){}},track);closed.invalidate()',
  );
  assert.equal(hq.run('closed.commit(state.areas[0].id)'), false);
});

test('Task Notes keeps immutable opening text and shares trimmed immediate edits and close flushing', () => {
  const hq = openFixture();
  hq.run(
    "var notesSession;window.hqBridge.attachTaskNotesRenderer({mount(host,s){notesSession=s},unmount(){}});openTaskNotes(()=>state.areas[0].tasks[0]);var originalNotesTitle=state.areas[0].tasks[0].text;state.areas[0].tasks[0].text='Renamed';notesSession.update('  First line\\nSecond line  ')",
  );
  assert.ok(hq.run('Object.isFrozen(notesSession.opening)'));
  assert.equal(hq.run('notesSession.opening.name'), hq.run('originalNotesTitle'));
  assert.equal(hq.state().areas[0].tasks[0].notes, 'First line\nSecond line');
  hq.run('saveInlineEdits()');
  assert.equal(
    JSON.parse(hq.storage.get(stateKey)).areas[0].tasks[0].notes,
    'First line\nSecond line',
  );
  hq.run("notesSession.update('   ')");
  assert.equal(hq.state().areas[0].tasks[0].notes, undefined);
});
test('Task Notes rejects restored, deleted and invalidated sources and stale queued reapplication', () => {
  const hq = openFixture();
  hq.run(
    "var notesSession;window.hqBridge.attachTaskNotesRenderer({mount(host,s){notesSession=s},unmount(){}});var noteId=state.areas[0].tasks[0].id;openTaskNotes(()=>state.areas[0].tasks.find(t=>t.id===noteId));notesSession.update('Before restore');state.restoreId='restored';state.areas[0].tasks[0].notes='Restored value';restorePendingInlineEdits();notesSession.update('Stale')",
  );
  assert.equal(hq.state().areas[0].tasks[0].notes, 'Restored value');
  assert.equal(hq.run('pendingInlineEdits.size'), 0);
  hq.run(
    "taskNotesDialog.close();openTaskNotes(()=>state.areas[0].tasks.find(t=>t.id===noteId));state.areas[0].tasks=state.areas[0].tasks.filter(t=>t.id!==noteId);notesSession.update('Deleted');notesSession.invalidate();notesSession.update('Closed')",
  );
  assert.equal(
    hq.state().areas[0].tasks.some((t) => t.id === hq.run('noteId')),
    false,
  );
});

test('Appearance sessions copy opening values, preserve current other-page spacing and commit once', () => {
  const hq = openFixture();
  hq.run(
    "document.querySelector('#main .portal-grid[data-reorder-open-slots]').dataset.reorderPortal='sandbox-example';var appearanceSession=createAppearanceSession({mount(){},unmount(){}});var appearanceDraft={...appearanceSession.opening.initial,palette:'harbor',mode:'dark',gridSpacing:'roomy',pageGridSpacing:'compact'};state.preferences.gridSpacingOverrides={other:'roomy'};appearanceSession.preview(appearanceDraft)",
  );
  assert.ok(hq.run('Object.isFrozen(appearanceSession.opening.initial)'));
  assert.notEqual(hq.state().preferences.appearance.palette, 'harbor');
  assert.equal(hq.run('appearanceSession.commit(appearanceDraft)'), true);
  assert.equal(hq.run('appearanceSession.commit(appearanceDraft)'), false);
  assert.deepEqual(hq.state().preferences.gridSpacingOverrides, {
    other: 'roomy',
    'sandbox-example': 'compact',
  });
  hq.run("appearanceDraft.palette='orbit'");
  assert.equal(hq.state().preferences.appearance.palette, 'harbor');
});
test('Appearance rejects invalid, restored and invalidated drafts and clears only current spacing overrides', () => {
  const hq = openFixture();
  hq.run(
    "state.preferences.gridSpacingOverrides={a:'compact',b:'roomy'};var spacing=appearanceSpacingDraft('a','standard','');var session=createAppearanceSession({mount(){},unmount(){}});var draft={...session.opening.initial,palette:'unknown'}",
  );
  assert.deepEqual(JSON.parse(hq.run('JSON.stringify(spacing.gridSpacingOverrides)')), {
    b: 'roomy',
  });
  assert.deepEqual(hq.state().preferences.gridSpacingOverrides, { a: 'compact', b: 'roomy' });
  assert.equal(hq.run('session.commit(draft)'), false);
  hq.run("draft.palette='cafe';state.restoreId='new'");
  assert.equal(hq.run('session.commit(draft)'), false);
  hq.run('session.invalidate()');
  assert.equal(hq.run('session.commit(draft)'), false);
});

test('Area editor sessions copy metadata, validate before writes and preserve current cards', () => {
  const hq = openFixture();
  hq.run(
    "var areaSession=createAreaEditorSession({kind:'area',id:state.areas[0].id},{mount(){return ()=>false},unmount(){}});var areaDraft={...areaSession.opening.initial,name:'  Updated  ',description:'  Detail ',icon:' '};state.areas[0].cards.push(makePortalCard('notes','Newer card'));",
  );
  assert.ok(hq.run('Object.isFrozen(areaSession.opening.initial)'));
  assert.equal(
    hq.run("areaSession.commit({...areaDraft,name:'   '}).nameError"),
    'Enter an Area name.',
  );
  assert.equal(hq.run('areaSession.commit(areaDraft).ok'), true);
  assert.equal(hq.run('areaSession.commit(areaDraft).ok'), false);
  assert.equal(hq.state().areas[0].name, 'Updated');
  assert.equal(hq.state().areas[0].icon, '○');
  assert.ok(hq.state().areas[0].cards.some((c) => c.title === 'Newer card'));
});
test('Area/tab sessions reject restores and keep first-tab card assignment and People identity', () => {
  const hq = openFixture();
  hq.run(
    "delete state.areas[0].tabs;var tabSession=createAreaEditorSession({kind:'tab',id:state.areas[0].id},{mount(){return ()=>false},unmount(){}});var draft={name:' First ',description:'',icon:'',groupId:''}",
  );
  assert.equal(hq.run('tabSession.commit(draft).ok'), true);
  assert.ok(
    hq.run(
      'state.areas[0].cards.length>0&&state.areas[0].cards.every(c=>c.tabId===state.areas[0].tabs[0].id)',
    ),
  );
  hq.run(
    "var stale=createAreaEditorSession({kind:'area'},{mount(){return ()=>false},unmount(){}});state.restoreId='restored'",
  );
  assert.equal(hq.run('stale.commit(draft).ok'), false);
  hq.run("state.areas=state.areas.filter(a=>a.id!==RELATIONSHIPS_ID);edit('new-people-directory')");
  assert.equal(hq.run('relationshipsArea()'), undefined);
  assert.equal(hq.location.hash, '#/people-directory');
  hq.run("addPeopleTab('sandbox-example')");
  assert.equal(hq.run('relationshipsArea()'), undefined);
  assert.equal(hq.location.hash, '#/areas/creative-practice/people');
});
test('Area deletion revalidates restore/editor identity after confirmation', async () => {
  const hq = openFixture();
  hq.run(
    "var areaSession=createAreaEditorSession({kind:'area',id:state.areas[0].id},{mount(){return ()=>false},unmount(){}});var confirmArea;confirmHqAction=()=>new Promise(resolve=>{confirmArea=resolve});var deletingArea=areaSession.remove();portalEditor('Other','');confirmArea(true)",
  );
  assert.equal(await hq.run('deletingArea'), false);
  assert.ok(hq.state().areas.some((a) => a.id === 'sandbox-example'));
});

test('Deleting Areas leaves shared People profiles and their remaining memberships intact', async () => {
  const hq = openFixture();
  hq.run(
    "portalEditor('Details','',()=>true);confirmHqAction=async()=>true;var originalPerson=personById('sample-person');originalPerson.areaIds=['sandbox-example'];relationshipsArea().cards.push(makePortalCard('notes','Legacy notes'))",
  );
  assert.equal(await hq.run('removeAreaEditor(RELATIONSHIPS_ID)'), true);
  assert.equal(hq.run("personById('sample-person')===originalPerson"), true);
  assert.equal(hq.run('relationshipsArea().peopleHome'), true);
  assert.equal(hq.run('relationshipsArea().cards.length'), 0);
  assert.equal(hq.run('originalPerson.areaIds[0]'), 'sandbox-example');

  hq.run("portalEditor('Details','',()=>true)");
  assert.equal(await hq.run("removeAreaEditor('sandbox-example')"), true);
  assert.equal(hq.run("personById('sample-person')===originalPerson"), true);
  assert.equal(hq.run('originalPerson.areaIds'), undefined);
});

test('Manage Areas projections copy only display metadata and commands retain draft isolation and stale-session guards', () => {
  const { organizerFixture } = require('./helpers/area-organizer.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(organizerFixture())]]), '#home');
  hq.run(
    'editAreaOrganizer();var organizerToken=areaOrganizer.token;var organizerView=readAreaOrganizer()',
  );
  assert.ok(hq.run('Object.isFrozen(organizerView.sections[0].areas[0])'));
  assert.equal(hq.run('Object.isFrozen(state.areas[0])'), false);
  const before = hq.state();
  hq.run(
    "runAreaOrganizerAction(organizerToken,'rename','practice','Creative');runAreaOrganizerAction(organizerToken,'destination','spanish','personal')",
  );
  assert.deepEqual(hq.state(), before);
  assert.equal(
    hq.run("areaOrganizer.sections.find(s=>s.id==='personal').areas.at(-1).id"),
    'spanish',
  );
  hq.run("state.restoreId='restored';runAreaOrganizerAction(organizerToken,'add')");
  assert.equal(hq.run('areaOrganizer.sections.length'), 3);
  hq.run('invalidateAreaOrganizerView()');
  assert.equal(hq.run('areaOrganizer.token'), undefined);
});
test('Manage Areas commands preserve group/area movement and removal while submission retains current content', () => {
  const { organizerFixture } = require('./helpers/area-organizer.cjs');
  const hq = openHq(new Map([[stateKey, JSON.stringify(organizerFixture())]]), '#home');
  hq.run(
    "editAreaOrganizer();var token=areaOrganizer.token;runAreaOrganizerAction(token,'toggle-group','personal');runAreaOrganizerAction(token,'up');runAreaOrganizerAction(token,'toggle-group','practice');runAreaOrganizerAction(token,'remove');state.areas[0].cards.push(makePortalCard('notes','Concurrent content'));onEdit()",
  );
  assert.deepEqual(
    hq.state().areaGroups.map((g) => g.id),
    ['personal'],
  );
  assert.equal(hq.state().areas.find((a) => a.id === 'spanish').groupId, undefined);
  assert.ok(
    hq
      .state()
      .areas.find((a) => a.id === 'sandbox-example')
      .cards.some((c) => c.title === 'Concurrent content'),
  );
});

test('Dev projections are immutable scalar copies and shared transactions preserve note identity and page links', () => {
  const hq = openFixture();
  hq.run(
    "state.dev={board:'',notes:[{id:'older',text:'Older <note>',date:day(),page:'#pinboard'}]}",
  );
  const view = hq.run('readDevPanel()');
  assert.ok(Object.isFrozen(view));
  assert.ok(Object.isFrozen(view.open));
  assert.ok(Object.isFrozen(view.open[0]));
  hq.run("state.dev.notes[0].text='Concurrent edit'");
  assert.equal(view.open[0].text, 'Older <note>');
  assert.equal(hq.run("commitDevBoard('https://example.com/b/AbCd1234')"), false);
  assert.equal(hq.run("commitDevBoard(' https://trello.com/b/AbCd1234/example/?q=1 ')"), true);
  assert.equal(hq.state().dev.board, 'https://trello.com/b/AbCd1234/example');
  hq.run("addDevNote('  Added  ');queueDevNote('older','  Edited  ');saveInlineEdits()");
  assert.equal(hq.state().dev.notes[0].text, 'Added');
  assert.equal(hq.state().dev.notes[0].page, undefined);
  assert.equal(hq.state().dev.notes[1].text, 'Edited');
  hq.run("changeDevNote('older',false)");
  assert.ok(hq.state().dev.notes[1].doneDate);
  hq.run("changeDevNote('older',false);changeDevNote('older',true);restoreDevNote()");
  assert.equal(hq.state().dev.notes[1].page, '#pinboard');
  assert.equal(hq.state().dev.notes[1].doneDate, undefined);
  assert.equal(openHq(hq.storage).state().dev.notes[1].text, 'Edited');
});
test('Dev Undo rejects replaced workspaces and missing targets; blank inline input leaves saved text intact', () => {
  const hq = openFixture();
  hq.run(
    "state.dev={board:'',notes:[{id:'note',text:'Keep',date:day()}]};queueDevNote('note','   ')",
  );
  assert.equal(hq.state().dev.notes[0].text, 'Keep');
  assert.equal(hq.run("changeDevNote('missing',true)"), null);
  hq.run("changeDevNote('note',true);state.restoreId='replacement'");
  assert.equal(hq.run('restoreDevNote()'), null);
  assert.equal(hq.state().dev.notes.length, 0);
  assert.equal(hq.run('restoreDevNote()'), null);
  assert.equal(hq.run("addDevNote('   ')"), undefined);
});
