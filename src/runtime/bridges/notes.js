// @ts-check
import { queueInlineEdit } from '../app.js';
import { portalById, portalCardLabel } from '../portal-cards.js';
export function createNotesBridge() {
  /** @type {Map<string, import('../../domain/cards').NoteSnapshot>} */
  const noteSnapshots = new Map();
  /** @type {Pick<import('../../state/contracts').HqBridge, "getNote" | "updateNote">} */
  const commands = {
    getNote(ownerId, cardId) {
      const owner = portalById(ownerId);
      const card = owner?.cards.find((candidate) => candidate.id === cardId);
      if (!owner || card?.type !== 'notes') return null;
      const key = JSON.stringify([ownerId, cardId]);
      const text = (card.id === 'notes' ? owner.notes : card.note) ?? '';
      const label = portalCardLabel(card);
      const rows = card.appearance === 'compact' ? 1 : 3;
      const previous = noteSnapshots.get(key);
      if (previous?.text === text && previous.label === label && previous.rows === rows)
        return previous;
      const next = Object.freeze({
        text,
        label,
        rows,
        source: Object.freeze({
          ownerId,
          cardId,
        }),
      });
      noteSnapshots.set(key, next);
      return next;
    },
    updateNote(ownerId, cardId, text) {
      queueInlineEdit(JSON.stringify(['note', ownerId, cardId]), () => {
        const owner = portalById(ownerId);
        const card = owner?.cards.find((candidate) => candidate.id === cardId);
        if (!owner || card?.type !== 'notes') return false;
        if (card.id === 'notes') owner.notes = text;
        else card.note = text;
        return true;
      });
    },
  };
  return {
    commands,
    invalidate() {
      noteSnapshots.clear();
    },
  };
}
