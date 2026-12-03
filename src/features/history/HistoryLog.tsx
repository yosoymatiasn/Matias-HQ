import type { HistoryProps } from '../../state/history-view';
import { HistoryCheckIns } from './HistoryCheckIns';
import { HistoryInputManager } from './HistoryInputManager';
export function HistoryLog({
  data,
  bridge,
  initialOpen,
  initialType,
}: HistoryProps & { initialOpen?: boolean; initialType?: 'number' | 'check' }) {
  const today = data.date === data.today;
  const { note, noteURL, editingNote } = data.log;
  const mode = (editing: boolean) => bridge.historyLogAction(data, { kind: 'mode', editing });
  return (
    <section className="history-log" aria-labelledby="history-log-title">
      <div className="history-log-heading">
        <h3 id="history-log-title" tabIndex={-1}>
          Daily log
        </h3>
        {noteURL && (
          <a className="history-obsidian-link" href={noteURL}>
            Open in Obsidian <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
      {today || editingNote ? (
        <textarea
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
            className="text-button history-note-action"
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
            className="text-button history-note-action"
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
      <div data-history-inputs="">
        <HistoryCheckIns key={data.log.inputsVersion} data={data} bridge={bridge} />
      </div>
      {today && (
        <HistoryInputManager
          data={data}
          bridge={bridge}
          initialOpen={data.log.checkInSetup || initialOpen}
          initialType={data.log.checkInSetup ? 'check' : initialType}
        />
      )}
    </section>
  );
}
