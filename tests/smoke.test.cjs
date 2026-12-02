const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

const dist = join(__dirname, '../dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
// Load the same scripts, in the same order, as a normal visit to HQ.
const scripts = [...html.matchAll(/<script src="([^"?]+)[^"]*"/g)].map(([, name]) =>
  new vm.Script(readFileSync(join(dist, name), 'utf8'), {filename: name}));
const stateKey = 'personal-hq-v1';

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, handler, options) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push({handler, once: options?.once});
    },
    dispatch(type, event = {}) {
      const handlers = listeners.get(type) ?? [];
      listeners.set(type, handlers.filter(entry => !entry.once));
      for (const {handler} of handlers) handler({preventDefault() {}, currentTarget: this, ...event});
    },
  };
}

function openHq(storage = new Map(), hash = '#home', href, runtime = {}) {
  const elements = new Map();
  const location = href ? new URL(href) : {href};
  location.hash = hash;
  let exported;
  let denyWrites = false;
  const BlobURL = class extends URL {
    static createObjectURL(blob) { exported = blob; return 'blob:fixture'; }
    static revokeObjectURL() {}
  };

  function node() {
    return {
      ...eventTarget(),
      dataset: {}, innerHTML: '', value: '', hidden: true,
      classList: {add() {}, remove() {}, toggle() {}, contains() { return false; }},
      style: {setProperty() {}},
      contains() { return false; }, setAttribute() {}, removeAttribute() {}, focus() {}, click() {},
      closest() { return null; }, scrollIntoView() {},
      querySelector: select, querySelectorAll: () => [],
      showModal() { this.open = true; this.onShow?.(); },
      close(value) { this.open = false; this.returnValue = value; this.dispatch('close'); },
    };
  }

  function select(selector) {
    if (/^([.#]account-menu|\[data-toggle-theme|\.roundup)/.test(selector)) return null;
    if (!elements.has(selector)) elements.set(selector, node());
    return elements.get(selector);
  }

  select('[data-dev-capture]').elements = {note: node()};
  select('#fields').closest = () => select('#edit-form');
  const document = {
    ...eventTarget(),
    querySelector: select, querySelectorAll: () => [], createElement: node,
    documentElement: node(), body: node(), readyState: 'loading',
  };
  const window = {
    ...eventTarget(), matchMedia: () => ({matches: false, addEventListener() {}}),
    history: {replaceState(_state, _title, hash) { location.hash = hash; }},
  };
  const context = vm.createContext({
    URL: BlobURL, Blob, Intl, structuredClone, crypto: webcrypto, location, document, window,
    localStorage: {
      getItem(name) { return storage.get(name) ?? null; },
      setItem(name, value) {
        if (denyWrites) throw new Error('Synthetic quota error');
        storage.set(name, value);
      },
    },
    setTimeout() {}, clearTimeout() {}, setInterval() {},
    ...runtime,
  });
  for (const script of scripts) script.runInContext(context);
  const run = source => vm.runInContext(source, context);
  const fields = values => Object.fromEntries(Object.entries(values).map(([name, value]) =>
    [name, typeof value === 'boolean' ? {checked: value} : {value, valueAsNumber: Number(value)}]));
  return {
    run, select, storage, location,
    view: () => select('#main').innerHTML,
    state: () => JSON.parse(run('JSON.stringify(state)')),
    submitEditor(values, submitter) {
      select('#edit-form').dispatch('submit', {target: {elements: fields(values)}, submitter});
    },
    changeUpcoming(sources, days = '7') {
      const values = fields({upcomingDays: days, upcomingSources: JSON.stringify(sources)});
      select('#edit-form').elements = values;
      select('[name="upcomingSources"]').value = values.upcomingSources.value;
      select('[name="upcomingDays"]:checked').value = days;
      select('[data-upcoming-source-picker]').dispatch('change', {target: {name: 'upcomingDays'}});
    },
    changeRoutineSchedule(values) {
      select('#edit-form').elements = fields(values);
      select('[name="routineMode"]').dispatch('change');
    },
    submitInline(dataset, text) {
      document.dispatch('submit', {target: {dataset, elements: fields({text})}});
    },
    change(dataset, checked) {
      document.dispatch('change', {target: {dataset, checked}});
    },
    clickButton(dataset) {
      const target = {dataset, closest: selector => selector === 'button' ? target : null};
      document.dispatch('click', {target, detail: 1});
    },
    export() {
      select('#export').onclick();
      return exported.text();
    },
    restore(text, {confirm = true, failWrite = false} = {}) {
      const modal = select('#hq-confirm');
      modal.onShow = () => modal.close(confirm ? 'confirm' : 'cancel');
      const input = select('#file');
      input.files = [new Blob([text], {type: 'application/json'})];
      denyWrites = failWrite;
      return input.onchange({currentTarget: input}).finally(() => { denyWrites = false; });
    },
  };
}

function createArea(hq, name) {
  hq.run("edit('new-area')");
  hq.submitEditor({name, description: '', icon: ''});
}

test('Manage Areas keeps changes in a draft and saves ordering, memberships, and labels', async () => {
  const legacy = openHq();
  const data = JSON.parse(legacy.run(`JSON.stringify({
    ...state, areas: [
      makeArea('acting', 'Acting Studio', '○', ''),
      makeArea('custom-music', 'Music', '○', ''),
      makeArea('health', 'Health', '○', ''),
      makeArea('custom', 'Projects', '○', ''),
    ],
  })`));
  delete data.areaGroups;
  const hq = openHq(new Map([[stateKey, JSON.stringify(data)]]));
  assert.deepEqual(hq.state().areas.map(area => area.groupId), ['practice', 'practice', 'personal', undefined]);
  assert.match(hq.select('#nav').innerHTML, /data-toggle-area-group="practice"/);
  assert.match(hq.select('#nav').innerHTML, /href="#custom-music"/);

  hq.clickButton({edit: 'area-groups'});
  hq.run("areaOrganizer.sections[0].name = ' personal '");
  hq.submitEditor({});
  assert.equal(hq.select('#editor').open, true);
  assert.equal(hq.state().areaGroups[0].name, 'Practice');
  hq.select('#editor').close();
  hq.clickButton({edit: 'area-groups'});
  assert.equal(hq.run('areaOrganizer.sections[0].name'), 'Practice');
  hq.run(`
    const groupDrop = id => ({closest: () => id === undefined ? null : {dataset: {organizerSection: id}}});
    areaOrganizer.sections[0].name = 'Creative';
    organizerMove('custom-music', 'personal', groupDrop('practice'), {edge: 'append'});
    organizerMove('health', '', groupDrop('personal'), {edge: 'append'});
    organizerMove('custom', 'acting', groupDrop(''), {edge: 'before'});
    organizerMove('personal', 'practice', groupDrop(), {edge: 'before'});
  `);
  hq.select('#edit-heading-action').dispatch('click', {target: {closest: () => ({})}});
  hq.run("areaOrganizer.sections.at(-2).name = 'Projects'");
  assert.equal(hq.state().areaGroups.length, 2);
  assert.equal(hq.state().areas.find(area => area.id === 'custom-music').groupId, 'practice');
  hq.submitEditor({});
  hq.clickButton({toggleAreaGroup: 'personal'});
  const reopened = openHq(hq.storage, '#custom-music');
  assert.deepEqual(reopened.state().areaGroups.map(({name, collapsed}) => [name, collapsed]), [
    ['Personal', true], ['Creative', false], ['Projects', false],
  ]);
  assert.deepEqual(JSON.parse(reopened.run('JSON.stringify(sidebarAreaSections().map(section => section.areas.map(area => area.id)))')), [
    ['custom-music'], ['custom', 'acting'], [], ['health'],
  ]);
  assert.match(reopened.view(), /<h1>Music<\/h1>/);

  const restored = openHq();
  assert.equal(await restored.restore(await reopened.export()), undefined);
  assert.deepEqual(restored.state().areaGroups, reopened.state().areaGroups);
  assert.deepEqual(restored.state().areas.map(area => area.groupId), reopened.state().areas.map(area => area.groupId));

  restored.run("edit('new-area')");
  assert.match(restored.select('#fields').innerHTML, /<select[^>]*name="areaGroup"/);
  restored.submitEditor({name: 'Training', description: '', icon: '', areaGroup: 'personal'});
  assert.equal(restored.state().areas.at(-1).groupId, 'personal');
  assert.equal(restored.state().areaGroups[0].collapsed, false);
});

test('fresh Dashboard offers one starting action and a name-only Area', () => {
  const hq = openHq();
  assert.equal(hq.storage.size, 0);
  assert.deepEqual(hq.state().areas, []);
  assert.match(hq.view(), /Create your first area/);
  assert.doesNotMatch(hq.view(), /\+ Add photos/);

  hq.run("edit('new-area')");
  const form = hq.select('#fields').innerHTML;
  assert.match(form, /name="name"[^>]* required/);
  assert.doesNotMatch(form, /name="(?:description|icon)"[^>]* required/);
  assert.match(form, /Include a People directory/);
  hq.submitEditor({name: '  ', description: '', icon: ''});
  assert.equal(hq.state().areas.length, 0);
  hq.submitEditor({name: '  Studio  ', description: '', icon: ''});

  const [area] = hq.state().areas;
  assert.deepEqual([area.name, area.icon, area.description], ['Studio', '○', '']);
  assert.equal(hq.location.hash, '#' + area.id);
  assert.equal(openHq(hq.storage).state().areas[0].name, 'Studio');
  hq.location.hash = '#home';
  hq.run('render()');
  assert.doesNotMatch(hq.view(), /Create your first area/);
});

test('compact page headers retain navigation while Dashboard keeps date, clock and weather', () => {
  const hq = openHq();
  const header = () => hq.view().match(/<header[\s\S]*?<\/header>/)[0];
  assert.match(header(), /data-dashboard-clock datetime="\d{2}:\d{2}"/);
  assert.match(header(), /data-dashboard-weather/);
  assert.match(header(), /<time datetime="\d{4}-\d{2}-\d{2}">/);
  assert.match(header(), /data-open-daily-history[\s\S]*?<\/svg><span class="app-toolbar-label">History<\/span>/);
  assert.equal(header().match(/data-open-daily-history/g).length, 1);
  assert.doesNotMatch(header(), /▦/);
  hq.clickButton({openDailyHistory: ''});
  assert.equal(hq.select('#daily-history-dialog').open, true);
  hq.select('#daily-history-dialog').close();
  assert.match(hq.view(), /<h1 data-dashboard-greeting>(?:Go to sleep, <strong>Matías\.<\/strong>|Good (?:morning|afternoon|evening), Matías\.)<\/h1>/);

  createArea(hq, 'Studio');
  assert.match(header(), /app-top-bar--compact/);
  assert.match(header(), /<h1>Studio<\/h1>/);
  assert.match(header(), /app-top-bar--area/);
  assert.match(header(), /class="portal-icon-button area-options" data-edit="area"/);
  assert.doesNotMatch(hq.view(), /class="portal-tab-bar/);
  hq.clickButton({edit: 'area'});
  assert.match(hq.select('#edit-secondary-action').innerHTML, /data-edit="new-tab"/);
  hq.select('#editor').close();
  assert.match(header(), /data-open-daily-history[\s\S]*?<svg[^>]+>[\s\S]*?<\/svg><span class="app-toolbar-label">History<\/span>/);
  assert.match(header(), /data-open-hq-search[\s\S]*?<svg[^>]+>[\s\S]*?<\/svg><span class="app-toolbar-label">Search<\/span>/);
  assert.match(header(), /<summary class="account-avatar"/);
  assert.doesNotMatch(header(), /▦/);
  assert.equal(hq.view().match(/<h1[ >]/g).length, 1);
  assert.doesNotMatch(hq.view(), /Back to Dashboard|data-dashboard-weather/);

  for (const [route, title] of [['#around-nyc', 'Around NYC'], ['#pinboard', 'Pinboard']]) {
    hq.location.hash = route;
    hq.run('render()');
    assert.match(header(), /data-open-daily-history/);
    assert.ok(header().includes(`<h1>${title}</h1>`));
    if (route === '#around-nyc') {
      assert.doesNotMatch(header(), /id="nyc-save-link"/);
      assert.match(hq.view(), /<h2 id="nyc-saved-title">Saved links<\/h2>\s*<button[^>]*id="nyc-save-link"[^>]*>\s*<span[^>]*>\+<\/span> Add link/);
    }
  }

  hq.clickButton({openDailyHistory: ''});
  assert.equal(hq.select('#daily-history-dialog').open, true);
});

test('the open Dashboard updates its greeting without redrawing Focus', () => {
  const hq = openHq();
  hq.run(`
    const RealDate = Date;
    let greetingClock = new RealDate(2026, 11, 1, 0, 11);
    Date = class extends RealDate {
      constructor(...args) { super(...(args.length ? args : [greetingClock.getTime()])); }
    };
    refreshTimeSensitiveContent();
  `);
  assert.match(hq.run('renderDashboard()'), /data-dashboard-greeting>Go to sleep, <strong>Matías\.<\/strong>/);
  const main = hq.select('#main');
  main.innerHTML = 'Dashboard with a draft';
  for (const [hour, text] of [[5, 'Good morning'], [12, 'Good afternoon'], [18, 'Good evening']]) {
    hq.run(`greetingClock = new RealDate(2026, 11, 1, ${hour}); refreshTimeSensitiveContent()`);
    assert.equal(hq.select('[data-dashboard-greeting]').innerHTML, `${text}, Matías.`);
    assert.equal(main.innerHTML, 'Dashboard with a draft');
  }
});

test('creating and renaming Area tabs preserves existing cards, tab IDs, and routes', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const form = hq.select('#portal-tab-editor');
  const input = hq.select('[name="tabTitle"]');
  input.select = () => {};
  input.setCustomValidity = () => {};
  const submit = () => form.onsubmit({preventDefault() {}});
  const originalIds = hq.state().areas[0].cards.map(card => card.id);
  hq.clickButton({edit: 'new-tab'});
  assert.equal(hq.select('#editor').open, true);
  assert.match(hq.select('#fields').innerHTML, /name="tabTitle"[^>]*autofocus/);
  hq.submitEditor({tabTitle: 'First'});
  const area = hq.state().areas[0];
  const tab = area.tabs[0];
  assert.equal(tab.title, 'First');
  assert.deepEqual(area.cards.map(card => card.id), originalIds);
  assert.ok(area.cards.every(card => card.tabId === tab.id));
  const route = hq.location.hash;
  hq.clickButton({edit: 'rename-tab'});
  assert.equal(form.hidden, false);
  assert.equal(input.value, 'First');
  input.value = 'Renamed';
  submit();
  assert.equal(hq.location.hash, route);
  hq.clickButton({edit: 'new-tab'});
  hq.submitEditor({tabTitle: 'Second'});
  const restored = openHq(hq.storage).state().areas[0];
  assert.deepEqual(restored.tabs.map(t => t.title), ['Renamed', 'Second']);
  assert.equal(restored.tabs[0].id, tab.id);
  assert.ok(restored.cards.every(card => card.tabId === tab.id));
});

test('editable empty cards go directly to Add and ordinary forms opt out of saved suggestions', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const view = hq.view();
  assert.match(view, /Add a next action…/);
  assert.match(view, /Add a routine step…/);
  assert.match(view, /Add link…/);
  assert.doesNotMatch(view, /No (tasks|steps|links) yet|0\/0 complete/);
  assert.match(view, /<form class="add" autocomplete="off"/);
  assert.match(html, /<form id="edit-form" autocomplete="off"/);
  assert.match(html, /<form class="weather-location-search" autocomplete="off"/);

});

test('grocery reminders keep Focus and task details together in the compact action group', () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const groceries = makePortalCard('tasks', 'Grocery list', [
      {id: 'protein', text: 'protein', done: false}, {id: 'fruit', text: 'fruit', done: false},
      {id: 'paper', text: 'paper towels?', done: false}, {id: 'snacks', text: 'snack meals', done: false},
    ]);
    groceries.width = 'half';
    state.pinboard.cards = [groceries];
    render();
  `);
  const view = hq.view();
  assert.equal((view.match(/class="task-row-actions"/g) ?? []).length, 4);
  assert.doesNotMatch(view, /task-row-secondary|<span>Focus<\/span>/);
  assert.match(view, /class="task-row-actions">\s*<button[^>]*focus-pick-compact[\s\S]*?Task details for protein"[^>]*><span aria-hidden="true">✎<\/span>/);
  assert.match(view, /Options for Grocery list"[^>]*><span aria-hidden="true">⋯<\/span>/);
  hq.clickButton({focusTask: 'area-task', area: '#pinboard', card: hq.run('groceries.id'), id: 'protein'});
  assert.match(hq.view(), /aria-label="Focus for today: protein"[^>]*aria-pressed="true"/);
});

test('Sandbox compares production components with an independent, non-persisting fixture', () => {
  const hq = openHq(new Map(), '#sandbox', 'http://localhost/#sandbox');
  assert.match(hq.view(), /<h1>Sandbox<\/h1>/);
  assert.match(hq.view(), /Grocery list at 240 pixels/);
  assert.match(hq.view(), /Grocery list at 520 pixels/);
  assert.equal(hq.run('valid(sandboxFixture(startupPreferences))'), true);
  assert.doesNotMatch(hq.view(), /aria-current="page"[^>]*>Dashboard/);
  const checked = new Map(hq.storage);
  const preview = openHq(hq.storage, '#pinboard', 'http://localhost/?sandbox-preview=groceries#pinboard');
  assert.match(preview.view(), /Grocery list[\s\S]+Paper towels\?/);
  preview.submitInline({add: 'area-task', area: '#pinboard', card: 'groceries'}, 'Sample addition');
  assert.match(preview.view(), /Sample addition/);
  assert.deepEqual(hq.storage, checked);
  assert.doesNotMatch(openHq(hq.storage, '#pinboard').view(), /Sample addition|Grocery list/);
  const programs = hq.run("Object.entries(sandboxCatalog).map(([id, item]) => [id, item.route ?? sandboxAreaRoute])");
  for (const [id, route] of programs) {
    const sample = openHq(new Map(), route, `http://localhost/?sandbox-preview=${id}${route}`);
    assert.equal(sample.run('state.pinboard.cards[0].title'), 'Grocery list', id);
  }
});

