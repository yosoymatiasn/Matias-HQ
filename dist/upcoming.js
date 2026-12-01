const upcomingKinds = {tasks: 'Tasks', routines: 'Routine steps', birthdays: 'Birthdays', nyc: 'NYC events'};
const upcomingWindows = [2, 7, 14, 30];

function defaultUpcomingSettings(portalId) {
  const dashboard = portalId === DASHBOARD_PORTAL_ID;
  return {kinds: dashboard ? ['tasks', 'birthdays', 'nyc'] : ['tasks'], days: 7,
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

function renderUpcomingNyc(events, builtin) {
  const renderList = rows => renderNycUpcomingList(rows, {
    showEndTime: true, showDate: true, quietCalendar: builtin,
  });
  if (!builtin) return `<section class="roundup-section">
    <h3><a href="${NYC_ROUTE}">Around NYC <span aria-hidden="true">↗</span></a></h3>
    ${renderList(events)}
  </section>`;

  const preview = [];
  const shown = new Set();
  for (const event of events) {
    const {entry, schedule} = event;
    const key = JSON.stringify([entry.id, schedule.label || entry.name, schedule.url || entry.url]);
    if (shown.has(key)) continue;
    preview.push(event);
    shown.add(key);
    if (preview.length === 2) break;
  }
  const more = events.length - preview.length;
  const open = document.querySelector('.roundup-nyc-toggle')?.getAttribute('aria-expanded') === 'true';
  return `<section class="roundup-section roundup-nyc">
    <div class="roundup-nyc-header">
      ${more ? `<button type="button" class="roundup-nyc-toggle" aria-expanded="${open}" aria-controls="roundup-nyc-events">
        <strong>Events</strong><small>· ${more} more</small>
      </button>` : '<h3>Events</h3>'}
      <a class="roundup-nyc-page" href="${NYC_ROUTE}">Around NYC</a>
    </div>
    <div data-roundup-nyc-preview${more && open ? ' hidden' : ''}>${renderList(preview)}</div>
    ${more ? `<div id="roundup-nyc-events"${open ? '' : ' hidden'}>${renderList(events)}</div>` : ''}
  </section>`;
}

document.addEventListener('click', event => {
  const toggle = event.target.closest('.roundup-nyc-toggle');
  if (!toggle) return;
  const open = toggle.getAttribute('aria-expanded') === 'true';
  const section = toggle.closest('.roundup-nyc');
  toggle.setAttribute('aria-expanded', String(!open));
  section.querySelector('[data-roundup-nyc-preview]').hidden = !open;
  section.querySelector('#roundup-nyc-events').hidden = open;
});

function renderUpcomingSections(config, {now = new Date(), builtin = false} = {}) {
  const today = day(now);
  const sections = [];
  const taskRows = rows => `<ul class="upcoming-task-list">${rows.join('')}</ul>`;
  for (const [kind, label] of [['tasks', 'Tasks'], ['routines', 'Routine steps']]) {
    if (!config.kinds.includes(kind)) continue;
    const {due, later} = renderUpcomingTaskGroups(config.taskScope, today, config.days, builtin, kind === 'routines', now);
    if (!due.length && !later.length) continue;

    const onlyLater = builtin && !due.length;
    const laterOpen = document.querySelector(`.dashboard-roundup .roundup-later[data-roundup-kind="${kind}"]`)?.open;
    const item = kind === 'routines' ? 'step' : 'task';
    const laterLabel = onlyLater ? `<strong>${label}</strong><small>· ${later.length} later</small>`
      : `Later <small>${later.length} ${item}${later.length === 1 ? '' : 's'}</small>`;
    const tasks = builtin ? [due.length ? taskRows(due) : '',
      later.length ? `<details class="roundup-later" data-roundup-kind="${kind}"${laterOpen ? ' open' : ''}>
        <summary>${laterLabel}</summary>
        ${taskRows(later)}
      </details>` : ''].join('') : taskRows([...due, ...later]);
    sections.push(`<section class="roundup-section">${onlyLater ? '' : `<h3>${label}</h3>`}${tasks}</section>`);
  }
  if (config.kinds.includes('birthdays')) {
    const birthdays = renderUpcomingBirthdays(today, config.days);
    if (birthdays) sections.push(`<section class="roundup-section"><h3>Birthdays</h3>${birthdays}</section>`);
  }
  if (config.kinds.includes('nyc')) {
    const entries = nycEntries().filter(entry => !config.nycCategory || entry.section === config.nycCategory);
    const events = nycOccurrences(entries, now, config.days);
    if (events.length) sections.push(renderUpcomingNyc(events, builtin));
  }
  return sections.length ? `<div class="roundup-sections">${sections.join('')}</div>` : '';
}

function upcomingFields(config) {
  const sources = [[[], 'All HQ']];
  const taskSources = taskLists(state);
  const areas = [[DASHBOARD_PORTAL_ID, 'Dashboard'], [PINBOARD_ROUTE, 'Pinboard'],
    ...(state.daily.cards.length ? [[DAILY_ROUTINES_ID, 'Daily rhythm']] : []),
    ...state.areas.map(area => [area.id, area.name])];
  for (const [areaId, name] of areas) {
    sources.push([[areaId], name]);
    for (const list of taskSources.filter(list => list.areaId === areaId)) {
      const label = list.type === PERSON_TASK_TYPE ? `${name} · ${list.name} · ${list.cardName}` : `${name} · ${list.cardName}`;
      sources.push([[areaId, list.cardId, list.type], label]);
    }
  }
  for (const person of relationshipsArea()?.people ?? []) {
    sources.push([[personURL(person.id)], `${person.name} · All reminders`]);
  }
  const selectedSource = JSON.stringify(config.taskScope);
  const sourceOptions = sources.map(([scope, title]) => [JSON.stringify(scope), title]);
  if (!sourceOptions.some(([value]) => value === selectedSource)) {
    const legacy = config.taskScope.length === 1 && state.daily.cards.find(card => card.routineSourceAreaId === config.taskScope[0]);
    sourceOptions.push([selectedSource, legacy ? `${legacy.title} · original scope` : 'Unavailable task source']);
  }
  const categories = [['', 'All NYC categories'], ...state.nycCategories.map(category => [category.id, category.name]),
    [nycUnsorted.id, nycUnsorted.name]];
  if (!categories.some(([id]) => id === config.nycCategory)) categories.push([config.nycCategory, 'Unavailable NYC category']);
  const option = (value, label, selected) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
  return `<fieldset class="upcoming-kinds"><legend>Show</legend>
    ${Object.entries(upcomingKinds).map(([kind, label]) => `<label><input type="checkbox" name="upcoming-${kind}"${config.kinds.includes(kind) ? ' checked' : ''}> ${label}</label>`).join('')}
  </fieldset>
  <label>Days ahead<select name="upcomingDays">${upcomingWindows.map(days => option(days, String(days), config.days)).join('')}</select></label>
  <label>Task or routine source<select name="upcomingTaskScope">${sourceOptions.map(([value, label]) => option(value, label, selectedSource)).join('')}</select></label>
  <label>NYC category<select name="upcomingNycCategory">${categories.map(([value, label]) => option(value, label, config.nycCategory)).join('')}</select></label>
  <p class="quiet-message upcoming-error" data-upcoming-error role="status"></p>`;
}

function readUpcomingFields(fields) {
  const config = {
    days: Number(fields.upcomingDays.value),
    kinds: Object.keys(upcomingKinds).filter(kind => fields[`upcoming-${kind}`]?.checked),
    taskScope: JSON.parse(fields.upcomingTaskScope.value),
    nycCategory: fields.upcomingNycCategory.value,
  };
  if (validUpcomingSettings(config)) return config;
  document.querySelector('#fields [data-upcoming-error]').textContent = 'Choose at least one item type.';
}

function editUpcomingSettings(portalId, cardId) {
  const initial = cardId ? portalById(portalId)?.cards.find(card => card.id === cardId) : state.dashboard;
  if (!initial) return;
  portalEditor('Upcoming filters', upcomingFields(initial.upcoming ?? defaultUpcomingSettings(portalId)), fields => {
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
}
