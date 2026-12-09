import { routeHref } from '../../app/navigation';
import { useState } from 'react';
import type { DevNoteView, DevPanelCommands } from '../../state/dev-panel';

export function DevNote({
  note,
  commands,
  change,
  close,
}: {
  note: DevNoteView;
  commands: DevPanelCommands;
  change(id: string, remove: boolean): void;
  close(): void;
}) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(note.text);
  const [source, setSource] = useState(note);
  // The controller intentionally freezes the list while a note is focused.
  if (source !== note) {
    setSource(note);
    if (!focused) setDraft(note.text);
  }
  return (
    <li className="dev-note" data-dev-entry={note.id}>
      <button
        type="button"
        className="dev-note-check"
        data-dev-toggle=""
        aria-label={note.done ? 'Reopen note' : 'Mark note done'}
        title={note.done ? 'Reopen note' : 'Mark done'}
        onClick={() => change(note.id, false)}
      >
        <span aria-hidden="true">✓</span>
      </button>
      <div className="dev-note-body">
        <textarea
          rows={1}
          maxLength={3000}
          data-dev-note={note.id}
          aria-label="Edit Dev note"
          value={draft}
          onFocus={() => {
            setFocused(true);
          }}
          onChange={(e) => {
            setDraft(e.currentTarget.value);
            commands.edit(note.id, e.currentTarget.value);
          }}
          onBlur={() => {
            commands.flush();
            setDraft(commands.text(note.id));
            setFocused(false);
          }}
        />
        <div className="dev-note-meta">
          <time dateTime={note.date}>{note.dateLabel}</time>
          {note.pageLabel ? (
            <a
              className="dev-note-page"
              href={routeHref(note.page)}
              data-dev-page-link=""
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) close();
              }}
            >
              {note.pageLabel} <span aria-hidden="true">›</span>
            </a>
          ) : note.page ? (
            <span>Page unavailable</span>
          ) : null}
          <button
            type="button"
            className="portal-icon-button dev-note-delete"
            data-dev-remove=""
            aria-label="Delete note"
            title="Delete note"
            onClick={() => change(note.id, true)}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>
    </li>
  );
}
