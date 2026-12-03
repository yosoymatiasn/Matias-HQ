import { esc } from './app.js';
export const recurrenceWeekdays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const recurrenceWeekdayOrder = [1, 2, 3, 4, 5, 6, 0];
export const recurrenceOrdinals = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
export const recurrenceModes = {
  daily: 'Every day',
  weekly: 'Selected days',
  monthly: 'Monthly',
};
export function validCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validRecurrence(schedule) {
  if (
    !schedule ||
    typeof schedule.repeat !== 'string' ||
    !Object.hasOwn(recurrenceModes, schedule.repeat)
  )
    return false;
  const { repeat, days, week, monthDay, since, until } = schedule;
  if (
    (since !== undefined && !validCalendarDate(since)) ||
    (until !== undefined && !validCalendarDate(until)) ||
    (since && until && since > until)
  )
    return false;
  if (repeat === 'daily') return days === undefined && week === undefined && monthDay === undefined;
  if (repeat === 'monthly' && monthDay !== undefined) {
    return (
      days === undefined &&
      week === undefined &&
      (monthDay === 'last' || (Number.isInteger(monthDay) && monthDay >= 1 && monthDay <= 31))
    );
  }
  return (
    monthDay === undefined &&
    Array.isArray(days) &&
    days.length > 0 &&
    days.length <= 7 &&
    days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
    (repeat === 'weekly' || (Number.isInteger(week) && week >= 1 && week <= 5))
  );
}
export function recurrenceOccurs(schedule, date) {
  if ((schedule.since && date < schedule.since) || (schedule.until && date > schedule.until))
    return false;
  if (schedule.repeat === 'daily') return true;
  const calendarDay = new Date(date + 'T00:00:00Z');
  const dayOfMonth = calendarDay.getUTCDate();
  if (schedule.repeat === 'monthly' && schedule.monthDay !== undefined) {
    if (schedule.monthDay === 'last') {
      calendarDay.setUTCDate(dayOfMonth + 1);
      return calendarDay.getUTCDate() === 1;
    }
    return dayOfMonth === schedule.monthDay;
  }
  return (
    schedule.days.includes(calendarDay.getUTCDay()) &&
    (schedule.repeat === 'weekly' || Math.ceil(dayOfMonth / 7) === schedule.week)
  );
}
export function recurrenceLabel(schedule) {
  if (schedule.repeat === 'daily') return recurrenceModes.daily;
  if (schedule.repeat === 'monthly' && schedule.monthDay !== undefined) {
    return schedule.monthDay === 'last'
      ? 'Last day of the month'
      : `Day ${schedule.monthDay} of the month`;
  }
  const days = recurrenceWeekdayOrder
    .filter((day) => schedule.days.includes(day))
    .map((day) => recurrenceWeekdays[day].slice(0, 3))
    .join(', ');
  return schedule.repeat === 'monthly'
    ? `${recurrenceOrdinals[schedule.week - 1]} ${days} of the month`
    : days;
}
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
let initialized = false;
export function initializeRecurrenceModule() {
  if (initialized) return;
  initialized = true;
}
