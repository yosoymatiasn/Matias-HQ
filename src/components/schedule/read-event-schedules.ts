import type { NycScheduleDraft } from '../../state/nyc-editor';
import { readRecurrenceDraft } from './read-recurrence';

export function readEventSchedules(editor: ParentNode): NycScheduleDraft[] {
  return [...editor.querySelectorAll<HTMLFieldSetElement>('.nyc-schedule-rule')].map((rule) => {
    const value = (name: string) =>
      rule.querySelector<HTMLInputElement>('[name="schedule-' + name + '"]')!.value;
    const recurrence = readRecurrenceDraft(rule.elements);
    return {
      ...recurrence,
      date: recurrence.repeat === 'once' ? value('date') : undefined,
      label: value('label'),
      time: value('time'),
      endTime: value('end-time'),
      timeZone: value('time-zone'),
      url: value('url'),
    };
  });
}
