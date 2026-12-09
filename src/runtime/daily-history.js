import { comparisonRenderers } from '../compat/rendering-mode';
import {
  actionDate,
  actionDone,
  actionHistoryId,
  actionOccurs,
  actionRepeat,
} from './action-schedule.js';
import { confirmHqAction, releaseDialogToast, toast } from './browser-feedback.js';
import { day, dialog, removeListItem, save, saveInlineEdits, state, storageOK } from './app.js';
import { esc } from './html.js';
import { uid } from '../domain/id';
import { checkInNote } from '../domain/check-ins';
import { render } from './page-render.js';
import {
  legacyHistoryInputs,
  chooseHistoryInput,
  queueHistoryNote,
  respondToCheckIn,
  queueHistoryNumber,
  refreshHistoryLogProjection,
  setHistoryInputVisibility,
} from './history-log.js';
import {
  createHistoryViewSnapshot,
  historyViewRegion,
  historyViewSnapshot,
  refreshHistoryFocus,
  resetHistoryNavigation,
  setHistoryViewSnapshot,
  updateHistoryViewMarker,
} from './history-view.js';
import { nycValidDate } from './nyc-schedules.js';
import { obsidianNoteURL } from '../domain/obsidian-references';
import { PERSON_TASK_TYPE, personReminderList } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  DASHBOARD_PORTAL_ID,
  PROFILE_ROUTE,
  portalById,
  portalCardItems,
  portalCardLabel,
  workspaceCardBoards,
} from './portal-cards.js';
import { completeRoutineReading } from './spanish-reading.js';
import { editTaskDate, localDateOffset, taskLists } from './task-dates.js';
import {
  addTodayTask,
  canAddTodayTask,
  getTodayPlan,
  renderTodayPlanHistory,
  resolveTodayTask,
  snapshotTodayTask,
  todayPlan,
  todayPriorityFor,
  validTodayPlan,
} from './today-plan.js';
export const defaultDailyInputs = [
  {
    id: 'spanish-speaking',
    name: 'Spanish speaking',
    unit: 'minutes',
    type: 'number',
  },
  {
    id: 'voice-work',
    name: 'Voice work',
    unit: '',
    type: 'check',
  },
];
/** @type {typeof import('../compat/runtime-contracts').dailyHistoryDialog} */
export let dailyHistoryDialog;
export let historyDate;
export function validDailyData(history, inputs) {
  const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
  const action = (item) =>
    item && ['id', 'text', 'area'].every((key) => typeof item[key] === 'string');
  if (
    inputs !== undefined &&
    (!Array.isArray(inputs) ||
      !inputs.every(
        (item) =>
          item &&
          ['id', 'name', 'unit'].every((key) => typeof item[key] === 'string') &&
          ['number', 'check'].includes(item.type) &&
          (item.hidden === undefined || typeof item.hidden === 'boolean') &&
          (item.startedOn === undefined || nycValidDate(item.startedOn)),
      ) ||
      new Set(inputs.map((item) => item.id)).size !== inputs.length)
  )
    return false;
  return (
    history === undefined ||
    (record(history) &&
      Object.entries(history).every(
        ([date, entry]) =>
          nycValidDate(date) &&
          record(entry) &&
          Array.isArray(entry.routines) &&
          entry.routines.every(action) &&
          Array.isArray(entry.tasks) &&
          entry.tasks.every(action) &&
          record(entry.inputs) &&
          Object.values(entry.inputs).every(
            (value) => typeof value === 'boolean' || Number.isFinite(value),
          ) &&
          (entry.checkInNotes === undefined ||
            (record(entry.checkInNotes) &&
              Object.values(entry.checkInNotes).every((value) => typeof value === 'string'))) &&
          (entry.highlights === undefined ||
            (Array.isArray(entry.highlights) &&
              entry.highlights.every(
                (item) =>
                  item &&
                  typeof item.id === 'string' &&
                  typeof item.text === 'string' &&
                  (item.source === undefined ||
                    (typeof item.source?.id === 'string' &&
                      ['task', 'routine'].includes(item.source.kind) &&
                      typeof item.source.label === 'string')),
              ) &&
              new Set(entry.highlights.map(({ id }) => id)).size === entry.highlights.length)) &&
          (entry.note === undefined || typeof entry.note === 'string') &&
          (entry.plan === undefined || validTodayPlan(entry.plan)) &&
          (entry.focus === undefined ||
            (typeof entry.focus?.text === 'string' &&
              ['pending', 'done', 'short'].includes(entry.focus.status))),
      ))
  );
}
export function dailyEntry(date, data = state) {
  data.dayHistory ??= {};
  return (data.dayHistory[date] ??= {
    routines: [],
    tasks: [],
    inputs: {},
  });
}
export function taskLogId(type, areaId, cardId, itemId) {
  return JSON.stringify([type, areaId, cardId, itemId]);
}
export function rememberCompletion(type, areaId, cardId, item, done, date = day()) {
  const entry = dailyEntry(date);
  const list = type === 'routine' ? entry.routines : entry.tasks;
  const id = actionHistoryId(item, type, areaId, cardId);
  const index = list.findIndex((logged) => logged.id === id);
  if (!done) {
    if (index >= 0) list.splice(index, 1);
    return;
  }
  if (index >= 0) return;
  const personList = type === PERSON_TASK_TYPE ? personReminderList(cardId) : undefined;
  const owner = areaId === PROFILE_ROUTE ? state.profile : portalById(areaId);
  const card = owner?.cards.find((entry) => entry.id === cardId);
  const cardName = personList?.cardName ?? (card ? portalCardLabel(card) : undefined);
  const area =
    personList?.name ??
    (areaId === PINBOARD_ROUTE
      ? 'Pinboard'
      : areaId === PROFILE_ROUTE
        ? 'Profile'
        : areaId === DASHBOARD_PORTAL_ID
          ? 'Dashboard'
          : (portalById(areaId)?.name ??
            (type === 'priorities' ? 'Other priorities' : 'Next actions')));
  list.push({
    id,
    text: item.text,
    area,
    // Repeating checklists use this record for their occurrence's checked state.
    ...(type !== 'routine' &&
    (personList?.showCompletionsInHistory ?? card?.showCompletionsInHistory) === false
      ? { hiddenFromHistory: true }
      : {}),
    completionSource: {
      boardId: personList?.href ?? (areaId || type),
      boardName: area,
      ...(cardName ? { cardId, cardName } : {}),
    },
  });
}
export function setTaskDone(
  type,
  areaId,
  cardId,
  item,
  done,
  date = actionDate(type, areaId, cardId),
) {
  if (!actionOccurs(item, type, date)) return false;
  if (
    type === 'routine' &&
    item.readingRotation &&
    done &&
    !actionDone(item, type, areaId, cardId, date)
  ) {
    completeRoutineReading(item, date);
  }
  const once = actionRepeat(item, type) === 'once';
  if (once) item.done = done;
  else if (type !== 'routine') item.taskKey ??= uid();
  if (type === 'routine') {
    const ids = state.completions[date] ?? [];
    if (done && !once) state.completions[date] = [...new Set([...ids, item.id])];
    if (!done && ids.includes(item.id))
      state.completions[date] = ids.filter((id) => id !== item.id);
  }
  rememberCompletion(type, areaId, cardId, item, done, date);
  snapshotTodayTask(item, type, areaId, cardId, date);
  return true;
}
export function routineHistory(date, saved) {
  const ids = new Set(state.completions[date] ?? []);
  const entries = new Map(saved.map((item) => [item.id, item]));
  const boards = [{ board: state.profile, label: 'Profile' }, ...workspaceCardBoards()];
  for (const { board, label } of boards) {
    for (const card of board.cards.filter((item) => item.type === 'routine')) {
      for (const item of portalCardItems(board, card)) {
        if (ids.has(item.id) && !entries.has(item.id)) {
          entries.set(item.id, {
            ...item,
            area: label,
          });
        }
      }
    }
  }
  return [...entries.values()];
}
function savedCompletionSource(item) {
  const source = item.completionSource;
  if (typeof source?.boardId === 'string' && typeof source.boardName === 'string') return source;
}