test('Dev captures plain notes and preserves older page links through delete and undo', () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    state.dev = {board: 'https://trello.com/b/AbCd1234/example', notes: [
      {id: 'older-note', text: 'Review Pinboard', date: day(), page: '#pinboard'},
    ]};
  `);
  hq.select('#dev-open').dispatch('click');
  const capture = hq.select('[data-dev-capture]');
  capture.elements.note.value = 'A quick thought';
  capture.dispatch('submit');
  assert.deepEqual(hq.state().dev.notes.map(({text, page}) => [text, page]), [
    ['A quick thought', undefined], ['Review Pinboard', '#pinboard'],
  ]);
  assert.match(hq.select('[data-dev-notes]').innerHTML, /href="#pinboard" data-dev-page-link/);
  assert.doesNotMatch(hq.select('[data-dev-notes]').innerHTML, /<select/);

  const remove = {hasAttribute: name => name === 'data-dev-remove',
    closest: () => ({dataset: {devEntry: 'older-note'}})};
  hq.select('[data-dev-inbox-notes]').dispatch('click', {target: {closest: selector =>
    selector === '[data-dev-toggle], [data-dev-remove]' ? remove : null}});
  assert.equal(hq.state().dev.notes.length, 1);
  assert.equal(hq.select('[data-dev-undo]').hidden, false);
  hq.select('[data-dev-undo]').dispatch('click');
  assert.equal(openHq(hq.storage).state().dev.notes[1].page, '#pinboard');
  assert.equal(hq.select('[data-dev-undo]').hidden, true);
});

test('the shared card picker creates untitled half-column notes on each card page', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  hq.run(`
    const people = makeArea(RELATIONSHIPS_ID, 'People', '○', '');
    people.cards = [];
    people.people = [{id: 'sample-person', name: 'Friend', obsidian: '', cards: makePersonCards()}];
    state.areas.push(people);
  `);
  const surfaces = [
    ['#home', '#home'], ['#' + area, area], ['#pinboard', '#pinboard'],
    ['#relationships/person/sample-person', '#relationships/person/sample-person'],
  ];
  for (const [hash, portalId] of surfaces) {
    hq.location.hash = hash;
    hq.run('render()');
    hq.run("edit('new-card')");
    const markup = hq.select('#fields').innerHTML;
    assert.doesNotMatch(markup, /<option value="(?:facts|moments)">/);
    for (const value of ['tasks', 'notes', 'links', 'photos', 'upcoming']) {
      assert.match(markup, new RegExp(`<option value="${value}">`));
    }
    assert.equal(/<option value="routine">/.test(markup), portalId === area);
    hq.submitEditor({cardType: 'notes', cardTitle: '', cardWidth: 'half', cardTint: 'sage'});
    const card = JSON.parse(hq.run(`JSON.stringify(portalById(${JSON.stringify(portalId)}).cards.at(-1))`));
    assert.deepEqual([card.type, card.title, card.width, card.tint], ['notes', '', 'half', 'sage']);
    assert.match(hq.view(), /class="panel untitled-note" data-card-tint="sage" data-card-width="half"/);
    assert.match(hq.view(), /Options for Note/);
    assert.doesNotMatch(hq.view(), /<h2><\/h2>/);
  }
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.state().dashboard.cards[0].width, 'half');
  assert.equal(restored.state().pinboard.cards[0].title, '');
  assert.equal(hq.run("halfCardFits(348, 16, 176)"), false);
  assert.equal(hq.run("halfCardFits(368, 16, 176)"), true);
  assert.equal(hq.run("halfCardFits(348, 16, 144)"), true);
});

test('Spotify Favorites use the chosen Area, follow its rename, and survive backup restore', async () => {
  const hq = openHq();
  createArea(hq, 'Music');
  createArea(hq, 'Listening');
  const [music, listening] = hq.state().areas;

  hq.run(`
    const favoriteTrack = {uri: 'spotify:track:' + 'A'.repeat(22),
      name: 'A track & a reprise', artists: [{name: 'First Artist'}, {name: 'Second Artist'}]};
    musicPlayback = {paused: true, track_window: {current_track: favoriteTrack}};
    toggleCurrentMusicFavorite();
  `);
  assert.match(hq.select('#fields').innerHTML, /Add the Favorites card to/);
  assert.equal(hq.state().areas[0].cards.length, music.cards.length);
  assert.equal(hq.state().areas[1].cards.length, listening.cards.length);

  hq.submitEditor({favoriteDestination: listening.id});
  const card = hq.state().areas[1].cards.find(entry => entry.type === 'music-favorites');
  assert.equal(card.title, 'Favorites');
  assert.deepEqual(card.items, [{
    id: 'spotify:track:' + 'A'.repeat(22), title: 'A track & a reprise', artist: 'First Artist, Second Artist',
  }]);
  assert.match(hq.view(), /data-play-music="spotify:track:A{22}"/);
  assert.match(hq.view(), /A track &amp; a reprise/);

  hq.run(`
    state.areas[1].name = 'Listening room';
    musicPlayback = {track_window: {current_track: {uri: 'spotify:track:' + 'B'.repeat(22), name: 'Second'}}};
    toggleCurrentMusicFavorite();
  `);
  const updated = hq.state().areas[1].cards.find(entry => entry.id === card.id);
  assert.equal(updated.items.length, 2);
  assert.equal(hq.state().areas.length, 2);

  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().areas[1].cards.find(entry => entry.id === card.id), updated);
});

test('moving Favorites between Areas preserves its tracks and Dashboard pin', () => {
  const hq = openHq();
  createArea(hq, 'Listening');
  createArea(hq, 'Music');
  const [source, destination] = hq.state().areas;
  hq.location.hash = '#' + source.id;
  hq.run(`
    const [sourceArea, targetArea] = state.areas;
    sourceArea.tabs = [{id: 'saved', title: 'Saved'}];
    const favorite = makePortalCard('music-favorites', 'Favorites', [{
      id: 'spotify:track:' + 'A'.repeat(22), title: 'First track', artist: 'An artist',
    }]);
    favorite.tabId = 'saved';
    sourceArea.cards.push(favorite);
    sourceArea.slots = {4: [{id: favorite.id, start: 0, row: 1}]};
    state.dashboard.cards.push({id: 'favorite-pin', type: 'pinned', areaId: sourceArea.id, cardId: favorite.id});
    render();
    edit('card-settings', undefined, favorite.id);
  `);
  const settings = hq.select('#fields').innerHTML;
  assert.match(settings, /name="cardDestination"/);
  assert.match(settings, new RegExp('<option value="' + destination.id + '">Music</option>'));
  assert.doesNotMatch(settings, new RegExp('<option value="' + source.id + '">Listening</option>'));

  const picker = hq.select('[name="cardDestination"]');
  const button = hq.select('[data-move-card]');
  picker.value = source.id;
  button.dispatch('click');
  assert.equal(hq.state().areas[0].cards.at(-1).type, 'music-favorites');

  picker.value = destination.id;
  picker.dispatch('change');
  assert.equal(button.disabled, false);
  button.dispatch('click');
  const moved = hq.state().areas[1].cards.at(-1);
  assert.equal(moved.id, hq.run('favorite.id'));
  assert.equal(moved.tabId, undefined);
  assert.equal(moved.items[0].title, 'First track');
  assert.deepEqual(hq.state().areas[0].slots[4], []);
  assert.equal(hq.state().dashboard.cards[0].areaId, destination.id);
  assert.equal(hq.state().dashboard.cards[0].cardId, moved.id);

  hq.run(`
    musicPlayback = {track_window: {current_track: {uri: 'spotify:track:' + 'B'.repeat(22), name: 'Second track'}}};
    toggleCurrentMusicFavorite();
  `);
  assert.deepEqual(openHq(hq.storage).state().areas[1].cards.at(-1).items.map(track => track.title),
    ['Second track', 'First track']);
});

test('Spotify Favorites support Dashboard placement without creating an Area', async () => {
  const hq = openHq();
  hq.run(`
    musicPlayback = {track_window: {current_track: {uri: 'spotify:episode:' + 'B'.repeat(22)}}};
    toggleCurrentMusicFavorite();
  `);
  assert.equal(hq.select('#editor').open, undefined);
  hq.run(`
    musicPlayback = {track_window: {current_track: {uri: 'spotify:track:' + 'B'.repeat(22), name: 'New track'}}};
    toggleCurrentMusicFavorite();
  `);
  assert.equal(hq.state().dashboard.cards.length, 0);
  hq.submitEditor({favoriteDestination: '#home'});
  assert.deepEqual(hq.state().areas, []);
  assert.equal(hq.state().dashboard.cards[0].items.length, 1);
  assert.match(hq.view(), /data-play-music="spotify:track:B{22}"/);
  assert.equal(openHq(hq.storage).state().dashboard.cards[0].title, 'Favorites');

  hq.run('toggleCurrentMusicFavorite()');
  assert.match(hq.view(), /Save a track from the Spotify player/);
});

test('an album task keeps finished progress with or without one-time autoplay', async () => {
  const requests = [];
  let now = 0;
  const hq = openHq(new Map(), '#home', 'https://hq.example/', {
    performance: {now: () => now}, navigator: {onLine: true},
    fetch: async (url, options) => {
      requests.push({url, body: JSON.parse(options.body)});
      return {ok: true, status: 204};
    },
  });
  hq.run(`
    const album = 'spotify:album:' + 'A'.repeat(22);
    const first = 'spotify:track:' + 'B'.repeat(22);
    const last = 'spotify:track:' + 'C'.repeat(22);
    const recommended = 'spotify:track:' + 'D'.repeat(22);
    const task = {id: 'album', text: 'Listen to the album', spotify: album, done: false};
    state.dashboard.cards.push(makePortalCard('tasks', 'Listening', [task]));
    musicAlbumOrder.set(album, {indices: new Map([[first, 1], [last, 2]]), total: 2, complete: true});
    const selection = {uri: album, taskId: task.id, label: task.text};
    const playing = (uri, position, albumUri = album, paused = false) => ({
      paused, position, duration: 200000, context: {uri: album},
      track_window: {current_track: {uri, name: uri === last ? 'Final track' : 'Another track', album: {uri: albumUri}}},
    });
    const recommendation = playing(recommended, 100, 'spotify:album:' + 'E'.repeat(22));
    let pauses = 0;
    spotifyConnection = {refreshToken: 'fixture', accessToken: 'fixture', expiresAt: Date.now() + 3600000};
    musicDevice = {id: 'fixture', player: {
      activateElement: async () => {}, pause: async () => { pauses++; },
      nextTrack: async () => updateMusicPlayback(recommendation),
    }};
    musicSelection = selection;
    updateMusicPlayback(playing(last, 120000));
    updateMusicPlayback(playing(last, 120010, album, true));
  `);
  assert.equal(hq.run('task.spotifyProgress.finished'), undefined);
  hq.run('updateMusicPlayback(playing(last, 199500));');
  await hq.run("musicCommand('next')");
  assert.equal(hq.run('task.spotifyProgress.finished'), undefined);
  assert.equal(hq.run('pauses'), 0);

  hq.run('updateMusicPlayback(playing(last, 199500)); updateMusicPlayback(null);');
  assert.equal(hq.run('task.spotifyProgress.finished'), undefined);
  hq.run('updateMusicPlayback(playing(last, 199000));');
  now += 1000;
  hq.run('updateMusicPlayback(recommendation);');
  assert.equal(hq.run('pauses'), 1);
  assert.equal(hq.run('task.spotifyProgress.track'), hq.run('last'));
  assert.equal(hq.run('task.spotifyProgress.finished'), true);
  assert.equal(hq.run('task.done'), false);
  hq.run('render();');
  assert.match(hq.view(), /Album finished/);
  assert.match(hq.view(), />Replay<\/button>/);
  assert.equal(openHq(hq.storage).state().dashboard.cards[0].items[0].spotifyProgress.finished, true);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.state().dashboard.cards[0].items[0].spotifyProgress.finished, true);

  await hq.run("musicCommand('play', album, task.text, task.id)");
  assert.deepEqual(requests.at(-1).body, {context_uri: hq.run('album')});
  hq.run('updateMusicPlayback(playing(first, 100));');
  assert.equal(hq.run('task.spotifyProgress.finished'), undefined);
  assert.equal(hq.run('musicTaskButtonState(task).text'), 'Pause');

  const option = hq.select('[data-music-autoplay-option]');
  const autoplay = hq.select('[data-music-autoplay]');
  assert.equal(option.hidden, false);
  assert.equal(autoplay.checked, false);
  for (const delayed of [false, true]) {
    autoplay.checked = true;
    autoplay.dispatch('change');
    hq.run('updateMusicPlayback(playing(last, 199000));');
    now += 1000;
    if (delayed) {
      hq.run('updateMusicPlayback(playing(last, 0, album, true));');
      assert.equal(hq.run('task.spotifyProgress.finished'), true);
      assert.equal(hq.run('musicPlayback'), undefined);
    }
    hq.run('updateMusicPlayback(recommendation); rememberMusicPosition(true);');
    assert.equal(hq.run('pauses'), 1);
    assert.equal(hq.run('musicPlayback.track_window.current_track.uri'), hq.run('recommended'));
    assert.equal(hq.run('musicSelection.taskId'), undefined);
    assert.equal(hq.run('task.spotifyProgress.track'), hq.run('last'));
    assert.equal(hq.run('task.spotifyProgress.finished'), true);
    assert.equal(hq.run('task.done'), false);
    assert.equal(hq.select('[data-music-task-context]').hidden, true);
    assert.equal(option.hidden, true);
    await hq.run("musicCommand('play', album, task.text, task.id)");
    hq.run('updateMusicPlayback(playing(first, 100));');
    assert.equal(option.hidden, false);
    assert.equal(autoplay.checked, false);
  }
});

test('the dock offers Spotify connection for the requested album and resumes background music after switching', async () => {
  const session = new Map();
  const requests = [];
  const hq = openHq(new Map(), '#home', 'https://hq.example/', {
    performance: {now: () => 0}, navigator: {onLine: true},
    sessionStorage: {getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, value)},
    fetch: async (url, options) => {
      requests.push(JSON.parse(options.body));
      return {ok: true, status: 204};
    },
  });
  hq.run(`
    const album = 'spotify:album:' + 'A'.repeat(22);
    const track = 'spotify:track:' + 'B'.repeat(22);
    musicAlbumOrder.set(album, {indices: new Map([[track, 1]]), total: 1, complete: true});
    const task = {id: 'album', text: 'Album for the weekend', spotify: album, done: false, dueDate: day()};
    const card = makePortalCard('tasks', 'Listening', [task]);
    state.dashboard.cards.push(card);
  `);
  await hq.run("musicCommand('play', album, task.text, task.id)");
  assert.equal(hq.select('[data-music-title]').textContent, 'Album for the weekend');
  assert.equal(hq.select('[data-music-connect-label]').hidden, false);
  assert.equal(hq.select('[data-music-status]').textContent, 'Connect Spotify to play in HQ.');
  assert.equal(hq.select('[data-music-link]').href, hq.run('spotifyLink(album)'));
  hq.run(`
    spotifyConnection = {refreshToken: 'fixture', accessToken: 'fixture', expiresAt: Date.now() + 3600000};
    musicDevice = {id: 'fixture', player: {activateElement: async () => {}}};
  `);
  await hq.run("musicCommand('toggle')");
  assert.deepEqual(requests.at(-1), {context_uri: hq.run('album')});
  hq.run(`
    updateMusicPlayback({paused: false, position: 45000, duration: 200000, context: {uri: album},
      track_window: {current_track: {uri: track, name: 'Album track', album: {uri: album}}}});
  `);
  assert.equal(hq.select('[data-music-task-context]').hidden, false);
  assert.equal(hq.select('a').href, '#home');
  assert.match(hq.run('renderDashboardRoundup(new Date())'), /task-listening-compact/);
  hq.run("addTodayTask(todayTaskSource(taskLists(state).find(list => list.cardId === card.id), task));");
  assert.match(hq.run('focusPanel()'), /task-listening-compact/);
  assert.match(hq.run("editTaskDate('area-task', DASHBOARD_PORTAL_ID, card.id, task.id); document.querySelector('#fields').innerHTML"), /Spotify album attached/);

  await hq.run("musicCommand('play', backgroundMusic(), backgroundMusicLabel())");
  hq.run(`
    const jazzTrack = 'spotify:track:' + 'C'.repeat(22);
    updateMusicPlayback({paused: true, position: 34000, duration: 200000, context: {uri: backgroundMusic()},
      track_window: {current_track: {uri: jazzTrack, name: 'Jazz track'}}});
  `);
  await hq.run("musicCommand('play', album, task.text, task.id)");
  await hq.run("musicCommand('play', backgroundMusic(), backgroundMusicLabel())");
  assert.deepEqual(requests.at(-1), {context_uri: hq.run('backgroundMusic()'), offset: {uri: hq.run('jazzTrack')}, position_ms: 34000});
});

test('the dock restores its expanded state and autoplay for the same album after reload', async () => {
  const session = new Map();
  const runtime = {
    performance: {now: () => 0}, navigator: {onLine: true},
    sessionStorage: {getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, value)},
    fetch: async () => ({ok: true, status: 204}),
  };
  const href = 'https://hq.example/';
  const hq = openHq(new Map(), '#home', href, runtime);
  hq.run(`
    const album = 'spotify:album:' + 'A'.repeat(22);
    const track = 'spotify:track:' + 'B'.repeat(22);
    const first = {id: 'first', text: 'First listen', spotify: album, done: false};
    const second = {id: 'second', text: 'Second listen', spotify: album, done: false};
    state.dashboard.cards.push(makePortalCard('tasks', 'Listening', [first, second]));
    putSpotifyConnection({refreshToken: 'fixture', accessToken: 'fixture', expiresAt: Date.now() + 3600000});
    musicAlbumOrder.set(album, {indices: new Map([[track, 1]]), total: 1, complete: true});
    musicSelection = {uri: album, taskId: first.id, label: first.text};
    updateMusicPlayback({paused: true, position: 42000, duration: 200000, context: {uri: album},
      track_window: {current_track: {uri: track, name: 'Album track', album: {uri: album}}}});
    showMusicDock(true);
  `);
  const autoplay = hq.select('[data-music-autoplay]');
  autoplay.checked = true;
  autoplay.dispatch('change');
  const reopened = openHq(hq.storage, '#home', href, runtime);
  assert.equal(reopened.select('#music-details').hidden, false);
  assert.equal(reopened.select('[data-music-autoplay]').checked, true);
  assert.equal(reopened.select('[data-music-album-track]').textContent, 'Track 1 of 1');
  reopened.run(`
    const [first, second] = state.dashboard.cards[0].items;
    musicDevice = {id: 'fixture', player: {activateElement: async () => {}}};
  `);
  await reopened.run("musicCommand('play', first.spotify, first.text, first.id)");
  assert.equal(reopened.select('[data-music-autoplay]').checked, true);
  await reopened.run("musicCommand('play', second.spotify, second.text, second.id)");
  assert.equal(reopened.select('[data-music-autoplay]').checked, false);
  reopened.run('showMusicDock(false)');
  assert.equal(openHq(hq.storage, '#home', href, runtime).select('#music-details').hidden, true);

  const disconnected = openHq(new Map(), '#home', 'http://localhost:4173/', {performance: runtime.performance});
  await disconnected.run("musicCommand('toggle')");
  assert.equal(disconnected.select('[data-music-connect-label]').hidden, true);
  assert.match(disconnected.select('[data-music-status]').textContent, /127\.0\.0\.1/);
  assert.match(disconnected.select('[data-music-link]').href, /open\.spotify\.com/);
});

test('old album progress recovers track numbers and a manually finished album survives reload', async () => {
  const first = 'spotify:track:' + 'B'.repeat(22);
  const second = 'spotify:track:' + 'C'.repeat(22);
  const hq = openHq(new Map(), '#home', 'https://hq.example/', {
    AbortSignal,
    fetch: async () => ({ok: true, json: async () => ({total: 2, items: [
      {uri: first, name: 'First track', duration_ms: 200500}, {uri: second},
    ]})}),
  });
  hq.run(`
    const album = 'spotify:album:' + 'A'.repeat(22);
    const bookmark = {track: '${first}', title: 'First track', position: 37000, duration: 200000};
    const correct = {id: 'valid', text: 'Original album bookmark', done: false, spotify: album, spotifyProgress: {...bookmark}};
    const alternateEdition = {id: 'alternate', text: 'Alternate edition bookmark', done: false, spotify: album,
      spotifyProgress: {...bookmark, track: 'spotify:track:' + 'D'.repeat(22)}};
    const wrong = {id: 'wrong', text: 'Unrelated bookmark', done: false, spotify: album,
      spotifyProgress: {...bookmark, title: 'Unrelated track', track: 'spotify:track:' + 'E'.repeat(22)}};
    const card = makePortalCard('tasks', 'Listening', [correct, wrong, alternateEdition]);
    state.dashboard.cards.push(card);
    spotifyConnection = {refreshToken: 'fixture', accessToken: 'fixture', expiresAt: Date.now() + 3600000};
  `);
  await hq.run('loadMusicAlbumOrder(album)');
  assert.equal(hq.run('correct.spotifyProgress.position'), 37000);
  assert.match(hq.run('musicTaskProgressMarkup(correct)'), /Track 1 of 2/);
  assert.equal(hq.run('alternateEdition.spotifyProgress.track'), first);
  assert.equal(hq.run('alternateEdition.spotifyProgress.position'), 37000);
  assert.match(hq.run('musicTaskProgressMarkup(alternateEdition)'), /Track 1 of 2/);
  assert.equal(hq.run('musicTaskButtonState(wrong).text'), 'Play');
  assert.equal(hq.run('wrong.spotifyProgress.position'), 37000);

  hq.run("editTaskDate('area-task', DASHBOARD_PORTAL_ID, card.id, wrong.id)");
  assert.match(hq.select('#fields').innerHTML, /name="albumFinished"/);
  hq.submitEditor({taskText: 'Unrelated bookmark', taskNotes: '', actionRepeat: 'once', dueDate: '',
    taskMusic: hq.run('spotifyLink(album)'), albumFinished: true});
  assert.match(hq.view(), /Album finished/);
  assert.equal(hq.run('musicTaskButtonState(wrong).text'), 'Replay');
  const reopened = openHq(hq.storage);
  assert.equal(reopened.state().dashboard.cards[0].items[0].spotifyProgress.albumTotal, 2);
  assert.deepEqual(reopened.state().dashboard.cards[0].items[1].spotifyProgress, {finished: true});
  assert.equal(reopened.state().dashboard.cards[0].items[1].done, false);
});

test('task cards edit title, note, and date at the source and keep details separate', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    const [task, repeating, undated] = ['Read scene', 'Warm up', 'Set camera'].map(text => appendTask(area.tasks, text));
    task.notes = 'Read it out loud.';
    task.dueDate = day();
    repeating.schedule = {repeat: 'daily'};
    toggleTodayTask({type: 'area-task', area: area.id, card: 'tasks', id: task.id});
    render();
    const source = {taskRow: 'area-task', area: area.id, card: 'tasks', id: task.id};
    const draft = (field, value) => ({
      row: {dataset: source},
      editor: {dataset: {taskField: field}, removeAttribute() {}},
      input: {value}, original: task[field], restoreId: state.restoreId,
    });
  `);
  assert.match(hq.view(), /data-edit-task-text\s+data-reorder-button aria-label="Edit title of Read scene"/);
  assert.match(hq.view(), /aria-label="Edit note for Read scene"/);
  assert.match(hq.view(), /aria-label="Task details for Read scene"/);
  for (const markup of [hq.run('focusPanel()'), hq.run(`renderUpcomingSections({kinds: ['tasks'], days: 7, taskScope: [area.id], nycCategory: ''})`)]) {
    assert.match(markup, /data-edit-task-text\s+data-reorder-button aria-label="Edit title of Read scene"/);
    assert.match(markup, /data-inline-task-details\s+aria-label="Task details for Read scene"/);
  }
  assert.equal(hq.view().match(/data-task-date-trigger/g).length, 1);
  hq.run("taskTextEdit = draft('text', 'Cancel me'); finishTaskTextEdit({cancel: true})");
  assert.equal(hq.run('task.text'), 'Read scene');
  hq.run("taskTextEdit = draft('text', '  Read Act II  '); finishTaskTextEdit()");
  assert.equal(hq.run('task.text'), 'Read Act II');
  assert.equal(hq.run('todayPlan().priorities[0].text'), 'Read Act II');

  hq.run("taskTextEdit = draft('notes', 'First pass\\nSecond pass'); finishTaskTextEdit(); render()");
  assert.equal(hq.run('task.notes'), 'First pass\nSecond pass');
  assert.match(hq.view(), /First pass Second pass/);

  assert.equal(hq.run("saveQuickTaskDate({...source, id: repeating.id}, '2027-01-02')"), false);
  assert.equal(hq.run("saveQuickTaskDate(source, '2027-02-30')"), false);
  assert.equal(hq.run("saveQuickTaskDate(source, '2027-01-02')"), true);
  assert.equal(openHq(hq.storage).state().areas[0].tasks[0].dueDate, '2027-01-02');
  assert.equal(hq.run("saveQuickTaskDate(source, '')"), true);
  assert.equal(hq.run('task.dueDate'), undefined);
});

test('routine steps share the inline editor across their source and live views', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(
    "const step = {id: 'voice', text: 'Warm up', notes: 'Start easy.'}; " +
    "const routine = makePortalCard('routine', 'Practice', [step]); " +
    "routine.note = 'Make time for it.'; " +
    "routine.dashboardRoutine = {mode: 'always'}; " +
    "state.areas[0].cards.push(routine); " +
    "const areaId = state.areas[0].id; " +
    "const source = {type: 'routine', area: areaId, card: routine.id, id: step.id}; " +
    "addTodayTask(source); render()"
  );
  for (const markup of [hq.view(), hq.run('renderDashboardBoard(new Date())'), hq.run('focusPanel()'),
    hq.run("renderUpcomingSections({kinds: ['routines'], days: 7, taskScope: [], nycCategory: ''})")]) {
    assert.match(markup, /data-edit-task-text\s+data-reorder-button aria-label="Edit title of Warm up"/);
    assert.match(markup, /aria-label="Edit note for Warm up"/);
    assert.match(markup, /aria-label="Step details for Warm up"/);
  }
  assert.match(hq.view(), /<textarea class="portal-note routine-note inline-text-edit"/);
  hq.run(
    "taskTextEdit = {row: {dataset: {...source, taskRow: 'routine'}}, editor: {dataset: {taskField: 'text'}}, " +
    "input: {value: 'Vocal warm-up'}, original: step.text, restoreId: state.restoreId}; " +
    "finishTaskTextEdit({rendering: true}); render()"
  );
  assert.equal(hq.run('todayPlan().priorities[0].text'), 'Vocal warm-up');
  assert.match(hq.view(), /aria-label="Step details for Vocal warm-up"/);
  assert.match(hq.run('renderDashboardBoard(new Date())'), /aria-label="Edit title of Vocal warm-up"/);
  assert.equal(openHq(hq.storage).state().areas[0].cards.find(card => card.title === 'Practice').items[0].text, 'Vocal warm-up');
  hq.run('editTaskDate(source.type, source.area, source.card, source.id)');
  assert.match(hq.select('#fields').innerHTML, /<details class="editor-disclosure">\s*<summary>Additional actions<\/summary>/);
  assert.doesNotMatch(hq.select('#fields').innerHTML, /Delete step|\(optional\)/);
  assert.match(hq.select('#edit-secondary-action').innerHTML, /Delete step/);
});

