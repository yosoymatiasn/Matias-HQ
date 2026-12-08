import { recurrenceWeekdayOrder } from '../../domain/recurrence';
import type { ActionScheduleV1 } from '../../domain/recurrence';
export function readRecurrenceDraft(
  controls: HTMLFormElement['elements'] | HTMLFieldSetElement['elements'],
): ActionScheduleV1 {
  // Form and fieldset collections expose these unique controls by name.
  const fields = controls as unknown as Record<string, HTMLInputElement | undefined>;
  const value = (name: string) => fields[name]?.value ?? '';
  const repeat = value('actionRepeat') as ActionScheduleV1['repeat'];
  const schedule: {
    repeat: ActionScheduleV1['repeat'];
    days?: number[];
    week?: number;
    monthDay?: number | 'last';
    since?: string;
    until?: string;
  } = { repeat };
  if (repeat === 'once') return schedule;
  if (value('actionSince')) schedule.since = value('actionSince');
  if (value('actionUntil')) schedule.until = value('actionUntil');
  if (repeat === 'daily') return schedule;
  if (repeat === 'monthly' && value('actionMonthPattern') === 'date')
    schedule.monthDay =
      value('actionMonthDay') === 'last' ? 'last' : Number(value('actionMonthDay'));
  else {
    schedule.days = recurrenceWeekdayOrder.filter((day) => fields[`actionDay${day}`]?.checked);
    if (repeat === 'monthly') schedule.week = Number(value('actionWeek'));
  }
  return schedule;
}
