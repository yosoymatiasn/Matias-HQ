import { useCallback, useState, useSyncExternalStore } from 'react';
import type { HqBridge } from '../../state/contracts';
import type { RoutineCardTarget } from '../../state/routine-card';
import { ActionRow } from '../actions/ActionRow';

export function RoutineCard({
  bridge,
  target,
  initialDraft,
  noteOpen,
}: {
  bridge: HqBridge;
  target: RoutineCardTarget;
  initialDraft: string;
  noteOpen: boolean;
}) {
  const read = useCallback(() => bridge.getRoutineCard(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  const [draft, setDraft] = useState(initialDraft);
  const [showNote, setShowNote] = useState(noteOpen);
  if (!data) return null;
  return (
    <>
      {(data.note.trim() || showNote) && (
        <textarea
          className="portal-note routine-note inline-text-edit"
          rows={1}
          data-inline-note={target.ownerId}
          data-card={target.cardId}
          data-react-routine-note=""
          aria-label="Routine note"
          placeholder="Add a routine note…"
          value={data.note}
          onFocus={() => setShowNote(true)}
          onChange={(event) => bridge.updateRoutineNote(target, event.currentTarget.value)}
          onBlur={(event) =>
            bridge.finishRoutineNoteEdit(event.currentTarget, () => setShowNote(false))
          }
        />
      )}
      {data.rows.length > 0 ? (
        <div
          className="action-rows"
          data-reorder-group=""
          data-reorder-list="routine"
          data-reorder-area={target.ownerId}
          data-reorder-card={target.cardId}
        >
          {data.rows.map((row) => (
            <ActionRow key={row.source.itemId} bridge={bridge} target={row} withHost />
          ))}
        </div>
      ) : (
        target.scheduled && <p className="empty">Add a small step to make starting easier.</p>
      )}
      {!target.scheduled && (
        <form
          className="add"
          autoComplete="off"
          data-add="routine"
          data-area={target.ownerId}
          data-card={target.cardId}
          data-react-add=""
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            bridge.addRoutineStep(target, draft);
          }}
        >
          <input
            className="inline-text-edit"
            name="text"
            aria-label="Add a routine step…"
            placeholder="Add a routine step…"
            maxLength={250}
            required
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
          <button type="submit" aria-label="Add item" hidden={!draft.trim()}>
            +
          </button>
        </form>
      )}
    </>
  );
}