test('inline title edits save on blur or Enter, cancel on Escape, and can clear the title', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  hq.run(`
    const titleEditor = {
      dataset: {titlePortal: '${area}', titleCard: 'tasks'},
      setAttribute() {}, removeAttribute() {},
    };
    const titleInput = {value: '', hidden: true, dataset: {}, focus() {}, setSelectionRange() {}};
    const titleButton = {
      parentElement: titleEditor, nextElementSibling: titleInput,
      closest: selector => selector === '[data-edit-card-title]' ? titleButton : null,
      focus() {},
    };
    const beginTitleEdit = () => document.dispatch('click', {target: titleButton});
    const titleKey = key => document.dispatch('keydown', {target: titleInput, key});
  `);
  assert.match(hq.view(), /data-edit-card-title\s+aria-label="Rename Next actions"/);
  assert.match(hq.view(), /class="card-grid-grip" data-reorder-handle data-card-grid-grip/);
  const name = () => hq.state().areas[0].cards.find(card => card.id === 'tasks').title;
  hq.run("beginTitleEdit(); titleInput.value = 'A draft'; titleKey('Escape')");
  assert.equal(name(), 'Next actions');

  hq.run("beginTitleEdit(); titleInput.value = '  Rehearsal  '; titleKey('Enter'); render()");
  assert.match(hq.view(), /aria-label="Rename Rehearsal"/);
  assert.equal(openHq(hq.storage).state().areas[0].cards.find(card => card.id === 'tasks').title, 'Rehearsal');

  hq.run("beginTitleEdit(); titleInput.value = ''; titleKey('Enter')");
  assert.equal(name(), '');
  hq.run('render()');
  assert.match(hq.view(), /aria-label="Options for Task list"/);

  hq.run("beginTitleEdit(); titleInput.value = 'Prep'; document.dispatch('focusout', {target: titleInput})");
  assert.equal(name(), 'Prep');

  hq.location.hash = '#home';
  hq.run('render()');
  assert.match(hq.view(), /<textarea class="focus-intention-input inline-text-edit" data-today-intention=/);
});

test('Gallery grows from empty to a large photo to thumbnails on Dashboard and person pages', async () => {
  const hq = openHq();
  hq.run(`
    const people = makeArea(RELATIONSHIPS_ID, 'People', '○', '');
    people.cards = [];
    people.people = [{id: 'sample-person', name: 'Friend', obsidian: '', cards: makePersonCards()}];
    state.areas.push(people);
    const preview = 'data:image/jpeg;base64,AAAA';
    const createElement = document.createElement;
    document.createElement = type => type === 'canvas' ? {
      getContext: () => ({fillRect() {}, drawImage() {}}), toDataURL: () => preview,
    } : createElement(type);
    globalThis.Image = class {
      naturalWidth = 800;
      naturalHeight = 600;
      async decode() {}
    };
  `);
  for (const route of ['#home', '#relationships/person/sample-person']) {
    hq.location.hash = route;
    hq.run("edit('new-card')");
    assert.match(hq.select('#fields').innerHTML, /<option value="photos">Gallery<\/option>/);
    assert.doesNotMatch(hq.select('#fields').innerHTML, /<option value="photo">/);
    hq.submitEditor({cardType: 'photos', cardTitle: '', cardWidth: 'half'});
    const owner = `portalById(${JSON.stringify(route)})`;
    const cardId = hq.run(`${owner}.cards.at(-1).id`);
    assert.match(hq.view(), /Add photo…/);
    const control = hq.run("document.createElement('input')");
    hq.select('#fields').querySelectorAll = () => [control];
    hq.clickButton({edit: 'card-settings', card: cardId});
    assert.match(hq.select('#fields').innerHTML, /<legend>Frame<\/legend>[\s\S]*aria-label="Auto" checked/);
    control.dispatch('change', {target: {name: 'galleryFrame', value: 'square'}});
    hq.select('#cancel').onclick();
    hq.clickButton({edit: 'profile-item', card: cardId});
    assert.equal(hq.select('#edit-secondary-action').innerHTML, '');
    assert.match(hq.select('#fields').innerHTML, /data-photo-frame="square"/);
    assert.doesNotMatch(hq.select('#fields').innerHTML, /name="photoFrame"/);
    assert.doesNotMatch(hq.select('#fields').innerHTML, /name="cardWidth"/);
    hq.select('[name="previewFile"]').dispatch('change', {target: {files: [new Blob(['photo'], {type: 'image/jpeg'})]}});
    await new Promise(resolve => setImmediate(resolve));
    const fields = {itemTitle: 'A photo', itemDetail: '', itemURL: '', photoX: '32', photoY: '66'};
    hq.submitEditor(fields);
    const card = JSON.parse(hq.run(`JSON.stringify(${owner}.cards.at(-1))`));
    assert.equal(card.title, '');
    assert.equal(card.width, 'half');
    assert.equal(card.galleryFrame, 'square');
    assert.deepEqual(card.items[0].singleCrop, {x: 32, y: 66});
    assert.match(hq.view(), /data-featured-photo/);
    assert.doesNotMatch(hq.view(), /data-edit="view-gallery-photo" data-reorder-button/);
    const setView = value => control.dispatch('change', {target: {name: 'cardView', value}});
    hq.clickButton({edit: 'card-settings', card: card.id});
    assert.match(hq.select('#fields').innerHTML, /<legend>View<\/legend>[\s\S]*aria-label="Standard" checked/);
    assert.match(hq.select('#fields').innerHTML, /aria-label="Half" checked[\s\S]*aria-label="Full"[\s\S]*aria-label="Wide"/);
    setView('compact');
    hq.select('#cancel').onclick();
    assert.match(hq.view(), /data-gallery-fill/);
    hq.clickButton({edit: 'view-gallery-photo', card: card.id, id: card.items[0].id});
    assert.match(hq.select('#fields').innerHTML, /gallery-photo-preview/);

    hq.clickButton({edit: 'profile-item', card: card.id});
    hq.select('[name="mediaPhoto"]').dispatch('change', {target: {value: card.items[0].mediaId}});
    hq.submitEditor({...fields, itemTitle: 'Second photo'});
    const secondId = hq.run(`${owner}.cards.at(-1).items[1].id`);
    assert.match(hq.view(), /data-reorder-list="card-item"/);
    assert.match(hq.view(), /data-edit="view-gallery-photo" data-reorder-button/);
    assert.doesNotMatch(hq.view(), /data-featured-photo/);
    assert.doesNotMatch(hq.view(), /data-gallery-fill/);
    assert.match(hq.view(), /data-gallery-strip data-reorder-scroll="horizontal"/);
    assert.match(hq.view(), /data-gallery-shape="square"/);
    hq.clickButton({edit: 'card-settings', card: card.id});
    assert.match(hq.select('#fields').innerHTML, /name="cardView" value="compact" aria-label="Compact" checked/);
    setView('');
    assert.doesNotMatch(hq.view(), /data-gallery-strip/);
    setView('compact');
    assert.match(hq.view(), /data-gallery-strip data-reorder-scroll="horizontal"/);
    assert.match(hq.select('[data-gallery-settings-preview]').innerHTML, /data-gallery-strip/);
    assert.match(hq.select('#fields').innerHTML, /data-add-compact-item/);
    hq.select('#cancel').onclick();
    hq.run(`moveListRow('${secondId}', '${card.items[0].id}', 'card-item', '${route}', '${cardId}')`);
    assert.equal(hq.run(`${owner}.cards.at(-1).items[0].id`), secondId);
    hq.clickButton({edit: 'profile-item', card: card.id, id: card.items[0].id});
    hq.submitEditor({...fields, photoX: '25', photoY: '75'});
    hq.clickButton({edit: 'profile-item', card: card.id, id: secondId});
    assert.doesNotMatch(hq.select('#fields').innerHTML, /Remove photo/);
    assert.match(hq.select('#edit-secondary-action').innerHTML, /Remove photo/);
    hq.select('[data-remove-gallery-photo]').onclick({detail: 1});
    assert.equal(hq.select('#toast-message').textContent, 'Photo removed.');
    assert.match(hq.view(), /data-featured-photo/);
    assert.match(hq.view(), /data-gallery-fill/);
    assert.match(hq.view(), /data-photo-frame="square" style="--photo-x:32%;--photo-y:66%"/);
    assert.equal(hq.run(`${owner}.cards.at(-1).width`), 'half');
  }
  assert.equal(hq.run('hqPhotoPreviewChars(state)'), 'data:image/jpeg;base64,AAAA'.length);
  const reopened = openHq(hq.storage);
  const [photo] = reopened.state().dashboard.cards[0].items;
  assert.match(reopened.view(), /data-gallery-fill/);
  assert.equal(reopened.state().dashboard.cards[0].appearance, 'compact');
  assert.deepEqual(photo.singleCrop, {x: 32, y: 66});
  assert.deepEqual(photo.galleryCrop, {x: 25, y: 75});
  const imported = openHq();
  await imported.restore(await reopened.export());
  const restoredGallery = imported.state().dashboard.cards[0];
  assert.equal(restoredGallery.appearance, 'compact');
  assert.equal(restoredGallery.galleryFrame, 'square');
  assert.equal(restoredGallery.galleryStrip, undefined);
});

test('legacy Gallery settings migrate to the view and frame matching the current photo count', async () => {
  const source = openHq();
  source.run(`
    const photos = ['one', 'two'].map(id => ({id, title: id, detail: '', url: '', image: 'data:image/jpeg;base64,AAAA'}));
    const framed = {...photos[0], photoFrame: {shape: 'landscape', x: 32, y: 66}, galleryCrop: {x: 25, y: 75}};
    state.pinboard.cards = [
      {id: 'lone-fill', type: 'photos', title: 'Lone fill', items: [framed], appearance: 'fill', galleryShape: 'portrait'},
      {id: 'lone-inset', type: 'photos', title: 'Lone inset', items: photos.slice(0, 1), galleryStrip: true},
      {id: 'multi-grid', type: 'photos', title: 'Multi grid', items: photos, appearance: 'fill'},
      {id: 'multi-strip', type: 'photos', title: 'Multi strip', items: [framed, photos[1]], galleryStrip: true, galleryShape: 'portrait'},
      {id: 'empty-strip', type: 'photos', title: 'Empty strip', items: [], galleryStrip: true},
    ];
  `);
  const backup = await source.export();
  const stored = new Map([[stateKey, JSON.stringify(JSON.parse(backup).data)]]);
  const opened = openHq(stored, '#pinboard');
  const imported = openHq();
  await imported.restore(backup);
  for (const hq of [opened, imported, openHq(stored, '#pinboard')]) {
    const cards = hq.state().pinboard.cards;
    assert.deepEqual(cards.map(card => card.appearance ?? 'standard'), ['compact', 'standard', 'standard', 'compact', 'compact']);
    assert.ok(cards.every(card => !Object.hasOwn(card, 'galleryStrip')));
    assert.deepEqual(cards.map(card => card.galleryFrame), ['landscape', 'square', 'auto', 'portrait', 'auto']);
    assert.deepEqual(cards[0].items[0].singleCrop, {x: 32, y: 66});
    assert.deepEqual(cards[3].items[0].galleryCrop, {x: 25, y: 75});
    assert.ok(cards.every(card => card.items.every(photo => !Object.hasOwn(photo, 'photoFrame'))));
    assert.deepEqual(cards.map(card => card.items.map(item => item.id)), [['one'], ['one'], ['one', 'two'], ['one', 'two'], []]);
  }
  assert.match(opened.view(), /data-gallery-fill[^>]*data-reorder-item="lone-fill"/);
  assert.match(opened.view(), /data-card-compact[^>]*data-reorder-item="multi-strip"/);
});

test('compact Notes and Links preserve their titles and keep Add link available', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    area.notes = 'A line worth saving';
    area.slots = {4: [{id: 'links', row: 5, start: 0}]};
    save();
  `);
  const appearance = hq.run("document.createElement('select')");
  const title = hq.run("document.createElement('input')");
  hq.select('#fields').querySelectorAll = () => [appearance, title];
  const setCompact = value => appearance.dispatch('change', {target: {name: 'cardView', value}});

  hq.clickButton({edit: 'card-settings', card: 'notes'});
  assert.match(hq.select('#fields').innerHTML, /name="cardView" value="compact" aria-label="Compact"/);
  setCompact('compact');
  title.dispatch('change', {target: {name: 'compactCardTitle', value: 'Saved thought'}});
  hq.select('#cancel').onclick();
  assert.match(hq.view(), /data-card-compact[^>]+data-reorder-item="notes"/);
  assert.match(hq.view(), /A line worth saving/);
  assert.equal(hq.run("collectHqSearchResults().find(entry => entry.cardId === 'notes').title"), 'Saved thought');

  hq.clickButton({edit: 'card-settings', card: 'links'});
  setCompact('compact');
  hq.select('#cancel').onclick();
  assert.match(hq.view(), /aria-label="Add link to Quick launch"/);
  hq.clickButton({edit: 'link', card: 'links'});
  hq.submitEditor({name: 'First link', url: 'https://example.com/first', linkIcon: '', linkMedia: ''});
  assert.doesNotMatch(hq.view(), /aria-label="Add link to Quick launch"/);
  hq.clickButton({edit: 'card-settings', card: 'links'});
  assert.match(hq.select('#fields').innerHTML, /data-add-compact-item/);
  hq.select('[data-add-compact-item]').onclick();
  hq.submitEditor({name: 'Second link', url: 'https://example.com/second', linkIcon: '', linkMedia: ''});
  assert.deepEqual(hq.state().areas[0].links.map(link => link.name), ['First link', 'Second link']);

  const restored = openHq(hq.storage, hq.location.hash);
  assert.deepEqual(restored.state().areas[0].slots[4], [{id: 'links', row: 5, start: 0}]);
  assert.match(restored.view(), /data-card-compact[^>]+data-reorder-item="links"/);
  const imported = openHq();
  await imported.restore(await restored.export());
  assert.equal(imported.state().areas[0].cards.find(card => card.id === 'notes').appearance, 'compact');
  assert.equal(imported.state().areas[0].cards.find(card => card.id === 'links').appearance, 'compact');

  hq.clickButton({edit: 'card-settings', card: 'links'});
  setCompact('');
  hq.select('#cancel').onclick();
  assert.match(hq.view(), /aria-label="Add link to Quick launch"/);
  assert.doesNotMatch(hq.view(), /data-card-compact[^>]+data-reorder-item="links"/);
});

test('task lists, links, and routines accept a saved half-column width', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  for (const [type, title] of [['tasks', 'Groceries'], ['links', 'Nearby'], ['routine', 'Warm up']]) {
    hq.run("edit('new-card')");
    hq.submitEditor({cardType: type, cardTitle: title, cardWidth: 'half'});
    const card = hq.state().areas[0].cards.at(-1);
    assert.deepEqual([card.type, card.title, card.width], [type, title, 'half']);
    assert.match(hq.view(), new RegExp(`data-card-width="half" data-half-card-type="${type}"`));
    hq.run(`edit('card-settings', undefined, '${card.id}')`);
    assert.match(hq.select('#fields').innerHTML, /type="radio" name="cardWidth" value="half" aria-label="Half" checked/);
  }
  assert.equal(openHq(hq.storage).state().areas[0].cards.at(-1).width, 'half');
});

test('live card settings persist immediately and one undo restores the session without touching card contents', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    const card = area.cards.find(item => item.id === 'tasks');
    const controls = ['cardTint', 'cardWidth'].map(name => Object.assign(document.createElement('input'), {name}));
    document.querySelector('#fields').querySelectorAll = () => controls;
    edit('card-settings', undefined, card.id);
    controls[0].dispatch('change', {target: {name: 'cardTint', value: 'sage'}});
    controls[1].dispatch('change', {target: {name: 'cardWidth', value: 'half'}});
  `);
  assert.equal(hq.select('#editor').open, true);
  assert.equal(hq.select('#cancel').textContent, 'Done');
  assert.match(hq.view(), /data-card-tint="sage" data-card-width="half"/);
  assert.equal(openHq(hq.storage).state().areas[0].cards.find(card => card.id === 'tasks').width, 'half');
  hq.run("appendTask(area.tasks, 'Keep this task'); save()");
  hq.select('#cancel').onclick();
  assert.equal(hq.select('#toast-message').textContent, 'Card settings updated.');
  hq.select('#toast-undo').onclick();
  const restored = openHq(hq.storage).state().areas[0];
  const card = restored.cards.find(item => item.id === 'tasks');
  assert.equal(card.tint, undefined);
  assert.equal(card.width, undefined);
  assert.equal(restored.tasks.at(-1).text, 'Keep this task');
});

test('an untitled gallery keeps its tile shape and each photo crop after reload', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run("edit('new-card')");
  hq.submitEditor({cardType: 'photos', cardTitle: '', cardWidth: 'full'});
  hq.run(`
    const area = state.areas[0];
    const gallery = area.cards.at(-1);
    gallery.galleryFrame = 'landscape';
    gallery.items.push({id: 'framed', title: '', detail: '', url: '', image: 'data:image/jpeg;base64,AAAA'},
      {id: 'linked', title: '', detail: '', url: 'https://example.com/photo'});
    editProfileItem(area.id, gallery, gallery.items[0]);
  `);
  assert.match(hq.select('#fields').innerHTML, /data-photo-frame="landscape"/);
  hq.submitEditor({itemTitle: '', itemDetail: '', itemURL: '', photoX: '25', photoY: '72'});
  const reopened = openHq(hq.storage, hq.location.hash);
  const gallery = reopened.state().areas[0].cards.at(-1);
  assert.equal(gallery.title, '');
  assert.equal(gallery.galleryFrame, 'landscape');
  assert.deepEqual(gallery.items[0].galleryCrop, {x: 25, y: 72});
  assert.match(reopened.view(), /data-gallery-shape="landscape"/);
  assert.match(reopened.view(), /--photo-x:25%;--photo-y:72%/);
});

test('Reading Rotation preserves the legacy Spanish pick and skips read items independently', () => {
  const hq = openHq();
  hq.run(`
    const reading = (id, title) => ({id, title, kind: '', source: '', minutes: '', url:'https://example.org/' + id});
    const spanish = makeArea('spanish', 'Spanish', '◇', '');
    const rotation = {id:'reading', type:'reading', title:'Para leer',
      offset:1, items:[reading('a', 'First'), reading('b', 'Second'), reading('c', 'Third')]};
    spanish.cards = [rotation];
    state.areas.push(spanish);
    const legacyIndex = ((Date.parse(day()) - spanishReadingStart) / readingDayMs + 1) % 3;
    const expected = rotation.items[(legacyIndex + 3) % 3];
    initializeReadingRotations(state);
    const other = nextUnreadReading(rotation, expected);
    setReadingRead(rotation, other, true);
    save();
  `);
  assert.equal(hq.run('currentReading(rotation).id === expected.id'), true);
  assert.equal(hq.run('rotation.offset'), undefined);
  const reopened = openHq(hq.storage, '#spanish');
  assert.match(reopened.view(), /class="panel reading-rotation"[^>]* data-card-wide/);
  assert.match(reopened.view(), /Marcar como leída/);
  assert.equal(reopened.run("currentReading(state.areas[0].cards[0]).id"), hq.run('expected.id'));
  assert.equal(reopened.run("state.areas[0].cards[0].items.find(item => item.read).id"), hq.run('other.id'));
});

test('linked routine marks the reading it opened and keeps collection progress on uncheck', () => {
  const hq = openHq();
  hq.run(`
    const area = makeArea('learning', 'Learning', '◇', '');
    const rotation = makePortalCard('reading', 'History', [
      {id:'first', title:'Notes on Rome', kind:'', source:'', minutes:'5',
        url:'obsidian://open?vault=Notes&file=Rome'},
      {id:'second', title:'The ancient world', kind:'', source:'', minutes:'',
        url:'', text:'A short reading.'},
    ]);
    rotation.readingPickId = 'first';
    area.cards = [rotation];
    state.areas.push(area);
    const step = {id:'read', text:'Read history', readingRotation:{areaId:area.id, cardId:rotation.id},
      routineReadingPick:{date:day(), itemId:'first'}};
    const routine = makePortalCard('routine', 'Morning', [step]);
    area.cards.push(routine);
    rotation.readingPickId = 'second';
    setTaskDone('routine', area.id, routine.id, step, true);
    setTaskDone('routine', area.id, routine.id, step, false);
    setTaskDone('routine', area.id, routine.id, step, true);
    save();
  `);
  assert.equal(hq.run('rotation.items[0].read'), true);
  assert.equal(hq.run('currentReading(rotation).id'), 'second');
  assert.equal(hq.run("dailyEntry(day()).routines.find(entry => entry.id === 'read').text"), 'Read history');
  assert.equal(hq.run("collectHqSearchResults().find(entry => entry.title === 'The ancient world').type"), 'Reading');
  const reopened = openHq(hq.storage, '#learning');
  assert.match(reopened.view(), /The ancient world/);
  assert.match(reopened.view(), /Mark as read/);
  reopened.run(`
    const rotation = state.areas[0].cards[0];
    setReadingRead(rotation, rotation.items[1], true);
    render();
  `);
  assert.match(reopened.view(), /You’re caught up/);
});

test('photo galleries save all three widths and older galleries keep their layout', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  for (const width of ['half', 'full', 'wide']) {
    hq.run("edit('new-card')");
    hq.submitEditor({cardType: 'photos', cardTitle: width, cardWidth: width});
  }
  hq.run("state.areas[0].cards.push(makePortalCard('photos', 'Original gallery')); save()");
  const reopened = openHq(hq.storage, hq.location.hash);
  assert.deepEqual(reopened.state().areas[0].cards.slice(-4).map(card => card.width),
    ['half', 'full', 'wide', undefined]);
  assert.equal(reopened.view().match(/<section class="panel"[^>]* data-card-wide/g).length, 2);
  assert.match(reopened.view(), /data-card-width="half" data-half-card-type="photos"/);
});

