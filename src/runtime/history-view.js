import { comparisonRenderers } from '../compat/rendering-mode';
import { checkInAnswer, checkInNote } from '../domain/check-ins';
import { cacheActionRowProjection } from './action-row.js';
import { day, queueInlineEdit, save, state } from './app.js';
import {
  changeHistoryHighlight,
  dailyHistoryDialog,
  formatHistoryDate,
  historyActivity,
  historyCalendarView,
  historyDate,
  historyHasEntry,
  runHistoryAction,
  selectHistoryDate,
  updateHistoryDayMarker,
  weeklyFocusReviewRows,
} from './daily-history.js';
import { historyLogProjection } from './history-log.js';
import { localDateOffset } from './task-dates.js';
import { reorderEntries } from './reorder.js';
import {
  addTodayTask,
  focusTaskChoices,
  getTodayPlan,
  todayPlan,
  todayPlanHistoryEntries,
} from './today-plan.js';
export let historyViewSnapshot;
export let historyViewProjections;
let mode = 'day';
let checkInReturn = 'day';
let checkInId = null;
let openCheckIn = null;
export function resetHistoryNavigation() {
  mode = 'day';
  checkInReturn = 'day';
  checkInId = null;
  openCheckIn = null;
}
const shortDate = (date, includeYear = false) =>
  formatHistoryDate(date, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: includeYear ? 'numeric' : undefined,
  });
