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

function openHq(storage = new Map(), hash = '#home', href) {
  const elements = new Map();
  const location = {hash, href};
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
      contains() { return false; }, setAttribute() {}, removeAttribute() {}, focus() {}, click() {},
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
  const window = {...eventTarget(), matchMedia: () => ({matches: false, addEventListener() {}})};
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
    for (const value of ['tasks', 'notes', 'links', 'photo', 'photos', 'upcoming']) {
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
  assert.match(hq.view(), /data-edit-card-title data-reorder-button/);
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

test('a single photo can be created and reframed directly on Dashboard and on a person page', async () => {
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
    hq.submitEditor({cardType: 'photo'});
    assert.match(hq.select('#fields').innerHTML, /name="photoFrame"/);
    assert.match(hq.select('#fields').innerHTML, /name="cardWidth"/);
    hq.select('[name="previewFile"]').dispatch('change', {target: {files: [new Blob(['photo'], {type: 'image/jpeg'})]}});
    await new Promise(resolve => setImmediate(resolve));
    const fields = {itemTitle: 'A photo', itemURL: '', photoFrame: 'square', photoX: '32', photoY: '66', cardWidth: 'half'};
    hq.submitEditor(fields);
    const owner = `portalById(${JSON.stringify(route)})`;
    const card = JSON.parse(hq.run(`JSON.stringify(${owner}.cards.at(-1))`));
    assert.equal(card.width, 'half');
    assert.deepEqual(card.items[0].photoFrame, {shape: 'square', x: 32, y: 66});
    hq.run(`edit('card-settings', undefined, '${card.id}')`);
    hq.select('[data-edit-single-photo]').dispatch('click');
    hq.submitEditor({...fields, photoFrame: 'landscape', cardWidth: 'full'});
    assert.equal(hq.run(`${owner}.cards.at(-1).items[0].photoFrame.shape`), 'landscape');
    assert.equal(hq.run(`${owner}.cards.at(-1).width`), 'full');
  }
  assert.equal(hq.run('hqPhotoPreviewChars(state)'), 'data:image/jpeg;base64,AAAA'.length);
  assert.equal(openHq(hq.storage).state().dashboard.cards[0].items[0].photoFrame.shape, 'landscape');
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
    assert.match(hq.select('#fields').innerHTML, /type="radio" name="cardWidth" value="half" aria-label="Half column" checked/);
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
    gallery.galleryShape = 'landscape';
    gallery.items.push({id: 'framed', title: '', detail: '', url: '', image: 'data:image/jpeg;base64,AAAA'});
    editProfileItem(area.id, gallery, gallery.items[0]);
  `);
  assert.match(hq.select('#fields').innerHTML, /name="photoFrame" value="landscape"/);
  hq.submitEditor({itemTitle: '', itemDetail: '', itemURL: '', photoFrame: 'landscape', photoX: '25', photoY: '72'});
  const reopened = openHq(hq.storage, hq.location.hash);
  const gallery = reopened.state().areas[0].cards.at(-1);
  assert.equal(gallery.title, '');
  assert.equal(gallery.galleryShape, 'landscape');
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
  assert.match(reopened.view(), /reading-rotation--wide/);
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
    state.daily.cards.push(routine);
    rotation.readingPickId = 'second';
    setTaskDone('routine', DAILY_ROUTINES_ID, routine.id, step, true);
    setTaskDone('routine', DAILY_ROUTINES_ID, routine.id, step, false);
    setTaskDone('routine', DAILY_ROUTINES_ID, routine.id, step, true);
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
  assert.equal(reopened.view().match(/class="panel profile-photos"/g).length, 2);
  assert.match(reopened.view(), /data-card-width="half" data-half-card-type="photos"/);
});

test('paired half-column cards fill height on all grids and older Pinboard backups still load', async () => {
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
    const placement = JSON.parse(hq.run(result));
    assert.deepEqual(placement.map(card => card.matchedHeight), [260, undefined, 215, undefined]);
    assert.equal(placement[0].span, placement[1].span);
    assert.equal(placement[2].span, placement[3].span);
  }
  const fixed = JSON.parse(hq.run(`pack(4, [
    {id:'short', row:1, start:0}, {id:'tall', row:1, start:1},
    {id:'second-short', row:40, start:0}, {id:'second-tall', row:40, start:1},
  ])`));
  assert.equal(fixed[0].matchedHeight, 260);
  assert.equal(fixed[2].row, fixed[0].row + fixed[0].span);
  assert.equal(fixed[2].row, fixed[3].row);
  assert.equal(fixed[2].matchedHeight, 215);
  // A photo keeps its own height whether it is the shorter or taller neighbor.
  for (const index of [0, 1]) {
    hq.run(`cards[0].preserveHeight = false; cards[1].preserveHeight = false; cards[${index}].preserveHeight = true`);
    for (const result of ['pack(4)', 'pack(4, undefined, true)', 'pack(2)', `pack(2, [
      {id: 'short', row: 1, start: 0}, {id: 'tall', row: 1, start: 1},
    ])`]) {
      const [short, tall] = JSON.parse(hq.run(result));
      assert.equal(short.row, tall.row);
      assert.equal(short.matchedHeight, undefined);
      assert.equal(tall.matchedHeight, undefined);
      assert.ok(short.span < tall.span);
    }
  }
  assert.doesNotMatch(hq.view(), /Pinboard card height|Match within column/);
  hq.run('state.pinboard.matchRowHeight = false');
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.equal(restored.state().pinboard.matchRowHeight, false);
});

test('dropping onto a Pinboard gap previews the slot and only moves the dragged card', async () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const cards = [
      {id: 'tall', height: 300}, {id: 'short', height: 72, half: true},
      {id: 'half', height: 100, half: true}, {id: 'held', height: 84, half: true},
    ];
    state.pinboard.cards = cards.map(({id}) => ({id, title: id, type: 'notes', note: '', items: []}));
    const desktop = {cards, track: 4, gutter: 24, columns: 4};
    desktop.placements = placeGridCards(cards, 4, 24, 4);
    let guide;
    const group = {
      dataset: {reorderPortal: '#pinboard'},
      getBoundingClientRect: () => ({left: 0, top: 0, right: 912, bottom: 380, height: 380}),
      hasAttribute: name => name === 'data-reorder-open-slots',
      querySelectorAll: () => [held],
      querySelector: () => guide,
      append(element) { guide = element; element.style = {}; },
    };
    cardGridLayouts.set(group, desktop);
    getComputedStyle = () => ({gridTemplateColumns: '224px 224px 196px 196px', columnGap: '24px'});
    const held = {
      dataset: {reorderItem: 'held'}, isConnected: true, hasAttribute: () => false,
      closest: selector => selector === '[data-reorder-group]' ? group : undefined,
      classList: {add() {}, remove() {}},
    };
    const handle = {closest(selector) { if (selector === '[data-reorder-item]') return held; }};
    const main = document.querySelector('#main');
    main.setPointerCapture = () => {};
    document.elementFromPoint = () => undefined;
    let activate;
    setTimeout = callback => { activate = callback; return 1; };
    requestAnimationFrame = () => 1;
    cancelAnimationFrame = () => {};
    const pointer = {pointerId: 1, button: 0, isPrimary: true, target: handle};
    main.dispatch('pointerdown', {...pointer, clientX: 530, clientY: 110});
    activate();
    window.dispatch('pointermove', {...pointer, clientX: 533, clientY: 111});
    window.dispatch('pointerup', {...pointer, clientX: 533, clientY: 111});
    const movedOnWiggle = Boolean(state.pinboard.slots?.[4]);
    main.dispatch('pointerdown', {...pointer, clientX: 530, clientY: 110});
    activate();
    window.dispatch('pointermove', {...pointer, clientX: 820, clientY: 150});
    let escapeHandled = false;
    window.dispatch('keydown', {key: 'Escape', preventDefault() { escapeHandled = true; }});
    window.dispatch('pointerup', {...pointer, clientX: 820, clientY: 150});
    const movedOnCancel = Boolean(state.pinboard.slots?.[4]);
    main.dispatch('pointerdown', {...pointer, clientX: 530, clientY: 110});
    activate();
    window.dispatch('pointermove', {...pointer, clientX: 820, clientY: 150});
    window.dispatch('pointerup', {...pointer, clientX: 820, clientY: 150});
    const positions = placeGridCards(cards, 4, 24, 4, state.pinboard.slots[4]);
  `);
  assert.equal(hq.run('movedOnWiggle'), false);
  assert.equal(hq.run('movedOnCancel'), false);
  assert.equal(hq.run('escapeHandled'), true);
  assert.equal(hq.run('guide.dataset.reorderSlot'), '32:3');
  assert.equal(hq.run('guide.style.left'), '716px');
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
    const group = {
      dataset:{reorderPortal:area.id},
      getBoundingClientRect: () => ({left:0, right:912, top:0, bottom:600, height:600}),
      querySelector: () => null,
      append(guide) { guide.style = {}; },
    };
    getComputedStyle = () => ({gridTemplateColumns:'224px 224px 196px 196px', columnGap:'24px'});
    cardGridLayouts.set(group, {cards, placements, slots, track:4, gutter:24, columns:4});
    const preview = findCardGridDrop({dataset:{reorderItem:'fit'}}, group, null, 600, 70);
    moveCardGridItem('fit', undefined, group, {edge:preview.edge, slot:preview.target.dataset.reorderSlot});
  `);
  assert.equal(hq.run('preview.edge'), 'make-room');
  assert.equal(hq.run('preview.target.dataset.reorderSlot'), '1:2');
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
    const dragged = {dataset:{reorderItem:'dragged'}};
    const target = {dataset:{reorderItem:'target'}, getBoundingClientRect:() => ({top:0, height:72})};
    const above = findCardGridDrop(dragged, group, target, 0, 24);
    const below = findCardGridDrop(dragged, group, target, 0, 53);
    const after = reflowGridDrop(layout, 0, 1, below.edge);
    moveCardGridItem('dragged', 'target', group, above);
  `);
  assert.equal(hq.run('gridCardSwap(layout, 0, 1)'), undefined);
  assert.equal(hq.run('above.edge'), 'before');
  assert.equal(hq.run('below.edge'), 'after');
  assert.equal(hq.run('after[0].row'), 25);
  const positions = hq.state().pinboard.slots['4'];
  assert.deepEqual(positions.map(({row, start}) => [row, start]), [[1, 0], [52, 1], [76, 1], [52, 0], [1, 2], [76, 0]]);
  assert.deepEqual(openHq(hq.storage).state().pinboard.slots['4'], positions);
  assert.equal(hq.run(`
    const saved = placeGridCards(cards, 4, 24, 4, state.pinboard.slots[4]);
    saved.every((position, index) => !saved.slice(index + 1).some(other => gridCardsOverlap(position, other)))
  `), true);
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

test('the grid closes saved gaps and ignores drops that only create a gap', () => {
  const hq = openHq(new Map(), '#pinboard');
  hq.run(`
    const card = {id:'single', height:100};
    state.pinboard.cards = [{id:'single', type:'notes', title:'One', items:[]}];
    const slots = [{id:'single', row:70, start:0}];
    const placements = placeGridCards([card], 4, 24, 4, slots);
    const group = {dataset:{reorderPortal:PINBOARD_ROUTE}};
    cardGridLayouts.set(group, {cards:[card], placements, track:4, gutter:24, columns:4});
    moveCardGridItem('single', undefined, group, {slot:'32:0'});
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
    const original = placeDefaultDashboardCards(cards, 4, 24, 4);
    const onScreen = [focus, upcoming];
    const slots = dashboardVisibilitySlots({cards, placements: original, ...metrics}, onScreen);
    const beforeDrop = placeGridCards(onScreen, 4, 24, 4, slots);
    const group = {dataset: {reorderPortal: DASHBOARD_PORTAL_ID}};
    cardGridLayouts.set(group, {cards: onScreen, placements: beforeDrop, slots, ...metrics});
    moveCardGridItem(upcoming.id, undefined, group, {slot: '1:2'});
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
    cardGridLayouts.set(group, {cards, placements, slots, track:4, gutter:24, columns:4});
    moveCardGridItem('notes', undefined, group, {slot:'57:0'});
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
  const restoredPhoto = migrated.data.pinboard.cards[0].items[0];
  assert.deepEqual(restoredPhoto.photoFrame, {shape: 'square', x: 42, y: 70});
  assert.equal(migrated.data.media[0].id, restoredPhoto.mediaId);
  assert.equal(migrated.data.media[0].image, 'data:image/jpeg;base64,AAAA');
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
  restored.submitEditor({cardType: 'photo'});
  assert.match(restored.select('#fields').innerHTML, /Choose from Media Library/);
  restored.select('[name="mediaPhoto"]').dispatch('change', {target: {value: media[0].id}});
  restored.submitEditor({itemTitle: '', itemURL: '', photoFrame: 'square', photoX: '30', photoY: '80', cardWidth: 'half'});
  const next = restored.state();
  assert.equal(next.pinboard.cards[0].items[0].mediaId, media[0].id);
  assert.equal(next.media.length, 1);
  assert.match(restored.view(), /data-photo-frame="square"/);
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
  assert.match(markup(), /Nothing coming up/);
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
  assert.equal(hq.run('nextActionDate(repeating, "area-task", area.id, "tasks", today)'), hq.run('tomorrow'));
  const upcoming = hq.run('renderUpcomingSections(defaultUpcomingSettings(DASHBOARD_PORTAL_ID), {hideFocused: true})');
  assert.match(upcoming, /Warm up/);
  assert.match(upcoming, /data-action-date="[^"]+" disabled/);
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
  assert.equal(hq.run("nextActionDate(weekly, 'routine', area.id, 'routine', today)"), hq.run('tomorrow'));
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
    const placements = placeDefaultDashboardCards(cards, 4, 24, 4);
    cardGridLayouts.set(group, {cards, placements, track: 4, gutter: 24, columns: 4});
    moveCardGridItem(cards[0].id, undefined, group, {slot: '1:0'});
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
    delete state.daily;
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
  assert.match(view, /data-routine-card="routine">\s*<div class="panel-head portal-card-head" data-reorder-handle>\s*<div class="portal-card-heading"><h2 class="inline-card-heading" aria-label="Daily routine">/);
  assert.match(view, /data-reorder-handle-only[^>]*data-dashboard-pin="existing-pin"/);
  assert.doesNotMatch(view, /data-dashboard-pin="existing-pin"[^>]*\bhidden\b/);
  assert.equal(restored.run(`routineDate('practice', '${other.id}', new Date('2026-11-30T07:59:00'))`), '2026-11-29');
  const reloaded = openHq(hq.storage);
  assert.equal(reloaded.state().areas[0].cards[0].dashboardRoutine, undefined);
  assert.equal(reloaded.state().areas[0].cards[1].dashboardRoutine.mode, 'window');
});

test('Daily rhythm creates and opens standalone routines with shared scheduling, steps, and completion', async () => {
  const hq = openHq();
  createArea(hq, 'Spanish');
  hq.clickButton({edit: 'new-routine'});
  hq.submitEditor({name: 'Wind down'});
  const [routine] = hq.state().daily.cards;
  const areaId = '#daily';
  const url = '#daily/' + routine.id;
  assert.equal(hq.location.hash, url);
  assert.doesNotMatch(hq.view().split('</header>')[0], /<h1|data-edit="card-settings"/);
  assert.match(hq.view(), /class="daily-routine-page"[\s\S]*<h1 class="inline-card-heading" aria-label="Wind down">[\s\S]*data-edit="card-settings"/);
  assert.equal(hq.view().match(/<h1[ >]/g).length, 1);
  assert.match(hq.select('#nav').innerHTML, /aria-label="Daily rhythm"[\s\S]*Wind down/);
  assert.deepEqual(hq.state().areas.map(area => area.name), ['Spanish']);
  assert.deepEqual(hq.state().dashboard.cards, []);
  hq.submitInline({add: 'routine', area: areaId, card: routine.id}, 'Set out tomorrow’s clothes');
  const [step] = hq.state().daily.cards[0].items;
  hq.clickButton({edit: 'card-settings', card: routine.id});
  hq.changeRoutineSchedule({routineMode: 'always'});
  hq.location.hash = '#home';
  hq.run('render()');
  assert.match(hq.view(), /data-dashboard-pin=/);
  assert.match(hq.view(), /Set out tomorrow’s clothes/);
  hq.change({toggle: 'routine', area: areaId, card: routine.id, id: step.id}, true);
  assert.match(hq.view(), /class="row done"/);
  assert.equal(hq.run('dailyEntry(day()).routines[0].area'), 'Wind down');
  assert.equal(hq.run("collectHqSearchResults().find(result => result.type === 'Routine step').href"), url);
  assert.equal(hq.run("taskLists(state).find(list => list.areaId === DAILY_ROUTINES_ID).href"), url);
  hq.clickButton({edit: 'new-routine'});
  hq.submitEditor({name: 'Start up'});
  const second = hq.state().daily.cards[1];
  hq.run(`moveDailyRoutine('${second.id}', '${routine.id}')`);
  const restored = openHq();
  await restored.restore(await hq.export());
  assert.deepEqual(restored.state().daily.cards.map(card => card.title), ['Start up', 'Wind down']);
  assert.equal(restored.state().dashboard.cards[0].areaId, areaId);
  restored.location.hash = url;
  restored.run('render()');
  assert.match(restored.view(), /class="row done"/);
});

test('Morning and Evening migrate to standalone routines with resources, pins, and old references intact', async () => {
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
    delete state.daily;
    save();
  `);
  const hq = openHq(old.storage);
  const [morning, evening] = hq.state().daily.cards;
  assert.deepEqual(hq.state().daily.cards.map(card => card.title), ['Morning', 'Evening', 'Mobility']);
  assert.deepEqual(hq.state().areas.map(area => area.name), ['Daily resources']);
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
    id: 'morning-pin', type: 'pinned', areaId: '#daily', cardId: morning.id, dashboardColumn: 'left',
  });
  const savedLinks = hq.state().dashboard.cards[1];
  assert.equal(savedLinks.title, 'Saved links');
  assert.deepEqual(savedLinks.items.map(link => [link.name, link.url]), [
    ['Practice notes', 'https://example.com/practice'], ['Warm-up', 'https://example.com/warm-up'],
  ]);
  assert.match(hq.view(), /Saved links[\s\S]*Practice notes/);
  assert.deepEqual(hq.state().dashboard.upcoming.taskScope, ['#daily', evening.id, 'routine']);
  assert.equal(hq.state().dev.notes[0].page, '#daily/' + evening.id);
  assert.equal(hq.run("todayPlan().priorities[0].source.area"), '#daily');
  assert.equal(hq.run("priorityStatus(todayPlan().priorities[0], resolveTodayTask(todayPlan().priorities[0].source))"), 'done');
  assert.equal(hq.run("dailyEntry(day()).routines[0].text"), 'Morning Pages');
  assert.match(hq.run("renderDashboardBoard(new Date('2026-11-30T22:00:00'))"), /Open routine/);
  hq.location.hash = '#daily/' + morning.id;
  hq.run('render()');
  assert.match(hq.view(), /Start with mate/);
  assert.doesNotMatch(hq.view(), /daily-routine-resources/);
  assert.match(hq.view(), /Start writing/);
  assert.match(hq.select('#nav').innerHTML, /aria-label="Areas"[\s\S]*Daily resources/);
  hq.location.hash = '#evening';
  hq.run('render()');
  assert.match(hq.view(), /<h1 class="inline-card-heading" aria-label="Evening">/);
  const imported = openHq();
  await imported.restore(await hq.export());
  assert.deepEqual(imported.state().daily.cards, hq.state().daily.cards);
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
    state.daily.cards.push(first, second);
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
  assert.deepEqual(hq.state().areas.map(area => area.name), ['Daily resources']);
  assert.deepEqual(resources.tabs.map(tab => tab.title), ['Morning', 'Evening']);
  const [tasks, links] = resources.cards;
  assert.equal(links.items[0].name, 'Calendar');
  assert.deepEqual(hq.state().dashboard.cards.map(pin => [pin.areaId, pin.cardId, pin.dashboardColumn]),
    [[resources.id, tasks.id, 'left'], [resources.id, links.id, 'right']]);
  assert.deepEqual(hq.state().dashboard.upcoming.taskScope, [resources.id, tasks.id, 'area-task']);
  assert.match(hq.view(), /<h1 class="inline-card-heading" aria-label="Morning">/);
  assert.equal(hq.run('resolveTodayTask(todayPlan().priorities[0].source).task.done'), true);
  hq.change({toggle: 'area-task', area: resources.id, card: tasks.id, id: 'prep'}, false);
  assert.deepEqual(hq.state().dayHistory[hq.run('day()')].tasks, []);
  assert.deepEqual(openHq(hq.storage).state().areas, hq.state().areas);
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
  assert.match(earlier, /No completed steps or tasks for this day/);
  assert.match(earlier, /data-history-today/);
  assert.doesNotMatch(earlier, /history-week-review|Send the tape/);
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
    state.daily.cards.push(morning, evening);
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
    addTodayTask({type: 'routine', area: DAILY_ROUTINES_ID, card: evening.id, id: 'evening-step'});
    refreshTimeSensitiveContent();
  `);
  assert.match(hq.view(), /data-routine-card="evening-test">[\s\S]*?data-action-date="2026-11-30"/);
  hq.run('clock = new NativeDate(2026, 11, 1, 0, 5); refreshTimeSensitiveContent()');
  const eveningCheckbox = {toggle: 'routine', area: '#daily', card: 'evening-test', id: 'evening-step', actionDate: '2026-11-30'};
  hq.change(eveningCheckbox, true);
  assert.equal(hq.run("todayPlan('2026-11-30').priorities[1].status"), 'done');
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
  assert.equal(hq.run("actionDone(evening.items[0], 'routine', DAILY_ROUTINES_ID, evening.id)"), false);
  assert.equal(openHq(hq.storage).state().dayHistory['2026-11-30'].plan.priorities[1].status, 'done');
});

test('Weekly Focus Review shows open entries once and carries a linked task into today on request', () => {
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
  assert.match(markup(), /Weekly Focus Review/);
  assert.match(markup(), /data-history-carry="most-recent"/);
  assert.match(markup(), /Seventh day/);
  assert.doesNotMatch(markup(), /data-history-carry="duplicate"|Already sent|Eighth day/);
  assert.equal(hq.run('todayPlan(today)'), undefined);

  const entry = {dataset: {historyCarry: 'most-recent', historyPlanDate: hq.run('archivedDate')}};
  hq.select('#daily-history-dialog').dispatch('click', {target: {closest: () => entry}});
  assert.equal(hq.run('todayPlan(today).priorities.length'), 1);
  assert.equal(hq.run('resolveTodayTask(todayPlan(today).priorities[0].source).task === openTask'), true);
  assert.equal(hq.run('todayPlan(archivedDate).priorities[0].status'), 'pending');
  assert.match(markup(), /In Focus/);
  assert.equal(hq.run("carryWeeklyFocus(archivedDate, 'most-recent')"), false);

  entry.dataset = {historyTask: 'most-recent', historyPlanDate: hq.run('archivedDate')};
  hq.select('#daily-history-dialog').dispatch('click', {target: {closest: () => entry}});
  assert.match(hq.select('#fields').innerHTML, /value="Read the script"/);
});

test('Weekly Focus Review carries standalone entries once and uses the current recurring occurrence', async () => {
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