test('paired half-column cards keep their natural heights on all grids and older Pinboard backups still load', async () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const cards = [
      {id:'short', height:125, half:true, defaultColumn:'left'},
      {id:'tall', height:260, half:true, defaultColumn:'left'},
      {id:'second-short', height:140, half:true, defaultColumn:'right'},
      {id:'second-tall', height:215, half:true, defaultColumn:'right'},
    ];
    const pack = (columns, slots, dashboard) => JSON.stringify(placeGridCards(cards, 4, 24, columns, slots, dashboard));
  `);
  for (const result of ['pack(4)', 'pack(4, undefined, true)', 'pack(2)']) {
    const placements = JSON.parse(hq.run(result));
    assert.deepEqual(placements.map(({span}) => span), [38, 71, 41, 60]);
    assert.equal(placements[0].row, placements[1].row);
    assert.equal(placements[2].row, placements[3].row);
  }
  const fixed = JSON.parse(hq.run(`pack(4, [
    {id:'short', row:1, start:0}, {id:'tall', row:1, start:1},
    {id:'second-short', row:40, start:0}, {id:'second-tall', row:40, start:1},
  ])`));
  assert.equal(fixed[2].row, fixed[0].row + fixed[0].span);
  assert.equal(fixed[3].row, fixed[1].row + fixed[1].span);
  assert.ok(fixed[2].row < fixed[3].row);
  const compact = JSON.parse(hq.run('pack(2)'));
  assert.equal(compact[2].row, compact[1].row + compact[1].span);
  assert.doesNotMatch(hq.view(), /Pinboard card height|Match within column/);
  hq.run('state.pinboard.matchRowHeight = false');
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.state().pinboard.matchRowHeight, false);
});

test('card grip starts on mouse movement and keeps touch scrolling available before the hold', async () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const cards = [
      {id: 'tall', height: 300}, {id: 'short', height: 72, half: true},
      {id: 'half', height: 100, half: true}, {id: 'held', height: 84, half: true},
    ];
    state.pinboard.cards = cards.map(({id}) => ({id, title: id, type: 'notes', note: '', items: []}));
    const desktop = {cards, track: 4, gutter: 24, columns: 4};
    desktop.placements = placeGridCards(cards, 4, 24, 4);
    let opening;
    let ghost;
    const group = {
      dataset: {reorderPortal: '#pinboard'}, isConnected: true,
      getBoundingClientRect: () => ({left: 0, top: 0, right: 912, bottom: 380, height: 380}),
      hasAttribute: name => name === 'data-reorder-open-slots',
      querySelectorAll: () => [held],
      append(element) { opening = element; element.style = {}; element.remove = () => { opening = undefined; }; },
    };
    cardGridLayouts.set(group, desktop);
    getComputedStyle = () => ({gridTemplateColumns: '224px 224px 196px 196px', columnGap: '24px'});
    desktop.elements = cards.map(card => {
      const css = new Map();
      const view = document.createElement('section');
      view.dataset.reorderItem = card.id;
      view.toggleAttribute = () => {};
      view.getBoundingClientRect = () => ({left:500, top:100, width:196});
      view.style = {getPropertyValue: key => css.get(key), setProperty: (key, value) => css.set(key, value)};
      return view;
    });
    const held = desktop.elements[3];
    held.isConnected = true;
    held.hasAttribute = name => name === 'data-reorder-handle-only';
    held.closest = selector => selector === '[data-reorder-group]' ? group : undefined;
    held.cloneNode = () => ({...document.createElement('section'), style: {}, remove() { ghost = undefined; }});
    document.body.append = element => { ghost = element; };
    const handle = {closest(selector) {
      if (selector === '[data-reorder-item]') return held;
      if (selector === '[data-reorder-handle]' || selector === '[data-card-grid-grip]') return handle;
    }};
    const main = document.querySelector('#main');
    main.setPointerCapture = () => {};
    document.elementFromPoint = () => undefined;
    let activate;
    setTimeout = callback => { activate = callback; return 1; };
    requestAnimationFrame = () => 1;
    cancelAnimationFrame = () => {};
    const pointer = {pointerId: 1, button: 0, isPrimary: true, target: handle};
    const cardContent = {closest: selector => selector === '[data-reorder-item]' ? held : undefined};
    main.dispatch('pointerdown', {...pointer, target: cardContent, clientX: 530, clientY: 140});
    const holdStartedFromContent = Boolean(activate);
    main.dispatch('pointerdown', {...pointer, clientX: 530, clientY: 110});
    const waitsForMouse = Boolean(activate);
    window.dispatch('pointermove', {...pointer, clientX: 533, clientY: 111});
    window.dispatch('pointerup', {...pointer, clientX: 533, clientY: 111});
    const movedOnWiggle = Boolean(state.pinboard.slots?.[4]);
    main.dispatch('pointerdown', {...pointer, clientX: 530, clientY: 110});
    window.dispatch('pointermove', {...pointer, clientX: 820, clientY: 150});
    const immediateMousePreview = Boolean(opening && ghost);
    let escapeHandled = false;
    window.dispatch('keydown', {key: 'Escape', preventDefault() { escapeHandled = true; }});
    window.dispatch('pointerup', {...pointer, clientX: 820, clientY: 150});
    const movedOnCancel = Boolean(state.pinboard.slots?.[4]);
    const clearedOnEscape = !opening && !ghost;
    const contact = {identifier: 2, clientX: 530, clientY: 110};
    main.dispatch('touchstart', {target: handle, touches: [contact], changedTouches: [contact]});
    const swipe = {...contact, clientY: 145};
    let swipeBlocked = false;
    main.dispatch('touchmove', {cancelable: true, changedTouches: [swipe], preventDefault() { swipeBlocked = true; }});
    const previewOnSwipe = Boolean(opening || ghost);
    main.dispatch('touchstart', {target: handle, touches: [contact], changedTouches: [contact]});
    activate();
    const destination = {...contact, clientX: 820, clientY: 150};
    let touchHeld = false;
    main.dispatch('touchmove', {cancelable: true, changedTouches: [destination], preventDefault() { touchHeld = true; }});
    const touchPreview = {...opening.style};
    const pointerPosition = ghost.style.translate;
    const unsavedPreview = state.pinboard.slots === undefined;
    main.dispatch('touchcancel');
    const movedOnTouchCancel = Boolean(state.pinboard.slots?.[4]);
    const clearedOnTouchCancel = !opening && !ghost;
    main.dispatch('pointerdown', {...pointer, clientX: 530, clientY: 110});
    window.dispatch('pointermove', {...pointer, clientX: 820, clientY: 150});
    window.dispatch('pointerup', {...pointer, clientX: 820, clientY: 150});
    const positions = placeGridCards(cards, 4, 24, 4, state.pinboard.slots[4]);
  `);
  assert.equal(hq.run('holdStartedFromContent'), false);
  assert.equal(hq.run('waitsForMouse'), false);
  assert.equal(hq.run('immediateMousePreview'), true);
  assert.equal(hq.run('swipeBlocked || previewOnSwipe'), false);
  assert.equal(hq.run('movedOnWiggle'), false);
  assert.equal(hq.run('movedOnCancel'), false);
  assert.equal(hq.run('touchHeld'), true);
  assert.equal(hq.run('touchPreview.left'), '716px');
  assert.equal(hq.run('touchPreview.top'), '124px');
  assert.equal(hq.run('pointerPosition'), '790px 140px');
  assert.equal(hq.run('unsavedPreview'), true);
  assert.equal(hq.run('clearedOnEscape && clearedOnTouchCancel && !opening && !ghost'), true);
  assert.equal(hq.run('movedOnTouchCancel'), false);
  assert.equal(hq.run('escapeHandled'), true);
  assert.deepEqual(hq.run('JSON.stringify(positions.slice(0, 3))'), hq.run('JSON.stringify(desktop.placements.slice(0, 3))'));
  assert.equal(hq.run('positions[3].start'), 3);
  assert.equal(hq.run('positions[3].row'), 32);
  assert.equal(hq.run('gridOpenSlot(desktop, 3, 0, 15)'), undefined);
  const reloaded = openHq(hq.storage).state().pinboard;
  assert.deepEqual(reloaded.slots['4'].find(card => card.id === 'held'), {id: 'held', row: 32, start: 3});
  assert.equal(reloaded.slots['2'], undefined);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().pinboard.slots, reloaded.slots);
});

test('a tall card can land in a short open gap and push cards below it down', () => {
  const hq = openHq();
  createArea(hq, 'Personal');
  hq.run(`
    const area = state.areas[0];
    const cards = [
      {id:'photos', height:160}, {id:'fit', height:340, half:true}, {id:'right-half', height:140, half:true},
      {id:'lately', height:120}, {id:'below', height:100},
    ];
    area.cards = cards.map(({id}) => ({id, type:'notes', title:id, items:[]}));
    const slots = [
      {id:'photos', row:1, start:0}, {id:'fit', row:47, start:0}, {id:'right-half', row:1, start:3},
      {id:'lately', row:42, start:2}, {id:'below', row:78, start:2},
    ];
    const placements = placeGridCards(cards, 4, 24, 4, slots);
    const group = {dataset:{reorderPortal:area.id}};
    const layout = {cards, placements, slots, track:4, gutter:24, columns:4};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [224, 224, 196, 196], 600);
    const preview = findCardGridDrop(layout, geometry, 1, 600, 70);
    moveCardGridItem('fit', group, preview.placements);
  `);
  assert.equal(hq.run('preview.slot.row'), 1);
  assert.equal(hq.run('preview.slot.start'), 2);
  assert.deepEqual(hq.state().areas[0].slots['4'], [
    {id:'photos', row:1, start:0}, {id:'fit', row:1, start:2}, {id:'right-half', row:1, start:3},
    {id:'lately', row:92, start:2}, {id:'below', row:128, start:2},
  ]);
});

test('an occupied grid slot accepts a larger card and compacts the vacated lane', async () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const cards = [
      {id:'dragged', height:180},
      {id:'target', height:72, half:true},
      {id:'below', height:100, half:true},
      {id:'peer', height:60, half:true},
      {id:'other-column', height:100},
      {id:'past-the-collision', height:80, half:true},
    ];
    const slots = [
      {id:'dragged', row:1, start:2}, {id:'target', row:1, start:1},
      {id:'below', row:25, start:1}, {id:'peer', row:1, start:0},
      {id:'other-column', row:52, start:2}, {id:'past-the-collision', row:85, start:0},
    ];
    state.pinboard.cards = cards.map(({id}) => ({id, type:'notes', title:id, items:[]}));
    const group = {dataset:{reorderPortal:PINBOARD_ROUTE}};
    const metrics = {track:4, gutter:24, columns:4};
    const placements = placeGridCards(cards, 4, 24, 4, slots);
    const layout = {cards, placements, slots, ...metrics};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [224, 224, 196, 196], 460);
    const above = findCardGridDrop(layout, geometry, 0, 300, 24);
    const below = findCardGridDrop(layout, geometry, 0, 300, 53);
    const after = reflowGridDrop(layout, 0, 1, below.edge);
    moveCardGridItem('dragged', group, above.placements);
  `);
  assert.equal(hq.run('gridCardSwap(layout, 0, 1)'), undefined);
  assert.equal(hq.run('above.edge'), 'before');
  assert.equal(hq.run('above.placements[0].row'), 1);
  assert.equal(hq.run('above.placements[0].start'), 0);
  assert.equal(hq.run('below.edge'), 'after');
  assert.equal(hq.run('after[0].row'), 25);
  const positions = hq.state().pinboard.slots['4'];
  assert.deepEqual(positions.map(({row, start}) => [row, start]), [[1, 0], [52, 1], [76, 1], [52, 0], [1, 2], [73, 0]]);
  assert.deepEqual(openHq(hq.storage).state().pinboard.slots['4'], positions);
  assert.equal(hq.run(`
    const saved = placeGridCards(cards, 4, 24, 4, state.pinboard.slots[4]);
    saved.every((position, index) => !saved.slice(index + 1).some(other => gridCardsOverlap(position, other)))
  `), true);
});

test('Dashboard Focus previews a swap with Upcoming or an insertion in the gap below it', () => {
  const hq = openHq();
  const previews = JSON.parse(hq.run(`JSON.stringify((() => {
    const focus = {id:'dashboard:focus', label:'Today’s focus', height:368};
    const upcoming = {id:'dashboard:card:test-upcoming', label:'Testing out upcoming card', height:168};
    const evening = {id:'dashboard:routine:evening', label:'Evening', height:496};
    const comingUp = {id:'dashboard:upcoming', label:'Coming up', height:328};
    const cards = [focus, upcoming, evening, comingUp];
    const slots = [
      {id:focus.id, row:1, start:0}, {id:upcoming.id, row:1, start:2},
      {id:evening.id, row:48, start:2}, {id:comingUp.id, row:98, start:0},
    ];
    const placements = placeGridCards(cards, 4, 20, 4, slots);
    const layout = {cards, placements, slots, columns:4, track:4, gutter:20};
    const group = {dataset:{reorderPortal:DASHBOARD_PORTAL_ID}};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [310, 310, 260, 260], 900);
    const hover = y => {
      const {edge, placements} = findCardGridDrop(layout, geometry, 0, 800, y);
      return {edge, positions: placements.map(({row, start}) => [row, start])};
    };
    const above = hover(15);
    const below = hover(155);
    const gap = hover(178);
    const swap = hover(80);
    const drop = findCardGridDrop(layout, geometry, 0, 800, 80);
    moveCardGridItem(focus.id, group, drop.placements);
    const saved = state.dashboard.slots[4];
    const result = placeGridCards(cards, 4, 20, 4, saved);
    return {above, swap, below, gap, saved, overlaps:result.some((slot, index) =>
      result.slice(index + 1).some(other => gridCardsOverlap(slot, other)))};
  })())`));
  assert.equal(previews.above.edge, 'before');
  assert.deepEqual(previews.above.positions, [[1, 2], [98, 2], [145, 2], [1, 0]]);
  assert.equal(previews.below.edge, 'after');
  assert.deepEqual(previews.below.positions, [[48, 2], [1, 2], [145, 2], [1, 0]]);
  assert.deepEqual(previews.gap.positions, previews.below.positions);
  assert.equal(previews.swap.edge, 'swap');
  assert.deepEqual(previews.swap.positions, [[1, 2], [1, 0], [98, 2], [48, 0]]);
  assert.deepEqual(previews.saved.map(({row, start}) => [row, start]), [[1, 2], [1, 0], [98, 2], [48, 0]]);
  assert.equal(previews.overlaps, false);
  assert.deepEqual(openHq(hq.storage).state().dashboard.slots[4], previews.saved);
});

test('Appearance previews grid spacing and saves defaults and page overrides in backups', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const id = hq.state().areas[0].id;
  assert.match(hq.view(), /data-grid-spacing="standard"/);
  hq.run(`
    const selector = '.portal-grid[data-reorder-open-slots]';
    const grid = {dataset: {reorderPortal: state.areas[0].id, gridSpacing: 'standard'}};
    const query = document.querySelector;
    const queryAll = document.querySelectorAll;
    document.querySelector = value => value === '#main ' + selector ? grid : query(value);
    document.querySelectorAll = value => value === selector ? [grid] : queryAll(value);
    const appearanceModal = query('#appearance-dialog');
    const settings = appearanceModal.querySelector('form');
    settings.elements = {palette:{value:'forest'}, mode:{value:'light'},
      gridSpacing:{value:'roomy'}, pageGridSpacing:{value:'compact'}};
    openAppearance();
    settings.onchange();
  `);
  assert.equal(hq.run('grid.dataset.gridSpacing'), 'compact');
  assert.equal(hq.state().preferences.gridSpacing, undefined);
  hq.run("appearanceModal.onclose()");
  assert.equal(hq.run('grid.dataset.gridSpacing'), 'standard');
  hq.run("settings.onsubmit({submitter:{value:'apply'}}); render()");
  assert.match(hq.view(), /data-grid-spacing="compact"/);
  const restored = openHq(new Map(), '#' + id);
  await restored.restore(await hq.export());
  assert.equal(restored.state().preferences.gridSpacing, 'roomy');
  assert.deepEqual(restored.state().preferences.gridSpacingOverrides, {[id]: 'compact'});
  assert.match(restored.view(), /data-grid-spacing="compact"/);
  restored.location.hash = '#home';
  restored.run('render()');
  assert.match(restored.view(), /data-grid-spacing="roomy"/);
  hq.run("settings.elements.pageGridSpacing.value = ''; settings.onsubmit({submitter:{value:'apply'}})");
  assert.deepEqual(hq.state().preferences.gridSpacingOverrides, {});
  assert.equal(hq.run('grid.dataset.gridSpacing'), 'roomy');
});

test('wider grid spacing keeps saved card lanes and vertical order', () => {
  const hq = openHq();
  const placements = JSON.parse(hq.run(`JSON.stringify(placeGridCards(
    [{id:'top', height:44}, {id:'next', height:40}], 4, 32, 4,
    [{id:'top', row:1, start:2}, {id:'next', row:15, start:2}]))`));
  assert.deepEqual(placements.map(({row, start}) => [row, start]), [[1, 2], [20, 2]]);
});

test('compact reflow follows saved desktop intent and retains an explicit compact arrangement', () => {
  const hq = openHq();
  const result = JSON.parse(hq.run(`JSON.stringify((() => {
    const cards = [
      {id:'grocery', height:280, half:true, preferredHalf:true},
      {id:'photo', height:90, half:true, preferredHalf:true},
      {id:'note', height:72}, {id:'reminders', height:104}, {id:'gallery', height:150, wide:true},
    ];
    const saved = {4:[
      {id:'grocery', row:1, start:0}, {id:'photo', row:1, start:1}, {id:'reminders', row:1, start:2},
      {id:'note', row:60, start:0}, {id:'gallery', row:90, start:0},
    ]};
    const render = (current, layouts) => {
      const {active} = responsiveGridIntent(current, layouts, 2, false);
      const placements = placeGridCards(current, 4, 16, 2, active);
      return gridReadingOrder(placements).map(({index, placement}) => [current[index].id, placement.width]);
    };
    const phone = cards.map(card => ({...card, half:false}));
    return {
      modes: [390, 480, 623, 624, 660, 734].map(width => cardGridMode(width, 24, 1, 300, 480)),
      compact: render(cards, saved), phone: render(phone, saved),
      grown: render(phone.map(card => ({...card, height:card.height * 3})), saved),
      explicit: render(phone, {...saved, 2:[{id:'note', row:1, start:1}, {id:'reminders', row:2, start:0}]}),
      saved,
    };
  })())`));
  const order = ['grocery', 'photo', 'reminders', 'note', 'gallery'];
  assert.deepEqual(result.modes, ['single', 'compact', 'compact', 'wide', 'wide', 'wide']);
  assert.deepEqual(result.compact, order.map((id, index) => [id, index < 2 ? 1 : 2]));
  assert.deepEqual(result.phone, order.map(id => [id, 2]));
  assert.deepEqual(result.grown, result.phone);
  assert.deepEqual(result.explicit.map(([id]) => id), ['note', 'reminders', 'grocery', 'photo', 'gallery']);
  assert.equal(result.saved[2], undefined);
  assert.equal(result.saved[4][3].row, 60);
});

test('widening either half of a pair pushes its neighbor below and restores the pair on shrink', () => {
  const hq = openHq();
  const result = JSON.parse(hq.run(`JSON.stringify((() => {
    const cards = [{id:'photo', height:80, half:true},
      {id:'grocery', height:132, half:true}, {id:'reminders', height:100}, {id:'note', height:80}];
    const slots = [{id:'photo', row:1, start:0}, {id:'grocery', row:1, start:1},
      {id:'reminders', row:1, start:2}, {id:'note', row:60, start:0}];
    const before = placeGridCards(cards, 4, 24, 4, slots);
    const widened = cards.map(card => ({...card, half:card.id === 'photo'}));
    const after = placeGridCards(widened, 4, 24, 4, slots);
    return {before, after, restored: placeGridCards(cards, 4, 24, 4, slots)};
  })())`));
  const [photo, grocery, reminders, note] = result.after;
  assert.deepEqual([grocery.row, grocery.start, grocery.width], [1, 0, 2]);
  assert.deepEqual([photo.row, photo.start], [grocery.row + grocery.span, 0]);
  assert.ok(note.row > photo.row);
  assert.deepEqual(reminders, result.before[2]);
  assert.deepEqual(result.restored, result.before);
});

test('half-width fallbacks preserve the saved left-to-right order of a pair', () => {
  const hq = openHq();
  const order = JSON.parse(hq.run(`JSON.stringify(gridReadingOrder(placeGridCards(
    [{id:'right', height:100, half:false}, {id:'left', height:100, half:false}], 4, 24, 4,
    [{id:'right', row:1, start:1}, {id:'left', row:1, start:0}])).map(({index}) => index))`));
  assert.deepEqual(order, [1, 0]);
});

test('the grid closes saved gaps and ignores drops that only create a gap', () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const card = {id:'single', height:100};
    state.pinboard.cards = [{id:'single', type:'notes', title:'One', items:[]}];
    const slots = [{id:'single', row:70, start:0}];
    const placements = placeGridCards([card], 4, 24, 4, slots);
    const group = {dataset:{reorderPortal:PINBOARD_ROUTE}};
    const layout = {cards:[card], placements, track:4, gutter:24, columns:4};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [224, 224, 196, 196], 400);
    const drop = findCardGridDrop(layout, geometry, 0, 50, 140);
    moveCardGridItem('single', group, drop?.placements);
  `);
  assert.equal(hq.run('placements[0].row'), 1);
  assert.equal(hq.state().pinboard.slots, undefined);
});

test('Dashboard defaults are draggable and a returning routine yields to a filled slot', async () => {
  const hq = openHq();
  assert.match(hq.view(), /data-reorder-item="dashboard:focus" data-reorder-handle-only data-card-default-column="left"/);
  hq.run(`
    const focus = {id: 'dashboard:focus', height: 100, defaultColumn: 'left'};
    const upcoming = {id: 'dashboard:upcoming', height: 100, defaultColumn: 'left'};
    const routine = {id: dashboardRoutineGridId('practice', 'morning'), height: 100, defaultColumn: 'right', scheduled: true};
    const cards = [focus, routine, upcoming];
    const metrics = {track: 4, gutter: 24, columns: 4};
    const original = placeGridCards(cards, 4, 24, 4, undefined, true);
    const onScreen = [focus, upcoming];
    const {active: slots} = responsiveGridIntent(cards, {}, 4, true);
    const beforeDrop = placeGridCards(onScreen, 4, 24, 4, slots);
    const group = {dataset: {reorderPortal: DASHBOARD_PORTAL_ID}};
    const layout = {cards: onScreen, placements: beforeDrop, slots, ...metrics};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [224, 224, 196, 196], 400);
    const drop = findCardGridDrop(layout, geometry, 1, 600, 50);
    moveCardGridItem(upcoming.id, group, drop.placements);
    const returned = placeGridCards(cards, 4, 24, 4, state.dashboard.slots[4]);
  `);
  assert.deepEqual(JSON.parse(hq.run('JSON.stringify(original.map(({row, start}) => [row, start]))')), [[1, 0], [1, 2], [32, 0]]);
  assert.deepEqual(JSON.parse(hq.run('JSON.stringify(returned.map(({row, start}) => [row, start]))')), [[1, 0], [32, 2], [1, 2]]);
  const saved = hq.state().dashboard.slots['4'];
  assert.equal(saved.at(-1).row, 1);
  assert.match(saved.at(-1).id, /^dashboard:routine:/);
  assert.equal(hq.state().dashboard.slots['2'], undefined);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().dashboard.slots['4'], saved);
});

test('Area slots persist while preserving coordinates for other tabs', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  assert.match(hq.view(), /data-reorder-open-slots/);
  hq.run(`
    const area = state.areas[0];
    const cards = [{id:'routine', height: 200}, {id:'notes', height: 100}];
    const placements = placeGridCards(cards, 4, 24, 4);
    const slots = [{id:'links', row:20, start:2}];
    area.slots = {4: slots};
    const group = {dataset: {reorderPortal: area.id}};
    const layout = {cards, placements, slots, track:4, gutter:24, columns:4};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [224, 224, 196, 196], 400);
    const drop = findCardGridDrop(layout, geometry, 1, 50, 230);
    moveCardGridItem('notes', group, drop.placements);
  `);
  const expected = [
    {id:'routine', row:1, start:0},
    {id:'notes', row:57, start:0},
    {id:'links', row:20, start:2},
  ];
  assert.deepEqual(hq.state().areas[0].slots['4'], expected);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().areas[0].slots['4'], expected);
});