function historyModules(calendar, today) {
  const history = state.dayHistory ?? {};
  const highlightsFor = (date) =>
    (history[date]?.highlights ?? []).map(({ id, text, source }) => ({
      id,
      text,
      source: source && { ...source },
    }));
  const selected =
    mode === 'check-in'
      ? state.dailyInputs.find(({ id, type }) => id === checkInId && type === 'check')
      : undefined;
  return {
    mode,
    checkInReturn,
    openCheckIn,
    highlights: highlightsFor(historyDate),
    week:
      mode === 'week'
        ? {
            checks: state.dailyInputs
              .filter(
                ({ id, type, hidden }) =>
                  type === 'check' &&
                  (!hidden ||
                    calendar.days.some(
                      ({ date }) =>
                        checkInAnswer(history, date, id) !== undefined ||
                        checkInNote(history, date, id).trim(),
                    )),
              )
              .map(({ id, name }) => ({
                id,
                name,
                answers: calendar.days.map(({ date }) => checkInAnswer(history, date, id)),
              })),
            highlights: calendar.days.flatMap(({ date }) =>
              highlightsFor(date).map((highlight) => ({
                date,
                label: shortDate(date),
                highlight,
              })),
            ),
          }
        : null,
    checkInHistory: selected
      ? {
          id: selected.id,
          name: selected.name,
          entries: Object.keys(history)
            .filter((date) => date <= today)
            .sort((a, b) => b.localeCompare(a))
            .flatMap((date) => {
              const answer = checkInAnswer(history, date, selected.id);
              const note = checkInNote(history, date, selected.id);
              return answer === undefined && !note.trim()
                ? []
                : [{ date, label: shortDate(date), answer, note }];
            }),
        }
      : null,
  };
}
export function historyViewRegion(kind, markup) {
  return `<div data-history-region="${kind}" style="display: contents">${markup}</div>`;
}
export function createHistoryViewSnapshot(
  today,
  {
    editingNote = false,
    noteURL = '',
    showUnlogged = false,
    openActivity = new Set(),
    completedOpen = false,
    openChecks = [],
  } = {},
) {
  const entry = state.dayHistory?.[historyDate];
  const planning = historyDate > today;
  const activity = planning ? null : historyActivity(historyDate, entry, openActivity);
  const calendar = historyCalendarView(today);
  return cacheActionRowProjection(historyViewProjections, 'view', {
    ...historyModules(calendar, today),
    completedOpen,
    openChecks,
    log: historyLogProjection(editingNote, noteURL, showUnlogged),
    date: historyDate,
    today,
    restoreId: state.restoreId,
    calendar,
    logged: historyHasEntry(historyDate),
    dateLabel: shortDate(historyDate, historyDate.slice(0, 4) !== today.slice(0, 4)),
    relative:
      historyDate === today
        ? 'Today'
        : historyDate === localDateOffset(today, -1)
          ? 'Yesterday'
          : '',
    intention: entry?.plan?.intention.trim() ? entry.plan.intention : '',
    activity,
    planning: planning
      ? {
          intention: entry?.plan?.intention ?? '',
          choices: focusTaskChoices(historyDate).map(({ source, text, area }) => ({
            key: JSON.stringify(source),
            text,
            area,
          })),
        }
      : null,
    priorities: todayPlanHistoryEntries(entry?.plan, historyDate),
    legacyFocus:
      !entry?.plan && entry?.focus
        ? {
            text: entry.focus.text,
            status: entry.focus.status,
          }
        : null,
    review: historyDate === today ? weeklyFocusReviewRows(today) : null,
  });
}
export function updateHistoryViewMarker(date, logged, activity) {
  if (!historyViewSnapshot || historyViewSnapshot.date !== historyDate) return;
  historyViewSnapshot = cacheActionRowProjection(historyViewProjections, 'view', {
    ...historyViewSnapshot,
    ...historyModules(historyViewSnapshot.calendar, historyViewSnapshot.today),
    logged: date === historyDate ? logged : historyViewSnapshot.logged,
    activity: activity === undefined ? historyViewSnapshot.activity : activity,
    planning: historyViewSnapshot.planning && {
      ...historyViewSnapshot.planning,
      intention: todayPlan(historyDate)?.intention ?? '',
    },
    calendar: {
      ...historyViewSnapshot.calendar,
      days: historyViewSnapshot.calendar.days.map((item) =>
        item.date === date
          ? {
              ...item,
              logged,
            }
          : item,
      ),
    },
  });
  window.hqBridge?.updateHistoryView(historyViewSnapshot);
}
/** @type {typeof import('../compat/runtime-contracts').restoreHistoryViewMarkers} */
export function restoreHistoryViewMarkers(snapshot) {
  if (!comparisonRenderers) return;
  for (const item of snapshot.calendar.days) {
    const button = dailyHistoryDialog.querySelector(`[data-history-day="${item.date}"]`);
    if (!button) continue;
    button.querySelector('.history-day-dot').hidden = !item.logged;
    button.setAttribute(
      'aria-label',
      item.label +
        (item.date === snapshot.today ? ', today' : '') +
        (item.logged ? ', has a saved entry' : ''),
    );
  }
  const empty = dailyHistoryDialog.querySelector('[data-history-empty]');
  if (empty) empty.hidden = snapshot.logged;
}
/** @type {typeof import('../compat/runtime-contracts').historyViewAction} */
export function historyViewAction(target, action) {
  if (
    !dailyHistoryDialog.open ||
    target.date !== historyDate ||
    target.restoreId !== state.restoreId
  )
    return;
  if ('historyMode' in action || 'historyCheckIn' in action) {
    if ('historyCheckIn' in action) {
      if (
        !state.dailyInputs.some(({ id, type }) => id === action.historyCheckIn && type === 'check')
      )
        return;
      if (mode !== 'check-in') checkInReturn = mode;
      checkInId = action.historyCheckIn;
      mode = 'check-in';
    } else {
      mode = action.historyMode === 'back' ? checkInReturn : action.historyMode;
    }
    openCheckIn = null;
    if (historyViewSnapshot) {
      setHistoryViewSnapshot(
        cacheActionRowProjection(historyViewProjections, 'view', {
          ...historyViewSnapshot,
          ...historyModules(historyViewSnapshot.calendar, historyViewSnapshot.today),
        }),
      );
      window.hqBridge?.updateHistoryView(historyViewSnapshot);
    }
    const focus =
      mode === 'check-in'
        ? '[data-history-check-back]'
        : 'historyCheckIn' in action || action.historyMode === 'back'
          ? `[data-history-series="${CSS.escape(checkInId ?? '')}"]`
          : '';
    if (focus) dailyHistoryDialog.querySelector(focus)?.focus();
    return;
  }
  if ('historyOpenDay' in action) {
    mode = 'day';
    openCheckIn = action.checkInId ?? null;
    selectHistoryDate(
      action.historyOpenDay,
      openCheckIn ? `[data-history-check-row="${CSS.escape(openCheckIn)}"] > summary` : undefined,
      true,
    );
    return;
  }
  if (
    'historySaveHighlight' in action ||
    'historyHighlightCompletion' in action ||
    'historyRemoveHighlight' in action
  ) {
    if (
      target.date <= day() &&
      changeHistoryHighlight(target, action, historyViewSnapshot?.activity)
    )
      updateHistoryDayMarker(target.date);
    return;
  }
  if (!('kind' in action)) openCheckIn = null;
  if ('kind' in action) {
    const today = day();
    if (target.date <= today) return;
    if (action.kind === 'intention') {
      if (action.value.length > 1000) return;
      queueInlineEdit(`intention:${target.date}`, () => {
        if (target.restoreId !== state.restoreId) return false;
        if (action.value || todayPlan(target.date))
          getTodayPlan(target.date).intention = action.value;
        return true;
      });
      updateHistoryDayMarker(target.date);
    } else {
      if (editFuturePriorities(target.date, action)) save();
      refreshHistoryFocus(today);
    }
    return;
  }
  runHistoryAction(action, undefined, true);
}
/**
 * @param {string} date
 * @param {Exclude<import('../state/history-view').HistoryFocusAction, {kind: 'intention'}>} action
 */
function editFuturePriorities(date, action) {
  if (action.kind === 'addPriority') {
    const choice = focusTaskChoices(date).find(
      ({ source }) => JSON.stringify(source) === action.key,
    );
    return choice ? addTodayTask(choice.source, date) : false;
  }
  const plan = todayPlan(date);
  const index = plan?.priorities.findIndex((item) => item.id === action.id) ?? -1;
  if (index < 0) return false;
  if (action.kind === 'removePriority') {
    plan.priorities.splice(index, 1);
    return true;
  }
  const adjacent = plan.priorities[index + action.offset];
  if (!adjacent) return false;
  plan.priorities = reorderEntries(plan.priorities, action.id, adjacent.id);
  return true;
}
export function refreshHistoryFocus(today) {
  setHistoryViewSnapshot(createHistoryViewSnapshot(today));
  window.hqBridge?.updateHistoryView(historyViewSnapshot);
}
export function setHistoryViewSnapshot(next) {
  return (historyViewSnapshot = next);
}
let initialized = false;
export function initializeHistoryViewModule() {
  if (initialized) return;
  initialized = true;
  historyViewProjections = new Map();
}
