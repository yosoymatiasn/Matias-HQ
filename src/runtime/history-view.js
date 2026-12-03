import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { day, queueInlineEdit, save, state } from './app.js';
import {
  dailyHistoryDialog,
  formatHistoryDate,
  historyActionGroups,
  historyCalendarView,
  historyDate,
  historyHasEntry,
  routineHistory,
  runHistoryAction,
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
export function historyViewRegion(kind, markup) {
  return `<div data-history-region="${kind}" style="display: contents">${markup}</div>`;
}
export function createHistoryViewSnapshot(
  today,
  { editingNote = false, noteURL = '', checkInSetup = false } = {},
) {
  const entry = state.dayHistory?.[historyDate];
  const planning = historyDate > today;
  const activity = [
    ['Routine steps', routineHistory(historyDate, entry?.routines ?? [])],
    ['Completed tasks', entry?.tasks ?? []],
  ]
    .filter(([, items]) => items.length)
    .map(([title, items]) => ({
      title,
      count: items.length,
      groups: historyActionGroups(items).map(({ source, entries }) => ({
        source,
        texts: entries.map((item) => item.text),
      })),
    }));
  return cacheActionRowProjection(historyViewProjections, 'view', {
    log: historyLogProjection(editingNote, noteURL, checkInSetup),
    date: historyDate,
    today,
    restoreId: state.restoreId,
    calendar: historyCalendarView(today),
    logged: historyHasEntry(historyDate),
    dateLabel: formatHistoryDate(historyDate, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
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
export function updateHistoryViewMarker(date, logged) {
  if (!historyViewSnapshot || historyViewSnapshot.date !== historyDate) return;
  historyViewSnapshot = cacheActionRowProjection(historyViewProjections, 'view', {
    ...historyViewSnapshot,
    logged: logged,
    planning: historyViewSnapshot.planning && {
      ...historyViewSnapshot.planning,
      intention: todayPlan(date)?.intention ?? '',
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