test('link appearance reuses media and preserves compact and grid layouts through backup', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  const image = hq.run("storeHqPreview('data:image/jpeg;base64,AAAA', 'Venue')");
  hq.run("edit('link', undefined, 'links')");
  assert.match(hq.select('#fields').innerHTML, /Image from Media Library/);
  hq.submitEditor({name: 'Events', url: 'https://example.com/private/path', linkIcon: '', linkMedia: image});
  assert.equal(hq.state().areas[0].links[0].visual.mediaId, image);
  assert.match(hq.view(), /link-visual-photo/);
  assert.equal(hq.run(`mediaInUse('${image}')`), true);
  hq.run("state.areas[0].cards.find(card => card.id === 'links').linkLayout = 'grid'; render()");
  assert.match(hq.view(), /link-visual-grid/);
  hq.location.hash = '#around-nyc';
  hq.run("render(); editNycCategory()");
  hq.submitEditor({name: 'Venues', linkLayout: 'grid', linkIcon: '♫', linkMedia: ''});
  assert.equal(hq.state().nycCategories[0].linkLayout, 'grid');
  assert.match(hq.run("linkVisualMarkup(undefined, 'https://example.com/private/path', 'Venue')"), /https:\/\/example\.com\/favicon\.ico/);
  assert.doesNotMatch(hq.run("linkVisualMarkup({hideFavicon: true}, 'https://example.com', 'Venue')"), /<img/);
  const restored = openHq(new Map(), '#' + area);
  await restored.restore(await hq.export());
  assert.equal(restored.state().nycCategories[0].visual.icon, '♫');
  assert.match(restored.view(), /link-visual-grid/);
  assert.equal(restored.state().media.length, 1);
});

test('a task keeps its identity through Focus, search, pinning and completion', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const {id: area} = hq.state().areas[0];
  hq.submitInline({add: 'area-task', area, card: 'tasks'}, 'Practice a scene');
  const [task] = hq.state().areas[0].tasks;
  assert.match(hq.view(), /Practice a scene/);

  hq.run(`
    const area = state.areas[0];
    const list = taskLists(state).find(list => list.areaId === area.id && list.cardId === 'tasks');
    const task = list.items[0];
    toggleTodayTask(todayTaskSource(list, task));
    edit('card-settings', undefined, 'tasks');
  `);
  const pin = hq.select('[data-card-dashboard-pin]');
  pin.dispatch('click', {currentTarget: {...pin, getAttribute: () => 'false'}});
  assert.equal(hq.state().dashboard.cards[0].areaId, area);
  assert.equal(hq.run("matchHqSearchResults(collectHqSearchResults(), 'practice a scene')[0].entry.itemId"), task.id);

  hq.location.hash = '#home';
  hq.run('render()');
  assert.match(hq.view(), /data-dashboard-pin=/);
  assert.match(hq.view(), /Remove from Today’s Focus: Practice a scene/);
  hq.change({toggle: 'area-task', area, card: 'tasks', id: task.id}, true);
  assert.equal(hq.state().areas[0].tasks[0].done, true);
  assert.equal(hq.run('todayPlan().priorities[0].status'), 'done');
  assert.equal(hq.run('dailyEntry(day()).tasks[0].text'), task.text);
  hq.change({toggle: 'area-task', area, card: 'tasks', id: task.id}, false);
  assert.equal(hq.run('todayPlan().priorities[0].status'), 'pending');
  assert.equal(hq.run('dailyEntry(day()).tasks.length'), 0);
});

test('an older workspace migrates without losing its original routine, task or Focus', () => {
  const legacy = {
    version: 1, priorities: [], tasks: [], completions: {},
    focus: {date: '2025-01-15', text: 'Plan the session', cue: '', short: '', status: 'pending'},
    areas: [{
      id: 'audit', name: 'Studio', icon: '○', description: '', notes: 'An older note',
      routine: [{id: 'routine-a', text: 'Warm up'}],
      tasks: [{id: 'task-a', text: 'Choose a scene', done: false}], links: [],
    }],
  };
  const hq = openHq(new Map([[stateKey, JSON.stringify(legacy)]]), '#audit');
  assert.match(hq.view(), /Choose a scene/);
  assert.match(hq.view(), /Warm up/);
  assert.match(hq.view(), /An older note/);
  assert.equal(hq.state().dayHistory['2025-01-15'].plan.priorities[0].text, 'Plan the session');
  assert.equal(hq.run('valid(state)'), true);
});

test('backup restores preferences and photo crops, with failed imports preserving existing data', async () => {
  const source = openHq();
  createArea(source, 'Studio');
  source.run(`
    state.pinboard.cards.push({id: 'photo', type: 'photos', title: 'Photo', photoLayout: 'single', photoWidth: 'half', items: [{
      id: 'sample', title: '', detail: '', image: 'data:image/jpeg;base64,AAAA', url: '',
      photoFrame: {shape: 'square', x: 42, y: 70},
    }]});
    const area = state.areas[0];
    area.cards.push({id: 'pinned-photo', type: 'photos', title: 'Rehearsal', photoLayout: 'single', photoWidth: 'half',
      items: [{id: 'pinned-picture', title: 'Rehearsal', detail: 'Keep this note', url: 'https://example.com/photo', image: 'data:image/jpeg;base64,AAAA'}]});
    area.slots = {4: [{id: 'pinned-photo', row: 12, start: 1}]};
    state.dashboard.cards.push({id: 'pin', type: 'pinned', areaId: area.id, cardId: 'pinned-photo'});
    state.dashboard.slots = {4: [{id: dashboardGridCardId('pin'), row: 4, start: 1}]};
    saveAppearance({palette: 'cafe', mode: 'dark'});
  `);
  const backup = await source.export();
  const dest = openHq();
  createArea(dest, 'Keep this area');
  const original = dest.storage.get(stateKey);
  await dest.restore(backup, {confirm: false});
  await dest.restore('{');
  await dest.restore(backup, {failWrite: true});
  assert.match(dest.select('#toast-message').textContent, /Could not save/);
  assert.equal(dest.storage.get(stateKey), original);
  assert.equal(dest.state().areas[0].name, 'Keep this area');

  await dest.restore(backup);
  assert.equal(dest.select('#toast-message').textContent, 'Backup restored.');
  const migrated = JSON.parse(await dest.export());
  const restoredCard = migrated.data.pinboard.cards[0];
  assert.equal(restoredCard.width, 'half');
  assert.equal(restoredCard.photoLayout, undefined);
  assert.equal(restoredCard.photoWidth, undefined);
  const restoredPhoto = restoredCard.items[0];
  assert.equal(restoredCard.galleryFrame, 'square');
  assert.deepEqual(restoredPhoto.singleCrop, {x: 42, y: 70});
  assert.equal(migrated.data.media[0].id, restoredPhoto.mediaId);
  assert.equal(migrated.data.media[0].image, 'data:image/jpeg;base64,AAAA');
  const [area] = migrated.data.areas;
  const pinned = area.cards.find(card => card.id === 'pinned-photo');
  assert.deepEqual(area.slots[4], [{id: 'pinned-photo', row: 12, start: 1}]);
  assert.deepEqual(migrated.data.dashboard.slots[4], [{id: 'dashboard:card:pin', row: 4, start: 1}]);
  assert.equal(pinned.items[0].detail, 'Keep this note');
  assert.equal(pinned.items[0].url, 'https://example.com/photo');
  assert.equal(pinned.galleryFrame, 'auto');
  assert.match(dest.view(), /data-card-width="half"[^>]*data-dashboard-pin="pin"/);
  assert.match(dest.view(), /data-featured-photo/);
  const startup = openHq(new Map([[stateKey, JSON.stringify(JSON.parse(backup).data)]]));
  assert.deepEqual(startup.state().areas[0].cards.find(card => card.id === pinned.id).items.map(({mediaId, ...item}) => item),
    pinned.items.map(({mediaId, ...item}) => item));
  assert.deepEqual(JSON.parse(await openHq(dest.storage).export()), migrated);
});

test('legacy Profile moves to a normal Area with avatar, pinned photos and linked gallery intact', async () => {
  const source = openHq();
  source.run(`
    const acting = makeArea('stage', 'Acting', '○', '');
    acting.cards = [{id:'alias', title:'Gallery', type:'photos', sharedPhotoId:'gallery', items:[]}];
    state.areas.push(acting);
    state.profile.cards = [
      makePortalCard('photos', 'Life', [
        {id:'picture', title:'Weekend', detail:'', url:'', image:'data:image/jpeg;base64,AAAA'},
      ]),
      makePortalCard('facts', 'Wardrobe', [{id:'fit', title:'Jeans', detail:'34 × 36'}]),
      {...makePortalCard('moments', 'Lately', [
        {id:'first', date:'2026-11-30', title:'Scene study', detail:'Try it again'},
        {id:'second', date:'2026-11-29', title:'Climbed', detail:''},
      ]), note:'November'},
    ];
    state.profile.cards[0].id = 'gallery';
    state.profile.avatar = {cardId:'gallery', photoId:'picture', x:44, y:70, zoom:160};
    state.dashboard.cards.push({id:'pin', type:'pinned', areaId:PROFILE_ROUTE, cardId:'gallery'});
  `);
  const restored = openHq();
  await restored.restore(await source.export());
  const {profile, media, areas, dashboard} = restored.state();
  assert.deepEqual(profile.cards, []);
  const personal = areas.find(area => area.id === profile.areaId);
  assert.equal(personal.name, 'Personal');
  assert.deepEqual(personal.cards.slice(1).map(({type, title, note, items}) => ({type, title, note, items})), [
    {type:'notes', title:'Wardrobe', note:'Jeans\n34 × 36', items:[]},
    {type:'notes', title:'Lately', note:'November\n\n2026-11-30 · Scene study\nTry it again\n\n2026-11-29 · Climbed', items:[]},
  ]);
  assert.equal(media.length, 1);
  assert.deepEqual(profile.avatar, {mediaId:media[0].id, x:44, y:70, zoom:160});
  assert.equal(dashboard.cards[0].areaId, personal.id);
  assert.doesNotMatch(restored.view(), /dashboard-photos/);
  assert.match(restored.view(), /data-dashboard-pin="pin"/);
  assert.equal(restored.run("photoPreview(portalCardItems(state.areas[0], state.areas[0].cards[0])[0])"), media[0].image);
  restored.location.hash = '#profile';
  restored.run('render()');
  assert.match(restored.view(), /34 × 36/);
  assert.match(restored.view(), /Media Library/);
  const reloaded = openHq(restored.storage);
  assert.equal(reloaded.state().areas.length, 2);
  assert.equal(reloaded.run("mediaInUse(state.profile.avatar.mediaId)"), true);

  restored.location.hash = '#pinboard';
  restored.run("render(); edit('new-card')");
  restored.submitEditor({cardType: 'photos', cardTitle: '', cardWidth: 'half'});
  restored.clickButton({edit: 'profile-item', card: restored.state().pinboard.cards[0].id});
  assert.match(restored.select('#fields').innerHTML, /Choose from Media Library/);
  restored.select('[name="mediaPhoto"]').dispatch('change', {target: {value: media[0].id}});
  restored.submitEditor({itemTitle: '', itemDetail: '', itemURL: '', photoX: '30', photoY: '80'});
  const next = restored.state();
  assert.equal(next.pinboard.cards[0].items[0].mediaId, media[0].id);
  assert.equal(next.media.length, 1);
  assert.match(restored.view(), /data-photo-frame="original"/);
});

test('Focus can find an existing task or create one directly in a chosen source card', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  hq.location.hash = '#home';
  hq.clickButton({edit: 'today-task'});
  assert.match(hq.select('#fields').innerHTML, /No open tasks to add/);
  hq.select('[name="todayTaskSearch"]').value = 'Open the script';
  hq.select('[data-create-focus-task]').dispatch('click');
  assert.match(hq.select('#fields').innerHTML, /value="Open the script"/);
  assert.match(hq.select('#fields').innerHTML, /Studio · Next actions/);
  assert.match(hq.select('#fields').innerHTML, /Dashboard · Tasks/);
  hq.submitEditor({taskText: 'Open the script', taskList: JSON.stringify(['area-task', area, 'tasks'])});
  const task = hq.state().areas[0].tasks[0];
  assert.equal(task.text, 'Open the script');
  assert.equal(hq.run('todayPlan().priorities[0].source.id'), task.id);
  assert.deepEqual(hq.state().dashboard.cards, []);

  hq.submitInline({add: 'area-task', area, card: 'tasks'}, 'Mark the beats');
  hq.clickButton({edit: 'today-task'});
  assert.match(hq.select('#fields').innerHTML, /Mark the beats/);
  assert.match(hq.select('#fields').innerHTML, /No matching tasks/);
  hq.submitEditor({}, {dataset: {todayChoice: '0'}});
  assert.equal(hq.state().areas[0].tasks.length, 2);
  assert.equal(hq.run('todayPlan().priorities.length'), 2);
});

test('Focus creates a Dashboard Tasks card only when its default destination is needed', () => {
  const hq = openHq();
  for (const [index, text] of ['Practice', 'Read'].entries()) {
    hq.run('createTodayTask()');
    const existing = hq.state().dashboard.cards[0];
    const taskList = existing ? JSON.stringify(['area-task', '#home', existing.id]) : '';
    hq.submitEditor({taskText: text, taskList});
    assert.equal(hq.state().dashboard.cards.length, 1);
    const [card] = hq.state().dashboard.cards;
    assert.equal(card.items[index].text, text);
    assert.equal(hq.run(`todayPlan().priorities[${index}].source.card`), card.id);
  }
  assert.equal(openHq(hq.storage).state().dashboard.cards[0].items.length, 2);
});

test('deleting from task details can restore the original metadata, position, and Focus link', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  for (const text of ['First', 'Second', 'Third']) hq.submitInline({add: 'area-task', area, card: 'tasks'}, text);
  hq.run(`
    const list = taskLists(state).find(list => list.areaId === state.areas[0].id && list.cardId === 'tasks');
    Object.assign(list.items[1], {notes: 'Review cues', dueDate: '2026-12-21'});
    addTodayTask(todayTaskSource(list, list.items[0]));
    addTodayTask(todayTaskSource(list, list.items[1]));
    save();
  `);
  const original = hq.state();
  const {id} = original.areas[0].tasks[1];
  hq.run(`editTaskDate('area-task', ${JSON.stringify(area)}, 'tasks', ${JSON.stringify(id)})`);
  assert.match(hq.select('#edit-secondary-action').innerHTML, /Delete task/);
  hq.select('[data-delete-edited-task]').dispatch('click');
  assert.equal(hq.select('#toast-undo').hidden, false);
  assert.equal(hq.state().areas[0].tasks.length, 2);
  assert.equal(hq.run('todayPlan().priorities.length'), 1);
  hq.select('#toast-undo').onclick();
  assert.equal(hq.select('#toast-undo').hidden, true);
  assert.equal(hq.select('#toast-message').textContent, 'Task restored.');
  assert.deepEqual(hq.state(), original);
  assert.deepEqual(JSON.parse(hq.storage.get(stateKey)), original);
});

test('past and current Focus follow a task through card and Area moves, including ID collisions', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    createTodayTask();
    onEdit({taskText: {value: 'Original title'}, taskList: {value: ''}});
    const dashboardCard = state.dashboard.cards[0];
    const movedTask = dashboardCard.items[0];
    const destinationArea = state.areas[0];
    destinationArea.cards.push({...makePortalCard('tasks', 'Same card ID'), id: dashboardCard.id});
    const retainedTask = {id: movedTask.id, text: 'Different task', done: false};
    const targetCard = makePortalCard('tasks', 'Destination', [retainedTask]);
    destinationArea.cards.push(targetCard);
    const yesterday = localDateOffset(day(), -1);
    dailyEntry(yesterday).plan = structuredClone(todayPlan());
    setTaskDone('area-task', DASHBOARD_PORTAL_ID, dashboardCard.id, movedTask, true);

    moveDashboardCard(dashboardCard, destinationArea);
    moveAreaTask(destinationArea.id, dashboardCard.id, targetCard.id, movedTask.id);
    movedTask.text = 'Updated title';
    save();
  `);
  assert.equal(hq.run('resolveTodayTask(todayPlan(yesterday).priorities[0].source).task === movedTask'), true);
  assert.equal(hq.run('resolveTodayTask(todayPlan().priorities[0].source).task === movedTask'), true);
  assert.equal(hq.run('movedTask.id === retainedTask.id'), false);
  assert.equal(hq.run('todayPlan(yesterday).priorities[0].status'), 'pending');
  assert.equal(hq.run('todayPlan(yesterday).priorities[0].text'), 'Original title');
  assert.equal(hq.run('setTodayPriority(todayPlan().priorities[0].id, false)'), true);
  assert.equal(hq.run('dailyEntry(day()).tasks.length'), 0);
  assert.equal(hq.run('movedTask.done'), false);
  hq.run('save(); historyDate = yesterday; renderDailyHistory()');
  assert.match(hq.select('[data-history-content]').innerHTML, /Open task: Original title/);
  assert.doesNotMatch(hq.select('[data-history-content]').innerHTML, /Updated title/);

  const historicId = hq.run('todayPlan(yesterday).priorities[0].id');
  const historyButton = {dataset: {historyTask: historicId}};
  hq.select('#daily-history-dialog').dispatch('click', {target: {closest: () => historyButton}});
  assert.match(hq.select('#fields').innerHTML, /value="Updated title"/);

  const restored = openHq();
  await restored.restore(await openHq(hq.storage).export());
  assert.equal(restored.run('resolveTodayTask(todayPlan(localDateOffset(day(), -1)).priorities[0].source).task.text'), 'Updated title');
  restored.run(`
    const historic = todayPlan(localDateOffset(day(), -1)).priorities[0];
    const {list, task} = resolveTodayTask(historic.source);
    list.items.splice(list.items.indexOf(task), 1);
  `);
  assert.equal(restored.run('resolveTodayTask(historic.source)'), undefined);
});

test('legacy Focus reconnects an identifiable moved Dashboard task and preserves ambiguous snapshots', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    area.cards.push(
      {id: 'moved-card', type: 'tasks', title: 'Moved', items: [{id: 'original-task', text: 'Original', done: false}]},
      {id: 'other-card', type: 'tasks', title: 'Other', items: [{id: 'duplicate-task', text: 'First match', done: false}]},
      {id: 'third-card', type: 'tasks', title: 'Third', items: [{id: 'duplicate-task', text: 'Second match', done: false}]},
    );
    const plan = getTodayPlan('2025-01-15');
    plan.priorities.push(
      {id: 'previous-focus', text: 'Original snapshot', area: 'Dashboard', status: 'done',
        source: {type: 'area-task', area: DASHBOARD_PORTAL_ID, card: 'moved-card', id: 'original-task'}},
      {id: 'ambiguous-focus', text: 'Ambiguous snapshot', area: 'Studio', status: 'pending',
        source: {type: 'area-task', area: area.id, card: 'removed-card', id: 'duplicate-task'}},
    );
    save();
  `);
  const reopened = openHq(hq.storage);
  const [linked, ambiguous] = reopened.state().dayHistory['2025-01-15'].plan.priorities;
  assert.ok(linked.source.taskKey);
  assert.equal(linked.area, 'Dashboard');
  assert.equal(linked.status, 'done');
  assert.equal(reopened.run("resolveTodayTask(todayPlan('2025-01-15').priorities[0].source).task.text"), 'Original');
  assert.equal(ambiguous.source.taskKey, undefined);
  reopened.run("historyDate = '2025-01-15'; renderDailyHistory()");
  assert.match(reopened.select('[data-history-content]').innerHTML, /<span>Ambiguous snapshot<\/span>/);
  assert.equal(openHq(reopened.storage).state().dayHistory['2025-01-15'].plan.priorities[0].source.taskKey, linked.source.taskKey);
});

test('empty Coming up shows the default range and follows saved filter changes', () => {
  const hq = openHq();
  assert.match(hq.view(), /Nothing in the next 7 days\./);
  assert.match(hq.view(), /id="dashboard-upcoming-settings"/);

  hq.clickButton({edit: 'dashboard-upcoming'});
  hq.changeUpcoming({tasks: [], nyc: []}, '14');
  assert.match(hq.view(), /Nothing in the next 14 days\./);
  const reopened = openHq(hq.storage);
  assert.match(reopened.view(), /Nothing in the next 14 days\./);
  assert.doesNotMatch(reopened.view(), /data-roundup-kind=/);
});

test('Upcoming combines selected areas and preserves a saved single-list scope', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  hq.run(`
    const studio = state.areas[0];
    const thisWeek = localDateOffset(day(), 2);
    const later = localDateOffset(day(), 9);
    studio.tasks.push(
      {id: 'next', text: 'Read the play', done: false, dueDate: thisWeek},
      {id: 'later', text: 'Record a tape', done: false, dueDate: later},
    );
    studio.cards.push(makePortalCard('tasks', 'Others', [{id: 'else', text: 'Other task', dueDate: thisWeek}]));
    for (const [id, name, text] of [['workshop', 'Workshop', 'Invite a reader'], ['home', 'Home', 'Set the table']]) {
      const other = makeArea(id, name, '○', '');
      other.cards = [makePortalCard('tasks', 'Tasks', [{id: text, text, dueDate: thisWeek}])];
      state.areas.push(other);
    }
  `);
  hq.clickButton({edit: 'new-card'});
  assert.match(hq.select('#fields').innerHTML, /value="upcoming">Upcoming/);
  assert.match(hq.select('#fields').innerHTML, /aria-label="Tasks scope"[\s\S]*This area[\s\S]*Workshop/);
  hq.submitEditor({cardType: 'upcoming', cardTitle: 'Rehearsal dates', upcomingDays: '7',
    upcomingSources: JSON.stringify({tasks: [[area], ['workshop']], nyc: null})});
  const markup = () => hq.run("portalCardMarkup(state.areas[0], state.areas[0].id, state.areas[0].cards.at(-1))");
  assert.match(markup(), /Read the play/);
  assert.match(markup(), /Other task/);
  assert.match(markup(), /Invite a reader/);
  assert.doesNotMatch(markup(), /Record a tape|Set the table/);
  hq.run(`
    const upcoming = state.areas[0].cards.at(-1).upcoming;
    delete upcoming.taskScopes;
    upcoming.taskScope = [state.areas[0].id, 'tasks', 'area-task'];
  `);
  hq.run("editPortalCard(state.areas[0], state.areas[0].cards.at(-1), state.areas[0].id)");
  assert.match(hq.select('#fields').innerHTML, / checked> Next actions/);
  assert.doesNotMatch(markup(), /Other task/);
  hq.change({toggle: 'area-task', area, card: 'tasks', id: 'next'}, true);
  assert.equal(hq.state().areas[0].tasks[0].done, true);
  assert.match(markup(), /Nothing in the next 7 days\./);
  assert.equal(hq.run('valid(state)'), true);
});

