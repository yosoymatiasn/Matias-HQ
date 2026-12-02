import { useLayoutEffect, useState } from 'react';
import type { FocusEditorSession } from '../../state/focus';
import type { ActionDetailsResult } from '../../state/action-details';
import { LinkFields } from '../actions/details/LinkFields';
export function FocusEditor({
  fields,
  session,
  registerSubmit,
}: {
  fields: HTMLElement;
  session: FocusEditorSession;
  registerSubmit: (submit: () => boolean) => void;
}) {
  const [result, setResult] = useState<ActionDetailsResult>({ ok: true });
  useLayoutEffect(() => {
    registerSubmit(() => {
      const form = new FormData(fields.closest('form')!);
      const next = session.commit({
        text: String(form.get('taskText') ?? ''),
        notes: String(form.get('taskNotes') ?? ''),
        links: [...fields.querySelectorAll('[data-task-link]')].map((row) => ({
          name: row.querySelector<HTMLInputElement>('[data-task-link-name]')!.value,
          url: row.querySelector<HTMLInputElement>('[data-task-link-url]')!.value,
        })),
      });
      setResult(next);
      return next.ok;
    });
    return () => registerSubmit(() => false);
  }, [fields, session, registerSubmit]);
  useLayoutEffect(() => {
    if (result.ok || result.field !== 'links') return;
    const row = fields.querySelectorAll('[data-task-link]')[result.linkIndex ?? 0];
    const name = row?.querySelector<HTMLInputElement>('[data-task-link-name]');
    (name?.value.trim()
      ? row?.querySelector<HTMLInputElement>('[data-task-link-url]')
      : name
    )?.focus();
  }, [result, fields]);
  const initial = session.opening.initial;
  return (
    <>
      <label>
        Task
        <input name="taskText" required maxLength={250} defaultValue={initial.text} />
      </label>
      <label className="task-notes-field">
        Notes
        <textarea name="taskNotes" rows={3} maxLength={5000} defaultValue={initial.notes} />
      </label>
      <LinkFields initial={initial.links} error={!result.ok && result.field === 'links'} />
    </>
  );
}
