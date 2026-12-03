import { useLayoutEffect, useRef, useState } from 'react';
import type { DevNoteView, DevPanelCommands, DevPanelView } from '../../state/dev-panel';
import { DevConnections } from './DevConnections';

function DevNote({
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
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (input.current && input.current !== document.activeElement) input.current.value = note.text;
  }, [note]);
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
          ref={input}
          rows={1}
          maxLength={3000}
          data-dev-note={note.id}
          aria-label="Edit Dev note"
          defaultValue={note.text}
          onInput={(e) => commands.edit(note.id, e.currentTarget.value)}
          onBlur={(e) => {
            if (!e.currentTarget.value.trim()) e.currentTarget.value = commands.text(note.id);
            commands.flush();
          }}
        />
        <div className="dev-note-meta">
          <time dateTime={note.date}>{note.dateLabel}</time>
          {note.pageLabel ? (
            <a
              className="dev-note-page"
              href={note.page}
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

export function DevPanel({
  host,
  view,
  commands,
  boardEditor,
  editBoard,
  initialDraft,
  initialBoard,
}: {
  host: HTMLDialogElement;
  view: DevPanelView;
  commands: DevPanelCommands;
  boardEditor: { open: boolean; revision: number };
  editBoard(open: boolean): void;
  initialDraft: string;
  initialBoard: { board: string; error: string };
}) {
  const draft = useRef<HTMLTextAreaElement>(null);
  const boardInput = useRef<HTMLInputElement>(null);
  const boardButton = useRef<HTMLButtonElement>(null);
  const history = useRef<HTMLDetailsElement>(null);
  const [board, setBoard] = useState(initialBoard.board);
  const [error, setError] = useState(initialBoard.error);
  useLayoutEffect(() => {
    if (boardEditor.open && boardEditor.revision > 0) {
      setBoard(view.board);
      setError('');
      boardInput.current?.focus();
    }
  }, [boardEditor.revision]);
  useLayoutEffect(() => {
    if (!view.done.length && history.current) history.current.open = false;
  }, [view.done.length]);
  const scrollTop = () => {
    host.querySelector<HTMLElement>('[data-dev-content]')!.scrollTop = 0;
  };
  const focusNote = (id: string, selector: string) =>
    host
      .querySelector<HTMLElement>(`[data-dev-entry="${CSS.escape(id)}"] ${selector}`)
      ?.focus({ preventScroll: true });
  const change = (id: string, remove: boolean) => {
    const result = commands.change(id, remove);
    if (!result) return;
    draft.current?.focus({ preventScroll: true });
    commands.status(remove ? 'Note deleted.' : result.reopen ? 'Note reopened.' : 'Moved to Done.');
    if (!remove && result.reopen) focusNote(id, '[data-dev-toggle]');
    else if (!remove)
      (
        host.querySelector<HTMLElement>('[data-dev-notes] [data-dev-toggle]') ??
        history.current?.querySelector('summary')
      )?.focus({ preventScroll: true });
  };
  const rows = (notes: readonly DevNoteView[]) =>
    notes.map((note) => (
      <DevNote
        key={note.id}
        note={note}
        commands={commands}
        change={change}
        close={() => host.close()}
      />
    ));
  return (
    <>
      <div className="dev-heading">
        <h2 id="dev-title">Dev</h2>
        <div className="dev-heading-actions">
          <a
            className="text-button"
            href="#sandbox"
            data-sandbox-nav=""
            onClick={() => host.close()}
          >
            Sandbox
          </a>
          <a
            className="text-button dev-trello-link"
            data-dev-board-link=""
            target="_blank"
            rel="noopener noreferrer"
            hidden={!view.board}
            href={view.board || undefined}
          >
            Trello <span aria-hidden="true">↗</span>
          </a>
          <button
            ref={boardButton}
            type="button"
            className={`text-button${view.board ? ' portal-icon-button' : ''}`}
            data-dev-board-edit=""
            aria-controls="dev-board-form"
            aria-expanded={boardEditor.open}
            aria-label={view.board ? 'Edit Trello board link' : 'Link Trello'}
            title={view.board ? 'Edit Trello board link' : ''}
            onClick={() => {
              editBoard(!boardEditor.open);
              scrollTop();
            }}
          >
            {view.board ? '✎' : 'Link Trello'}
          </button>
          <form method="dialog">
            <button
              type="submit"
              className="portal-icon-button"
              aria-label="Close Dev"
              title="Close"
            >
              ×
            </button>
          </form>
        </div>
      </div>
      <div className="dev-content" data-dev-content="">
        <form
          className="dev-board-form"
          id="dev-board-form"
          autoComplete="off"
          data-dev-board-form=""
          hidden={!boardEditor.open}
          onSubmit={(e) => {
            e.preventDefault();
            if (!commands.saveBoard(board)) {
              setError('Paste a link to a Trello board.');
              boardInput.current?.focus();
              return;
            }
            editBoard(false);
            commands.status('Trello link saved.');
            boardButton.current?.focus();
          }}
        >
          <label htmlFor="dev-board-url">Trello board URL</label>
          <input
            ref={boardInput}
            id="dev-board-url"
            type="url"
            name="board"
            maxLength={500}
            placeholder="https://trello.com/b/…"
            aria-describedby="dev-board-error"
            value={board}
            onChange={(e) => setBoard(e.target.value)}
          />
          <div className="dev-board-actions">
            <button
              type="button"
              className="text-button"
              data-dev-board-cancel=""
              onClick={() => {
                editBoard(false);
                boardButton.current?.focus();
              }}
            >
              Cancel
            </button>
            <button type="submit" className="primary">
              Save
            </button>
          </div>
          <p className="quiet-message" id="dev-board-error" data-dev-board-error="" role="status">
            {error}
          </p>
        </form>
        <form
          className="dev-capture"
          autoComplete="off"
          data-dev-capture=""
          onSubmit={(e) => {
            e.preventDefault();
            if (!commands.add(draft.current!.value)) return;
            draft.current!.value = '';
            draft.current!.focus();
            commands.status('Note added.');
            scrollTop();
          }}
        >
          <label className="visually-hidden" htmlFor="dev-draft">
            Quick note
          </label>
          <textarea
            ref={draft}
            id="dev-draft"
            name="note"
            rows={2}
            maxLength={3000}
            placeholder="Capture a thought…"
            required
            autoFocus
            defaultValue={initialDraft}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing)
                return;
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }}
          />
          <button type="submit" className="primary">
            Add note
          </button>
        </form>
        <div className="dev-inbox-notes" data-dev-inbox-notes="">
          <section
            className="dev-inbox"
            data-dev-open-notes=""
            aria-labelledby="dev-inbox-title"
            hidden={!view.open.length}
          >
            <h3 id="dev-inbox-title">Inbox</h3>
            <ul className="dev-notes" data-dev-notes="">
              {rows(view.open)}
            </ul>
          </section>
          <details
            ref={history}
            className="dev-history"
            data-dev-history=""
            hidden={!view.done.length}
          >
            <summary data-dev-history-label="">Done ({view.done.length})</summary>
            <ul className="dev-notes" data-dev-done="" aria-label="Completed Dev notes">
              {rows(view.done)}
            </ul>
          </details>
        </div>
        <DevConnections />
      </div>
      <div
        className={`dev-feedback${view.feedback ? '' : ' visually-hidden'}`}
        data-dev-feedback=""
      >
        <p data-dev-status="" role="status">
          {view.message}
        </p>
        <button
          type="button"
          className="text-button"
          data-dev-undo=""
          hidden={!view.undo}
          onClick={() => {
            const note = commands.undo();
            commands.status(note ? 'Note restored.' : 'Original note location unavailable.');
            if (!note) draft.current?.focus({ preventScroll: true });
            else {
              if (note.doneDate && history.current) history.current.open = true;
              focusNote(note.id, '[data-dev-note]');
            }
          }}
        >
          Undo delete
        </button>
      </div>
    </>
  );
}
