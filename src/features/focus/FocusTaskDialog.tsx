import { useLayoutEffect, useState, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import type { FocusDialogHosts, FocusDialogSession } from '../../state/focus-dialog';
import { FocusDestinationPicker } from './FocusDestinationPicker';
export function FocusTaskDialog({
  hosts,
  session,
  registerSubmit,
}: {
  hosts: FocusDialogHosts;
  session: FocusDialogSession;
  registerSubmit: (submit: (submitter?: HTMLElement) => boolean) => void;
}) {
  const opening = session.opening;
  const [query, setQuery] = useState(opening.draft);
  const [missingTask, setMissingTask] = useState(false);
  const text = useRef<HTMLInputElement>(null),
    destination = useRef<HTMLInputElement>(null);
  const visible = useMemo(
    () =>
      opening.mode === 'pick'
        ? opening.choices
            .map((choice, index) => ({ choice, index }))
            .filter(({ choice }) =>
              (choice.text + ' ' + choice.area).toLowerCase().includes(query.trim().toLowerCase()),
            )
        : [],
    [opening, query],
  );
  const visibleIndices = new Set(visible.map(({ index }) => index));
  useLayoutEffect(() => {
    registerSubmit((submitter) => {
      if (opening.mode === 'create') {
        const input = text.current!;
        if (!input.value.trim()) {
          setMissingTask(true);
          input.focus();
          return false;
        }
        return session.create(input.value, destination.current?.value ?? '');
      }
      const selected = submitter?.dataset.todayChoice;
      const index =
        selected !== undefined && visible.some((item) => item.index === Number(selected))
          ? Number(selected)
          : visible[0]?.index;
      return index !== undefined && session.pick(index);
    });
    return () => registerSubmit(() => false);
  }, [session, opening, visible, registerSubmit]);
  return (
    <>
      {opening.mode === 'pick' ? (
        <>
          <label>
            Find a task
            <input
              type="search"
              name="todayTaskSearch"
              value={query}
              maxLength={250}
              autoComplete="off"
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
          <div className="focus-choices">
            {opening.choices.map((choice, index) => (
              <button
                key={index}
                type="submit"
                className="focus-choice"
                data-today-choice={index}
                data-search={(choice.text + ' ' + choice.area).toLowerCase()}
                hidden={!visibleIndices.has(index)}
              >
                <span>{choice.text}</span>
                <small>{choice.area}</small>
              </button>
            ))}
          </div>
          <p data-today-empty="" className="empty" role="status" hidden={visible.length > 0}>
            No matching tasks.
          </p>
        </>
      ) : (
        <>
          <label>
            Task
            <input
              ref={text}
              name="taskText"
              defaultValue={opening.draft}
              aria-required="true"
              aria-invalid={missingTask || undefined}
              aria-describedby="focus-task-error"
              maxLength={250}
              onChange={() => setMissingTask(false)}
            />
          </label>
          <p className="editor-field-error" id="focus-task-error" role="alert">
            {missingTask ? 'Enter a task name.' : ''}
          </p>
          {(opening.canReturnToPicker || opening.destinations.length > 1) && (
            <FocusDestinationPicker field={destination} destinations={opening.destinations} />
          )}
        </>
      )}
      {createPortal(
        opening.mode === 'pick' ? (
          <button
            type="button"
            className="text-button"
            data-create-focus-task=""
            onClick={() => session.switchMode(query.trim())}
          >
            New task
          </button>
        ) : opening.canReturnToPicker ? (
          <button
            type="button"
            className="text-button"
            data-return-focus-picker=""
            onClick={() => session.switchMode(opening.draft)}
          >
            Back to tasks
          </button>
        ) : null,
        hosts.secondary,
      )}
    </>
  );
}
