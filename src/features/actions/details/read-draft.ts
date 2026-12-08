import { readRecurrenceDraft } from '../../../components/schedule/read-recurrence';
import type { ActionDetailsDraft } from '../../../state/action-details';

/** Collect local form drafts; runtime validation and source writes belong to the shared command. */
export function readActionDetailsDraft(form: HTMLFormElement): ActionDetailsDraft {
  const fields = new FormData(form);
  const value = (name: string) => String(fields.get(name) ?? '');
  const schedule = readRecurrenceDraft(form.elements);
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
