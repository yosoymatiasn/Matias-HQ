import type { NotesServices } from './services';
import type { CardFeatureProps } from '../../state/contracts';
import { useNote } from '../../state/use-note';

/** The card body owns note editing; its frame owns the title, settings and grip. */
export function NotesCard({ bridge, source }: CardFeatureProps<NotesServices>) {
  const note = useNote(bridge, source.ownerId, source.cardId);
  if (!note) return null;
  return (
    <textarea
      className="portal-note inline-text-edit"
      rows={note.rows}
      data-inline-note={source.ownerId}
      data-card={source.cardId}
      aria-label={note.label}
      placeholder="Add a note…"
      value={note.text}
      onChange={(event) =>
        bridge.updateNote(source.ownerId, source.cardId, event.currentTarget.value)
      }
    />
  );
}
