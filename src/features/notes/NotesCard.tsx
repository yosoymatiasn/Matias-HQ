import type { HqBridge } from '../../state/contracts';
import { useNote } from '../../state/use-note';

interface NotesCardProps {
  bridge: HqBridge;
  ownerId: string;
  cardId: string;
}

/** The legacy CardFrame still owns its title, settings, position and grip. */
export function NotesCard({ bridge, ownerId, cardId }: NotesCardProps) {
  const note = useNote(bridge, ownerId, cardId);
  if (!note) return null;

  return (
    <textarea
      className="portal-note inline-text-edit"
      rows={note.rows}
      data-inline-note={ownerId}
      data-card={cardId}
      aria-label={note.label}
      placeholder="Add a note…"
      value={note.text}
      onChange={(event) => bridge.updateNote(ownerId, cardId, event.currentTarget.value)}
    />
  );
}
