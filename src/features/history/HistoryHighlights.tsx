import { useRef, useState } from 'react';
import type { HistoryHighlight, HistoryProps } from '../../state/history-view';

export function HistoryHighlights({ data, bridge }: HistoryProps) {
  const [editing, setEditing] = useState<HistoryHighlight | 'new'>();
  const [draft, setDraft] = useState('');
  const add = useRef<HTMLButtonElement>(null);
  const act = (action: Parameters<typeof bridge.historyViewAction>[1]) =>
    bridge.historyViewAction(data, action);

  function edit(item: HistoryHighlight | 'new') {
    setDraft(item === 'new' ? '' : item.text);
    setEditing(item);
  }

  return (
    <section
      className="history-module history-highlights"
      aria-labelledby="history-highlights-title"
    >
      <h3 id="history-highlights-title">Highlights</h3>
      {data.highlights.map((item) => (
        <div className="history-highlight" key={item.id}>
          <p>{item.text}</p>
          <div className="history-module-line">
            {item.source && <small>{item.source.label}</small>}
            <button
              type="button"
              className="text-button history-highlight-edit"
              aria-label={`Edit highlight: ${item.text}`}
              onClick={() => edit(item)}
            >
              Edit
            </button>
          </div>
        </div>
      ))}
      {editing ? (
        <form
          className="history-highlight-form"
          data-react-history-control=""
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            if (!draft.trim()) return;
            act({
              historySaveHighlight: draft,
              highlightId: editing === 'new' ? undefined : editing.id,
            });
            setEditing(undefined);
            requestAnimationFrame(() => add.current?.focus());
          }}
        >
          <label>
            Highlight
            <textarea
              autoFocus
              rows={2}
              maxLength={500}
              required
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
          </label>
          <div className="history-module-line">
            <div className="history-module-actions">
              <button className="primary" type="submit">
                Save
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setEditing(undefined);
                  requestAnimationFrame(() => add.current?.focus());
                }}
              >
                Cancel
              </button>
            </div>
            {editing !== 'new' && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  act({ historyRemoveHighlight: editing.id });
                  setEditing(undefined);
                  requestAnimationFrame(() => add.current?.focus());
                }}
              >
                Remove highlight
              </button>
            )}
          </div>
        </form>
      ) : null}
      <div hidden={Boolean(editing)}>
        <button
          ref={add}
          type="button"
          className="history-pill history-primary-pill"
          onClick={() => edit('new')}
        >
          <span aria-hidden="true">+</span> Add highlight
        </button>
      </div>
    </section>
  );
}
