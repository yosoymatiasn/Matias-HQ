import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { state } from './app.js';
import {
  dailyHistoryDialog,
  formatHistoryDate,
  historyActionGroups,
  historyCalendarView,
  historyDate,
  historyHasEntry,
  routineHistory,
  runHistoryAction,
  weeklyFocusReviewRows,
} from './daily-history.js';
import { historyLogProjection } from './history-log.js';
import { localDateOffset } from './task-dates.js';
import { todayPlanHistoryEntries } from './today-plan.js';
export let historyViewSnapshot;
export let historyViewProjections;
export function historyViewRegion(kind, markup) {
  return `<div data-history-region="${kind}" style="display: contents">${markup}</div>`;
}
export function createHistoryViewSnapshot(today, { editingNote = false, noteURL = '' } = {}) {
  const entry = state.dayHistory?.[historyDate];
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
    log: historyLogProjection(editingNote, noteURL),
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
    logged: date === historyDate ? logged : historyViewSnapshot.logged,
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
  runHistoryAction(action);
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
