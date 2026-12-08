import { comparisonRenderers } from '../compat/rendering-mode';
import { day, dialog, state } from './app.js';
import { esc } from './html.js';
import { describeUpcomingSettings } from './card-settings.js';
import { nycOccurrences, renderNycUpcomingList } from './nyc-schedules.js';
import { nycEntries, nycUnsorted } from './nyc.js';
import { PERSON_TASK_TYPE, renderUpcomingBirthdays } from './people.js';
import {
  DASHBOARD_PORTAL_ID,
  workspaceCardBoards,
  finishLiveCardSettings,
  liveCardEditor,
  portalById,
} from './portal-cards.js';
import { renderUpcomingTaskRows, taskLists } from './task-dates.js';
export const upcomingKinds = {
  tasks: 'Tasks',
  routines: 'Routine steps',
  birthdays: 'Birthdays',
  nyc: 'Around Town',
};
export const upcomingWindows = [2, 7, 14, 30];
export function defaultUpcomingSettings(portalId) {
  const dashboard = portalId === DASHBOARD_PORTAL_ID;
  return {
    kinds: dashboard ? ['tasks', 'nyc'] : ['tasks'],
    days: 7,
    taskScopes: dashboard ? [] : [[portalId]],
    nycCategories: [],
  };
}
export function validUpcomingSettings(config) {
  if (!config || !upcomingWindows.includes(config.days)) return false;
  if (config.nycCategories === undefined) {
    if (typeof config.nycCategory !== 'string') return false;
  } else if (
    !Array.isArray(config.nycCategories) ||
    !config.nycCategories.every((id) => typeof id === 'string' && Boolean(id)) ||
    new Set(config.nycCategories).size !== config.nycCategories.length
  )
    return false;
  const { kinds } = config;
  const scopes =
    config.taskScopes ??
    (Array.isArray(config.taskScope) ? (config.taskScope.length ? [config.taskScope] : []) : null);
  return (
    Array.isArray(kinds) &&
    kinds.length > 0 &&
    kinds.every((kind) => typeof kind === 'string' && Object.hasOwn(upcomingKinds, kind)) &&
    new Set(kinds).size === kinds.length &&
    Array.isArray(scopes) &&
    scopes.every(
      (scope) =>
        Array.isArray(scope) &&
        [1, 3].includes(scope.length) &&
        scope.every((part) => typeof part === 'string' && Boolean(part)) &&
        (scope.length !== 3 || ['area-task', PERSON_TASK_TYPE, 'routine'].includes(scope[2])),
    )
  );
}
export function upcomingTaskScopes(config) {
  return config.taskScopes ?? (config.taskScope?.length ? [config.taskScope] : []);
}
export function renderUpcomingSections(
  config,
  {
    now = new Date(),
    hideFocused = false,
    currentDailyOnly = false,
    viewKey = '',
    openSections,
  } = {},
) {
  const today = day(now);
  const sections = [];
  const previous = [...document.querySelectorAll('[data-upcoming-view]')].find(
    (view) => view.dataset.upcomingView === viewKey,
  );
  const disclosure = (kind, count, list) => {
    const open =
      openSections?.[kind] ??
      previous?.querySelector(`[data-roundup-kind="${kind}"]`)?.open ??
      kind !== 'nyc';
    return `<section class="roundup-section"><details class="roundup-disclosure" data-roundup-kind="${kind}"${open ? ' open' : ''}>
      <summary><strong>${upcomingKinds[kind]}</strong><small>· ${count}</small></summary>
      ${list}
    </details></section>`;
  };
  for (const kind of ['tasks', 'routines']) {
    if (!config.kinds.includes(kind)) continue;
    const rows = renderUpcomingTaskRows(upcomingTaskScopes(config), today, config.days, {
      hideFocused,
      routines: kind === 'routines',
      now,
      currentDailyOnly,
    });
    if (rows.length)
      sections.push(
        disclosure(kind, rows.length, `<ul class="upcoming-task-list">${rows.join('')}</ul>`),
      );
  }
  if (config.kinds.includes('birthdays')) {
    const birthdays = renderUpcomingBirthdays(today, config.days);
    if (birthdays)
      sections.push(`<section class="roundup-section"><h3>Birthdays</h3>${birthdays}</section>`);
  }
  if (config.kinds.includes('nyc')) {
    const categories = upcomingNycCategories(config);
    const entries = nycEntries().filter(
      (entry) => !categories.length || categories.includes(entry.section),
    );
    const events = nycOccurrences(entries, now, config.days);
    if (events.length)
      sections.push(
        disclosure(
          'nyc',
          events.length,
          renderNycUpcomingList(events, {
            showEndTime: true,
            showDate: true,
            quietCalendar: true,
          }),
        ),
      );
  }
  return sections.length
    ? `<div class="roundup-sections" data-upcoming-view="${esc(viewKey)}">${sections.join('')}</div>`
    : '';
}
export function upcomingNycCategories(config) {
  return config.nycCategories ?? (config.nycCategory ? [config.nycCategory] : []);
}
export function upcomingTaskOptions(scopes, portalId) {
  const options = workspaceCardBoards()
    .filter(({ id }) => id !== portalId)
    .map(({ id, label }) => [[id], label]);
  if (portalId !== DASHBOARD_PORTAL_ID) options.unshift([[portalId], 'This area']);
  const lists = taskLists(state);
  for (const scope of scopes ?? []) {
    if (options.some(([value]) => JSON.stringify(value) === JSON.stringify(scope))) continue;
    const [area, card, type] = scope;
    const list = lists.find(
      (list) => list.areaId === area && list.cardId === card && list.type === type,
    );
    options.push([scope, list?.cardName ?? portalById(area)?.name ?? 'Saved task scope']);
  }
  return options;
}
export function upcomingTaskSelection(scopes, options) {
  if (!scopes.length) return 'All HQ';
  if (scopes.length === 1)
    return options.find(([scope]) => JSON.stringify(scope) === JSON.stringify(scopes[0]))[1];
  return scopes.every((scope) => scope.length === 1)
    ? `${scopes.length} areas`
    : `${scopes.length} task scopes`;
}
export function upcomingNycOptions(selected = []) {
  const categories = [...state.nycCategories, nycUnsorted];
  for (const id of selected ?? []) {
    if (!categories.some((category) => category.id === id))
      categories.push({
        id,
        name: 'Unavailable category',
      });
  }
  return categories;
}
export function upcomingNycSelection(selected, categories) {
  if (!selected.length) return 'All categories';
  if (selected.length === 1)
    return (
      categories.find((category) => category.id === selected[0])?.name ?? 'Unavailable category'
    );
  return `${selected.length} categories`;
}
export function upcomingSummary(sources, portalId, days) {
  const summary = [];
  if (sources.tasks) {
    const scope = upcomingTaskSelection(
      sources.tasks,
      upcomingTaskOptions(sources.tasks, portalId),
    );
    summary.push(`Tasks (${scope})`);
  }
  if (sources.nyc) {
    const label = upcomingNycSelection(sources.nyc, upcomingNycOptions(sources.nyc));
    summary.push(`Around Town (${sources.nyc.length ? label : 'all categories'})`);
  }
  summary.push(`${days} days`);
  return summary.map((part) => `<span>${esc(part)}</span>`).join('&nbsp;· ');
}
export function upcomingSourceControls(sources, portalId, openSources = []) {
  const categories = upcomingNycOptions(sources.nyc);
  const taskOptions = upcomingTaskOptions(sources.tasks, portalId);
  const active = [];
  const available = [];
  for (const { kind, all, options, selection } of [
    {
      kind: 'tasks',
      all: 'All HQ',
      options: taskOptions,
      selection: sources.tasks && upcomingTaskSelection(sources.tasks, taskOptions),
    },
    {
      kind: 'nyc',
      all: 'All categories',
      options: categories.map(({ id, name }) => [id, name]),
      selection: sources.nyc && upcomingNycSelection(sources.nyc, categories),
    },
  ]) {
    const current = sources[kind];
    const label = upcomingKinds[kind];
    if (current === null) {
      const option = (scope, name) =>
        `<option value="${esc(JSON.stringify([kind, scope]))}">${esc(label + ' · ' + name)}</option>`;
      available.push(
        `<optgroup label="${label}">${option([], all)}${options.map(([value, name]) => option([value], name)).join('')}</optgroup>`,
      );
      continue;
    }
    const selected = new Set(current.map((value) => JSON.stringify(value)));
    active.push(`<details class="editor-disclosure upcoming-source-options" data-upcoming-source-kind="${kind}"${openSources.includes(kind) ? ' open' : ''}>
      <summary><span class="upcoming-source-name">${label}</span><span class="editor-disclosure-value">${esc(selection)}</span></summary>
      <fieldset class="upcoming-source-choices" aria-label="${label} scope">
        <label><input type="checkbox" data-upcoming-choice value=""${current.length ? '' : ' checked'}> ${all}</label>
        ${options
          .map(([value, name]) => {
            const key = JSON.stringify(value);
            return `<label><input type="checkbox" data-upcoming-choice value="${esc(key)}"${selected.has(key) ? ' checked' : ''}> ${esc(name)}</label>`;
          })
          .join('')}
      </fieldset>
      <button type="button" class="text-button" data-remove-upcoming-source>Remove from card</button>
    </details>`);
  }
  return `${active.join('')}${
    available.length
      ? `<select class="upcoming-add-source" data-upcoming-add-source aria-label="Add source">
    <option value="" selected disabled>+ Add source</option>${available.join('')}
  </select>`
      : ''
  }`;
}
export function upcomingFields(config, portalId, open = false) {
  const sources = {
    tasks: config.kinds.includes('tasks') ? upcomingTaskScopes(config) : null,
    nyc: config.kinds.includes('nyc') ? upcomingNycCategories(config) : null,
  };
  return `<details class="editor-disclosure upcoming-view-settings" data-upcoming-source-picker${open ? ' open' : ''}>
    <summary><span class="upcoming-view-label">What’s shown</span><span class="editor-disclosure-value" data-upcoming-summary>${upcomingSummary(sources, portalId, config.days)}</span></summary>
    <div class="editor-disclosure-body">
      <fieldset class="upcoming-sources">
        <legend class="visually-hidden">Sources</legend>
        <input type="hidden" name="upcomingSources" value="${esc(JSON.stringify(sources))}">
        <div class="upcoming-source-controls" data-upcoming-source-controls>${upcomingSourceControls(sources, portalId)}</div>
        <p class="quiet-message upcoming-error" data-upcoming-error role="status">${Object.values(sources).every((scope) => scope === null) ? 'Add a source to continue.' : ''}</p>
      </fieldset>
      <div class="upcoming-range">
        <span id="upcoming-days-label">Days ahead</span>
        <div class="upcoming-range-options" role="group" aria-labelledby="upcoming-days-label">
          ${upcomingWindows
            .map(
              (days) => `<label>
            <input class="visually-hidden" type="radio" name="upcomingDays" value="${days}" aria-label="${days} days"${days === config.days ? ' checked' : ''}>
            <span>${days}</span></label>`,
            )
            .join('')}
        </div>
      </div>
    </div>
  </details>`;
}
export function bindUpcomingFields(editor, submit, portalId, container, onChange) {
  const picker = editor.querySelector('[data-upcoming-source-picker]');
  if (!picker) return () => {};
  const input = picker.querySelector('[name="upcomingSources"]');
  const controls = picker.querySelector('[data-upcoming-source-controls]');
  const status = picker.querySelector('[data-upcoming-error]');
  const summary = picker.querySelector('[data-upcoming-summary]');
  const sync = (edited = false) => {
    if (!input.value) return;
    const sources = JSON.parse(input.value);
    const empty = sources.tasks === null && sources.nyc === null;
    if (submit) submit.disabled = !container?.disabled && empty;
    status.textContent = empty ? 'Add a source to continue.' : '';
    summary.innerHTML = empty
      ? 'Add a source'
      : upcomingSummary(
          sources,
          portalId,
          picker.querySelector('[name="upcomingDays"]:checked').value,
        );
    if (empty && !container?.disabled) picker.open = true;
    if (edited && !empty) onChange?.();
  };
  const update = (sources, kind, choice, inputControl) => {
    if (onChange && sources.tasks === null && sources.nyc === null) {
      if (inputControl) inputControl.checked = true;
      status.textContent = 'Add another source before removing this one.';
      return;
    }
    const openSources = [...controls.querySelectorAll('[data-upcoming-source-kind][open]')].map(
      (details) => details.dataset.upcomingSourceKind,
    );
    if (sources[kind] !== null && !openSources.includes(kind)) openSources.push(kind);
    input.value = JSON.stringify(sources);
    controls.innerHTML = upcomingSourceControls(sources, portalId, openSources);
    sync(true);
    const source = controls.querySelector(`[data-upcoming-source-kind="${kind}"]`);
    const target = source
      ? choice === undefined
        ? source.querySelector('summary')
        : [...source.querySelectorAll('[data-upcoming-choice]')].find(
            (input) => input.value === choice,
          )
      : controls.querySelector('[data-upcoming-add-source]');
    target?.focus({
      preventScroll: true,
    });
  };
  picker.addEventListener('change', ({ target }) => {
    if (target.name === 'upcomingDays') return sync(true);
    const sources = JSON.parse(input.value);
    if (target.matches('[data-upcoming-choice]')) {
      const kind = target.closest('[data-upcoming-source-kind]').dataset.upcomingSourceKind;
      const selected = target.value
        ? target.checked
          ? [...sources[kind], JSON.parse(target.value)]
          : sources[kind].filter((value) => JSON.stringify(value) !== target.value)
        : [];
      sources[kind] = target.checked || selected.length ? selected : null;
      update(sources, kind, target.value, target);
    } else if (target.matches('[data-upcoming-add-source]') && target.value) {
      const [kind, scope] = JSON.parse(target.value);
      sources[kind] = scope;
      update(sources, kind);
    }
  });
  picker.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove-upcoming-source]');
    if (!remove) return;
    const kind = remove.closest('[data-upcoming-source-kind]').dataset.upcomingSourceKind;
    const sources = JSON.parse(input.value);
    sources[kind] = null;
    update(sources, kind);
  });
  sync();
  return sync;
}
export function readUpcomingFields(fields) {
  const sources = JSON.parse(fields.upcomingSources.value);
  const config = {
    days: Number(fields.upcomingDays.value),
    kinds: ['tasks', 'nyc'].filter((kind) => sources[kind] !== null),
    taskScopes: sources.tasks ?? [],
    nycCategories: sources.nyc ?? [],
  };
  if (validUpcomingSettings(config)) return config;
  document.querySelector('#fields [data-upcoming-error]').textContent = 'Add a source to continue.';
}
export function applyUpcomingSettings(config, previous, apply) {
  const sameSet = (a, b) => a.length === b.length && a.every((value) => b.includes(value));
  if (
    config.days === previous.days &&
    sameSet(config.kinds, previous.kinds) &&
    sameSet(config.nycCategories, upcomingNycCategories(previous)) &&
    sameSet(
      config.taskScopes.map((scope) => JSON.stringify(scope)),
      upcomingTaskScopes(previous).map((scope) => JSON.stringify(scope)),
    )
  )
    return;
  apply({
    upcoming: config,
  });
}
export function projectUpcomingSettings(config) {
  return Object.freeze({
    sources: Object.freeze({
      tasks: config.kinds.includes('tasks')
        ? Object.freeze(upcomingTaskScopes(config).map((scope) => Object.freeze([...scope])))
        : null,
      nyc: config.kinds.includes('nyc') ? Object.freeze([...upcomingNycCategories(config)]) : null,
    }),
    days: config.days,
    windows: Object.freeze([...upcomingWindows]),
  });
}
export function upcomingSettingsFromSources(sources, days) {
  const config = {
    days,
    kinds: ['tasks', 'nyc'].filter((kind) => sources[kind] !== null),
    taskScopes: sources.tasks ?? [],
    nycCategories: sources.nyc ?? [],
  };
  return validUpcomingSettings(config) ? structuredClone(config) : null;
}
export function changeUpcomingSettings(sources, days, previous, apply) {
  const config = upcomingSettingsFromSources(sources, days);
  if (!config) return false;
  applyUpcomingSettings(config, previous, apply);
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createUpcomingFilterSession} */
export function createUpcomingFilterSession(portalId, opener, renderer) {
  const restoreId = state.restoreId;
  let active = true;
  const current = () => (state.restoreId === restoreId ? state.dashboard : undefined);
  const initial = Object.freeze({
    upcoming: projectUpcomingSettings(current().upcoming ?? defaultUpcomingSettings(portalId)),
  });
  const { editor, apply, isCurrent } = liveCardEditor('Card settings', '', current, {
    opener,
  });
  const session = {
    initial,
    changeUpcoming(sources, days) {
      if (!active || !dialog.open || !isCurrent() || !current()) return false;
      return changeUpcomingSettings(
        sources,
        days,
        current().upcoming ?? defaultUpcomingSettings(portalId),
        apply,
      );
    },
    describeUpcoming(sources, days) {
      return describeUpcomingSettings(sources, portalId, days);
    },
    close() {
      if (!active || !isCurrent()) return;
      dialog.close();
      finishLiveCardSettings?.();
    },
    invalidate() {
      active = false;
    },
  };
  renderer.mount(editor, session);
  return session;
}
export function bindLiveUpcomingFields(editor, portalId, current, apply) {
  bindUpcomingFields(editor, null, portalId, undefined, () => {
    const config = readUpcomingFields(editor.closest('form').elements);
    if (!config) return;
    applyUpcomingSettings(config, current()?.upcoming ?? defaultUpcomingSettings(portalId), apply);
  });
}
/** @type {typeof import('../compat/runtime-contracts').editUpcomingSettings} */
export function editUpcomingSettings(portalId, opener) {
  if (window.hqBridge?.tryUpcomingFilters(portalId, opener)) return;
  if (!comparisonRenderers) return;
  const { editor, apply } = liveCardEditor(
    'Card settings',
    upcomingFields(state.dashboard.upcoming ?? defaultUpcomingSettings(portalId), portalId),
    () => state.dashboard,
    {
      opener,
    },
  );
  bindLiveUpcomingFields(editor, portalId, () => state.dashboard, apply);
}
