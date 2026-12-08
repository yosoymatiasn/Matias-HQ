/** Existing saved schedule fields; form drafts may be incomplete until validated. */
export interface ActionScheduleV1 {
  readonly repeat: 'once' | 'daily' | 'weekly' | 'monthly';
  readonly days?: readonly number[];
  readonly week?: number;
  readonly monthDay?: number | 'last';
  readonly since?: string;
  readonly until?: string;
}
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
export function validCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function singleRecurrenceDate(schedule: ActionScheduleV1) {
  return schedule.repeat === 'daily' && schedule.since === schedule.until
    ? schedule.since
    : undefined;
}
export function validRecurrence(value: unknown): boolean {
  const schedule = value as Record<string, unknown> | null;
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
    (typeof since === 'string' && typeof until === 'string' && since > until)
  )
    return false;
  if (repeat === 'daily') return days === undefined && week === undefined && monthDay === undefined;
  if (repeat === 'monthly' && monthDay !== undefined) {
    return (
      days === undefined &&
      week === undefined &&
      (monthDay === 'last' ||
        (typeof monthDay === 'number' &&
          Number.isInteger(monthDay) &&
          monthDay >= 1 &&
          monthDay <= 31))
    );
  }
  return (
    monthDay === undefined &&
    Array.isArray(days) &&
    days.length > 0 &&
    days.length <= 7 &&
    days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
    (repeat === 'weekly' ||
      (typeof week === 'number' && Number.isInteger(week) && week >= 1 && week <= 5))
  );
}
export function recurrenceOccurs(schedule: ActionScheduleV1, date: string): boolean {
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
    schedule.days!.includes(calendarDay.getUTCDay()) &&
    (schedule.repeat === 'weekly' || Math.ceil(dayOfMonth / 7) === schedule.week)
  );
}
export function recurrenceLabel(schedule: ActionScheduleV1): string {
  if (schedule.repeat === 'daily') return recurrenceModes.daily;
  if (schedule.repeat === 'monthly' && schedule.monthDay !== undefined) {
    return schedule.monthDay === 'last'
      ? 'Last day of the month'
      : `Day ${schedule.monthDay} of the month`;
  }
  const days = recurrenceWeekdayOrder
    .filter((day) => schedule.days!.includes(day))
    .map((day) => recurrenceWeekdays[day].slice(0, 3))
    .join(', ');
  return schedule.repeat === 'monthly'
    ? `${recurrenceOrdinals[schedule.week! - 1]} ${days} of the month`
    : days;
}
export function validActionSchedule(value: unknown): value is ActionScheduleV1 | undefined {
  const schedule = value as Record<string, unknown> | undefined;
  if (schedule === undefined) return true;
  if (!schedule) return false;
  const { repeat, days, week, monthDay, since, until } = schedule;
  if (repeat === 'once')
    return [days, week, monthDay, since, until].every((value) => value === undefined);
  return (
    validRecurrence(schedule) &&
    (repeat !== 'weekly' || week === undefined) &&
    (!days || new Set(days as number[]).size === (days as number[]).length)
  );
}
export function actionRepeat(
  item: { schedule?: ActionScheduleV1 },
  type: string,
): ActionScheduleV1['repeat'] {
  return item.schedule?.repeat ?? (type === 'routine' ? 'daily' : 'once');
}
export function actionOccurs(
  item: { schedule?: ActionScheduleV1 },
  type: string,
  date: string,
): boolean {
  const repeat = actionRepeat(item, type);
  return (
    repeat === 'once' ||
    recurrenceOccurs(
      item.schedule ?? {
        repeat,
      },
      date,
    )
  );
}
