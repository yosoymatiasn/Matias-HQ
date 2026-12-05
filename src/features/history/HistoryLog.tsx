import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { HistoryProps } from '../../state/history-view';
import { HistoryCheckIns } from './HistoryCheckIns';
import { HistoryInputManager } from './HistoryInputManager';
export function HistoryLog({
  data,
  bridge,
  initialOpen,
  focus,
}: HistoryProps & { initialOpen?: boolean; focus?: ReactNode }) {
  const today = data.date === data.today;
  const [showUnlogged, setShowUnlogged] = useState(data.log.showUnlogged);
  const [focusedCheck, setFocusedCheck] = useState<string>();
  const inputs = data.log.inputs.filter(({ type }) => type === 'check');
  const recorded = (input: (typeof inputs)[number]) =>
    input.value !== undefined || Boolean(input.note.trim());
  const checks = inputs.filter(
    (input) =>
      (input.id === data.openCheckIn && recorded(input)) ||
      (today
        ? !input.hidden
        : recorded(input) ||
          (!input.hidden &&
            (showUnlogged || input.id === data.openCheckIn || input.id === focusedCheck))),
  );
  const canShowUnlogged = !today && inputs.some((input) => !input.hidden && !recorded(input));
  const { note, noteURL, editingNote } = data.log;
  const noteField = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const field = noteField.current;
    if (field && field.value !== note) field.value = note;
  }, [note]);
  const mode = (editing: boolean) => bridge.historyLogAction(data, { kind: 'mode', editing });
  return (
    <>
      <section
        id="history-log-title"
        className="history-module history-check-module"
        aria-labelledby="history-check-ins-title"
        tabIndex={-1}
      >
        <div className="history-module-line">
          <h3 id="history-check-ins-title" tabIndex={-1}>
            Check-ins
          </h3>
          {canShowUnlogged && (
            <button
              type="button"
              className="history-pill"
              data-history-unlogged=""
              data-react-history-control=""
              aria-pressed={showUnlogged}
              onClick={() => setShowUnlogged(!showUnlogged)}
            >
              {showUnlogged ? 'Hide unlogged' : 'Show unlogged'}
            </button>
          )}
        </div>
        {checks.length === 0 && (
          <p className="history-module-muted">
            {today
              ? inputs.length
                ? 'No active check-ins.'
                : 'Add a Check-in card to start logging.'
              : 'No check-ins recorded.'}
          </p>
        )}
        <div data-history-inputs="">
          <HistoryCheckIns
            key={data.log.inputsVersion}
            data={data}
            bridge={bridge}
            checks={checks}
            onFocusCheck={setFocusedCheck}
          />
        </div>
        {today && <HistoryInputManager data={data} bridge={bridge} initialOpen={initialOpen} />}
      </section>
      {focus}
      <section
        className="history-module history-daily-note"
        aria-labelledby="history-daily-note-title"
      >
        <div className="history-log-heading">
          <h3 id="history-daily-note-title">Daily note</h3>
          {noteURL && (
            <a className="history-obsidian-link" href={noteURL}>
              Open in Obsidian <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>
        {today || editingNote ? (
          <textarea
            ref={noteField}
            className="history-note portal-note"
            rows={2}
            aria-label="Note for this day"
            data-history-note={data.date}
            data-react-history-control=""
            placeholder="Anything you want to remember?"
            defaultValue={note}
            onInput={(e) => {
              e.stopPropagation();
              bridge.historyLogAction(data, { kind: 'note', value: e.currentTarget.value });
            }}
          />
        ) : note ? (
          <p className="history-note-copy">{note}</p>
        ) : null}
        {editingNote ? (
          <div className="history-note-footer">
            <button
              type="button"
              className="history-pill"
              data-history-note-mode="read"
              data-react-history-control=""
              onClick={(e) => {
                e.stopPropagation();
                mode(false);
              }}
            >
              Done
            </button>
          </div>
        ) : (
          !today && (
            <button
              type="button"
              className="history-pill"
              data-history-note-mode="edit"
              data-react-history-control=""
              onClick={(e) => {
                e.stopPropagation();
                mode(true);
              }}
            >
              {note ? 'Edit note' : 'Add note'}
            </button>
          )
        )}
      </section>
    </>
  );
}
