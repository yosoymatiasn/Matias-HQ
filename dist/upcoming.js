const upcomingKinds = {tasks: 'Tasks', routines: 'Routine steps', birthdays: 'Birthdays', nyc: 'Around NYC'};
const upcomingWindows = [2, 7, 14, 30];

function defaultUpcomingSettings(portalId) {
  const dashboard = portalId === DASHBOARD_PORTAL_ID;
  return {kinds: dashboard ? ['tasks', 'nyc'] : ['tasks'], days: 7,
    taskScope: dashboard ? [] : [portalId], nycCategories: []};
}

function validUpcomingSettings(config) {
  if (!config || !upcomingWindows.includes(config.days)) return false;
  if (config.nycCategories === undefined) {
    if (typeof config.nycCategory !== 'string') return false;
  } else if (!Array.isArray(config.nycCategories) ||
    !config.nycCategories.every(id => typeof id === 'string' && Boolean(id)) ||
    new Set(config.nycCategories).size !== config.nycCategories.length) return false;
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
    const categories = upcomingNycCategories(config);
    const entries = nycEntries().filter(entry => !categories.length || categories.includes(entry.section));
    const events = nycOccurrences(entries, now, config.days);
    if (events.length) sections.push(disclosure('nyc', events.length, renderNycUpcomingList(events, {
      showEndTime: true, showDate: true, quietCalendar: true,
    })));
  }
  return sections.length ? `<div class="roundup-sections" data-upcoming-view="${esc(viewKey)}">${sections.join('')}</div>` : '';
}

function upcomingNycCategories(config) {
  return config.nycCategories ?? (config.nycCategory ? [config.nycCategory] : []);
}

function upcomingTaskOptions(scope, portalId) {
  const options = [[[], 'All HQ']];
  if (portalId !== DASHBOARD_PORTAL_ID) options.unshift([[portalId], 'This area']);
  if (scope && !options.some(([value]) => JSON.stringify(value) === JSON.stringify(scope))) {
    const [area, card, type] = scope;
    const list = taskLists(state).find(list => list.areaId === area && list.cardId === card && list.type === type);
    options.push([scope, list?.cardName ?? portalById(area)?.name ?? 'Saved task scope']);
  }
  return options;
}

function upcomingNycOptions(selected = []) {
  const categories = [...state.nycCategories, nycUnsorted];
  for (const id of selected ?? []) {
    if (!categories.some(category => category.id === id)) categories.push({id, name: 'Unavailable category'});
  }
  return categories;
}

function upcomingNycSelection(selected, categories) {
  if (!selected.length) return 'All categories';
  if (selected.length === 1) return categories.find(category => category.id === selected[0])?.name ?? 'Unavailable category';
  return `${selected.length} NYC categories`;
}

function upcomingSummary(sources, portalId, days) {
  const summary = [];
  if (sources.tasks) {
    const scope = upcomingTaskOptions(sources.tasks, portalId)
      .find(([value]) => JSON.stringify(value) === JSON.stringify(sources.tasks))[1];
    summary.push(scope === 'This area' ? 'This area’s tasks' : scope === 'All HQ' ? 'All HQ tasks' : scope);
  }
  if (sources.nyc) {
    const label = upcomingNycSelection(sources.nyc, upcomingNycOptions(sources.nyc));
    summary.push(sources.nyc.length > 1 ? label : `Around NYC · ${label}`);
  }
  summary.push(`${days} days`);
  return summary.join(' · ');
}

function upcomingSourceControls(sources, portalId, nycOpen = false) {
  const taskOptions = upcomingTaskOptions(sources.tasks, portalId);
  const categories = upcomingNycOptions(sources.nyc);
  const option = (kind, scope, label, selected = false) =>
    `<option value="${esc(JSON.stringify([kind, scope]))}"${selected ? ' selected' : ''}>${esc(upcomingKinds[kind] + ' · ' + label)}</option>`;
  const taskChoices = taskOptions.map(([scope, label]) =>
    option('tasks', scope, label, JSON.stringify(scope) === JSON.stringify(sources.tasks))).join('');
  const active = [];
  const available = [];
  if (sources.tasks === null) available.push(`<optgroup label="Tasks">${taskChoices}</optgroup>`);
  else active.push(`<select data-upcoming-source aria-label="Tasks scope">${taskChoices}
    <option value="${esc(JSON.stringify(['tasks', null]))}">Remove from card</option>
  </select>`);
  if (sources.nyc === null) available.push(`<optgroup label="Around NYC">${option('nyc', [], 'All categories')}
    ${categories.map(({id, name}) => option('nyc', [id], name)).join('')}</optgroup>`);
  else active.push(`<details class="editor-disclosure upcoming-nyc-categories" data-upcoming-nyc${nycOpen ? ' open' : ''}>
    <summary>Around NYC <span class="editor-disclosure-value">${esc(upcomingNycSelection(sources.nyc, categories))}</span></summary>
    <fieldset class="upcoming-nyc-options" aria-label="Around NYC categories">
      <label><input type="checkbox" data-upcoming-nyc-category value=""${sources.nyc.length ? '' : ' checked'}> All categories</label>
      ${categories.map(({id, name}) => `<label><input type="checkbox" data-upcoming-nyc-category value="${esc(id)}"${sources.nyc.includes(id) ? ' checked' : ''}> ${esc(name)}</label>`).join('')}
    </fieldset>
    <button type="button" class="text-button" data-remove-upcoming-nyc>Remove from card</button>
  </details>`);
  return `${active.join('')}${available.length ? `<select class="upcoming-add-source" data-upcoming-add-source aria-label="Add source">
    <option value="" selected disabled>+ Add source</option>${available.join('')}
  </select>` : ''}`;
}

