import { esc } from './app.js';
import {
  recurrenceWeekdays,
  recurrenceWeekdayOrder,
  recurrenceOrdinals,
  recurrenceModes,
  validCalendarDate,
  validRecurrence,
  recurrenceOccurs,
  recurrenceLabel,
} from '../domain/recurrence';
export {
  recurrenceWeekdays,
  recurrenceWeekdayOrder,
  recurrenceOrdinals,
  recurrenceModes,
  validCalendarDate,
  validRecurrence,
  recurrenceOccurs,
  recurrenceLabel,
};
export function recurrenceFields(schedule, { onceFields = '', dateFields = '' } = {}) {
  const modes = onceFields
    ? {
        once: 'One time',
        ...recurrenceModes,
      }
    : recurrenceModes;
  return `<div class="recurrence-fields">
    <label>Repeat<select name="actionRepeat">
      ${Object.entries(modes)
        .map(
          ([mode, label]) =>
            `<option value="${mode}"${mode === schedule.repeat ? ' selected' : ''}>${label}</option>`,
        )
        .join('')}
    </select></label>
    ${onceFields}
    <label class="recurrence-monthly">Repeat by<select name="actionMonthPattern">
      <option value="weekday"${schedule.monthDay === undefined ? ' selected' : ''}>Weekday</option>
      <option value="date"${schedule.monthDay !== undefined ? ' selected' : ''}>Day of the month</option>
    </select></label>
    <label class="recurrence-monthly recurrence-week-number">Week of the month
      <select name="actionWeek">${recurrenceOrdinals.map((ordinal, index) => `<option value="${index + 1}"${schedule.week === index + 1 ? ' selected' : ''}>${ordinal}</option>`).join('')}</select>
    </label>
    <label class="recurrence-monthly recurrence-month-day">Day of the month
      <select name="actionMonthDay">${Array.from(
        {
          length: 31,
        },
        (_, index) => index + 1,
      )
        .map(
          (day) =>
            `<option value="${day}"${schedule.monthDay === day ? ' selected' : ''}>${day}</option>`,
        )
        .join('')}
        <option value="last"${schedule.monthDay === 'last' ? ' selected' : ''}>Last day</option>
      </select>
    </label>
    <fieldset class="recurrence-weekdays"><legend>Days of the week</legend>
      ${recurrenceWeekdayOrder
        .map(
          (
            day,
          ) => `<label><input type="checkbox" name="actionDay${day}" aria-label="${recurrenceWeekdays[day]}"${schedule.days?.includes(day) ? ' checked' : ''}>
        ${recurrenceWeekdays[day].slice(0, 3)}</label>`,
        )
        .join('')}
    </fieldset>
    ${dateFields}
  </div>`;
}
export function recurrenceDateFields(schedule) {
  return `<div class="recurrence-date-fields">
    <label>From date <input type="date" name="actionSince" value="${esc(schedule.since)}"></label>
    <label>Through date <input type="date" name="actionUntil" value="${esc(schedule.until)}"></label>
  </div>`;
}
export function readRecurrenceFields(fields) {
  const repeat = fields.actionRepeat.value;
  if (repeat === 'once')
    return {
      repeat,
    };
  const schedule = {
    repeat,
  };
  if (fields.actionSince?.value) schedule.since = fields.actionSince.value;
  if (fields.actionUntil?.value) schedule.until = fields.actionUntil.value;
  if (repeat === 'daily') return schedule;
  if (repeat === 'monthly' && fields.actionMonthPattern.value === 'date') {
    const monthDay = fields.actionMonthDay.value;
    schedule.monthDay = monthDay === 'last' ? monthDay : Number(monthDay);
    return schedule;
  }
  schedule.days = recurrenceWeekdayOrder.filter((day) => fields[`actionDay${day}`]?.checked);
  if (repeat === 'monthly') schedule.week = Number(fields.actionWeek.value);
  return schedule;
}
