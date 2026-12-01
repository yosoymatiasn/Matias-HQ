const upcomingKinds = {tasks: 'Tasks', routines: 'Routine steps', birthdays: 'Birthdays', nyc: 'Around NYC'};
const upcomingWindows = [2, 7, 14, 30];

function defaultUpcomingSettings(portalId) {
  const dashboard = portalId === DASHBOARD_PORTAL_ID;
  return {kinds: dashboard ? ['tasks', 'nyc'] : ['tasks'], days: 7,
    taskScope: dashboard ? [] : [portalId], nycCategory: ''};
}

function validUpcomingSettings(config) {
  if (!config || !upcomingWindows.includes(config.days) || typeof config.nycCategory !== 'string') return false;
  const {kinds, taskScope} = config;
  return Array.isArray(kinds) && kinds.length > 0 && kinds.every(kind => typeof kind === 'string' && Object.hasOwn(upcomingKinds, kind)) &&
    new Set(kinds).size === kinds.length && Array.isArray(taskScope) && [0, 1, 3].includes(taskScope.length) &&
    taskScope.every(part => typeof part === 'string' && Boolean(part)) &&
    (taskScope.length !== 3 || ['area-task', PERSON_TASK_TYPE, 'routine'].includes(taskScope[2]));
}

function renderUpcomingSections(config, {now = new Date(), hideFocused = false, viewKey = ''} = {}) {
  const today = day(now);
  const sections = [];
  const previous = [...document.querySelectorAll('[data-upcoming-view]')]
    .find(view => view.dataset.upcomingView === viewKey);
  const disclosure = (kind, count, list) => {
    const open = previous?.querySelector(`[data-roundup-kind="${kind}"]`)?.open ?? (kind !== 'nyc');
    return `<section class="roundup-section"><details class="roundup-disclosure" data-roundup-kind="${kind}"${open ? ' open' : ''}>
      <summary><strong>${upcomingKinds[kind]}</strong><small>· ${count}</small></summary>
      ${list}
    </details></section>`;
  };
  for (const kind of ['tasks', 'routines']) {
    if (!config.kinds.includes(kind)) continue;
    const rows = renderUpcomingTaskRows(config.taskScope, today, config.days, hideFocused, kind === 'routines', now);
    if (rows.length) sections.push(disclosure(kind, rows.length, `<ul class="upcoming-task-list">${rows.join('')}</ul>`));
  }
  if (config.kinds.includes('birthdays')) {
    const birthdays = renderUpcomingBirthdays(today, config.days);
    if (birthdays) sections.push(`<section class="roundup-section"><h3>Birthdays</h3>${birthdays}</section>`);
  }
  if (config.kinds.includes('nyc')) {
    const entries = nycEntries().filter(entry => !config.nycCategory || entry.section === config.nycCategory);
    const events = nycOccurrences(entries, now, config.days);
    if (events.length) sections.push(disclosure('nyc', events.length, renderNycUpcomingList(events, {
      showEndTime: true, showDate: true, quietCalendar: true,
    })));
  }
  return sections.length ? `<div class="roundup-sections" data-upcoming-view="${esc(viewKey)}">${sections.join('')}</div>` : '';
}

function upcomingSourceControls(sources, portalId) {
  const groups = {
    tasks: [[[], 'All HQ']],
    nyc: [['', 'All categories'], ...state.nycCategories.map(category => [category.id, category.name]),
      [nycUnsorted.id, nycUnsorted.name]],
  };
  if (portalId !== DASHBOARD_PORTAL_ID) groups.tasks.unshift([[portalId], 'This area']);
  const taskScope = JSON.stringify(sources.tasks);
  if (sources.tasks && !groups.tasks.some(([scope]) => JSON.stringify(scope) === taskScope)) {
    const [area, card, type] = sources.tasks;
    const list = taskLists(state).find(list => list.areaId === area && list.cardId === card && list.type === type);
    groups.tasks.push([sources.tasks, list?.cardName ?? portalById(area)?.name ?? 'Saved task scope']);
  }
  if (sources.nyc !== null && !groups.nyc.some(([id]) => id === sources.nyc)) {
    groups.nyc.push([sources.nyc, 'Unavailable category']);
  }
  const option = (kind, scope, label, selected) => `<option value="${esc(JSON.stringify([kind, scope]))}"${selected ? ' selected' : ''}>${esc(upcomingKinds[kind] + ' · ' + label)}</option>`;
  const active = [];
  const available = [];
  for (const [kind, options] of Object.entries(groups)) {
    const current = sources[kind];
    const choices = options.map(([scope, label]) =>
      option(kind, scope, label, JSON.stringify(scope) === JSON.stringify(current))).join('');
    if (current === null) {
      available.push(`<optgroup label="${upcomingKinds[kind]}">${choices}</optgroup>`);
    } else {
      active.push(`<select data-upcoming-source aria-label="${upcomingKinds[kind]} scope">${choices}
        <option value="${esc(JSON.stringify([kind, null]))}">Remove from card</option>
      </select>`);
    }
  }
  return `${active.join('')}${available.length ? `<select class="upcoming-add-source" data-upcoming-add-source aria-label="Add source">
    <option value="" selected disabled>+ Add source</option>${available.join('')}
  </select>` : ''}`;
}