test('Coming up edits a People reminder title inline and saves it to the person', () => {
  const hq = openHq();
  hq.run(`
    const relationships = makeArea(RELATIONSHIPS_ID, 'Relationships', '○', '');
    relationships.cards = [];
    const reminder = {id: 'catch-up', text: 'Catch up', dueDate: day()};
    relationships.people = [{id: 'friend', name: 'Friend', cards: makePersonCards('', [reminder]), obsidian: ''}];
    state.areas.push(relationships);
    render();
  `);
  assert.match(hq.view(), /data-inline-task-row[\s\S]*?aria-label="Edit title of Catch up"/);
  assert.match(hq.view(), /data-inline-task-details\s+aria-label="Task details for Catch up"/);
  hq.run(`
    const list = personTaskLists(state)[0];
    const reminderRow = {dataset: {taskRow: list.type, area: list.areaId, card: list.cardId, id: reminder.id}};
    const reminderEditor = {dataset: {taskField: 'text'}, closest: () => reminderRow, setAttribute() {}, removeAttribute() {}};
    const reminderInput = {hidden: true, dataset: {}, closest: () => null, focus() {}, setSelectionRange() {}};
    const reminderButton = {parentElement: reminderEditor, nextElementSibling: reminderInput, isConnected: true, focus() {},
      closest: selector => selector === '[data-edit-task-text]' ? reminderButton : null};
    document.dispatch('click', {target: reminderButton});
  `);
  assert.equal(hq.run('reminderInput.hidden'), false);
  assert.equal(hq.run('reminderInput.value'), 'Catch up');
  hq.run("reminderInput.value = 'Ask about the trip'; document.dispatch('keydown', {target: reminderInput, key: 'Enter'})");
  assert.equal(hq.run('reminderInput.hidden'), true);
  assert.equal(openHq(hq.storage).run('personTaskLists(state)[0].items[0].text'), 'Ask about the trip');
});

test('Around NYC uses the shared link editor and preselects the add location', () => {
  const hq = openHq(new Map(), '#around-nyc');
  hq.run("state.nycCategories.push({id: 'stage', name: 'Stage'}); render();");
  const editor = hq.select('#editor');
  const fields = () => hq.select('#fields').innerHTML;
  hq.clickButton({edit: 'nyc'});
  assert.equal(editor.open, true);
  assert.equal(hq.select('#edit-title').textContent, 'Add link');
  assert.match(fields(), /name="url"[^>]* autofocus/);
  assert.match(fields(), /<option value="unsorted" selected>Unsorted<\/option>/);
  assert.match(fields(), /<details class="editor-disclosure">\s*<summary>Details<\/summary>/);
  assert.match(fields(), /<details class="editor-disclosure">\s*<summary>Schedule<\/summary>/);
  editor.close();
  assert.equal(hq.state().nyc.length, 0);

  hq.clickButton({edit: 'nyc', card: 'stage'});
  assert.match(fields(), /<option value="stage" selected>Stage<\/option>/);
  hq.submitEditor({url: 'example.org/venue', title: '', section: 'stage', note: 'Check the lineup',
    neighborhood: '', tags: '', nearby: false, free: false, dropIn: false});
  assert.equal(editor.open, false);
  const [saved] = openHq(hq.storage).state().nyc;
  assert.deepEqual([saved.url, saved.name, saved.section, saved.note],
    ['https://example.org/venue', 'example.org', 'stage', 'Check the lineup']);
});

test('Around NYC categories and Dashboard filters work independently and survive backup restore', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const studio = state.areas[0];
    const date = localDateOffset(day(), 5);
    const [, month, birthday] = date.split('-').map(Number);
    const relationships = makeArea(RELATIONSHIPS_ID, 'Relationships', '○', '');
    relationships.cards = [];
    relationships.people = [{id: 'friend', name: 'Upcoming birthday', obsidian: '', cards: [], birthday: {month, day: birthday}}];
    state.areas.push(relationships);
    state.nycCategories.push({id: 'stage', name: 'Stage'}, {id: 'music', name: 'Music'});
    const entry = (id, name, section, schedules) => ({id, name, section, schedules,
      url: 'https://example.com/', note: '', neighborhood: '', tags: '', flags: []});
    const pattern = {repeat: 'weekly', days: [0, 1, 2, 3, 4, 5, 6], time: '10:30'};
    state.nyc.push(
      entry('tickets', 'Theater', 'stage', [{...pattern, label: 'Ticket lottery', url: 'https://example.com/register'}]),
      entry('music', 'Free concert', 'music', [pattern]),
    );
    const view = makePortalCard('upcoming', 'Ticket opportunities');
    view.upcoming = {kinds: ['nyc'], days: 2, taskScope: [], nycCategory: 'stage'};
    studio.cards.push(view);
    state.dashboard.upcoming = {...defaultUpcomingSettings(DASHBOARD_PORTAL_ID), kinds: ['birthdays', 'nyc']};
    location.hash = '#home';
    render();
  `);
  assert.match(hq.view(), /Ticket lottery|Upcoming birthday/);
  hq.clickButton({edit: 'dashboard-upcoming'});
  assert.doesNotMatch(hq.select('#fields').innerHTML, /Birthdays|Routine steps/);
  hq.select('[name="upcomingSources"]').value = JSON.stringify({tasks: null, nyc: []});
  const lastSource = {dataset: {upcomingSourceKind: 'nyc'}};
  const removeSource = {closest: () => lastSource};
  hq.select('[data-upcoming-source-picker]').dispatch('click', {target: {closest: () => removeSource}});
  assert.match(hq.select('[data-upcoming-error]').textContent, /Add another source/);
  assert.match(hq.view(), /Upcoming birthday/);
  hq.changeUpcoming({tasks: null, nyc: ['stage']});
  assert.match(hq.view(), /Ticket lottery/);
  assert.doesNotMatch(hq.view(), /Upcoming birthday|Free concert/);
  hq.clickButton({edit: 'dashboard-upcoming'});
  hq.changeUpcoming({tasks: null, nyc: ['stage', 'music']});
  assert.match(hq.view(), /Free concert/);
  assert.match(hq.view(), /Ticket lottery/);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.match(restored.view(), /Ticket lottery/);
  assert.match(restored.view(), /Free concert/);
  assert.doesNotMatch(restored.view(), /Upcoming birthday/);
  restored.location.hash = '#' + restored.state().areas[0].id;
  restored.run('render()');
  assert.match(restored.view(), /Ticket lottery/);
  assert.match(restored.view(), /https:\/\/example.com\/register/);
  assert.doesNotMatch(restored.view(), /Free concert/);
});

test('NYC event rows link to Google Calendar drafts using the occurrence time and source', () => {
  const hq = openHq();
  hq.run(`
    const fixtureEvent = (date, schedule) => ({
      date: new Date(date + 'T00:00:00Z'), offset: 0, schedule,
      entry: {name: 'Venue', url: 'https://example.com/', note: 'Private note'},
    });
  `);
  const urlFor = (date, schedule) => hq.run(`nycCalendarDraft(fixtureEvent(${JSON.stringify(date)}, ${JSON.stringify(schedule)}))`);
  const summer = new URL(urlFor('2026-07-09', {
    time: '14:00', endTime: '15:30', label: 'Music & conversation', url: 'https://example.com/tickets?source=a&show=b',
  }));
  assert.equal(summer.origin + summer.pathname, 'https://calendar.google.com/calendar/r/eventedit');
  assert.equal(summer.searchParams.get('action'), 'TEMPLATE');
  assert.equal(summer.searchParams.get('dates'), '20260709T180000Z/20260709T193000Z');
  assert.equal(summer.searchParams.get('stz'), 'America/New_York');
  assert.equal(summer.searchParams.get('etz'), 'America/New_York');
  assert.equal(summer.searchParams.get('text'), 'Music & conversation');
  assert.equal(summer.searchParams.get('details'), 'Source: https://example.com/tickets?source=a&show=b');

  const winter = new URL(urlFor('2026-12-31', {time: '23:35'}));
  assert.equal(winter.searchParams.get('dates'), '20270101T043500Z/20270101T053500Z');
  assert.match(winter.searchParams.get('details'), /draft uses one hour/);
  const allDay = new URL(urlFor('2026-12-31', {}));
  assert.equal(allDay.searchParams.get('dates'), '20261231/20270101');
  assert.match(allDay.searchParams.get('details'), /all-day draft/);

  const spring = new URL(urlFor('2026-03-08', {time: '01:30', endTime: '03:30'}));
  assert.equal(spring.searchParams.get('dates'), '20260308T063000Z/20260308T073000Z');
  assert.equal(urlFor('2026-03-08', {time: '02:30'}), undefined);
  const fall = new URL(urlFor('2026-11-01', {time: '01:30'}));
  assert.equal(fall.searchParams.get('dates'), '20261101T053000Z/20261101T063000Z');

  const row = hq.run("renderNycUpcomingList([fixtureEvent('2026-12-31', {label: 'Doors & music', time: '20:30'})])");
  assert.match(row, /class="nyc-upcoming-link" href="https:\/\/example.com\//);
  assert.match(row, /class="nyc-calendar-link" href="https:\/\/calendar.google.com\/calendar\/r\/eventedit/);
  assert.match(row, /aria-label="Add to calendar for Doors &amp; music">Add to calendar<\/a>/);
  assert.doesNotMatch(row, /nyc-upcoming-arrow|nyc-calendar-icon/);
});

test('Dashboard and Area use the same collapsed chronological event list', () => {
  const hq = openHq();
  hq.run(`
    state.nyc = [{
      id: 'series', name: 'Local theater', url: 'https://example.com/', section: 'unsorted', flags: [],
      schedules: [
        {repeat: 'weekly', days: [2, 3], label: 'Play reading', time: '17:00'},
        {repeat: 'weekly', days: [4], label: 'Open rehearsal', time: '18:00'},
        {repeat: 'weekly', days: [5], label: 'Matinee', time: '14:00'},
      ],
    }];
    const eventConfig = {kinds: ['nyc'], days: 7, taskScope: [], nycCategory: ''};
    const eventNow = new Date('2026-12-01T15:00:00Z');
  `);
  const markup = hq.run('renderUpcomingSections(eventConfig, {hideFocused: true, now: eventNow})');
  assert.match(markup, /<details class="roundup-disclosure" data-roundup-kind="nyc">/);
  assert.match(markup, /<strong>Around NYC<\/strong><small>· 5<\/small>/);
  assert.match(markup, /aria-label="Add to Google Calendar for Play reading">\+ Calendar<\/a>/);
  assert.deepEqual([...markup.matchAll(/class="nyc-upcoming-name">([^\n]+)/g)].map(match => match[1]),
    ['Play reading', 'Play reading', 'Open rehearsal', 'Matinee', 'Play reading']);
  const beforeSave = hq.run('renderDashboardRoundup(eventNow)');
  hq.clickButton({edit: 'dashboard-upcoming'});
  assert.match(hq.select('#fields').innerHTML, /name="upcomingDays" value="7" aria-label="7 days" checked/);
  hq.changeUpcoming({tasks: [], nyc: []});
  assert.equal(hq.run('renderDashboardRoundup(eventNow)'), beforeSave);
  const area = hq.run('renderUpcomingSections(eventConfig, {now: eventNow})');
  assert.equal(area, markup);
});

test('Dashboard shows all scoped tasks in one disclosure that starts open', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  for (const text of ['Send the tape', 'Check the script', 'Review next month']) {
    hq.submitInline({add: 'area-task', area, card: 'tasks'}, text);
  }
  hq.run(`
    state.areas[0].tasks[0].dueDate = '2026-12-04';
    state.areas[0].tasks[1].dueDate = '2026-12-01';
    state.areas[0].tasks[2].dueDate = '2026-12-20';
  `);
  const render = () => hq.run(`
    renderUpcomingSections(defaultUpcomingSettings(DASHBOARD_PORTAL_ID),
      {hideFocused: true, viewKey: 'dashboard', now: new Date('2026-12-01T15:00:00Z')})
  `);
  const markup = render();
  assert.match(markup, /<details class="roundup-disclosure" data-roundup-kind="tasks" open>/);
  assert.match(markup, /<summary><strong>Tasks<\/strong><small>· 2<\/small><\/summary>/);
  assert.match(markup, /Check the script[\s\S]*Send the tape/);
  assert.doesNotMatch(markup, /Review next month|Later/);
  assert.match(markup, /class="task-row-actions">\s*<button[^>]*focus-pick-compact/);
  assert.match(markup, /class="task-row-meta"[\s\S]*data-urgency="today"/);
  assert.doesNotMatch(markup, /data-task-date-trigger/);
  hq.run(`
    const queryAll = document.querySelectorAll;
    document.querySelectorAll = selector => selector === '[data-upcoming-view]' ? [
      {dataset: {upcomingView: 'another-card'}, querySelector: () => ({open: true})},
      {dataset: {upcomingView: 'dashboard'}, querySelector: () => ({open: false})},
    ] : queryAll(selector);
  `);
  assert.match(render(), /<details class="roundup-disclosure" data-roundup-kind="tasks">/);
  assert.match(hq.run(`
    renderUpcomingSections(defaultUpcomingSettings(DASHBOARD_PORTAL_ID),
      {viewKey: 'another-card', now: new Date('2026-12-01T15:00:00Z')})
  `), /<details class="roundup-disclosure" data-roundup-kind="tasks" open>/);
});

test('a repeating task has its own dated completion in Focus, Upcoming, and History', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const area = hq.state().areas[0].id;
  for (const text of ['Warm up', 'Send the tape']) hq.submitInline({add: 'area-task', area, card: 'tasks'}, text);
  hq.run(`
    const area = state.areas[0];
    const repeating = area.tasks[0];
    const once = area.tasks[1];
    const today = day();
    const tomorrow = localDateOffset(today, 1);
    editTaskDate('area-task', area.id, 'tasks', repeating.id);
  `);
  assert.match(hq.select('#fields').innerHTML, /value="once" selected/);
  hq.submitEditor({taskText: 'Warm up', taskNotes: 'Voice', actionRepeat: 'daily', dueDate: '', taskMusic: ''});
  assert.equal(hq.state().areas[0].tasks[0].schedule.repeat, 'daily');
  hq.run(`
    addTodayTask({type: 'area-task', area: area.id, card: 'tasks', id: repeating.id});
    const chosen = todayPlan().priorities[0];
  `);
  assert.equal(hq.run('chosen.source.occurrence'), hq.run('today'));
  assert.equal(hq.run('setTodayPriority(chosen.id, true)'), true);
  assert.equal(hq.run('actionDone(repeating, "area-task", area.id, "tasks", today)'), true);
  assert.equal(hq.run('actionDone(repeating, "area-task", area.id, "tasks", tomorrow)'), false);
  assert.equal(hq.run('todayPlan().priorities[0].status'), 'done');
  assert.equal(hq.run('dailyEntry(today).tasks[0].text'), 'Warm up');
  assert.equal(hq.run('nextActionDate(repeating, "area-task", area.id, "tasks", today, tomorrow)'), hq.run('tomorrow'));
  const upcoming = hq.run('renderUpcomingSections(defaultUpcomingSettings(DASHBOARD_PORTAL_ID), {hideFocused: true})');
  assert.match(upcoming, /Warm up/);
  assert.doesNotMatch(upcoming, /aria-label="Complete Warm up"/);
  assert.doesNotMatch(hq.run('renderDashboardRoundup(new Date(), true)'), /Warm up/);
  assert.match(upcoming, /Due tomorrow/);
  hq.run(`
    const other = makePortalCard('tasks', 'Moved');
    area.cards.push(other);
    moveAreaTask(area.id, 'tasks', other.id, repeating.id);
    save();
  `);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.run('priorityStatus(todayPlan().priorities[0], resolveTodayTask(todayPlan().priorities[0].source))'), 'done');
  assert.equal(restored.run('setTodayPriority(todayPlan().priorities[0].id, false)'), true);
  assert.equal(restored.run('dailyEntry(day()).tasks.length'), 0);
});

test('Dashboard daily repeats clear on completion and reload, with previews in a custom Upcoming card', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    const daily = appendTask(area.tasks, 'Practice Spanish');
    daily.schedule = {repeat: 'daily'};
    const everyWeekday = appendTask(area.tasks, 'Warm up daily');
    everyWeekday.schedule = {repeat: 'weekly', days: [0, 1, 2, 3, 4, 5, 6]};
    const weekly = appendTask(area.tasks, 'Send the weekly update');
    weekly.schedule = {repeat: 'weekly', days: [new Date(day() + 'T12:00:00Z').getUTCDay()]};
    const overdue = appendTask(area.tasks, 'Send the overdue invoice');
    overdue.dueDate = localDateOffset(day(), -1);
    const today = day();
    const tomorrow = localDateOffset(today, 1);
    render();
  `);
  for (const task of ['daily', 'everyWeekday', 'weekly']) {
    const id = hq.run(task + '.id');
    assert.match(hq.run('renderDashboardRoundup(new Date())'), new RegExp('data-id="' + id + '" data-action-date='));
    hq.change({toggle: 'area-task', area: hq.state().areas[0].id, card: 'tasks', id,
      actionDate: hq.run('today')}, true);
  }
  const restored = openHq(hq.storage);
  const dashboard = restored.run('renderDashboardRoundup(new Date())');
  assert.doesNotMatch(dashboard, /Practice Spanish|Warm up daily|Complete Send the weekly update/);
  assert.match(dashboard, /Send the weekly update/);
  assert.match(dashboard, /aria-label="Complete Send the overdue invoice"/);
  assert.equal(restored.run('dailyEntry(day()).tasks.length'), 3);
  const nextDay = restored.run("renderDashboardRoundup(new Date(localDateOffset(day(), 1) + 'T12:00:00'))");
  assert.match(nextDay, /aria-label="Complete Practice Spanish"/);
  assert.match(nextDay, /aria-label="Complete Warm up daily"/);
  const custom = restored.run(`renderUpcomingSections({kinds:['tasks'], days:7, taskScopes:[]})`);
  assert.match(custom, /Practice Spanish/);
  assert.doesNotMatch(custom, /aria-label="Complete Practice Spanish"/);
});

test('monthly recurrence supports calendar dates, weekday ordinals, bounds, and a longer Upcoming horizon', async () => {
  const hq = openHq();
  createArea(hq, 'Money');
  const area = hq.state().areas[0].id;
  hq.submitInline({add: 'area-task', area, card: 'tasks'}, 'Review the budget');
  hq.run("editTaskDate('area-task', state.areas[0].id, 'tasks', state.areas[0].tasks[0].id)");
  hq.submitEditor({taskText: 'Review the budget', taskNotes: '', taskMusic: '', dueDate: '',
    actionRepeat: 'monthly', actionMonthPattern: 'date', actionMonthDay: 'last',
    actionSince: '2028-02-01', actionUntil: '2028-03-31'});
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().areas[0].tasks[0].schedule,
    {repeat: 'monthly', monthDay: 'last', since: '2028-02-01', until: '2028-03-31'});
  restored.run(`
    const config = {kinds: ['tasks'], days: 30, taskScopes: []};
    const now = new Date(2028, 1, 10, 12);
    const item = state.areas[0].tasks[0];
    const areaId = state.areas[0].id;
  `);
  assert.match(restored.run('renderUpcomingSections(config, {now})'), /Review the budget[\s\S]*Feb 29/);
  assert.doesNotMatch(restored.run('renderUpcomingSections({...config, days: 7}, {now})'), /Review the budget/);
  assert.equal(restored.run("actionOccurs(item, 'area-task', '2028-01-31')"), false);
  assert.equal(restored.run("actionOccurs(item, 'area-task', '2028-03-31')"), true);
  assert.equal(restored.run("actionOccurs(item, 'area-task', '2028-04-30')"), false);
  assert.equal(restored.run("recurrenceOccurs({repeat: 'monthly', monthDay: 31}, '2028-02-29')"), false);
  assert.equal(restored.run("recurrenceOccurs({repeat: 'monthly', days: [0], week: 5}, '2028-02-27')"), false);
  assert.equal(restored.run("recurrenceOccurs({repeat: 'monthly', days: [0], week: 5}, '2028-04-30')"), true);
  assert.equal(restored.run("setTaskDone('area-task', areaId, 'tasks', item, true, '2028-02-29')"), true);
  assert.equal(restored.run("nextActionDate(item, 'area-task', areaId, 'tasks', '2028-02-29', '2028-03-31')"), '2028-03-31');
  assert.equal(restored.run("dailyEntry('2028-02-29').tasks[0].text"), 'Review the budget');
});

test('a Routine can mix legacy daily steps, one-time actions, and selected weekdays', () => {
  const hq = openHq();
  createArea(hq, 'Practice');
  const area = hq.state().areas[0].id;
  for (const text of ['Legacy daily', 'One-time prep', 'Weekly class']) hq.submitInline({add: 'routine', area, card: 'routine'}, text);
  hq.run(`
    const area = state.areas[0];
    const [legacy, once, weekly] = area.routine;
    const today = day();
    const tomorrow = localDateOffset(today, 1);
    const selectedDay = new Date(tomorrow + 'T12:00:00Z').getUTCDay();
    editTaskDate('routine', area.id, 'routine', once.id);
  `);
  assert.match(hq.select('#fields').innerHTML, /value="daily" selected/);
  assert.match(hq.select('#fields').innerHTML, /data-add-task-link/);
  hq.submitEditor({taskText: 'One-time prep', taskNotes: '', actionRepeat: 'once', dueDate: '', taskMusic: ''});
  hq.run('editTaskDate("routine", area.id, "routine", weekly.id)');
  const selectedDay = hq.run('selectedDay');
  const weekdays = Object.fromEntries(Array.from({length: 7}, (_, day) => ['actionDay' + day, day === selectedDay]));
  hq.submitEditor({taskText: 'Weekly class', taskNotes: '', actionRepeat: 'weekly', dueDate: '', taskMusic: '', ...weekdays});
  hq.change({toggle: 'routine', area, card: 'routine', id: hq.run('legacy.id')}, true);
  hq.change({toggle: 'routine', area, card: 'routine', id: hq.run('once.id')}, true);
  hq.change({toggle: 'routine', area, card: 'routine', id: hq.run('weekly.id')}, true);
  assert.equal(hq.run('checked(legacy.id, today)'), true);
  assert.equal(hq.run('actionDone(legacy, "routine", area.id, "routine", tomorrow)'), false);
  assert.equal(hq.run('actionDone(once, "routine", area.id, "routine", tomorrow)'), true);
  assert.equal(hq.run('actionOccurs(weekly, "routine", today)'), false);
  assert.equal(hq.run('dailyEntry(today).routines.length'), 2);
  assert.equal(hq.run("nextActionDate(weekly, 'routine', area.id, 'routine', today, tomorrow)"), hq.run('tomorrow'));
  const scoped = hq.run("renderUpcomingSections({kinds:['routines'], taskScope:[area.id,'routine','routine'], days:7, nycCategory:''})");
  assert.match(scoped, /Weekly class/);
  assert.doesNotMatch(scoped, /One-time prep/);
  hq.run(`area.cards.find(card => card.id === 'routine').dashboardRoutine = {mode: 'window', start: '08:00', end: '12:00'}`);
  assert.notEqual(hq.run("routineDaySignature(new Date(today + 'T07:59:00'))"),
    hq.run("routineDaySignature(new Date(today + 'T08:00:00'))"));
});

