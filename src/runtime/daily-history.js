import { comparisonRenderers } from '../compat/rendering-mode';
import {
  actionDate,
  actionDone,
  actionHistoryId,
  actionOccurs,
  actionRepeat,
} from './action-schedule.js';
import { confirmHqAction, releaseDialogToast } from './browser-feedback.js';
import { day, dialog, esc, removeListItem, save, saveInlineEdits, state } from './app.js';
import { uid } from '../domain/id';
import { render } from './page-render.js';
import {
  addHistoryInput,
  chooseHistoryInput,
  queueHistoryNote,
  queueHistoryNumber,
  refreshHistoryLogProjection,
  setHistoryInputVisibility,
} from './history-log.js';
import {
  createHistoryViewSnapshot,
  historyViewRegion,
  historyViewSnapshot,
  refreshHistoryFocus,
  setHistoryViewSnapshot,
  updateHistoryViewMarker,
} from './history-view.js';
import { nycValidDate } from './nyc-schedules.js';
import { obsidianNoteURL } from './obsidian-references.js';
import { PERSON_TASK_TYPE, personReminderList } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import { DASHBOARD_PORTAL_ID, PROFILE_ROUTE, portalById, portalCardItems } from './portal-cards.js';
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
          (item.hidden === undefined || typeof item.hidden === 'boolean'),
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
  const personName = type === PERSON_TASK_TYPE ? personReminderList(cardId)?.name : undefined;
  const area =
    personName ??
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
  for (const portal of [state.profile, ...state.areas]) {
    for (const card of portal.cards.filter((item) => item.type === 'routine')) {
      for (const item of portalCardItems(portal, card)) {
        if (ids.has(item.id) && !entries.has(item.id)) {
          entries.set(item.id, {
            ...item,
            area: portal.name ?? 'Profile',
          });
        }
      }
    }
  }
  return [...entries.values()];
}
export function historyActionGroups(items) {
  const bySource = new Map();
  for (const item of items) {
    if (!bySource.has(item.area)) bySource.set(item.area, []);
    bySource.get(item.area).push(item);
  }
  return Array.from(bySource, ([source, entries]) => ({
    source,
    entries,
  }));
}
export function historyActionList(title, items) {
  if (!items.length) return '';
  return `<section class="history-section history-completions">
    <h4>${title} <span class="history-count">${items.length}</span></h4>
    ${historyActionGroups(items)
      .map(
        ({ source, entries }) => `<div class="history-source">
      ${source ? `<h5>${esc(source)}</h5>` : ''}
      <ul class="history-completed-list">
        ${entries.map((item) => `<li><span aria-hidden="true">✓</span><span>${esc(item.text)}</span></li>`).join('')}
      </ul>
    </div>`,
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
    entry?.tasks.length ||
    Object.keys(entry?.inputs ?? {}).length ||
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
      <span class="history-week-range">${esc(calendar.weekRange)}</span>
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
      <span class="history-calendar-key"><span aria-hidden="true"></span> Saved entry</span>
      ${historyDate !== today ? '<button type="button" class="text-button" data-history-today>Back to today</button>' : ''}
      <details class="history-jump"><summary>Jump to date</summary>
        <form class="history-jump-form" data-history-jump>
          <input type="date" aria-label="Date to open" name="selectedDate" data-history-date value="${historyDate}" max="${today}" required>
          <button type="submit" class="primary">Go</button>
        </form>
      </details>
    </div>
  </nav>`;
}
export function renderHistoryInputs(entry, inputs) {
  const logged = entry?.inputs ?? {};
  const visible = inputs.filter((metric) => !metric.hidden || Object.hasOwn(logged, metric.id));
  const rows = visible
    .map((metric) => {
      const id = esc(metric.id);
      const name = `<span>${esc(metric.name)}${metric.unit ? ` <small>${esc(metric.unit)}</small>` : ''}</span>`;
      const value = Object.hasOwn(logged, metric.id) ? logged[metric.id] : undefined;
      if (metric.hidden) {
        return `<div class="history-input">${name}<span class="history-input-value">${typeof value === 'boolean' ? (value ? 'Yes' : 'No') : esc(value)}</span></div>`;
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
    </div></div>`;
    })
    .join('');
  return rows
    ? `<div class="history-check-ins"><h4 id="history-check-ins-title" tabindex="-1">Check-ins</h4>${rows}</div>`
    : '';
}
export function renderHistoryInputSettings(inputs) {
  if (!inputs.length)
    return '<p class="history-manage-hint">Add a Yes or No check-in or a number to track by day.</p>';
  return `<fieldset class="history-input-visibility"><legend>Show in daily log</legend>
    <p class="history-manage-hint">Hiding keeps saved values. Deleting removes them from every date.</p>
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
  checkInSetup = false,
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
    <div data-history-inputs>${renderHistoryInputs(entry, inputs)}</div>
    ${
      isToday
        ? `<details class="history-manage"${checkInSetup ? ' open' : ''}>
      <summary>${inputs.length ? 'Manage inputs' : 'Add an input'}</summary>
      <div data-history-input-settings>${renderHistoryInputSettings(inputs)}</div>
      <form class="history-input-form" data-add-history-input>
        <label>Input name<input name="metricName" required maxlength="250" placeholder="e.g. Spanish speaking"></label>
        <label>Answer type<select name="metricType"><option value="number">Number</option><option value="check"${checkInSetup ? ' selected' : ''}>Yes or No</option></select></label>
        <label data-history-unit${checkInSetup ? ' hidden' : ''}>Unit (optional)<input name="metricUnit" maxlength="500" placeholder="e.g. minutes"></label>
        <button type="submit" class="primary">Add input</button>
      </form>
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
export function renderDailyHistory({ editingNote = false, checkInSetup = false } = {}) {
  const reviewOpen = dailyHistoryDialog.querySelector('.history-week-review')?.open;
  window.hqBridge?.unmountHistoryView();
  const today = day();
  const obsidian = state.preferences.obsidian;
  const noteURL =
    obsidian &&
    obsidianNoteURL(
      [obsidian.dailyFolder, historyDate + '.md'].filter(Boolean).join('/'),
      obsidian.vault,
    );
  setHistoryViewSnapshot(createHistoryViewSnapshot(today, { editingNote, noteURL, checkInSetup }));
  if (window.hqBridge?.mountHistoryView(historyViewSnapshot, reviewOpen)) return;
  if (!comparisonRenderers) return;
  const isToday = historyDate === today;
  const entry = state.dayHistory?.[historyDate];
  const legacyFocus = entry?.plan ? null : entry?.focus;
  const intention = entry?.plan?.intention.trim() ? entry.plan.intention : '';
  const priorities =
    renderTodayPlanHistory(entry?.plan, historyDate) ||
    (legacyFocus
      ? `<section class="history-plan"><h3>Focus priorities</h3>
      <p class="history-legacy-focus"><span>${esc(legacyFocus.text)}</span>${renderHistoryStatus(legacyFocus.status)}</p>
    </section>`
      : '');
  const activities =
    historyActionList('Routine steps', routineHistory(historyDate, entry?.routines ?? [])) +
    historyActionList('Completed tasks', entry?.tasks ?? []);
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
      ${
        activities
          ? `<section class="history-activity" aria-labelledby="history-activity-title">
        <h3 id="history-activity-title">What you did</h3>
        ${activities}
      </section>`
          : ''
      }
      ${priorities}</div></div>`
          : ''
      }
      ${historyViewRegion('log', renderHistoryLog(entry, state.dailyInputs, isToday, editingNote, noteURL, checkInSetup))}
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
export function updateOpenHistoryPlanning(today = day()) {
  if (!dailyHistoryDialog?.open || !historyViewSnapshot?.planning) return;
  if (historyDate <= today) renderDailyHistory();
  else refreshHistoryFocus(today);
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
export function showDailyHistory(date, source, checkInSetup = false) {
  historyDate = date;
  renderDailyHistory({ checkInSetup });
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
export function openDailyHistory({
  yesterday = false,
  date,
  checkInId,
  checkInSetup = false,
  opener,
} = {}) {
  const today = day();
  const selected = date ?? (yesterday ? localDateOffset(today, -1) : today);
  if (!nycValidDate(selected) || selected > today) return;
  showDailyHistory(selected, undefined, checkInSetup);
  if (!checkInSetup && !yesterday && !date) return;

  const row = checkInId
    ? [...dailyHistoryDialog.querySelectorAll('[data-history-check-in]')].find(
        (group) => group.dataset.historyCheckIn === checkInId,
      )
    : undefined;
  const target = checkInSetup
    ? dailyHistoryDialog.querySelector('[name="metricName"]')
    : (row ??
      dailyHistoryDialog.querySelector('#history-check-ins-title') ??
      dailyHistoryDialog.querySelector('#history-log-title'));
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
  );
}
export async function deleteHistoryInput(id, current = () => true) {
  const metric = state.dailyInputs.find((input) => input.id === id);
  if (!metric) return false;
  const values = Object.entries(state.dayHistory ?? {})
    .filter(([, entry]) => Object.hasOwn(entry.inputs, id))
    .map(([date, entry]) => [date, entry.inputs[id]]);
  const description = values.length
    ? `Delete “${metric.name}” and its saved values from all dates?`
    : `Delete “${metric.name}”?`;
  if (!(await confirmHqAction(description, 'Delete')) || !current()) return false;
  return removeListItem(() => state.dailyInputs, id, 'Check-in', {
    onRemove: () => values.forEach(([date]) => writeHistoryInput(date, id, undefined)),
    onRestore: () => values.forEach(([date, value]) => writeHistoryInput(date, id, value)),
    refresh: () => {
      if (!dailyHistoryDialog.open) return;
      refreshHistoryInputs();
      values.forEach(([date]) => updateHistoryDayMarker(date));
      const settings = dailyHistoryDialog.querySelector('[data-history-input-settings]');
      if (settings && !settings.closest?.('[data-react-history-region="log"]')) {
        settings.innerHTML = renderHistoryInputSettings(state.dailyInputs);
        dailyHistoryDialog.querySelector('.history-manage > summary').textContent = state
          .dailyInputs.length
          ? 'Manage inputs'
          : 'Add an input';
      }
    },
  });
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
  } = action;
  if (historyDeleteInput !== undefined) {
    deleteHistoryInput(historyDeleteInput).then((deleted) => {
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
    const { historyInput, historyNote } = input.dataset;
    if (historyInput) {
      if (!input.validity.valid) return;
      queueHistoryNumber(historyDate, historyInput, input.value ? input.valueAsNumber : undefined);
    } else if (historyNote) queueHistoryNote(historyNote, input.value);
  });
  dailyHistoryDialog.addEventListener('change', (event) => {
    const input = event.target;
    if (input.dataset.reactHistoryControl !== undefined) return;
    if (input.name === 'metricType') {
      input.form.querySelector('[data-history-unit]').hidden = input.value !== 'number';
    } else if (input.dataset.historyVisibility) {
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
      return;
    }
    if (!event.target.matches('[data-add-history-input]')) return;
    event.preventDefault();
    const fields = event.target.elements;
    const name = fields.metricName.value.trim();
    if (!name) {
      fields.metricName.value = '';
      fields.metricName.reportValidity();
      return;
    }
    addHistoryInput({
      name,
      type: fields.metricType.value,
      unit: fields.metricUnit.value,
    });
  });
}
