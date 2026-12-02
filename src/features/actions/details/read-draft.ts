import type { ActionDetailsDraft, ActionSchedule } from '../../../state/action-details';

/** Collect local form drafts; runtime validation and source writes belong to the shared command. */
export function readActionDetailsDraft(form: HTMLFormElement): ActionDetailsDraft {
  const fields = new FormData(form);
  const value = (name: string) => String(fields.get(name) ?? '');
  const repeat = value('actionRepeat') as ActionSchedule['repeat'];
  const schedule: {
    repeat: ActionSchedule['repeat'];
    days?: number[];
    week?: number;
    monthDay?: number | 'last';
    since?: string;
    until?: string;
  } = { repeat };
  if (repeat !== 'once') {
    if (value('actionSince')) schedule.since = value('actionSince');
    if (value('actionUntil')) schedule.until = value('actionUntil');
    if (repeat === 'monthly' && value('actionMonthPattern') === 'date')
      schedule.monthDay =
        value('actionMonthDay') === 'last' ? 'last' : Number(value('actionMonthDay'));
    else if (repeat !== 'daily') {
      schedule.days = [1, 2, 3, 4, 5, 6, 0].filter((day) => fields.has(`actionDay${day}`));
      if (repeat === 'monthly') schedule.week = Number(value('actionWeek'));
    }
  }
  return {
    text: value('taskText'),
    notes: value('taskNotes'),
    schedule,
    dueDate: value('dueDate'),
    music: value('taskMusic'),
    albumFinished: form.elements.namedItem('albumFinished')
      ? fields.has('albumFinished')
      : undefined,
    readingRotation: form.elements.namedItem('readingRotation')
      ? value('readingRotation')
      : undefined,
    destinationId: value('taskDestination'),
    links: [...form.querySelectorAll('[data-task-link]')].map((row) => ({
      name: row.querySelector<HTMLInputElement>('[data-task-link-name]')!.value,
      url: row.querySelector<HTMLInputElement>('[data-task-link-url]')!.value,
    })),
  };
}
