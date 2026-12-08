import {
  validActionSchedule,
  actionRepeat,
  actionOccurs,
  recurrenceLabel,
  recurrenceOccurs,
  validCalendarDate,
  validRecurrence,
} from '../domain/recurrence';
import { readRecurrenceDraft } from '../components/schedule/read-recurrence';
export { validActionSchedule, actionRepeat, actionOccurs };
import { checked } from './task-view.js';
import { day, state } from './app.js';
import { esc } from './html.js';
import { uid } from '../domain/id';
import { taskLogId } from './daily-history.js';
import { routineDate } from './dashboard.js';
import { editorDisclosure } from './portal-cards.js';
import { recurrenceDateFields, recurrenceFields } from './recurrence.js';
import { localDateOffset, shortTaskDate, taskDueDate } from './task-dates.js';
export function actionDate(type, area, card, now = new Date()) {
  return type === 'routine' ? routineDate(area, card, now) : day(now);
}
export function actionHistoryId(item, type, area, card) {
  if (type === 'routine') return item.id;
  return item.taskKey && actionRepeat(item, type) !== 'once'
    ? 'repeat:' + item.taskKey
    : taskLogId(type, area, card, item.id);
}
export function actionDone(item, type, area, card, date = actionDate(type, area, card)) {
  if (actionRepeat(item, type) === 'once') return Boolean(item.done);
  if (!actionOccurs(item, type, date)) return false;
  if (type === 'routine') return checked(item.id, date);
  return Boolean(
    state.dayHistory?.[date]?.tasks.some(
      (entry) => entry.id === actionHistoryId(item, type, area, card),
    ),
  );
}
export function nextActionDate(item, type, area, card, from, through) {
  if (actionRepeat(item, type) === 'once')
    return actionDone(item, type, area, card) ? undefined : item.dueDate;
  const { since, until } = item.schedule ?? {};
  const first = since && since > from ? since : from;
  const last = until && until < through ? until : through;
  for (let date = first; date <= last; date = localDateOffset(date, 1)) {
    if (actionOccurs(item, type, date) && !actionDone(item, type, area, card, date)) return date;
  }
}
export function actionScheduleField(item, type) {
  const repeat = actionRepeat(item, type);
  const schedule = item.schedule ?? {
    repeat,
  };
  const summary =
    repeat !== 'once'
      ? recurrenceLabel(schedule)
      : item.dueDate
        ? 'Due ' + shortTaskDate(item.dueDate)
        : type === 'routine'
          ? 'One time'
          : '';
  const onceFields = `<label class="action-due-field">Due date<input type="date" name="dueDate" value="${esc(item.dueDate)}"></label>`;
  const dateFields = `<details class="editor-disclosure recurrence-date-options"${schedule.since || schedule.until ? ' open' : ''}>
    <summary>Date range</summary><div class="editor-disclosure-body">${recurrenceDateFields(schedule)}</div>
  </details>`;
  return editorDisclosure(
    'Schedule',
    `<fieldset class="action-schedule">
    <legend class="visually-hidden">Schedule</legend>
    ${recurrenceFields(schedule, {
      onceFields,
      dateFields,
    })}
    <p class="action-schedule-error" data-action-schedule-error role="alert"></p>
  </fieldset>`,
    summary,
  );
}
export function readActionSchedule(fields) {
  const schedule = readRecurrenceDraft(fields);
  const dueDate = fields.dueDate.value;
  if (!validActionSchedule(schedule) || (dueDate && !validCalendarDate(dueDate))) return;
  return {
    schedule,
    dueDate,
  };
}
export function updateActionSchedule(item, type, area, card, { schedule, dueDate }) {
  const date = actionDate(type, area, card);
  const oldMode = actionRepeat(item, type);
  const oldId = actionHistoryId(item, type, area, card);
  const done = actionDone(item, type, area, card, date);
  const entry = state.dayHistory?.[date];
  const logged = (type === 'routine' ? entry?.routines : entry?.tasks)?.find(
    (record) => record.id === oldId,
  );
  if (type !== 'routine' && schedule.repeat !== 'once') item.taskKey ??= uid();
  const defaultRepeat = type === 'routine' ? 'daily' : 'once';
  if (schedule.repeat === defaultRepeat && !schedule.since && !schedule.until) delete item.schedule;
  else item.schedule = schedule;
  if (dueDate) item.dueDate = dueDate;
  else delete item.dueDate;
  if (oldMode !== 'once' && schedule.repeat === 'once') item.done = done || Boolean(logged);
  if (type === 'routine' && oldMode === 'once' && schedule.repeat !== 'once' && done && logged) {
    state.completions[date] = [...new Set([...(state.completions[date] ?? []), item.id])];
  }
  if (type !== 'routine' && logged) logged.id = actionHistoryId(item, type, area, card);
}
export function actionTiming(item, type, today = day()) {
  const repeat = actionRepeat(item, type);
  if (repeat === 'once') return taskDueDate(item, today);
  if (type === 'routine' && !item.schedule) return '';
  return `<small class="action-repeat-label">${recurrenceLabel(
    item.schedule ?? {
      repeat,
    },
  )}</small>`;
}
