export function CheckInAnswer({
  id,
  name,
  value,
  change,
  history = false,
}: {
  id: string;
  name: string;
  value?: boolean;
  change(value: boolean | undefined): void;
  history?: boolean;
}) {
  return (
    <div
      className="history-options"
      role="group"
      aria-label={name}
      data-history-check-in={history ? id : undefined}
      tabIndex={history ? -1 : undefined}
    >
      {(
        [
          ['yes', 'Yes', true],
          ['no', 'No', false],
          ['', 'Not logged', undefined],
        ] as const
      ).map(([key, label, answer]) => (
        <button
          key={key}
          type="button"
          data-history-choice={history ? id : undefined}
          data-history-value={key}
          data-react-history-control=""
          aria-label={label + ' · ' + name}
          aria-pressed={value === answer}
          onClick={(event) => {
            event.stopPropagation();
            change(answer);
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function CheckInNote({
  id,
  name,
  note,
  change,
}: {
  id: string;
  name: string;
  note: string;
  change(note: string): void;
}) {
  const saved = Boolean(note.trim());
  const action = saved ? 'Edit note' : 'Add note';
  return (
    <details className="check-in-note" data-check-in-note-editor={id}>
      <summary
        aria-label={`${action} for ${name}`}
        onClick={(event) => {
          event.preventDefault();
          const editor = event.currentTarget.parentElement as HTMLDetailsElement;
          editor.open = !editor.open;
          if (editor.open) editor.querySelector('textarea')?.focus();
        }}
      >
        <span className="check-in-note-preview">{saved ? note : 'Add note'}</span>
        <span className="history-note-edit-label">{action}</span>
        <span className="history-note-pencil" aria-hidden="true">
          ✎
        </span>
      </summary>
      <textarea
        rows={2}
        maxLength={2000}
        aria-label={`Note for ${name}`}
        data-check-in-note={id}
        data-react-history-control=""
        placeholder="Add context for this day"
        value={note}
        onChange={(event) => change(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          closeCheckInNote(event.currentTarget);
        }}
      />
      <button
        type="button"
        className="text-button history-note-done"
        onClick={(event) => closeCheckInNote(event.currentTarget)}
      >
        Done
      </button>
    </details>
  );
}

function closeCheckInNote(control: HTMLElement) {
  const editor = control.closest('details');
  if (!editor) return;
  editor.open = false;
  editor.querySelector('summary')?.focus();
}
