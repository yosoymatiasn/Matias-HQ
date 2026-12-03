import type { ActionSchedule } from '../../state/action-details';
export function readRecurrenceDraft(scope: ParentNode): ActionSchedule {
  const value = (name: string) =>
    scope.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.value ?? '';
  const repeat = value('actionRepeat') as ActionSchedule['repeat'];
  const schedule: {
    repeat: ActionSchedule['repeat'];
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
    schedule.days = [1, 2, 3, 4, 5, 6, 0].filter(
      (day) => scope.querySelector<HTMLInputElement>(`[name="actionDay${day}"]`)?.checked,
    );
    if (repeat === 'monthly') schedule.week = Number(value('actionWeek'));
  }
  return schedule;
}
