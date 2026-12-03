import type { RoutinesServices } from './services';
import { usePageRefreshState } from '../../state/page-refresh';
import { InlineActionAdd } from '../actions/InlineActionAdd';
import { useCallback, useSyncExternalStore } from 'react';

import type { RoutineCardTarget } from '../../state/routine-card';
import { ActionRow } from '../actions/ActionRow';

export function RoutineCard({
  bridge,
  target,
  initialDraft,
  noteOpen,
}: {
  bridge: RoutinesServices;
  target: RoutineCardTarget;
  initialDraft: string;
  noteOpen: boolean;
}) {
  const read = useCallback(() => bridge.getRoutineCard(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  const [draft, setDraft] = usePageRefreshState(initialDraft);
  const [showNote, setShowNote] = usePageRefreshState(noteOpen);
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
        <InlineActionAdd
          type="routine"
          areaId={target.ownerId}
          cardId={target.cardId}
          prompt="Add a routine step…"
          draft={draft}
          onDraft={setDraft}
          onAdd={(text) => bridge.addRoutineStep(target, text)}
        />
      )}
    </>
  );
}