test('routine cards in one Area can show independently and retain their Dashboard placements', async () => {
  const hq = openHq();
  createArea(hq, 'Practice');
  const areaId = hq.state().areas[0].id;
  hq.run(`
    const area = state.areas[0];
    const second = makePortalCard('routine', 'Evening practice', [{id: 'listen', text: 'Listen for five minutes'}]);
    area.cards.push(second);
    edit('card-settings', undefined, second.id);
  `);
  assert.match(hq.select('#fields').innerHTML, /On Dashboard[\s\S]*Hidden/);
  assert.match(hq.select('#fields').innerHTML, /name="routineMode"/);
  assert.equal(hq.select('#cancel').textContent, 'Done');
  hq.changeRoutineSchedule({routineMode: 'window', routineStart: '22:00', routineEnd: '22:00'});
  assert.deepEqual(hq.state().dashboard.cards, []);
  hq.changeRoutineSchedule({routineMode: 'window', routineStart: '22:00', routineEnd: '02:00'});
  hq.run("editDashboardRoutine(area.id, 'routine')");
  hq.changeRoutineSchedule({routineMode: 'always'});
  const routineId = hq.run('second.id');
  const [evening, daily] = hq.state().dashboard.cards;
  assert.deepEqual([evening.cardId, daily.cardId], [routineId, 'routine']);
  const dashboardAt = time => hq.run(`renderDashboardBoard(new Date('2026-11-30T${time}:00'))`);
  const cardTag = (markup, pinId) => markup.match(new RegExp(`<section[^>]*data-dashboard-pin="${pinId}"[^>]*>`))?.[0];
  assert.doesNotMatch(cardTag(dashboardAt('01:59'), evening.id), /\bhidden\b/);
  assert.match(cardTag(dashboardAt('02:00'), evening.id), /\bhidden\b/);
  assert.doesNotMatch(cardTag(dashboardAt('22:00'), evening.id), /\bhidden\b/);
  assert.doesNotMatch(cardTag(dashboardAt('14:00'), daily.id), /\bhidden\b/);
  hq.run(`
    const panel = {dataset: {dashboardRoutine: area.id, routineCard: second.id}};
    const queryAll = document.querySelectorAll;
    document.querySelectorAll = selector => selector === '[data-dashboard-routine]' ? [panel] : queryAll(selector);
  `);
  hq.run("refreshDashboardRoutineVisibility(new Date('2026-11-30T02:00:00'))");
  assert.equal(hq.run('panel.hidden'), true);
  hq.run("refreshDashboardRoutineVisibility(new Date('2026-11-30T22:00:00'))");
  assert.equal(hq.run('panel.hidden'), false);
  hq.run('document.querySelectorAll = queryAll');
  assert.equal(hq.run("routineDate(area.id, second.id, new Date('2026-11-30T01:59:00'))"), '2026-11-29');
  assert.equal(hq.run("routineDate(area.id, 'routine', new Date('2026-11-30T01:59:00'))"), '2026-11-30');
  hq.run(`
    const group = {dataset: {reorderPortal: DASHBOARD_PORTAL_ID}};
    const cards = [{id: dashboardRoutineGridId(area.id, second.id), height: 100, defaultColumn: 'right'}];
    const placements = placeGridCards(cards, 4, 24, 4, undefined, true);
    const layout = {cards, placements, track: 4, gutter: 24, columns: 4};
    cardGridLayouts.set(group, layout);
    const geometry = cardGridDragGeometry(layout, [224, 224, 196, 196], 400);
    const drop = findCardGridDrop(layout, geometry, 0, 50, 50);
    moveCardGridItem(cards[0].id, group, drop.placements);
  `);
  hq.change({toggle: 'routine', area: areaId, card: routineId, id: 'listen'}, true);
  assert.equal(hq.run("actionDone(second.items[0], 'routine', area.id, second.id)"), true);
  hq.run("editDashboardRoutine(area.id, second.id)");
  hq.changeRoutineSchedule({routineMode: 'off'});
  assert.match(cardTag(dashboardAt('23:00'), evening.id), /\bhidden\b/);
  hq.run("editDashboardRoutine(area.id, second.id)");
  hq.changeRoutineSchedule({routineMode: 'window', routineStart: '22:00', routineEnd: '02:00'});
  assert.equal(hq.run("actionDone(second.items[0], 'routine', area.id, second.id)"), true);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().areas[0].cards.at(-1).dashboardRoutine, {mode: 'window', start: '22:00', end: '02:00'});
  assert.equal(restored.state().dashboard.cards.filter(pin => pin.cardId === routineId).length, 1);
  assert.deepEqual(restored.state().dashboard.slots['4'], [{
    id: hq.run('dashboardRoutineGridId(area.id, second.id)'), row: 1, start: 0,
  }]);
});

test('legacy area schedules keep their original card and reset times through migration', () => {
  const hq = openHq();
  hq.run(`
    const area = makeArea('practice', 'Practice', '↻', '');
    area.routinePortal = true;
    area.dashboardRoutine = {mode: 'window', start: '08:00', end: '12:00'};
    const first = {id: 'routine', type: 'routine', title: 'Daily routine'};
    const other = makePortalCard('routine', 'Extra practice');
    area.cards = [first, other];
    state.areas.push(area);
    state.dashboard.cards = [{id: 'existing-pin', type: 'pinned', areaId: area.id, cardId: other.id, dashboardColumn: 'left'}];
    delete state.routineAreasMigrated;
    delete state.routineCardSchedulesMigrated;
    save();
  `);
  const restored = openHq(hq.storage);
  const [area] = restored.state().areas;
  const [first, other] = area.cards;
  assert.equal(area.dashboardRoutine, undefined);
  assert.deepEqual(first.dashboardRoutine, {mode: 'window', start: '08:00', end: '12:00'});
  assert.equal(other.routineResetAt, '08:00');
  restored.run('state.areas[0].cards.reverse(); save()');
  const view = restored.run("renderDashboardBoard(new Date('2026-11-30T09:00:00'))");
  assert.match(view, /data-routine-card="routine">\s*<span class="card-grid-grip"[^>]*><\/span>\s*<div class="panel-head portal-card-head">\s*<div class="portal-card-heading"><h2 class="inline-card-heading" aria-label="Daily routine">/);
  assert.match(view, /data-reorder-handle-only[^>]*data-dashboard-pin="existing-pin"/);
  assert.doesNotMatch(view, /data-dashboard-pin="existing-pin"[^>]*\bhidden\b/);
  assert.equal(restored.run(`routineDate('practice', '${other.id}', new Date('2026-11-30T07:59:00'))`), '2026-11-29');
  const reloaded = openHq(hq.storage);
  assert.equal(reloaded.state().areas[0].cards[0].dashboardRoutine, undefined);
  assert.equal(reloaded.state().areas[0].cards[1].dashboardRoutine.mode, 'window');
});

test('Routines are ordinary Area cards with shared scheduling, steps, and completion', async () => {
  const hq = openHq();
  createArea(hq, 'Routines');
  const areaId = hq.state().areas[0].id;
  const url = '#' + areaId;
  hq.clickButton({edit: 'new-card'});
  hq.submitEditor({cardTitle: 'Wind down', cardType: 'routine', cardWidth: 'half'});
  const routine = hq.state().areas[0].cards.find(card => card.title === 'Wind down');
  assert.equal(hq.location.hash, url);
  assert.match(hq.view(), /class="portal-grid"[\s\S]*data-card-width="half"[\s\S]*aria-label="Wind down"/);
  assert.doesNotMatch(hq.select('#nav').innerHTML, /Daily rhythm/);
  hq.submitInline({add: 'routine', area: areaId, card: routine.id}, 'Set out tomorrow’s clothes');
  const [step] = hq.state().areas[0].cards.find(card => card.id === routine.id).items;
  hq.clickButton({edit: 'card-settings', card: routine.id});
  hq.changeRoutineSchedule({routineMode: 'always'});
  hq.location.hash = '#home';
  hq.run('render()');
  assert.match(hq.view(), /data-dashboard-pin=/);
  assert.match(hq.view(), /Set out tomorrow’s clothes/);
  hq.change({toggle: 'routine', area: areaId, card: routine.id, id: step.id}, true);
  assert.match(hq.view(), /class="row done"/);
  assert.equal(hq.run('dailyEntry(day()).routines[0].area'), 'Routines');
  assert.equal(hq.run("collectHqSearchResults().find(result => result.type === 'Routine step' && result.title === 'Set out tomorrow’s clothes').href"), url);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.state().dashboard.cards[0].areaId, areaId);
  restored.location.hash = url;
  restored.run('render()');
  assert.match(restored.view(), /class="row done"/);
});

test('Legacy Morning and Evening Areas migrate to Routines with resources, pins, and old references intact', async () => {
  const old = openHq();
  old.run(`
    const morning = makeArea('morning', 'Morning', '☀', '', ['Morning Pages'], [['Calendar', 'https://calendar.google.com/']]);
    morning.notes = 'Start with mate.';
    morning.tasks = [{id: 'prep', text: 'Prep for a call', done: false}];
    morning.cards = basePortalCards(morning);
    const step = morning.routine[0];
    step.shortcutId = 'morning-pages';
    const evening = makeArea('evening', 'Evening', '☾', '', ['Read a few pages']);
    evening.cards = basePortalCards(evening);
    const card = evening.cards[0];
    card.dashboardRoutine = {mode: 'window', start: '21:00', end: '02:00'};
    const mobility = makeArea('mobility', 'Mobility', '↻', '');
    mobility.routinePortal = true;
    mobility.cards = [makePortalCard('routine', 'Daily routine')];
    state.areas.push(morning, evening, mobility);
    state.shortcuts = [
      {id: 'morning-pages', name: 'Morning Pages', key: 'm', url: 'https://notepad.js.org/',
        companionName: 'Playlist', companionUrl: 'https://example.com/playlist'},
      {id: 'practice', name: 'Practice notes', key: 'p', url: 'https://example.com/practice',
        companionName: 'Warm-up', companionUrl: 'https://example.com/warm-up'},
    ];
    state.dashboard.cards.push({id: 'morning-pin', type: 'pinned', areaId: morning.id, cardId: 'routine', dashboardColumn: 'left'});
    state.dashboard.upcoming = {kinds: ['routines'], days: 7, taskScope: ['evening', 'routine', 'routine'], nycCategory: ''};
    addTodayTask({type: 'routine', area: morning.id, card: 'routine', id: step.id});
    setTaskDone('routine', morning.id, 'routine', step, true);
    state.dev = {board: '', notes: [{id: 'save-evening', text: 'Review this routine', date: day(), page: '#evening'}]};
    delete state.routineAreasMigrated;
    save();
  `);
  const hq = openHq(old.storage);
  const [resources, routines] = hq.state().areas;
  const [morning, evening] = routines.cards;
  assert.deepEqual(routines.cards.map(card => card.title), ['Morning', 'Evening', 'Mobility']);
  assert.deepEqual([resources.name, routines.name], ['Daily resources', 'Routines']);
  assert.equal(hq.state().daily, undefined);
  assert.equal(morning.note, 'Start with mate.');
  assert.equal(hq.state().areas[0].cards.find(card => card.type === 'tasks').items[0].id, 'prep');
  assert.equal(hq.state().areas[0].cards.find(card => card.type === 'links').items[0].name, 'Calendar');
  assert.deepEqual(morning.items[0].links, [
    {name: 'Start writing', url: 'https://notepad.js.org/'},
    {name: 'Playlist', url: 'https://example.com/playlist'},
  ]);
  assert.equal(morning.items[0].shortcutId, undefined);
  assert.equal(hq.state().shortcuts, undefined);
  assert.deepEqual(hq.state().dashboard.cards[0], {
    id: 'morning-pin', type: 'pinned', areaId: routines.id, cardId: morning.id, dashboardColumn: 'left',
  });
  const savedLinks = hq.state().dashboard.cards[1];
  assert.equal(savedLinks.title, 'Saved links');
  assert.deepEqual(savedLinks.items.map(link => [link.name, link.url]), [
    ['Practice notes', 'https://example.com/practice'], ['Warm-up', 'https://example.com/warm-up'],
  ]);
  assert.match(hq.view(), /Saved links[\s\S]*Practice notes/);
  assert.deepEqual(hq.state().dashboard.upcoming.taskScope, [routines.id, evening.id, 'routine']);
  assert.equal(hq.state().dev.notes[0].page, '#daily/' + evening.id);
  assert.equal(hq.run("todayPlan().priorities[0].source.area"), routines.id);
  assert.equal(hq.run("priorityStatus(todayPlan().priorities[0], resolveTodayTask(todayPlan().priorities[0].source))"), 'done');
  assert.equal(hq.run("dailyEntry(day()).routines[0].text"), 'Morning Pages');
  assert.match(hq.run("renderDashboardBoard(new Date('2026-11-30T22:00:00'))"), /class="dashboard-card-origin" href="#routines"/);
  hq.location.hash = '#daily/' + morning.id;
  hq.run('render()');
  assert.match(hq.view(), /Start with mate/);
  assert.equal(hq.location.hash, '#routines');
  assert.match(hq.view(), /Start writing/);
  assert.match(hq.select('#nav').innerHTML, /aria-label="Areas"[\s\S]*Daily resources/);
  hq.location.hash = '#evening';
  hq.run('render()');
  assert.equal(hq.location.hash, '#routines');
  assert.match(hq.view(), /<h2 class="inline-card-heading" aria-label="Evening">/);
  const imported = openHq();
  await imported.restore(await hq.export());
  assert.deepEqual(imported.state().areas, hq.state().areas);
  assert.deepEqual(imported.state().dashboard.cards, hq.state().dashboard.cards);
});

test('existing hidden resource areas are removed and their card references follow the visible move', () => {
  const old = openHq();
  old.run(`
    const task = {id: 'prep', text: 'Prep for a call', done: false};
    const morning = makeArea('morning', 'Morning resources', '☀', '');
    morning.tasks = [task];
    morning.cards = [{id: 'tasks', type: 'tasks', title: 'Next actions'}];
    const evening = makeArea('evening', 'Evening resources', '☾', '', [], [['Calendar', 'https://calendar.google.com/']]);
    evening.cards = [{id: 'links', type: 'links', title: 'Quick launch'}];
    state.areas.push(morning, evening);
    const first = makePortalCard('routine', 'Morning');
    const second = makePortalCard('routine', 'Evening');
    first.routineSourceAreaId = morning.id;
    second.routineSourceAreaId = evening.id;
    state.daily = {cards: [first, second]};
    state.dashboard.cards.push(
      {id: 'prep-pin', type: 'pinned', areaId: 'morning', cardId: 'tasks', dashboardColumn: 'left'},
      {id: 'calendar-pin', type: 'pinned', areaId: 'evening', cardId: 'links', dashboardColumn: 'right'});
    state.dashboard.upcoming = {kinds: ['tasks'], days: 7, taskScope: ['morning', 'tasks', 'area-task'], nycCategory: ''};
    addTodayTask({type: 'area-task', area: 'morning', card: 'tasks', id: task.id});
    setTaskDone('area-task', 'morning', 'tasks', task, true);
    save();
  `);
  const hq = openHq(old.storage, '#morning');
  const [resources] = hq.state().areas;
  assert.deepEqual(hq.state().areas.map(area => area.name), ['Daily resources', 'Routines']);
  assert.deepEqual(resources.tabs.map(tab => tab.title), ['Morning', 'Evening']);
  const [tasks, links] = resources.cards;
  assert.equal(links.items[0].name, 'Calendar');
  assert.deepEqual(hq.state().dashboard.cards.map(pin => [pin.areaId, pin.cardId, pin.dashboardColumn]),
    [[resources.id, tasks.id, 'left'], [resources.id, links.id, 'right']]);
  assert.deepEqual(hq.state().dashboard.upcoming.taskScope, [resources.id, tasks.id, 'area-task']);
  assert.equal(hq.location.hash, '#routines');
  assert.match(hq.view(), /<h2 class="inline-card-heading" aria-label="Morning">/);
  assert.equal(hq.run('resolveTodayTask(todayPlan().priorities[0].source).task.done'), true);
  hq.change({toggle: 'area-task', area: resources.id, card: tasks.id, id: 'prep'}, false);
  assert.deepEqual(hq.state().dayHistory[hq.run('day()')].tasks, []);
  assert.deepEqual(openHq(hq.storage).state().areas, hq.state().areas);
});

test('standalone routine migration preserves Dashboard slots, scoped filters, completion, and bookmark identity', async () => {
  const old = openHq();
  old.run(`
    const area = {...makeArea('my-routines', 'Routines', '↻', ''), cards: [], tabs: [{id: 'daily', title: 'Daily'}]};
    const other = {...makePortalCard('notes', 'Already here'), id: 'existing'};
    area.cards.push(other);
    state.areas.push(area);
    const step = {id: 'read', text: 'Read a few pages'};
    const routine = {...makePortalCard('routine', 'Evening', [step]), id: 'existing', width: 'half',
      dashboardRoutine: {mode: 'window', start: '21:00', end: '02:00'}};
    state.daily = {cards: [routine]};
    state.completions['2026-11-30'] = [step.id];
    const entry = dailyEntry('2026-11-30');
    entry.routines.push({id: step.id, text: step.text, area: 'Evening'});
    entry.plan = {intention: '', priorities: [{id: 'focus', text: step.text, area: 'Evening', status: 'done',
      source: {type: 'routine', area: DAILY_ROUTINES_ID, card: routine.id, id: step.id, occurrence: '2026-11-30'}}]};
    const slotId = dashboardRoutineGridId(DAILY_ROUTINES_ID, routine.id);
    state.dashboard.cards.push({type: 'pinned', id: 'evening-pin', areaId: DAILY_ROUTINES_ID, cardId: routine.id, dashboardColumn: 'left'});
    state.dashboard.slots = {4: [{id: slotId, row: 2, start: 0}], 2: [{id: slotId, row: 3, start: 0}]};
    state.dashboard.upcoming = {kinds: ['routines'], days: 7, taskScopes: [[DAILY_ROUTINES_ID, routine.id, 'routine']], nycCategories: []};
    state.dev = {board: '', notes: [{id: 'evening-note', text: 'Evening follow-up', date: day(), page: '#daily/existing'}]};
    writeHqState(state);
  `);
  const hq = openHq(old.storage, '#daily/existing');
  const saved = hq.state();
  const [area] = saved.areas;
  const [other, routine] = area.cards;
  assert.equal(saved.areas.length, 1);
  assert.equal(saved.daily, undefined);
  assert.equal(other.id, 'existing');
  assert.notEqual(routine.id, other.id);
  assert.equal(routine.width, 'half');
  assert.deepEqual(routine.dashboardRoutine, {mode: 'window', start: '21:00', end: '02:00'});
  assert.equal(hq.location.hash, '#my-routines/tab/daily');
  assert.match(hq.view(), /aria-label="Evening"/);
  assert.deepEqual(saved.dashboard.cards[0], {type: 'pinned', id: 'evening-pin', areaId: area.id, cardId: routine.id, dashboardColumn: 'left'});
  assert.deepEqual(saved.dashboard.upcoming.taskScopes, [[area.id, routine.id, 'routine']]);
  const slotId = 'dashboard:routine:' + JSON.stringify([area.id, routine.id]);
  assert.deepEqual(saved.dashboard.slots, {4: [{id: slotId, row: 2, start: 0}], 2: [{id: slotId, row: 3, start: 0}]});
  assert.equal(hq.run("resolveTodayTask(todayPlan('2026-11-30').priorities[0].source).task.id"), 'read');
  assert.equal(hq.run("dailyEntry('2026-11-30').routines[0].area"), 'Evening');
  assert.equal(hq.run("devLinkedPages().get('#daily/existing')"), 'Evening');
  assert.equal(hq.run("actionDone(state.areas[0].cards[1].items[0], 'routine', 'my-routines', state.areas[0].cards[1].id, '2026-11-30')"), true);
  assert.deepEqual(openHq(old.storage).state(), saved);
  const restored = openHq();
  await restored.restore(JSON.stringify(saved));
  assert.deepEqual(restored.state().areas, saved.areas);
});

test('named task links validate and persist on the source item, Focus, and Upcoming', async () => {
  const hq = openHq();
  createArea(hq, 'Acting');
  const area = hq.state().areas[0].id;
  hq.submitInline({add: 'area-task', area, card: 'tasks'}, 'Tape the audition');
  const [task] = hq.state().areas[0].tasks;
  const editor = hq.select('#fields');
  const links = [{name: 'Sides', url: 'https://example.com/sides'}, {name: 'Vocab note', url: 'obsidian://open?vault=Notes&file=Coaching'}];
  const originalQuery = editor.querySelectorAll;
  const showLinkFields = rows => {
    editor.querySelectorAll = selector => selector === '[data-task-link]' ? rows.map(({name, url}) => ({
      closest: () => null,
      querySelector: selector => ({value: selector === '[data-task-link-name]' ? name : url, focus() {}}),
    })) : originalQuery(selector);
  };
  hq.run(`editTaskDate('area-task', '${area}', 'tasks', '${task.id}')`);
  assert.match(editor.innerHTML, /data-add-task-link/);
  const fields = {taskText: 'Tape the audition', taskNotes: '', dueDate: hq.run('day()'), taskMusic: '', actionRepeat: 'once'};
  showLinkFields([{name: 'Bad address', url: 'javascript:alert(1)'}]);
  hq.submitEditor(fields);
  assert.match(hq.select('[data-task-links-error]').textContent, /Enter a label/);
  assert.equal(hq.state().areas[0].tasks[0].links, undefined);
  showLinkFields([...links, {name: '', url: ''}]);
  hq.submitEditor(fields);
  assert.deepEqual(hq.state().areas[0].tasks[0].links, links);
  assert.match(hq.view(), /class="task-links"[\s\S]*Sides[\s\S]*Vocab note/);
  assert.equal(hq.run(`addTodayTask({type:'area-task', area:'${area}', card:'tasks', id:'${task.id}'})`), true);
  assert.match(hq.run('focusPanel()'), /class="task-links"[\s\S]*Sides[\s\S]*Vocab note/);
  assert.match(hq.run(`renderUpcomingSections({kinds:['tasks'], days:7, taskScope:['${area}'], nycCategory:''})`), /class="task-links"[\s\S]*Sides/);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().areas[0].tasks[0].links, links);
  hq.run(`editTaskDate('area-task', '${area}', 'tasks', '${task.id}')`);
  assert.match(editor.innerHTML, /value="Sides"/);
  showLinkFields([]);
  hq.submitEditor(fields);
  assert.equal(hq.state().areas[0].tasks[0].links, undefined);
  assert.doesNotMatch(hq.run('focusPanel()'), /class="task-links"/);
});