function legacyCompletionSources() {
  const cards = new Map();
  const items = new Map();
  for (const list of taskLists(state)) {
    if (!list.cardId || !list.cardName) continue;
    const boardId = list.type === PERSON_TASK_TYPE ? list.href : list.areaId;
    const source = { boardId, cardId: list.cardId, cardName: list.cardName };
    cards.set(JSON.stringify([list.type, list.areaId, list.cardId]), source);
    for (const item of list.items ?? []) {
      const key =
        list.type === 'routine'
          ? JSON.stringify(['routine', item.id])
          : item.taskKey
            ? JSON.stringify(['task', 'repeat:' + item.taskKey])
            : undefined;
      if (key) items.set(key, items.has(key) ? null : source);
    }
  }
  return { cards, items };
}

function recoverCompletionSource(kind, id, sources) {
  if (kind === 'routine' || id.startsWith('repeat:'))
    return sources.items.get(JSON.stringify([kind, id]));
  if (!id.startsWith('[')) return;
  try {
    const key = JSON.parse(id);
    if (Array.isArray(key) && key.length === 4 && key.every((part) => typeof part === 'string'))
      return sources.cards.get(JSON.stringify(key.slice(0, 3)));
  } catch {
    // Some older records have opaque IDs. Their saved board label still works.
  }
}

/** @returns {import('../state/history-view').HistoryActivity | null} */
export function historyActivity(date, entry, openActivity = new Set()) {
  const records = new Map();
  for (const [kind, list] of [
    ['routine', routineHistory(date, entry?.routines ?? [])],
    ['task', entry?.tasks ?? []],
  ]) {
    for (const item of list) {
      const key = JSON.stringify([kind, item.id]);
      if (!(kind === 'task' && item.hiddenFromHistory === true) && !records.has(key))
        records.set(key, { kind, item });
    }
  }
  if (!records.size) return null;

  const legacy = [...records.values()].some(({ item }) => !savedCompletionSource(item))
    ? legacyCompletionSources()
    : null;
  const rows = [...records.values()].map(({ kind, item }) => {
    const saved = savedCompletionSource(item);
    const source = saved ?? recoverCompletionSource(kind, item.id, legacy);
    return {
      item: { id: item.id, text: item.text, removable: kind === 'task' },
      boardId: source?.boardId,
      boardName: saved?.boardName || item.area || 'Other activity',
      cardId: typeof source?.cardId === 'string' ? source.cardId : '',
      cardName: typeof source?.cardName === 'string' ? source.cardName : '',
    };
  });
  const boardIds = new Map();
  for (const { boardName, boardId } of rows) {
    if (!boardId) continue;
    const existing = boardIds.get(boardName);
    boardIds.set(boardName, existing === undefined || existing === boardId ? boardId : null);
  }

  const boards = new Map();
  for (const { item, boardId, boardName, cardId, cardName } of rows) {
    const key = JSON.stringify([boardId ?? boardIds.get(boardName) ?? '', boardName]);
    const board = boards.get(key) ?? {
      key,
      title: boardName,
      count: 0,
      unassigned: [],
      cards: new Map(),
    };
    boards.set(key, board);
    board.count++;
    if (!cardName) {
      board.unassigned.push(item);
      continue;
    }
    const cardKey = JSON.stringify([key, cardId, cardName]);
    const card = board.cards.get(cardKey) ?? { key: cardKey, title: cardName, items: [] };
    board.cards.set(cardKey, card);
    card.items.push(item);
  }

  return {
    count: records.size,
    boards: [...boards.values()].map(({ cards, ...board }) => ({
      ...board,
      collapsed: boards.size > 1 || board.unassigned.length > 8,
      open: openActivity.has(board.key),
      cards: [...cards.values()].map((card) => ({
        ...card,
        collapsed: cards.size > 1 || card.items.length > 8,
        open: openActivity.has(card.key),
      })),
    })),
  };
}