function upcomingFields(config, portalId) {
  const sources = {
    tasks: config.kinds.includes('tasks') ? config.taskScope : null,
    nyc: config.kinds.includes('nyc') ? config.nycCategory : null,
  };
  return `<fieldset class="upcoming-sources" data-upcoming-source-picker>
    <legend>Sources</legend>
    <input type="hidden" name="upcomingSources" value="${esc(JSON.stringify(sources))}">
    <div class="upcoming-source-controls" data-upcoming-source-controls>${upcomingSourceControls(sources, portalId)}</div>
    <p class="quiet-message upcoming-error" data-upcoming-error role="status">${Object.values(sources).every(scope => scope === null) ? 'Add a source to continue.' : ''}</p>
  </fieldset>
  <label>Days ahead<select name="upcomingDays">${upcomingWindows.map(days =>
    `<option value="${days}"${days === config.days ? ' selected' : ''}>${days}</option>`).join('')}</select></label>`;
}

function bindUpcomingFields(editor, submit, portalId, container) {
  const picker = editor.querySelector('[data-upcoming-source-picker]');
  if (!picker) return () => {};
  const input = picker.querySelector('[name="upcomingSources"]');
  const controls = picker.querySelector('[data-upcoming-source-controls]');
  const status = picker.querySelector('[data-upcoming-error]');
  const sync = () => {
    const sources = JSON.parse(input.value || '{}');
    const empty = sources.tasks === null && sources.nyc === null;
    submit.disabled = !container?.disabled && empty;
    status.textContent = empty ? 'Add a source to continue.' : '';
  };
  picker.addEventListener('change', event => {
    const select = event.target;
    if (!select.matches('[data-upcoming-source], [data-upcoming-add-source]') || !select.value) return;
    const [kind, scope] = JSON.parse(select.value);
    const sources = JSON.parse(input.value);
    sources[kind] = scope;
    input.value = JSON.stringify(sources);
    controls.innerHTML = upcomingSourceControls(sources, portalId);
    sync();
    const next = scope === null ? controls.querySelector('[data-upcoming-add-source]')
      : controls.querySelector(`[aria-label="${upcomingKinds[kind]} scope"]`);
    next?.focus({preventScroll: true});
  });
  sync();
  return sync;
}

function readUpcomingFields(fields) {
  const sources = JSON.parse(fields.upcomingSources.value);
  const config = {
    days: Number(fields.upcomingDays.value),
    kinds: ['tasks', 'nyc'].filter(kind => sources[kind] !== null),
    taskScope: sources.tasks ?? [],
    nycCategory: sources.nyc ?? '',
  };
  if (validUpcomingSettings(config)) return config;
  document.querySelector('#fields [data-upcoming-error]').textContent = 'Add a source to continue.';
}

function editUpcomingSettings(portalId, cardId) {
  const initial = cardId ? portalById(portalId)?.cards.find(card => card.id === cardId) : state.dashboard;
  if (!initial) return;
  const editor = portalEditor('Upcoming filters', upcomingFields(initial.upcoming ?? defaultUpcomingSettings(portalId), portalId), fields => {
    const owner = cardId ? portalById(portalId)?.cards.find(card => card.id === cardId && card.type === 'upcoming') : state.dashboard;
    if (!owner) return false;
    const config = readUpcomingFields(fields);
    if (!config) return false;
    const current = owner.upcoming ?? defaultUpcomingSettings(portalId);
    if (config.days === current.days && config.nycCategory === current.nycCategory &&
        JSON.stringify(config.taskScope) === JSON.stringify(current.taskScope) &&
        config.kinds.length === current.kinds.length && config.kinds.every(kind => current.kinds.includes(kind))) return;
    owner.upcoming = config;
  });
  bindUpcomingFields(editor, document.querySelector('#edit-form [type="submit"]'), portalId);
}
