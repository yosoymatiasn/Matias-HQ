import { routeHref } from '../app/navigation';
import { comparisonRenderers } from '../compat/rendering-mode';
import {
  actionDate,
  actionDone,
  actionOccurs,
  actionRepeat,
  actionTiming,
} from './action-schedule.js';
import {
  collection,
  day,
  dialog,
  queueInlineEdit,
  removeListItem,
  save,
  saveInlineEdits,
  state,
  storageOK,
} from './app.js';
import { esc } from './html.js';
import { uid } from '../domain/id';
import { field } from './editor-routing.js';
import { render } from './page-render.js';
import { toast } from './browser-feedback.js';
import { cardGridGripMarkup, cardGridItemAttributes } from './card-layout.js';
import { dailyEntry, renderHistoryStatus, setTaskDone } from './daily-history.js';
import { commitFocusEditor, focusEditorOpening } from './focus-controls.js';
import {
  commitFocusTaskCreation,
  focusTaskDestinations,
  showUnavailableFocusDestination,
} from './focus-dialog.js';
import { musicTaskButton } from './music.js';
import { nycValidDate } from './nyc-schedules.js';
import { PERSON_TASK_TYPE } from './people.js';
import { PINBOARD_ROUTE, legacyPinboardTask } from './pinboard.js';
import { DASHBOARD_PORTAL_ID, PROFILE_ROUTE, portalEditor } from './portal-cards.js';
import { reorderEntries } from './reorder.js';
import { routineReadingMarkup } from './spanish-reading.js';
import {
  taskLists,
  taskNotesField,
  taskRowAttributes,
  taskRowDetailsButton,
  taskRowText,
  usesInlineTaskEdit,
  validTaskNotes,
} from './task-dates.js';
import { bindTaskLinksField, readTaskLinks, taskLinksField, validTaskLinks } from './task-links.js';
export function validTodaySource(source) {
  return (
    source &&
    ['priorities', 'tasks', 'area-task', 'routine', PERSON_TASK_TYPE, legacyPinboardTask].includes(
      source.type,
    ) &&
    ['id', 'area'].every((key) => typeof source[key] === 'string') &&
    (source.card === undefined || typeof source.card === 'string') &&
    (source.occurrence === undefined || nycValidDate(source.occurrence)) &&
    (source.taskKey === undefined ||
      (typeof source.taskKey === 'string' && Boolean(source.taskKey)))
  );
}
export function validTodayPlan(plan) {
  if (!plan || typeof plan.intention !== 'string' || !Array.isArray(plan.priorities)) return false;
  return (
    plan.priorities.every(
      (item) =>
        item &&
        ['id', 'text', 'area'].every((key) => typeof item[key] === 'string') &&
        ['pending', 'done', 'short'].includes(item.status) &&
        (item.source === undefined || validTodaySource(item.source)) &&
        (item.cue === undefined || typeof item.cue === 'string') &&
        (item.short === undefined || typeof item.short === 'string') &&
        (item.carriedFrom === undefined ||
          (item.carriedFrom &&
            nycValidDate(item.carriedFrom.date) &&
            typeof item.carriedFrom.id === 'string' &&
            Boolean(item.carriedFrom.id))) &&
        validTaskNotes(item.notes) &&
        validTaskLinks(item.links) &&
        (item.shortDone === undefined || typeof item.shortDone === 'boolean'),
    ) && new Set(plan.priorities.map((item) => item.id)).size === plan.priorities.length
  );
}
export function todayPlan(date = day()) {
  return state.dayHistory?.[date]?.plan;
}
export function getTodayPlan(date = day()) {
  return (dailyEntry(date).plan ??= {
    intention: '',
    priorities: [],
  });
}
export function resolveTodayTask(source, lists = taskLists(state)) {
  if (!source) return;
  if (source.taskKey) return findUniqueTask(lists, (task) => task.taskKey === source.taskKey);
  const candidates = lists.filter(
    (list) => list.type === source.type && list.areaId === source.area,
  );
  const matchId = (task) => task.id === source.id;
  if (source.card !== undefined) {
    const exact = findUniqueTask(
      candidates.filter((list) => list.cardId === source.card),
      matchId,
    );
    if (exact) return exact;
  }
  return findUniqueTask(candidates, matchId);
}
export function findUniqueTask(lists, matches) {
  let found;
  for (const list of lists) {
    for (const task of list.items) {
      if (!matches(task)) continue;
      if (found) return undefined;
      found = {
        list,
        task,
      };
    }
  }
  return found;
}
export function todayTaskSource(list, task) {
  return {
    type: list.type,
    area: list.areaId,
    card: list.cardId,
    id: task.id,
    ...(task.taskKey
      ? {
          taskKey: task.taskKey,
        }
      : {}),
  };
}
export function migrateFocusTaskKeys(data) {
  const priorities = Object.values(data.dayHistory ?? {}).flatMap(
    (entry) => entry.plan?.priorities ?? [],
  );
  const legacy = priorities.filter(({ source }) => source && !source.taskKey);
  if (!legacy.length) return false;
  const lists = taskLists(data);
  let changed = false;
  for (const { source } of legacy) {
    let linked = resolveTodayTask(source, lists);
    // Older Dashboard moves kept the card and task IDs except when a card ID collided.
    if (
      !linked &&
      source.type === 'area-task' &&
      source.area === DASHBOARD_PORTAL_ID &&
      source.card
    ) {
      const moved = lists.filter(
        (list) =>
          list.type === source.type &&
          list.cardId === source.card &&
          list.areaId !== PROFILE_ROUTE &&
          list.areaId !== PINBOARD_ROUTE,
      );
      linked = findUniqueTask(moved, (task) => task.id === source.id);
    }
    if (!linked) continue;
    source.taskKey = linked.task.taskKey ??= uid();
    changed = true;
  }
  return changed;
}
export function migrateLegacyFocus(data) {
  const old = data.focus;
  if (!old || !nycValidDate(old.date)) return false;
  const entry = dailyEntry(old.date, data);
  if (!entry.plan) {
    const linked = resolveTodayTask(old.source, taskLists(data));
    const priorStatus = entry.focus?.status ?? old.status;
    const status =
      old.date === day() && linked
        ? linked.task.done
          ? 'done'
          : old.status === 'short'
            ? 'short'
            : 'pending'
        : priorStatus;
    entry.plan = {
      intention: '',
      priorities: [
        {
          id: uid(),
          text: old.text,
          area: linked?.list.name ?? '',
          status,
          cue: old.cue,
          short: old.short,
          shortDone: status === 'short',
          ...(linked
            ? {
                source: todayTaskSource(linked.list, linked.task),
              }
            : {}),
        },
      ],
    };
  }
  delete data.focus;
  return true;
}
export function todayPriorityFor(source, plan = todayPlan()) {
  if (!plan?.priorities.length) return;
  const key =
    source.taskKey ??
    collection(source.type, source.area, source.card)?.find((task) => task.id === source.id)
      ?.taskKey;
  return plan.priorities.find(({ source: saved }) => {
    if (saved?.taskKey) return saved.taskKey === key;
    return (
      saved?.type === source.type &&
      saved.area === source.area &&
      saved.id === source.id &&
      ((saved.card ?? '') === (source.card ?? '') ||
        resolveTodayTask(saved)?.list.cardId === (source.card ?? ''))
    );
  });
}
export function addTodayTask(source, date) {
  const linked = resolveTodayTask(source);
  if (!canAddTodayTask(linked, date) || todayPriorityFor(source, todayPlan(date) ?? null))
    return false;
  linkTodayTask(linked.list, linked.task, date);
  return true;
}
export function canAddTodayTask(linked, date) {
  if (!linked) return false;
  const { task, list } = linked;
  const occurrence = date ?? actionDate(list.type, list.areaId, list.cardId);
  return (
    actionOccurs(task, list.type, occurrence) &&
    !actionDone(task, list.type, list.areaId, list.cardId, occurrence)
  );
}
export function focusTaskChoices(date) {
  const plan = todayPlan(date) ?? null;
  return taskLists(state)
    .flatMap((list) =>
      list.items
        .filter((task) => canAddTodayTask({ task, list }, date))
        .map((task) => ({
          source: todayTaskSource(list, task),
          text: task.text,
          area: list.name,
        })),
    )
    .filter((option) => !todayPriorityFor(option.source, plan));
}
export function linkTodayTask(list, task, date) {
  task.taskKey ??= uid();
  const source = todayTaskSource(list, task);
  if (actionRepeat(task, list.type) !== 'once')
    source.occurrence = date ?? actionDate(list.type, list.areaId, list.cardId);
  getTodayPlan(date).priorities.push({
    id: uid(),
    source,
    text: task.text,
    area: list.name,
    status: 'pending',
  });
}
export function removeTodayPriority(id, keyboard = false, date = day()) {
  if (
    removeListItem(() => todayPlan(date)?.priorities, id, 'Focus item', {
      removed: 'Removed from Today’s Focus.',
      restored: 'Restored to Today’s Focus.',
    }) &&
    keyboard
  )
    document.querySelector('#toast-undo').focus({
      preventScroll: true,
    });
}
export function toggleTodayTask(source) {
  const selected = todayPriorityFor(source);
  if (selected) todayPlan().priorities = todayPlan().priorities.filter((item) => item !== selected);
  else if (!addTodayTask(source)) return;
  save();
  render();
  if (storageOK) toast(selected ? 'Removed from Today’s Focus.' : 'Added to Today’s Focus.');
  const action = [...document.querySelectorAll('[data-focus-task]')].find(
    ({ dataset }) =>
      dataset.focusTask === source.type &&
      dataset.area === source.area &&
      dataset.card === source.card &&
      dataset.id === source.id,
  );
  const priority = selected ? undefined : todayPriorityFor(source);
  const focusTask =
    action ??
    [...document.querySelectorAll('[data-today-priority]')].find(
      (input) => input.dataset.todayPriority === priority?.id,
    );
  focusTask?.focus({
    preventScroll: true,
  });
}
export function todayTaskAction(item, type, area, card) {
  if (!actionOccurs(item, type, actionDate(type, area, card))) return '';
  const selected = Boolean(
    todayPriorityFor({
      type,
      area,
      card,
      id: item.id,
    }),
  );
  if (actionDone(item, type, area, card) && !selected) return '';
  const hint = selected ? 'Remove from Today’s Focus' : 'Add to Today’s Focus';
  return `<button type="button" class="portal-icon-button focus-pick-compact" data-focus-task="${type}"
    data-area="${esc(area)}" data-card="${esc(card)}" data-id="${esc(item.id)}"
    aria-label="Focus for today: ${esc(item.text)}" title="${hint}" aria-pressed="${selected}">
    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10" r="2.5" fill="currentColor"/></svg>
  </button>`;
}
export function priorityStatus(priority, linked) {
  if (!linked) return priority.status;
  const { task, list } = linked;
  if (actionDone(task, list.type, list.areaId, list.cardId, priority.source?.occurrence))
    return 'done';
  return priority.shortDone ? 'short' : 'pending';
}
export function snapshotTodayTask(task, type, area, card, completedDate) {
  const today = day();
  const source = {
    type,
    area,
    card,
    id: task.id,
    taskKey: task.taskKey,
  };
  const linked = {
    task,
    list: {
      type,
      areaId: area,
      cardId: card,
    },
  };
  const priority = todayPriorityFor(source, todayPlan(today) ?? null);
  if (priority) {
    if (!completedDate) {
      if (actionRepeat(task, type) === 'once') delete priority.source.occurrence;
      else priority.source.occurrence ??= actionDate(type, area, card);
    }
    priority.text = task.text;
    if (
      !completedDate ||
      !priority.source.occurrence ||
      priority.source.occurrence === completedDate
    ) {
      priority.status = priorityStatus(priority, linked);
    }
  }
  // An overnight routine can still belong to yesterday after the calendar rolls over.
  if (completedDate && completedDate !== today) {
    const previous = todayPriorityFor(source, todayPlan(completedDate) ?? null);
    if (
      previous &&
      (previous.source.occurrence === completedDate ||
        (type === 'routine' && actionRepeat(task, type) === 'once' && !previous.source.occurrence))
    ) {
      previous.status = priorityStatus(previous, linked);
    }
  }
}
export function setTodayPriority(id, done, shortVersion = false) {
  const priority = todayPlan()?.priorities.find((item) => item.id === id);
  if (!priority) return false;
  const linked = resolveTodayTask(priority.source);
  if (shortVersion) {
    priority.shortDone = !priority.shortDone;
    priority.status = priorityStatus(
      {
        ...priority,
        status: priority.shortDone ? 'short' : 'pending',
      },
      linked,
    );
  } else if (linked) {
    const { list, task } = linked;
    if (!setTaskDone(list.type, list.areaId, list.cardId, task, done, priority.source?.occurrence))
      return false;
  } else if (!priority.source) {
    priority.status = done ? 'done' : 'pending';
    if (!done) priority.shortDone = false;
  } else return false;
  return true;
}
export function editStandalonePriority(id) {
  if (window.hqBridge?.tryFocusEditor(id)) return;
  if (!comparisonRenderers) return;
  const priority = todayPlan()?.priorities.find((item) => item.id === id);
  if (!priority || resolveTodayTask(priority.source)) return;
  const opening = focusEditorOpening(id);
  if (!opening) return;
  const editor = portalEditor(
    'Edit task',
    `${field('Task', 'taskText', priority.text)}${taskNotesField(priority)}${taskLinksField(priority)}`,
    (fields) => {
      const links = readTaskLinks(editor);
      if (!links) return false;
      return commitFocusEditor(opening, {
        text: fields.taskText.value,
        notes: fields.taskNotes.value,
        links,
      }).ok;
    },
  );
  bindTaskLinksField(editor);
}
export function focusPriorityMarkup(priority, lists = taskLists(state), date = day()) {
  const linked = resolveTodayTask(priority.source, lists);
  const text = linked?.task.text ?? priority.text;
  const status = priorityStatus(priority, linked);
  const missing = priority.source && !linked;
  const unavailable =
    linked &&
    !actionOccurs(
      linked.task,
      linked.list.type,
      priority.source?.occurrence ??
        actionDate(linked.list.type, linked.list.areaId, linked.list.cardId),
    );
  const type = linked?.list.type;
  const inline = usesInlineTaskEdit(type);
  const attributes = linked
    ? taskRowAttributes(linked.list.type, linked.list.areaId, linked.list.cardId, linked.task.id)
    : taskRowAttributes('focus', '', '', priority.id);
  return `<li class="focus-priority${status === 'done' ? ' focus-priority-done' : ''}" data-focus-row="${esc(priority.id)}" data-reorder-item="${esc(priority.id)}" ${attributes}${inline ? ' data-inline-task-row' : ''}>
  <input type="checkbox" data-today-priority="${esc(priority.id)}" aria-label="Complete ${esc(text)}"
    ${status === 'done' ? 'checked' : ''} ${missing || unavailable ? 'disabled' : ''}>
  <div class="task-row-copy focus-priority-copy">
    ${taskRowText(linked?.task ?? priority, inline, type, true)}
    ${type === 'routine' ? routineReadingMarkup(linked.task, linked.list.areaId, linked.list.cardId, priority.source?.occurrence ?? actionDate(type, linked.list.areaId, linked.list.cardId)) : ''}
    ${
      linked
        ? `<div class="task-row-meta">
      ${linked.list.href ? `<a href="${esc(routeHref(linked.list.href))}">${esc(linked.list.name)}</a>` : ''}
      ${actionTiming(linked.task, linked.list.type, date)}
      ${musicTaskButton(linked.task)}
    </div>`
        : ''
    }
    ${missing ? '<small>Original task unavailable</small>' : ''}
    ${unavailable ? '<small>Scheduled for another day</small>' : ''}
    ${priority.cue ? `<small>${esc(priority.cue)}</small>` : ''}
    ${
      priority.short
        ? `<details><summary>${status === 'short' ? 'Short version done' : 'Short version'}</summary>
      <small>${esc(priority.short)}</small>
      ${status !== 'done' ? `<button type="button" class="text-button" data-today-short="${esc(priority.id)}">${priority.shortDone ? 'Reopen short version' : 'Mark short version done'}</button>` : ''}
    </details>`
        : ''
    }
  </div>
  <div class="focus-task-actions">
    ${inline ? taskRowDetailsButton(text, type) : ''}
    <button type="button" class="portal-icon-button row-remove" data-remove-today="${esc(priority.id)}"
      aria-label="Remove from Today’s Focus: ${esc(text)}"></button>
  </div>
</li>`;
}
export function focusPanel() {
  const date = day();
  const plan = todayPlan(date);
  const lists = taskLists(state);
  const priorities = plan?.priorities ?? [];
  const intention = plan?.intention ?? '';
  return `<section class="panel focus-panel" data-focus-panel ${cardGridItemAttributes('dashboard:focus', 'left')} aria-labelledby="focus-title">
    ${cardGridGripMarkup()}
    <div class="panel-head portal-card-head"><h2 id="focus-title">Today’s focus</h2></div>
    <div class="focus-intention">
      <textarea class="focus-intention-input inline-text-edit" data-today-intention="${date}" rows="1" maxlength="1000"
        aria-label="Today’s intention" placeholder="Set an intention…">
${esc(intention)}</textarea>
    </div>
    ${
      priorities.length
        ? `<ul class="focus-priorities" data-reorder-group data-reorder-today>
      ${priorities.map((priority) => focusPriorityMarkup(priority, lists, date)).join('')}
    </ul>`
        : ''
    }
    ${state.firstActionPending === true ? '<p class="focus-first-action">What’s one thing you’d like to get done today?</p>' : ''}
    <button type="button" id="today-add-task" class="text-button focus-add" data-edit="today-task">+ Add task</button>
  </section>`;
}
/** @type {typeof import('../compat/runtime-contracts').chooseTodayTask} */
export function chooseTodayTask(query = '') {
  if (window.hqBridge?.tryFocusDialog('pick', query)) return;
  if (!comparisonRenderers) return;
  const choices = focusTaskChoices();
  if (!choices.length) return createTodayTask(query);
  const editor = portalEditor(
    'Add to Today’s Focus',
    `
    <label>Find a task<input type="search" name="todayTaskSearch" value="${esc(query)}" maxlength="250" autocomplete="off"></label>
    <div class="focus-choices">
      ${choices
        .map(
          (
            { text, area },
            index,
          ) => `<button type="submit" class="focus-choice" data-today-choice="${index}"
        data-search="${esc((text + ' ' + area).toLowerCase())}"><span>${esc(text)}</span><small>${esc(area)}</small></button>`,
        )
        .join('')}
    </div>
    <p data-today-empty class="empty" role="status" hidden>No matching tasks.</p>`,
    (_, submitter) => {
      const option =
        submitter?.dataset.todayChoice !== undefined && !submitter.hidden
          ? submitter
          : editor.querySelector('[data-today-choice]:not([hidden])');
      return option ? addTodayTask(choices[Number(option.dataset.todayChoice)].source) : false;
    },
    'Add task',
    {
      secondaryAction:
        '<button type="button" class="text-button" data-create-focus-task>New task</button>',
    },
  );
  const search = editor.querySelector('[name="todayTaskSearch"]');
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    let visible = false;
    for (const option of editor.querySelectorAll('[data-today-choice]')) {
      option.hidden = !option.dataset.search.includes(query);
      visible ||= !option.hidden;
    }
    editor.querySelector('[data-today-empty]').hidden = visible;
  };
  search.addEventListener('input', filter);
  if (query) filter();
  dialog
    .querySelector('[data-create-focus-task]')
    .addEventListener('click', () => createTodayTask(search.value.trim()));
}
export function createTodayTask(draft = '') {
  if (window.hqBridge?.tryFocusDialog('create', draft)) return;
  if (!comparisonRenderers) return;
  const canReturnToPicker = focusTaskChoices().length > 0;
  const destinations = focusTaskDestinations();
  const options =
    canReturnToPicker || destinations.length > 1
      ? destinations
          .map(({ value, label }) => `<option value="${esc(value)}">${esc(label)}</option>`)
          .join('')
      : '';
  const editor = portalEditor(
    canReturnToPicker ? 'New task in Focus' : 'Add a task to Focus',
    `
    <label>Task<input name="taskText" value="${esc(draft)}" maxlength="250" aria-required="true" aria-describedby="focus-task-error"></label>
    <p class="editor-field-error" id="focus-task-error" role="alert"></p>
    ${options ? `<label>Save to<select name="taskList">${options}</select></label>` : ''}`,
    (fields) => {
      if (!fields.taskText.value.trim()) {
        editor.querySelector('#focus-task-error').textContent = 'Enter a task name.';
        fields.taskText.setAttribute('aria-invalid', 'true');
        fields.taskText.focus();
        return false;
      }
      const result = commitFocusTaskCreation(fields.taskText.value, fields.taskList?.value ?? '');
      if (result.unavailable) showUnavailableFocusDestination(result.text);
      return result.ok;
    },
    'Create task',
    {
      secondaryAction: canReturnToPicker
        ? '<button type="button" class="text-button" data-return-focus-picker>Back to tasks</button>'
        : '',
    },
  );
  const task = editor.querySelector('[name="taskText"]');
  task.addEventListener('input', () => {
    editor.querySelector('#focus-task-error').textContent = '';
    task.removeAttribute('aria-invalid');
  });
  dialog
    .querySelector('[data-return-focus-picker]')
    ?.addEventListener('click', () => chooseTodayTask(draft));
}
export function moveTodayPriority(sourceId, targetId) {
  const plan = todayPlan();
  if (!plan) return;
  const ordered = reorderEntries(plan.priorities, sourceId, targetId);
  if (ordered === plan.priorities) return;
  plan.priorities = ordered;
  save();
  render();
  const index = ordered.findIndex((item) => item.id === sourceId);
  document.querySelector('#list-order-status').textContent =
    `${ordered[index].text} moved to position ${index + 1} of ${ordered.length}`;
}
export function todayPlanHistoryEntries(plan, date) {
  const isToday = date === day();
  const lists = taskLists(state);
  return (plan?.priorities ?? []).map((priority) => {
    const linked = resolveTodayTask(priority.source, lists);
    return {
      id: priority.id,
      linked: Boolean(linked),
      status: priorityStatus(priority, isToday && linked),
      text: (isToday ? linked?.task.text : undefined) ?? priority.text,
    };
  });
}
export function renderTodayPlanHistory(plan, date) {
  const entries = todayPlanHistoryEntries(plan, date);
  if (!entries.length) return '';
  return `<section class="history-plan history-section"><h3>Focus priorities</h3>
    <ul class="history-actions">${entries
      .map(
        ({ id, linked, status, text }) =>
          `<li>${linked ? `<button type="button" class="history-task-link" data-history-task="${esc(id)}" aria-label="Open task: ${esc(text)}">${esc(text)}</button>` : `<span>${esc(text)}</span>`}${renderHistoryStatus(status)}</li>`,
      )
      .join('')}</ul>
  </section>`;
}
let initialized = false;
export function initializeTodayPlanModule() {
  if (initialized) return;
  initialized = true;
  document.addEventListener('input', (event) => {
    const input = event.target;
    const date = input.dataset.todayIntention;
    if (!date || input.dataset.reactFocusIntention !== undefined) return;
    const { value } = input;
    queueInlineEdit(`intention:${date}`, () => {
      getTodayPlan(date).intention = value;
      return true;
    });
  });
  document.addEventListener('focusout', (event) => {
    if (
      event.target.dataset.todayIntention &&
      event.target.dataset.reactFocusIntention === undefined
    )
      saveInlineEdits();
  });
  document.addEventListener('keydown', (event) => {
    const input = event.target;
    if (
      !input.dataset.todayIntention ||
      input.dataset.reactFocusIntention !== undefined ||
      event.isComposing
    )
      return;
    if (event.key !== 'Escape' && !(event.key === 'Enter' && (event.metaKey || event.ctrlKey)))
      return;
    event.preventDefault();
    input.blur();
  });
}