export function historyItemCount(count) {
  return count === 1 ? '1 item' : `${count} items`;
}

function historyActivityMarkup(activity) {
  if (!activity) return '';
  const list = (items) =>
    items.length
      ? `<ul class="history-completed-list">${items.map(({ id, text, removable }) => `<li><span aria-hidden="true">✓</span><span>${esc(text)}</span>${removable ? `<button type="button" class="text-button history-remove-completion" data-history-remove-completion="${esc(id)}" aria-label="${esc('Remove from History: ' + text)}" title="Remove from History"></button>` : ''}</li>`).join('')}</ul>`
      : '';
  const group = (entry, count, heading, content) => {
    const label = `${esc(entry.title)} <span class="history-count">· ${historyItemCount(count)}</span>`;
    return entry.collapsed
      ? `<details class="history-source" data-history-completion="${esc(entry.key)}"${entry.open ? ' open' : ''}><summary>${label}</summary>${content}</details>`
      : `<div class="history-source"><${heading}>${label}</${heading}>${content}</div>`;
  };
  return `<section class="history-activity history-section" aria-labelledby="history-activity-title">
    <h3 id="history-activity-title" tabindex="-1">Completed · ${historyItemCount(activity.count)}</h3>
    ${activity.boards
      .map((board) =>
        group(
          board,
          board.count,
          'h4',
          board.cards
            .map((card) => group(card, card.items.length, 'h5', list(card.items)))
            .join('') + list(board.unassigned),
        ),
      )
      .join('')}
  </section>`;
}
export const historyCalendarDate = (date) => new Date(date + 'T12:00:00Z');
export function formatHistoryDate(date, options) {
  return historyCalendarDate(date).toLocaleDateString('en-US', {
    ...options,
    timeZone: 'UTC',
  });
}
export function renderHistoryStatus(status) {
  return `<small class="history-status" data-status="${status}">${
    {
      pending: 'Unfinished',
      done: 'Done',
      short: 'Short version done',
    }[status]
  }</small>`;
}
export function historyHasEntry(date) {
  const entry = state.dayHistory?.[date];
  const plan = entry?.plan;
  return Boolean(
    state.completions[date]?.length ||
    entry?.routines.length ||
    entry?.tasks.some((item) => item.hiddenFromHistory !== true) ||
    Object.keys(entry?.inputs ?? {}).length ||
    Object.values(entry?.checkInNotes ?? {}).some((note) => note.trim()) ||
    entry?.highlights?.length ||
    entry?.note?.trim() ||
    entry?.focus?.text ||
    plan?.intention.trim() ||
    plan?.priorities.length,
  );
}
export function historyCalendarView(today) {
  const weekday = historyCalendarDate(historyDate).getUTCDay();
  const offset = -((weekday + 6) % 7);
  const dates = Array.from({ length: 7 }, (_, index) =>
    localDateOffset(historyDate, offset + index),
  ).filter(nycValidDate);
  const weekStart = dates[0];
  const weekEnd = dates.at(-1);
  const showYear =
    weekStart.slice(0, 4) !== today.slice(0, 4) || weekEnd.slice(0, 4) !== today.slice(0, 4);
  const weekRange = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...(showYear
      ? {
          year: 'numeric',
        }
      : {}),
  }).formatRange(historyCalendarDate(weekStart), historyCalendarDate(weekEnd));
  return {
    weekRange,
    previousDisabled: !nycValidDate(localDateOffset(historyDate, -7)),
    nextDisabled: !nycValidDate(localDateOffset(historyDate, 7)),
    days: dates.map((date) => ({
      date,
      logged: historyHasEntry(date),
      weekday: formatHistoryDate(date, { weekday: 'short' }),
      number: Number(date.slice(-2)),
      label: formatHistoryDate(date, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    })),
  };
}
export function renderHistoryCalendar(today) {
  const calendar = historyCalendarView(today);
  return `<nav class="history-calendar" aria-label="History calendar">
    <div class="history-week-nav">
      <button type="button" class="portal-icon-button" data-history-week="-1" aria-label="Previous week" title="Previous week">‹</button>
      <div class="history-date-controls">
        <span class="history-week-range">${esc(calendar.weekRange)}</span>
        ${historyDate !== today ? '<button type="button" class="text-button" data-history-today aria-label="Back to today"><span class="history-today-full">Back to today</span><span class="history-today-compact">Today</span></button>' : ''}
      </div>
      <button type="button" class="portal-icon-button" data-history-week="1" aria-label="Next week" title="Next week"${calendar.days.at(-1).date >= today ? ' disabled' : ''}>›</button>
    </div>
    <div class="history-week">${calendar.days
      .map(
        ({
          date,
          logged,
          label,
          weekday,
          number,
        }) => `<button type="button" class="history-day" data-history-day="${date}"
          aria-label="${esc(label)}${date === today ? ', today' : ''}${logged ? ', has a saved entry' : ''}" aria-pressed="${date === historyDate}"${date === today ? ' aria-current="date"' : ''}${date > today ? ' disabled' : ''}>
          <small>${weekday}</small><strong>${number}</strong>
          <span class="history-day-dot" aria-hidden="true"${logged ? '' : ' hidden'}></span>
        </button>`,
      )
      .join('')}</div>
    <div class="history-calendar-links">
      <details class="history-jump"><summary>Jump to date</summary>
        <form class="history-jump-form" data-history-jump>
          <input type="date" aria-label="Date to open" name="selectedDate" data-history-date value="${historyDate}" max="${today}" required>
          <button type="submit" class="primary">Go</button>
        </form>
      </details>
    </div>
  </nav>`;
}
export function renderHistoryInputs(entry, inputs, isToday = true, showUnlogged = false) {
  const logged = entry?.inputs ?? {};
  const visible = inputs.filter((metric) => {
    const recorded =
      Object.hasOwn(logged, metric.id) ||
      (Object.hasOwn(entry?.checkInNotes ?? {}, metric.id) &&
        Boolean(entry.checkInNotes[metric.id].trim()));
    if (metric.type === 'number') return !metric.hidden || recorded;
    if (isToday) return !metric.hidden;
    return recorded || (showUnlogged && !metric.hidden);
  });
  const rows = visible
    .map((metric) => {
      const id = esc(metric.id);
      const name = `<span>${esc(metric.name)}${metric.unit ? ` <small>${esc(metric.unit)}</small>` : ''}</span>`;
      const value = Object.hasOwn(logged, metric.id) ? logged[metric.id] : undefined;
      const savedNote = Object.hasOwn(entry?.checkInNotes ?? {}, metric.id)
        ? entry.checkInNotes[metric.id]
        : '';
      if (metric.hidden) {
        return `<div class="history-input${savedNote ? ' history-check-in' : ''}">${name}<span class="history-input-value">${typeof value === 'boolean' ? (value ? 'Yes' : 'No') : esc(value)}</span>
          ${savedNote ? `<p class="check-in-saved-note">${esc(savedNote)}</p>` : ''}</div>`;
      }
      if (metric.type === 'number') {
        return `<label class="history-input">${name}<input type="number" step="any" data-history-input="${id}"
        value="${esc(value)}" placeholder="—"></label>`;
      }
      return `<div class="history-input history-check-in">${name}<div class="history-options" role="group" aria-label="${esc(metric.name)}" data-history-check-in="${esc(metric.id)}" tabindex="-1">
      ${[
        ['yes', 'Yes'],
        ['no', 'No'],
        ['', 'Not logged'],
      ]
        .map(([key, label]) => {
          const selected = key === '' ? typeof value !== 'boolean' : value === (key === 'yes');
          return `<button type="button" data-history-choice="${id}" data-history-value="${key}"
          aria-label="${label} · ${esc(metric.name)}" aria-pressed="${selected}">${label}</button>`;
        })
        .join('')}
    </div>
    <details class="check-in-note" data-check-in-note-editor="${id}">
      <summary aria-label="${savedNote ? 'Edit note' : 'Add note'} for ${esc(metric.name)}">${savedNote ? 'Edit note' : 'Add note'}</summary>
      <textarea rows="2" maxlength="2000" data-check-in-note="${id}" aria-label="Note for ${esc(metric.name)}">
${esc(savedNote)}</textarea>
    </details></div>`;
    })
    .join('');
  return rows
    ? `<div class="history-check-ins"><h4 id="history-check-ins-title" tabindex="-1">Check-ins</h4>${rows}</div>`
    : '';
}
export function renderHistoryInputSettings(inputs) {
  return `<fieldset class="history-input-visibility"><legend>Show in daily log</legend>
    <p class="history-manage-hint">Hiding keeps saved answers and notes. Deleting removes them from every date.</p>
    ${inputs
      .map(
        (metric) => `<div class="history-input-setting">
      <label><input type="checkbox" data-history-visibility="${esc(metric.id)}"
        ${metric.hidden ? '' : 'checked'}> ${esc(metric.name)}</label>
      <button type="button" class="text-button history-delete-input" data-history-delete-input="${esc(metric.id)}"
        aria-label="Delete ${esc(metric.name)}">Delete</button>
    </div>`,
      )
      .join('')}
  </fieldset>`;
}
export function renderHistoryLog(
  entry,
  inputs,
  isToday,
  editingNote,
  noteURL,
  showUnlogged = false,
) {
  const note = entry?.note ?? '';
  const noteAction =
    isToday || editingNote
      ? ''
      : `<button type="button" class="text-button history-note-action"
    data-history-note-mode="edit">${note ? 'Edit note' : 'Add note'}</button>`;
  const noteContent =
    isToday || editingNote
      ? `<textarea class="history-note portal-note" rows="2" aria-label="Note for this day"
      data-history-note="${historyDate}" placeholder="Anything you want to remember?">
${esc(note)}</textarea>`
      : note
        ? `<p class="history-note-copy">${esc(note)}</p>`
        : '';
  return `<section class="history-log" aria-labelledby="history-log-title">
    <div class="history-log-heading"><h3 id="history-log-title" tabindex="-1">Daily log</h3>
      ${noteURL ? `<a class="history-obsidian-link" href="${esc(noteURL)}">Open in Obsidian <span aria-hidden="true">↗</span></a>` : ''}
    </div>
    ${noteContent}
    ${editingNote ? '<div class="history-note-footer"><button type="button" class="text-button history-note-action" data-history-note-mode="read">Done</button></div>' : noteAction}
    <div data-history-inputs>${renderHistoryInputs(entry, inputs, isToday, showUnlogged)}</div>
    ${
      !isToday && inputs.some((input) => input.type === 'check' && !input.hidden)
        ? `<button class="text-button" type="button" data-history-unlogged="${!showUnlogged}"
          aria-pressed="${showUnlogged}">${showUnlogged ? 'Hide unlogged' : 'Show unlogged'}</button>`
        : ''
    }
    ${
      isToday && legacyHistoryInputs(inputs).length
        ? `<details class="history-manage">
      <summary>Manage legacy inputs</summary>
      <div data-history-input-settings>${renderHistoryInputSettings(legacyHistoryInputs(inputs))}</div>
    </details>`
        : ''
    }
  </section>`;
}
export function weeklyFocusEntries(today) {
  const lists = taskLists(state);
  const current = todayPlan(today);
  const seen = new Set();
  const entries = [];
  for (let ago = 1; ago <= 7; ago++) {
    const date = localDateOffset(today, -ago);
    for (const priority of todayPlan(date)?.priorities ?? []) {
      const { source } = priority;
      const linked = resolveTodayTask(source, lists);
      const origin = priority.carriedFrom ?? {
        date,
        id: priority.id,
      };
      const key =
        linked?.task ??
        (source
          ? JSON.stringify([source.taskKey, source.type, source.area, source.card, source.id])
          : JSON.stringify([origin.date, origin.id]));
      if (seen.has(key)) continue;
      seen.add(key);
      if (priority.status !== 'pending') continue;
      if (linked) {
        const { task, list } = linked;
        const recordedDate = source.occurrence ?? date;
        if (actionDone(task, list.type, list.areaId, list.cardId, recordedDate)) continue;
      }
      const active = source
        ? Boolean(todayPriorityFor(source, current))
        : Boolean(
            current?.priorities.some(
              (item) =>
                item.carriedFrom?.date === origin.date && item.carriedFrom?.id === origin.id,
            ),
          );
      entries.push({
        date,
        priority,
        origin,
        linked,
        active,
        available: !source || canAddTodayTask(linked),
      });
    }
  }
  return entries;
}
export function weeklyFocusReviewRows(today) {
  return weeklyFocusEntries(today).map(({ date, priority, linked, active, available }) => ({
    date,
    id: priority.id,
    text: linked?.task.text ?? priority.text,
    linked: Boolean(linked),
    active,
    available,
    sourceLabel: [
      formatHistoryDate(date, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }),
      linked?.list.name ?? priority.area,
    ]
      .filter(Boolean)
      .join(' · '),
  }));
}
export function renderWeeklyFocusReview(today, open) {
  const entries = weeklyFocusReviewRows(today);
  return `<details class="history-week-review"${open ? ' open' : ''}>
    <summary>Unfinished priorities${entries.length ? ` <small>${entries.length}</small>` : ''}</summary>
    ${
      entries.length
        ? `<p class="history-review-range">From the previous seven days</p><ul class="history-actions">
      ${entries
        .map(({ date, id, text, sourceLabel, linked, active, available }) => {
          const record = `data-history-plan-date="${date}"`;
          return `<li data-history-review-entry="${esc(id)}" ${record} tabindex="-1">
          <div class="history-review-item">
            ${
              linked
                ? `<button type="button" class="history-task-link" data-history-task="${esc(id)}" ${record}
              aria-label="Open task: ${esc(text)}">${esc(text)}</button>`
                : `<span>${esc(text)}</span>`
            }
            <small>${esc(sourceLabel)}</small>
          </div>
          ${
            active
              ? '<small class="history-review-status" data-in-focus>In Today’s Focus</small>'
              : available
                ? `<button type="button" class="text-button history-review-add" data-history-carry="${esc(id)}" ${record}
              aria-label="Add to Today’s Focus: ${esc(text)}">Add to Focus</button>`
                : `<small class="history-review-status">${linked ? 'Not scheduled today' : 'Source unavailable'}</small>`
          }
        </li>`;
        })
        .join('')}
    </ul>`
        : '<p class="empty">No unfinished Focus priorities from the past seven days.</p>'
    }
  </details>`;
}
export function carryWeeklyFocus(date, id) {
  const entry = weeklyFocusEntries(day()).find(
    (item) => item.date === date && item.priority.id === id,
  );
  if (!entry || entry.active || !entry.available) return false;
  if (entry.priority.source) return addTodayTask(entry.priority.source);
  getTodayPlan().priorities.push({
    ...entry.priority,
    id: uid(),
    carriedFrom: entry.origin,
    shortDone: false,
  });
  return true;
}
function openHistoryCompletionGroups() {
  return new Set(
    historyViewSnapshot?.date === historyDate
      ? [...dailyHistoryDialog.querySelectorAll('[data-history-completion][open]')].map(
          (group) => group.dataset.historyCompletion,
        )
      : [],
  );
}
export function openHistoryCheckRows() {
  return [...dailyHistoryDialog.querySelectorAll('[data-history-check-row][open]')].map(
    (row) => row.dataset.historyCheckRow,
  );
}
function projectOpenHistory(today, { editingNote = false, showUnlogged } = {}) {
  showUnlogged ??=
    historyViewSnapshot?.date === historyDate &&
    Boolean(dailyHistoryDialog.querySelector('[data-history-unlogged][aria-pressed="true"]'));
  const openActivity = openHistoryCompletionGroups();
  const completedOpen =
    historyViewSnapshot?.date === historyDate &&
    Boolean(dailyHistoryDialog.querySelector('.history-completed-module[open]'));
  const openChecks = historyViewSnapshot?.date === historyDate ? openHistoryCheckRows() : [];
  const obsidian = state.preferences.obsidian;
  const noteURL =
    obsidian &&
    obsidianNoteURL(
      [obsidian.dailyFolder, historyDate + '.md'].filter(Boolean).join('/'),
      obsidian.vault,
    );
  return createHistoryViewSnapshot(today, {
    editingNote,
    noteURL,
    showUnlogged,
    openActivity,
    completedOpen,
    openChecks,
  });
}
export function renderDailyHistory(options) {
  const today = day();
  const reviewOpen = dailyHistoryDialog.querySelector('.history-week-review')?.open;
  const next = projectOpenHistory(today, options);
  const { editingNote, noteURL, showUnlogged } = next.log;
  window.hqBridge?.unmountHistoryView();
  setHistoryViewSnapshot(next);
  if (window.hqBridge?.mountHistoryView(next, reviewOpen)) return;
  if (!comparisonRenderers) return;
  const isToday = historyDate === today;
  const entry = state.dayHistory?.[historyDate];
  const legacyFocus = entry?.plan ? null : entry?.focus;
  const intention = entry?.plan?.intention.trim() ? entry.plan.intention : '';
  const priorities =
    renderTodayPlanHistory(entry?.plan, historyDate) ||
    (legacyFocus
      ? `<section class="history-plan history-section"><h3>Focus priorities</h3>
      <p class="history-legacy-focus"><span>${esc(legacyFocus.text)}</span>${renderHistoryStatus(legacyFocus.status)}</p>
    </section>`
      : '');
  const activities = historyActivityMarkup(historyViewSnapshot.activity);
  const date = formatHistoryDate(historyDate, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const relative = isToday
    ? 'Today'
    : historyDate === localDateOffset(today, -1)
      ? 'Yesterday'
      : '';
  const review = isToday ? renderWeeklyFocusReview(today, reviewOpen) : '';
  dailyHistoryDialog.querySelector('[data-history-content]').innerHTML = `
    ${historyViewRegion('calendar', renderHistoryCalendar(today))}
    <div data-history-region="heading" style="display: contents"><div class="history-day-heading" aria-live="polite">
      <h3>${relative || esc(date)}</h3>${relative ? `<p>${esc(date)}</p>` : ''}
    </div>
    ${intention ? `<p class="history-intention"><span>Intention</span>${esc(intention)}</p>` : ''}
    <p class="history-empty" data-history-empty${historyHasEntry(historyDate) ? ' hidden' : ''}>Nothing logged in HQ for this day.</p></div>
    <div class="history-body${activities || priorities ? ' history-body-split' : ''}">
      ${
        activities || priorities
          ? `<div class="history-work"><div data-history-region="work" style="display: contents">
      ${priorities}
      ${activities}</div></div>`
          : ''
      }
      ${historyViewRegion('log', renderHistoryLog(entry, state.dailyInputs, isToday, editingNote, noteURL, showUnlogged))}
    </div>
    ${review ? historyViewRegion('review', review) : ''}`;
}
export function updateHistoryDayMarker(date = historyDate) {
  const button = dailyHistoryDialog.querySelector(`[data-history-day="${date}"]`);
  if (!button) return;
  const logged = historyHasEntry(date);
  updateHistoryViewMarker(date, logged);
  if (button.closest?.('[data-react-history-region]')) return;
  button.querySelector('.history-day-dot').hidden = !logged;
  const label = button.getAttribute('aria-label').replace(/, has a saved entry$/, '');
  button.setAttribute('aria-label', label + (logged ? ', has a saved entry' : ''));
  if (date === historyDate)
    dailyHistoryDialog.querySelector('[data-history-empty]').hidden = logged;
}
export function closeHistoryAfterWorkspaceReplacement() {
  if (!dailyHistoryDialog?.open) return;
  const active = document.activeElement;
  const returnFocus = active === document.body || dailyHistoryDialog.contains(active);
  dailyHistoryDialog.close();
  if (returnFocus && !document.querySelector('dialog[open]')) {
    document
      .querySelector('.app-top-bar [data-open-daily-history]')
      ?.focus({ preventScroll: true });
  }
}
export function updateOpenHistoryPlanning(today = day()) {
  if (!dailyHistoryDialog?.open || !historyViewSnapshot?.planning) return;
  if (historyDate <= today) renderDailyHistory();
  else refreshHistoryFocus(today);
}
export function refreshOpenHistoryFromStorage() {
  if (!dailyHistoryDialog?.open || historyViewSnapshot?.date !== historyDate) return;
  const { editingNote, inputsVersion } = historyViewSnapshot.log;
  if (!dailyHistoryDialog.querySelector('[data-react-history-region]'))
    return renderDailyHistory({ editingNote });
  const next = projectOpenHistory(day(), { editingNote });
  setHistoryViewSnapshot({
    ...next,
    log: { ...next.log, inputsVersion },
  });
  window.hqBridge?.updateHistoryView(historyViewSnapshot);
}
export function selectHistoryDate(date, focusSelector, allowFuture = false) {
  if (!nycValidDate(date) || (!allowFuture && date > day())) return;
  historyDate = date;
  renderDailyHistory();
  const next = focusSelector && dailyHistoryDialog.querySelector(focusSelector);
  (next ?? dailyHistoryDialog.querySelector('[data-history-day][aria-pressed="true"]'))?.focus({
    preventScroll: true,
  });
}
export function showDailyHistory(date, source, showUnlogged = false) {
  resetHistoryNavigation();
  historyDate = date;
  renderDailyHistory({ showUnlogged });
  if (!dailyHistoryDialog.open) dailyHistoryDialog.showModal();
  const opener =
    source &&
    [...dailyHistoryDialog.querySelectorAll('[data-history-task]')].find(
      (item) =>
        item.dataset.historyTask === source.historyTask &&
        item.dataset.historyPlanDate === source.historyPlanDate,
    );
  if (!opener) dailyHistoryDialog.scrollTop = 0;
  (opener ?? dailyHistoryDialog.querySelector('[data-history-day][aria-pressed="true"]'))?.focus({
    preventScroll: !opener,
  });
}
export function openDailyHistory({ yesterday = false, date, checkInId, opener } = {}) {
  const today = day();
  const selected = date ?? (yesterday ? localDateOffset(today, -1) : today);
  if (!nycValidDate(selected) || selected > today) return;
  showDailyHistory(selected, undefined, yesterday || Boolean(checkInId));
  if (!yesterday && !date) return;

  const row = checkInId
    ? [...dailyHistoryDialog.querySelectorAll('[data-history-check-in]')].find(
        (group) => group.dataset.historyCheckIn === checkInId,
      )
    : undefined;
  if (row?.tagName === 'DETAILS') row.open = true;
  if (yesterday)
    for (const check of dailyHistoryDialog.querySelectorAll('[data-history-check-row]'))
      if (check.querySelector('.history-check-status:not([data-response])')) check.open = true;
  const target =
    row?.querySelector('summary') ??
    row ??
    dailyHistoryDialog.querySelector('#history-check-ins-title') ??
    dailyHistoryDialog.querySelector('#history-log-title');
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'center' });
  if (opener)
    dailyHistoryDialog.addEventListener(
      'close',
      () => {
        if (!opener.isConnected && document.activeElement === document.body)
          document
            .querySelector('.app-top-bar [data-open-daily-history]')
            ?.focus({ preventScroll: true });
      },
      { once: true },
    );
}
export function writeHistoryInput(date, id, value) {
  if (value === undefined) delete state.dayHistory?.[date]?.inputs[id];
  else
    Object.defineProperty(dailyEntry(date).inputs, id, {
      value,
      writable: true,
      configurable: true,
      enumerable: true,
    });
}
export function writeCheckInNote(date, id, note) {
  if (note === undefined) {
    const entry = state.dayHistory?.[date];
    if (!entry?.checkInNotes) return;
    delete entry.checkInNotes[id];
    if (!Object.keys(entry.checkInNotes).length) delete entry.checkInNotes;
    return;
  }
  const entry = dailyEntry(date);
  Object.defineProperty((entry.checkInNotes ??= {}), id, {
    value: note,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}
export function refreshHistoryInputs() {
  refreshHistoryLogProjection();
  if (
    dailyHistoryDialog.querySelector('[data-history-region="log"]')?.dataset.reactHistoryRegion ===
    'log'
  )
    return;
  dailyHistoryDialog.querySelector('[data-history-inputs]').innerHTML = renderHistoryInputs(
    state.dayHistory?.[historyDate],
    state.dailyInputs,
    historyDate === day(),
    historyViewSnapshot?.log.showUnlogged,
  );
}
export async function deleteHistoryInput(id, current = () => true) {
  const metric = state.dailyInputs.find((input) => input.id === id);
  if (!metric) return false;
  const values = Object.entries(state.dayHistory ?? {})
    .filter(
      ([, entry]) => Object.hasOwn(entry.inputs, id) || Object.hasOwn(entry.checkInNotes ?? {}, id),
    )
    .map(([date, entry]) => ({
      date,
      value: Object.hasOwn(entry.inputs, id) ? entry.inputs[id] : undefined,
      note: checkInNote(state.dayHistory, date, id) || undefined,
    }));
  const description = values.length
    ? `Delete “${metric.name}” and its saved ${values.some(({ note }) => note) ? 'answers and notes' : 'values'} from all dates?`
    : `Delete “${metric.name}”?`;
  if (!(await confirmHqAction(description, 'Delete')) || !current()) return false;
  return removeListItem(() => state.dailyInputs, id, 'Check-in', {
    onRemove: () =>
      values.forEach(({ date }) => {
        writeHistoryInput(date, id, undefined);
        writeCheckInNote(date, id, undefined);
      }),
    onRestore: () =>
      values.forEach(({ date, value, note }) => {
        writeHistoryInput(date, id, value);
        writeCheckInNote(date, id, note);
      }),
    refresh: () => {
      if (!dailyHistoryDialog.open) return;
      refreshHistoryInputs();
      values.forEach(({ date }) => updateHistoryDayMarker(date));
      const settings = dailyHistoryDialog.querySelector('[data-history-input-settings]');
      if (settings && !settings.closest?.('[data-react-history-region="log"]')) {
        settings.innerHTML = renderHistoryInputSettings(legacyHistoryInputs());
      }
    },
  });
}
function refreshHistoryCompletion(date) {
  if (!dailyHistoryDialog.open) return;
  if (historyDate !== date) {
    updateHistoryDayMarker(date);
    return;
  }
  if (dailyHistoryDialog.querySelector('[data-react-history-region="heading"]')) {
    const activity = historyActivity(date, state.dayHistory?.[date], openHistoryCompletionGroups());
    updateHistoryViewMarker(date, historyHasEntry(date), activity);
  } else renderDailyHistory({ editingNote: historyViewSnapshot.log.editingNote });
}
export function changeHistoryHighlight(target, action, activity) {
  const date = target.date;
  const saved = state.dayHistory?.[date]?.highlights;
  if ('historyRemoveHighlight' in action) {
    const index = saved?.findIndex(({ id }) => id === action.historyRemoveHighlight) ?? -1;
    if (index < 0) return false;
    const [removed] = saved.splice(index, 1);
    save();
    toast('Highlight removed.', () => {
      if (state.restoreId !== target.restoreId) return toast('This day has changed since then.');
      const entry = dailyEntry(date);
      const highlights = (entry.highlights ??= []);
      if (highlights.some(({ id }) => id === removed.id)) return;
      highlights.splice(index, 0, removed);
      save();
      updateHistoryDayMarker(date);
    });
    return true;
  }
  if ('historyHighlightCompletion' in action) {
    const id = action.historyHighlightCompletion;
    const kind = action.completionKind;
    if (saved?.some(({ source }) => source?.id === id && source.kind === kind)) return false;
    for (const board of activity?.boards ?? []) {
      const matches = (item) => item.id === id && item.removable === (kind === 'task');
      const card = board.cards.find(({ items }) => items.some(matches));
      const item = card?.items.find(matches) ?? board.unassigned.find(matches);
      if (!item) continue;
      const entry = dailyEntry(date);
      (entry.highlights ??= []).push({
        id: uid(),
        text: item.text,
        source: { id, kind, label: card ? `${board.title} · ${card.title}` : board.title },
      });
      save();
      return true;
    }
    return false;
  }
  const text = action.historySaveHighlight.trim();
  if (!text || text.length > 500) return false;
  if (action.highlightId !== undefined) {
    const item = saved?.find(({ id }) => id === action.highlightId);
    if (!item) return false;
    item.text = text;
  } else {
    const entry = dailyEntry(date);
    (entry.highlights ??= []).push({ id: uid(), text });
  }
  save();
  return true;
}
function removeHistoryCompletion(id) {
  const date = historyDate;
  const restoreId = state.restoreId;
  const records = state.dayHistory?.[date]?.tasks.filter(
    (entry) => entry.id === id && entry.hiddenFromHistory !== true,
  );
  if (!records?.length) return;
  for (const entry of records) entry.hiddenFromHistory = true;
  save();
  refreshHistoryCompletion(date);
  (
    dailyHistoryDialog.querySelector('#history-activity-title') ??
    dailyHistoryDialog.querySelector('[data-history-day][aria-pressed="true"]')
  )?.focus({ preventScroll: true });
  toast(
    storageOK
      ? 'Checkoff removed from History.'
      : 'Checkoff removed here. Browser storage is unavailable.',
    () => {
      const current = state.dayHistory?.[date]?.tasks;
      if (
        state.restoreId !== restoreId ||
        !records.every((entry) => current?.includes(entry) && entry.hiddenFromHistory)
      )
        return toast('This checkoff has changed since then.');
      for (const entry of records) delete entry.hiddenFromHistory;
      save();
      refreshHistoryCompletion(date);
      if (storageOK) toast('Checkoff restored to History.');
    },
  );
}
export function runHistoryAction(action, button, allowFuture = false) {
  const {
    historyDay,
    historyWeek,
    historyToday,
    historyChoice,
    historyValue,
    historyTask,
    historyPlanDate,
    historyCarry,
    historyNoteMode,
    historyDeleteInput,
    historyRemoveCompletion,
    historyUnlogged,
  } = action;
  if (historyUnlogged !== undefined) {
    renderDailyHistory({
      editingNote: historyViewSnapshot?.log.editingNote,
      showUnlogged: historyUnlogged === 'true',
    });
    dailyHistoryDialog.querySelector('[data-history-unlogged]')?.focus();
    return;
  }
  if (historyRemoveCompletion !== undefined) {
    if (historyDate <= day()) removeHistoryCompletion(historyRemoveCompletion);
    return;
  }
  if (historyDeleteInput !== undefined) {
    if (!legacyHistoryInputs().some(({ id }) => id === historyDeleteInput)) return;
    deleteHistoryInput(historyDeleteInput, () =>
      legacyHistoryInputs().some(({ id }) => id === historyDeleteInput),
    ).then((deleted) => {
      if (deleted && dailyHistoryDialog.open)
        dailyHistoryDialog.querySelector('.history-manage > summary')?.focus({
          preventScroll: true,
        });
    });
    return;
  }
  if (historyNoteMode !== undefined) {
    const editingNote = historyNoteMode === 'edit';
    if (!editingNote) saveInlineEdits();
    renderDailyHistory({
      editingNote,
    });
    dailyHistoryDialog
      .querySelector(editingNote ? '[data-history-note]' : '[data-history-note-mode]')
      ?.focus();
    return;
  }
  if (historyCarry !== undefined) {
    if (carryWeeklyFocus(historyPlanDate, historyCarry)) {
      save();
      render();
    }
    renderDailyHistory();
    const row = [...dailyHistoryDialog.querySelectorAll('[data-history-review-entry]')].find(
      (item) =>
        item.dataset.historyReviewEntry === historyCarry &&
        item.dataset.historyPlanDate === historyPlanDate,
    );
    (row ?? dailyHistoryDialog.querySelector('.history-week-review > summary'))?.focus({
      preventScroll: true,
    });
    return;
  }
  if (historyTask !== undefined) {
    const priority = todayPlan(historyPlanDate ?? historyDate)?.priorities.find(
      (item) => item.id === historyTask,
    );
    const linked = resolveTodayTask(priority?.source);
    if (linked) {
      const date = historyDate;
      dailyHistoryDialog.close();
      dialog.returnValue = '';
      dialog.addEventListener(
        'close',
        () => {
          if (dialog.returnValue === 'deleted') return;
          showDailyHistory(date, {
            historyTask,
            historyPlanDate,
          });
        },
        {
          once: true,
        },
      );
      editTaskDate(linked.list.type, linked.list.areaId, linked.list.cardId, linked.task.id);
    } else renderDailyHistory();
    return;
  }
  if (historyDay) selectHistoryDate(historyDay, undefined, allowFuture);
  if (historyToday !== undefined) selectHistoryDate(day());
  if (historyWeek) {
    const next = localDateOffset(historyDate, Number(historyWeek) * 7);
    selectHistoryDate(
      !allowFuture && next > day() ? day() : next,
      `[data-history-week="${historyWeek}"]:not(:disabled)`,
      allowFuture,
    );
  }
  if (historyChoice !== undefined) {
    chooseHistoryInput(
      historyDate,
      historyChoice,
      historyValue ? historyValue === 'yes' : undefined,
    );
    for (const option of button.parentElement.querySelectorAll('button')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
  }
}
let initialized = false;
export function initializeDailyHistoryModule() {
  if (initialized) return;
  initialized = true;
  dailyHistoryDialog = document.querySelector('#daily-history-dialog');
  dailyHistoryDialog.addEventListener('close', () => {
    releaseDialogToast(dailyHistoryDialog);
    saveInlineEdits();
    window.hqBridge?.unmountHistoryView();
  });
  dailyHistoryDialog.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.dataset.reactHistoryControl !== undefined) return;
    runHistoryAction(button.dataset, button);
  });
  dailyHistoryDialog.addEventListener('input', (event) => {
    const input = event.target;
    if (input.dataset.reactHistoryControl !== undefined) return;
    const { historyInput, historyNote, checkInNote } = input.dataset;
    if (checkInNote !== undefined) {
      if (
        respondToCheckIn(historyDate, { kind: 'checkInNote', id: checkInNote, value: input.value })
      )
        input.closest('details').querySelector('summary').textContent = input.value.trim()
          ? 'Edit note'
          : 'Add note';
    } else if (historyInput) {
      if (!input.validity.valid) return;
      queueHistoryNumber(historyDate, historyInput, input.value ? input.valueAsNumber : undefined);
    } else if (historyNote) queueHistoryNote(historyNote, input.value);
  });
  dailyHistoryDialog.addEventListener('change', (event) => {
    const input = event.target;
    if (input.dataset.reactHistoryControl !== undefined) return;
    if (input.dataset.historyVisibility) {
      setHistoryInputVisibility(input.dataset.historyVisibility, input.checked);
    }
  });
  dailyHistoryDialog.addEventListener('keydown', (event) => {
    if (event.target.dataset?.reactHistoryControl !== undefined) return;
    const { historyDay } = event.target.dataset;
    if (historyDay && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      selectHistoryDate(localDateOffset(historyDay, event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.key === 'Enter' && event.target.dataset.historyInput) event.target.blur();
  });
  dailyHistoryDialog.addEventListener('submit', (event) => {
    if (event.target.dataset?.reactHistoryControl !== undefined) return;
    if (event.target.matches('[data-history-jump]')) {
      event.preventDefault();
      selectHistoryDate(event.target.elements.selectedDate.value);
    }
  });
}