test('a person reminder can repeat and keep its existing completion when its schedule changes', () => {
  const hq = openHq();
  hq.run(`
    const area = makeArea(RELATIONSHIPS_ID, 'Relationships', '○', '');
    area.cards = [];
    const reminder = {id: 'check-in', text: 'Check in', done: false};
    const cards = makePersonCards('', [reminder]);
    const person = {id: 'friend', name: 'Friend', cards, obsidian: ''};
    area.people = [person];
    state.areas.push(area);
    const list = personTaskLists(state)[0];
    const today = day();
    setTaskDone(PERSON_TASK_TYPE, area.id, list.cardId, reminder, true);
    editTaskDate(PERSON_TASK_TYPE, area.id, list.cardId, reminder.id);
  `);
  assert.equal(hq.select('#edit-title').textContent, 'Edit reminder');
  hq.submitEditor({taskText: 'Check in', taskNotes: '', actionRepeat: 'daily', dueDate: '', taskMusic: ''});
  assert.equal(hq.run('actionDone(reminder, PERSON_TASK_TYPE, area.id, list.cardId)'), true);
  assert.equal(hq.run('dailyEntry(today).tasks.length'), 1);
  assert.equal(hq.run("dailyEntry(today).tasks[0].id.startsWith('repeat:')"), true);
  hq.run('editTaskDate(PERSON_TASK_TYPE, area.id, list.cardId, reminder.id)');
  hq.submitEditor({taskText: 'Check in', taskNotes: '', actionRepeat: 'once', dueDate: '', taskMusic: ''});
  assert.equal(hq.run('actionDone(reminder, PERSON_TASK_TYPE, area.id, list.cardId)'), true);
  hq.run('setTaskDone(PERSON_TASK_TYPE, area.id, list.cardId, reminder, false)');
  assert.equal(hq.run('dailyEntry(today).tasks.length'), 0);
});

test('Daily History groups completed activity without dropping an item or repeating its source label', () => {
  const hq = openHq();
  hq.run(`
    historyDate = day();
    const entry = dailyEntry(historyDate);
    entry.routines = [
      {id: 'step-1', text: 'Read a chapter', area: 'Morning'},
      {id: 'step-2', text: 'Reflect on the day', area: 'Evening'},
      {id: 'step-3', text: 'Make coffee', area: 'Morning'},
    ];
    entry.tasks = [{id: 'task-1', text: 'Send the tape', area: 'Acting'}];
    entry.note = 'A good day.';
    renderDailyHistory();
  `);
  const markup = hq.select('[data-history-content]').innerHTML;
  assert.equal(markup.match(/<h5>Morning<\/h5>/g)?.length, 1);
  assert.match(markup, /<h5>Morning<\/h5>[\s\S]*?Read a chapter[\s\S]*?Make coffee[\s\S]*?<h5>Evening<\/h5>[\s\S]*?Reflect on the day/);
  assert.match(markup, /Completed tasks[\s\S]*?<h5>Acting<\/h5>[\s\S]*?Send the tape/);
  assert.match(markup, /history-activity[\s\S]*?history-log[\s\S]*?A good day\.[\s\S]*?history-week-review/);

  hq.run('historyDate = localDateOffset(historyDate, -2); renderDailyHistory()');
  const earlier = hq.select('[data-history-content]').innerHTML;
  assert.match(earlier, /Nothing logged in HQ for this day/);
  assert.match(earlier, /data-history-today/);
  assert.doesNotMatch(earlier, /history-week-review|Send the tape/);
});

test('Daily History leads with a saved note on a note-only day and keeps past notes editable', () => {
  const hq = openHq();
  hq.run(`
    const pastDate = localDateOffset(day(), -1);
    historyDate = pastDate;
    dailyEntry(pastDate).note = 'First line\\nSecond line';
    renderDailyHistory();
  `);
  const dialog = hq.select('#daily-history-dialog');
  const markup = () => hq.select('[data-history-content]').innerHTML;
  const clickMode = historyNoteMode => dialog.dispatch('click', {
    target: {closest: () => ({dataset: {historyNoteMode}})},
  });
  assert.match(markup(), /history-note-copy">First line\nSecond line/);
  assert.match(markup(), /data-history-empty hidden/);
  assert.doesNotMatch(markup(), /What you did|<textarea|Manage inputs/);
  clickMode('edit');
  assert.match(markup(), /<textarea[\s\S]*?First line\nSecond line/);
  hq.select(`[data-history-day="${hq.run('pastDate')}"]`).getAttribute = () => 'Selected day, has activity';
  dialog.dispatch('input', {target: {dataset: {historyNote: hq.run('pastDate')}, value: 'Edited <note>'}});
  clickMode('read');
  assert.match(markup(), /history-note-copy">Edited &lt;note&gt;/);
  assert.doesNotMatch(markup(), /<textarea/);
  assert.equal(openHq(hq.storage).state().dayHistory[hq.run('pastDate')].note, 'Edited <note>');
});

test('Daily History jumps on submit, supports arrow keys, and rejects future dates', () => {
  const hq = openHq();
  hq.run('openDailyHistory()');
  const dialog = hq.select('#daily-history-dialog');
  const submitDate = value => dialog.dispatch('submit', {target: {
    matches: selector => selector === '[data-history-jump]', elements: {selectedDate: {value}},
  }});
  const yesterday = hq.run('localDateOffset(day(), -1)');
  const tomorrow = hq.run('localDateOffset(day(), 1)');
  submitDate(yesterday);
  assert.equal(hq.run('historyDate'), yesterday);
  assert.match(hq.select('[data-history-content]').innerHTML, /Yesterday/);
  submitDate(tomorrow);
  assert.equal(hq.run('historyDate'), yesterday);
  dialog.dispatch('keydown', {target: {dataset: {historyDay: yesterday}}, key: 'ArrowRight'});
  assert.equal(hq.run('historyDate'), hq.run('day()'));
});

test('Daily History distinguishes No and zero from an unlogged input and keeps hidden values', () => {
  const hq = openHq();
  hq.run('state.dailyInputs = structuredClone(defaultDailyInputs); openDailyHistory()');
  const date = hq.run('day()');
  const dialog = hq.select('#daily-history-dialog');
  hq.select(`[data-history-day="${date}"]`).getAttribute = () => 'Selected day';
  dialog.dispatch('input', {target: {
    dataset: {historyInput: 'spanish-speaking'}, value: '0', valueAsNumber: 0, validity: {valid: true},
  }});
  const choose = historyValue => dialog.dispatch('click', {target: {closest: () => ({
    dataset: {historyChoice: 'voice-work', historyValue}, parentElement: {querySelectorAll: () => []},
  })}});
  choose('no');
  assert.deepEqual(openHq(hq.storage).state().dayHistory[date].inputs, {'spanish-speaking': 0, 'voice-work': false});
  choose('');
  assert.deepEqual(openHq(hq.storage).state().dayHistory[date].inputs, {'spanish-speaking': 0});
  dialog.dispatch('change', {target: {dataset: {historyVisibility: 'spanish-speaking'}, checked: false}});
  assert.match(hq.select('[data-history-inputs]').innerHTML, /history-input-value">0<\/span>/);
  assert.doesNotMatch(hq.select('[data-history-inputs]').innerHTML, /data-history-input="spanish-speaking"/);
  assert.equal(openHq(hq.storage).state().dailyInputs[0].hidden, true);
});

test('Deleting a History check-in requires confirmation and Undo restores its values on every date', async () => {
  const hq = openHq();
  hq.run(`
    state.dailyInputs = structuredClone(defaultDailyInputs);
    const today = day();
    const yesterday = localDateOffset(today, -1);
    writeHistoryInput(today, 'voice-work', false);
    writeHistoryInput(yesterday, 'voice-work', true);
    writeHistoryInput(yesterday, 'spanish-speaking', 0);
    dailyEntry(yesterday).note = 'Practice notes';
    save();
  `);
  const confirm = hq.select('#hq-confirm');
  confirm.onShow = () => confirm.close('cancel');
  assert.equal(await hq.run("deleteHistoryInput('voice-work')"), false);
  assert.equal(hq.state().dailyInputs.length, 2);
  confirm.onShow = () => confirm.close('confirm');
  assert.equal(await hq.run("deleteHistoryInput('voice-work')"), true);
  const today = hq.run('today');
  const yesterday = hq.run('yesterday');
  const removed = openHq(hq.storage).state();
  assert.deepEqual(removed.dailyInputs.map(input => input.id), ['spanish-speaking']);
  assert.deepEqual(removed.dayHistory[today].inputs, {});
  assert.deepEqual(removed.dayHistory[yesterday].inputs, {'spanish-speaking': 0});
  assert.equal(removed.dayHistory[yesterday].note, 'Practice notes');
  hq.select('#toast-undo').onclick();
  const restored = openHq(hq.storage).state();
  assert.deepEqual(restored.dailyInputs.map(input => input.id), ['spanish-speaking', 'voice-work']);
  assert.equal(restored.dayHistory[today].inputs['voice-work'], false);
  assert.equal(restored.dayHistory[yesterday].inputs['voice-work'], true);
});

test('the Dashboard daily flow preserves Focus and History across an overnight routine', () => {
  const hq = openHq();
  createArea(hq, 'Spanish');
  hq.location.hash = '#home';
  hq.run(`
    const NativeDate = Date;
    let clock = new NativeDate(2026, 10, 30, 7, 15);
    Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [clock.getTime()])); }
    };
    const routine = (id, title, start, end, item) => ({
      ...makePortalCard('routine', title, [item]), id,
      dashboardRoutine: {mode: 'window', start, end},
    });
    const morning = routine('morning-test', 'Morning', '07:00', '10:00', {
      id: 'morning-step', text: 'Read in Spanish', links: [{name: 'Read', url: 'https://example.com/read'}],
    });
    const evening = routine('evening-test', 'Evening', '21:00', '01:00', {id: 'evening-step', text: 'Close out the day'});
    const routines = {...makeArea('routines', 'Routines', '↻', ''), cards: [morning, evening]};
    state.areas.push(routines);
    state.preferences.obsidian = {vault: 'Notes', dailyFolder: '02 Daily'};
    const area = state.areas[0];
    const study = appendTask(area.tasks, 'Practice speaking');
    study.dueDate = '2026-11-30';
    appendTask(area.tasks, 'Review last week').dueDate = '2026-11-29';
    appendTask(area.tasks, 'Read another chapter').dueDate = '2026-12-01';
    getTodayPlan().intention = 'Make time to speak Spanish';
    addTodayTask({type: 'area-task', area: area.id, card: 'tasks', id: study.id});
    render();
  `);
  assert.match(hq.view(), /data-routine-card="morning-test">[\s\S]*?href="https:\/\/example.com\/read"/);
  assert.match(hq.view(), /data-routine-card="evening-test" hidden/);
  assert.match(hq.run('focusPanel()'), /data-urgency="today">Due today/);
  assert.match(hq.view(), /data-urgency="overdue">Overdue/);
  assert.match(hq.view(), /data-urgency="tomorrow">Due tomorrow/);
  hq.change({todayPriority: hq.run('todayPlan().priorities[0].id')}, true);
  assert.equal(hq.run('study.done'), true);

  hq.run(`
    clock = new NativeDate(2026, 10, 30, 23, 55);
    addTodayTask({type: 'routine', area: routines.id, card: evening.id, id: 'evening-step'});
    refreshTimeSensitiveContent();
  `);
  assert.match(hq.view(), /data-routine-card="evening-test">[\s\S]*?data-action-date="2026-11-30"/);
  hq.run(`
    clock = new NativeDate(2026, 11, 1, 0, 5);
    refreshTimeSensitiveContent();
    const overnightUpcoming = {...defaultUpcomingSettings(DASHBOARD_PORTAL_ID),
      kinds:['routines'], taskScopes:[['routines', evening.id, 'routine']]};
  `);
  assert.match(hq.run('renderUpcomingSections(overnightUpcoming, {currentDailyOnly: true})'),
    /aria-label="Complete Close out the day"[^>]*data-action-date="2026-11-30"[^>]*>[\s\S]*Due today/);
  const eveningCheckbox = {toggle: 'routine', area: 'routines', card: 'evening-test', id: 'evening-step', actionDate: '2026-11-30'};
  hq.change(eveningCheckbox, true);
  assert.equal(hq.run("todayPlan('2026-11-30').priorities[1].status"), 'done');
  assert.doesNotMatch(hq.run('renderUpcomingSections(overnightUpcoming, {currentDailyOnly: true})'), /Close out the day/);
  hq.change(eveningCheckbox, false);
  assert.equal(hq.run("todayPlan('2026-11-30').priorities[1].status"), 'pending');
  hq.change(eveningCheckbox, true);
  hq.run("historyDate = '2026-11-30'; renderDailyHistory()");
  const history = hq.select('[data-history-content]').innerHTML;
  assert.match(history, /obsidian:\/\/open\?vault=Notes&amp;file=02%20Daily%2F2026-11-30\.md/);
  assert.match(history, /Make time to speak Spanish[\s\S]*?Close out the day<\/button>\s*<small[^>]+data-status="done"/);
  assert.match(history, /Routine steps[\s\S]*?Close out the day/);

  hq.run('clock = new NativeDate(2026, 11, 1, 21, 5); refreshTimeSensitiveContent()');
  assert.match(hq.view(), /data-routine-card="evening-test">[\s\S]*?data-action-date="2026-12-01"[^>]*>/);
  hq.change(eveningCheckbox, true);
  assert.equal(hq.run("actionDone(evening.items[0], 'routine', routines.id, evening.id)"), false);
  assert.equal(openHq(hq.storage).state().dayHistory['2026-11-30'].plan.priorities[1].status, 'done');
});

test('Unfinished priorities lists open entries once and carries a linked task into today on request', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    const today = day();
    const archivedDate = localDateOffset(today, -2);
    const olderDate = localDateOffset(today, -7);
    const outOfRange = localDateOffset(today, -8);
    const [openTask, doneTask] = ['Read the script', 'Already sent'].map(text => appendTask(area.tasks, text));
    doneTask.done = true;
    const list = taskLists(state).find(list => list.areaId === area.id && list.cardId === 'tasks');
    const archive = (id, task, status = 'pending') => ({id, text: task.text, area: area.name,
      status, source: todayTaskSource(list, task)});
    getTodayPlan(archivedDate).priorities.push(archive('most-recent', openTask), archive('completed', doneTask));
    getTodayPlan(olderDate).priorities.push(archive('duplicate', openTask),
      {id: 'seventh-day', text: 'Seventh day', area: '', status: 'pending'});
    getTodayPlan(outOfRange).priorities.push({id: 'eighth-day', text: 'Eighth day', area: '', status: 'pending'});
    historyDate = today;
    renderDailyHistory();
  `);
  const markup = () => hq.select('[data-history-content]').innerHTML;
  assert.match(markup(), /Unfinished priorities[^\n]*<\/summary>/);
  assert.match(markup(), /data-history-carry="most-recent"/);
  assert.match(markup(), /Seventh day/);
  assert.doesNotMatch(markup(), /data-history-carry="duplicate"|Already sent|Eighth day/);
  assert.equal(hq.run('todayPlan(today)'), undefined);

  const entry = {dataset: {historyCarry: 'most-recent', historyPlanDate: hq.run('archivedDate')}};
  hq.select('#daily-history-dialog').dispatch('click', {target: {closest: () => entry}});
  assert.equal(hq.run('todayPlan(today).priorities.length'), 1);
  assert.equal(hq.run('resolveTodayTask(todayPlan(today).priorities[0].source).task === openTask'), true);
  assert.equal(hq.run('todayPlan(archivedDate).priorities[0].status'), 'pending');
  assert.match(markup(), /In Today’s Focus/);
  assert.equal(hq.run("carryWeeklyFocus(archivedDate, 'most-recent')"), false);

  entry.dataset = {historyTask: 'most-recent', historyPlanDate: hq.run('archivedDate')};
  hq.select('#daily-history-dialog').dispatch('click', {target: {closest: () => entry}});
  assert.match(hq.select('#fields').innerHTML, /value="Read the script"/);
  assert.equal(hq.select('#daily-history-dialog').open, false);
  hq.select('#editor').close();
  assert.equal(hq.select('#daily-history-dialog').open, true);
  assert.equal(hq.run('historyDate'), hq.run('today'));
});

test('Unfinished priorities carries standalone entries once and uses the current recurring occurrence', async () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  hq.run(`
    const area = state.areas[0];
    const today = day();
    const yesterday = localDateOffset(today, -1);
    const tomorrow = localDateOffset(today, 1);
    const futureWeekday = new Date(tomorrow + 'T12:00:00Z').getUTCDay();
    const repeat = {...appendTask(area.tasks, 'Daily voice'), schedule: {repeat: 'daily'}};
    area.tasks[0] = repeat;
    const later = appendTask(area.tasks, 'Weekly class');
    later.schedule = {repeat:'weekly', days:[futureWeekday]};
    const list = taskLists(state).find(list => list.areaId === area.id && list.cardId === 'tasks');
    getTodayPlan(yesterday).priorities.push(
      {id:'daily', text:repeat.text, area:area.name, status:'pending', source:{...todayTaskSource(list, repeat), occurrence:yesterday}},
      {id:'weekly', text:later.text, area:area.name, status:'pending', source:todayTaskSource(list, later)},
      {id:'standalone', text:'Plan the next session', area:'', status:'pending', notes:'Keep the cue', cue:'After class'},
    );
  `);
  assert.equal(hq.run("carryWeeklyFocus(yesterday, 'weekly')"), false);
  assert.equal(hq.run("carryWeeklyFocus(yesterday, 'daily')"), true);
  assert.equal(hq.run('todayPlan().priorities[0].source.occurrence'), hq.run('today'));
  assert.equal(hq.run("carryWeeklyFocus(yesterday, 'standalone')"), true);
  assert.equal(hq.run("carryWeeklyFocus(yesterday, 'standalone')"), false);
  assert.equal(hq.run('todayPlan().priorities[1].notes'), 'Keep the cue');
  hq.run('save()');
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.run("carryWeeklyFocus(localDateOffset(day(), -1), 'standalone')"), false);
  assert.equal(restored.run('todayPlan().priorities[1].cue'), 'After class');
});

test('saved weather shows DST-aware offsets and switches their baseline when reordered', () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const difference = (from, to, instant) => {
      const now = new Date(instant);
      return weatherTimeDifference(weatherOffsetMinutes(to, now) - weatherOffsetMinutes(from, now));
    };
    const home = {name: 'Crown Heights', region: 'Brooklyn, US', latitude: 40.67, longitude: -73.95, timeZone: 'America/New_York'};
    const london = {name: 'London', region: 'England, UK', latitude: 51.5, longitude: -0.12, timeZone: 'Europe/London'};
    const toronto = {name: 'Toronto', region: 'Ontario, CA', latitude: 43.65, longitude: -79.38, timeZone: 'America/Toronto'};
    state.preferences.savedWeatherLocations = [home, london, toronto];
    renderSavedWeather();
  `);
  assert.equal(hq.run("difference('America/New_York', 'Europe/London', '2026-01-15T12:00:00Z')"), '+5h');
  assert.equal(hq.run("difference('America/New_York', 'Europe/London', '2026-03-15T12:00:00Z')"), '+4h');
  assert.equal(hq.run("difference('America/New_York', 'Europe/London', '2026-07-15T12:00:00Z')"), '+5h');
  assert.equal(hq.run("difference('America/New_York', 'America/Los_Angeles', '2026-07-15T12:00:00Z')"), '−3h');
  assert.equal(hq.run("difference('Asia/Kolkata', 'Asia/Kathmandu', '2026-07-15T12:00:00Z')"), '+15m');
  assert.equal(hq.run("difference('America/New_York', 'America/Toronto', '2026-07-15T12:00:00Z')"), 'Same time');

  const listMarkup = () => hq.select('[data-weather-saved-list]').innerHTML;
  const firstRow = () => listMarkup().split('</li>', 1)[0];
  assert.match(firstRow(), /class="weather-default-row"/);
  assert.match(firstRow(), /aria-label="Reorder Crown Heights, Brooklyn, US"/);
  assert.match(listMarkup(), /title="Same time relative to Crown Heights">\s*<span aria-hidden="true">0h<\/span>/);
  hq.run('moveSavedWeather(weatherPlaceKey(london), weatherPlaceKey(home))');
  assert.equal(hq.run('currentWeatherLocation().name'), 'London');
  assert.match(firstRow(), /class="weather-default-row"/);
  assert.match(firstRow(), /aria-label="Reorder London, England, UK"/);
  assert.match(listMarkup(), /relative to London/);
  assert.doesNotMatch(listMarkup(), /relative to Crown Heights/);
  assert.equal(openHq(hq.storage, '#pinboard').state().preferences.savedWeatherLocations[0].name, 'London');
});

test('list deletions keep separate undo deadlines and restore the newest item first', () => {
  const hq = openHq();
  createArea(hq, 'Studio');
  const {id: area} = hq.state().areas[0];
  hq.run(`
    let undoClock = 0;
    Date.now = () => undoClock;
    const links = portalById(${JSON.stringify(area)}).links;
    links.push(...['first', 'second', 'third'].map(id => ({id, name: id, url: 'https://example.org/' + id})));
  `);
  hq.location.hash = '#' + area;
  hq.clickButton({edit: 'link', card: 'links', id: 'first'});
  assert.match(hq.select('#edit-secondary-action').innerHTML, /Delete link/);
  hq.select('[data-delete-link]').dispatch('click');
  hq.run('undoClock = 5000');
  hq.clickButton({edit: 'link', card: 'links', id: 'second'});
  hq.select('[data-delete-link]').dispatch('click');
  hq.run('undoClock = 10_001; toast("Preferences saved.")');
  hq.select('#toast-undo').onclick();
  assert.deepEqual(hq.state().areas[0].links.map(link => link.id), ['second', 'third']);
  assert.equal(hq.select('#toast-undo').hidden, true);
});

test('archived NYC links retain their data in backups and can be restored', async () => {
  const hq = openHq(new Map(), '#around-nyc');
  hq.run(`
    state.nycCategories.push({id: 'places', name: 'Places'});
    state.nyc.push({id: 'museum', section: 'places', name: 'Sample museum', url: 'https://example.org/museum',
      note: 'Weekend visit', tags: 'art', neighborhood: '', flags: [], starred: true});
    render();
  `);
  const [link] = hq.state().nyc;
  assert.match(hq.view(), /data-edit="nyc" data-id="museum"/);
  hq.clickButton({edit: 'nyc', id: 'museum'});
  assert.match(hq.select('#edit-secondary-action').innerHTML, /Move to Archive/);
  hq.select('#archive-nyc').dispatch('click');
  assert.deepEqual(hq.state().nyc, []);
  assert.doesNotMatch(hq.view(), /data-edit="nyc" data-id="museum"/);
  assert.match(hq.view(), /data-restore-nyc="museum"/);
  const restored = openHq(new Map(), '#around-nyc');
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().nycArchive, [link]);
  restored.clickButton({restoreNyc: 'museum'});
  assert.deepEqual(restored.state().nyc, [link]);
  assert.deepEqual(restored.state().nycArchive, []);
});