function upcomingFields(config, portalId, open = false) {
  const sources = {
    tasks: config.kinds.includes('tasks') ? config.taskScope : null,
    nyc: config.kinds.includes('nyc') ? upcomingNycCategories(config) : null,
  };
  return `<details class="editor-disclosure" data-upcoming-source-picker${open ? ' open' : ''}>
    <summary>What’s shown <span class="editor-disclosure-value" data-upcoming-summary>${esc(upcomingSummary(sources, portalId, config.days))}</span></summary>
    <div class="editor-disclosure-body">
      <fieldset class="upcoming-sources">
        <legend>Sources</legend>
        <input type="hidden" name="upcomingSources" value="${esc(JSON.stringify(sources))}">
        <div class="upcoming-source-controls" data-upcoming-source-controls>${upcomingSourceControls(sources, portalId)}</div>
        <p class="quiet-message upcoming-error" data-upcoming-error role="status">${Object.values(sources).every(scope => scope === null) ? 'Add a source to continue.' : ''}</p>
      </fieldset>
      <label>Days ahead<select name="upcomingDays">${upcomingWindows.map(days =>
        `<option value="${days}"${days === config.days ? ' selected' : ''}>${days}</option>`).join('')}</select></label>
    </div>
  </details>`;
}

function bindUpcomingFields(editor, submit, portalId, container) {
  const picker = editor.querySelector('[data-upcoming-source-picker]');
  if (!picker) return () => {};
  const input = picker.querySelector('[name="upcomingSources"]');
  const controls = picker.querySelector('[data-upcoming-source-controls]');
  const status = picker.querySelector('[data-upcoming-error]');
  const summary = picker.querySelector('[data-upcoming-summary]');
  const days = picker.querySelector('[name="upcomingDays"]');
  const sync = () => {
    if (!input.value) return;
    const sources = JSON.parse(input.value);
    const empty = sources.tasks === null && sources.nyc === null;
    submit.disabled = !container?.disabled && empty;
    status.textContent = empty ? 'Add a source to continue.' : '';
    summary.textContent = empty ? 'Add a source' : upcomingSummary(sources, portalId, days.value);
    if (empty && !container?.disabled) picker.open = true;
  };
  const update = (sources, selector, nycOpen, category) => {
    input.value = JSON.stringify(sources);
    controls.innerHTML = upcomingSourceControls(sources, portalId, nycOpen);
    sync();
    const target = category === undefined ? controls.querySelector(selector)
      : [...controls.querySelectorAll(selector)].find(input => input.value === category);
    target?.focus({preventScroll: true});
  };
  picker.addEventListener('change', ({target}) => {
    if (target === days) return sync();
    const sources = JSON.parse(input.value);
    if (target.matches('[data-upcoming-nyc-category]')) {
      const selected = target.value
        ? target.checked ? [...sources.nyc, target.value] : sources.nyc.filter(id => id !== target.value)
        : [];
      sources.nyc = target.checked || selected.length ? selected : null;
      if (sources.nyc === null) update(sources, '[data-upcoming-add-source]');
      else update(sources, '[data-upcoming-nyc-category]', true, target.value);
    } else if (target.matches('[data-upcoming-source], [data-upcoming-add-source]') && target.value) {
      const [kind, scope] = JSON.parse(target.value);
      sources[kind] = scope;
      const next = scope === null ? '[data-upcoming-add-source]'
        : kind === 'nyc' ? '[data-upcoming-nyc] summary' : '[data-upcoming-source]';
      update(sources, next, kind === 'nyc' || controls.querySelector('[data-upcoming-nyc]')?.open);
    }
  });
  picker.addEventListener('click', event => {
    if (!event.target.closest('[data-remove-upcoming-nyc]')) return;
    const sources = JSON.parse(input.value);
    sources.nyc = null;
    update(sources, '[data-upcoming-add-source]');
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
    nycCategories: sources.nyc ?? [],
  };
  if (validUpcomingSettings(config)) return config;
  document.querySelector('#fields [data-upcoming-error]').textContent = 'Add a source to continue.';
}

function saveUpcomingSettings(owner, fields, portalId) {
  if (!owner) return false;
  const config = readUpcomingFields(fields);
  if (!config) return false;
  const current = owner.upcoming ?? defaultUpcomingSettings(portalId);
  const categories = upcomingNycCategories(current);
  if (config.days === current.days && config.nycCategories.length === categories.length &&
      config.nycCategories.every(id => categories.includes(id)) &&
      JSON.stringify(config.taskScope) === JSON.stringify(current.taskScope) &&
      config.kinds.length === current.kinds.length && config.kinds.every(kind => current.kinds.includes(kind))) return;
  owner.upcoming = config;
}

function editUpcomingSettings(portalId) {
  const editor = portalEditor('Card settings',
    upcomingFields(state.dashboard.upcoming ?? defaultUpcomingSettings(portalId), portalId),
    fields => saveUpcomingSettings(state.dashboard, fields, portalId));
  bindUpcomingFields(editor, document.querySelector('#edit-form [type="submit"]'), portalId);
}
