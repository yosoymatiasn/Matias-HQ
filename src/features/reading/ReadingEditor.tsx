import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type {
  ReadingDialogHosts,
  ReadingDialogOpening,
  ReadingDialogSession,
  ReadingDraft,
} from '../../state/reading-dialog';
export function ReadingEditor({
  opening,
  hosts,
  session,
  registerSubmit,
}: {
  opening: Extract<ReadingDialogOpening, { kind: 'edit' }>;
  hosts: ReadingDialogHosts;
  session: ReadingDialogSession;
  registerSubmit(callback: () => boolean): void;
}) {
  const { initial, copy } = opening;
  const form = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    registerSubmit(() => {
      const value = (name: string) =>
        form.current!.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)!
          .value;
      const draft: ReadingDraft = {
        title: value('readingTitle'),
        url: value('readingURL'),
        text: value('readingText'),
        source: value('readingSource'),
        kind: value('readingKind'),
        minutes: value('readingMinutes'),
        read: form.current!.querySelector<HTMLInputElement>('[name="readingRead"]')!.checked,
      };
      return session.commit(draft);
    });
    return () => registerSubmit(() => false);
  }, [registerSubmit, session]);
  return (
    <>
      <div lang={opening.lang} ref={form}>
        <label>
          {copy.title}
          <input name="readingTitle" defaultValue={initial.title} required maxLength={250} />
        </label>
        <label>
          {copy.url}
          <input name="readingURL" inputMode="url" maxLength={1500} defaultValue={initial.url} />
        </label>
        <label>
          {copy.text}
          <textarea name="readingText" maxLength={opening.textLimit} defaultValue={initial.text} />
        </label>
        <details className="nyc-edit-details">
          <summary>{copy.details}</summary>
          <label>
            {copy.source}
            <input type="text" name="readingSource" maxLength={500} defaultValue={initial.source} />
          </label>
          <label>
            {copy.kind}
            <input type="text" name="readingKind" maxLength={500} defaultValue={initial.kind} />
          </label>
          <label>
            {copy.minutes}
            <input
              type="text"
              name="readingMinutes"
              maxLength={500}
              defaultValue={initial.minutes}
            />
          </label>
        </details>
        <label className="reading-read-control">
          <input type="checkbox" name="readingRead" defaultChecked={initial.read} /> {copy.mark}
        </label>
      </div>
      {createPortal(
        <>
          <button
            type="button"
            className="text-button"
            data-return-reading-pool
            onClick={() => session.back()}
          >
            {copy.pool}
          </button>{' '}
          {opening.itemId && (
            <button
              type="button"
              className="text-button item-remove-action"
              data-remove-reading
              onClick={(event) => session.remove(event.detail === 0)}
            >
              {copy.remove}
            </button>
          )}
        </>,
        hosts.secondary,
      )}
    </>
  );
}
