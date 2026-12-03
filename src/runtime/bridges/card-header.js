// @ts-check
import { cardHeaderData, openSourceCardPhoto, renameSourceCard } from '../card-controls.js';
export function createCardHeaderBridge() {
  /** @type {Map<string, import('../../domain/cards').CardHeaderSnapshot>} */
  const headerSnapshots = new Map();
  /** @type {Pick<import('../../state/contracts').HqBridge, "getCardHeader" | "addCardPhoto" | "renameCard">} */
  const commands = {
    getCardHeader(source, pinId, variant = 'standard') {
      const data = cardHeaderData(source, pinId, variant);
      if (!data) return null;
      const key = JSON.stringify([source.ownerId, source.cardId, pinId, variant]);
      const before = headerSnapshots.get(key);
      if (
        before &&
        before.title === data.title &&
        before.label === data.label &&
        before.kind === data.kind &&
        before.variant === data.variant &&
        before.progress === data.progress &&
        before.addPhotoLabel === data.addPhotoLabel &&
        before.restoreId === data.restoreId &&
        before.icon === data.icon &&
        before.image === data.image &&
        before.origin?.label === data.origin?.label &&
        before.origin?.href === data.origin?.href
      )
        return before;
      const next = Object.freeze({
        ...data,
        source: Object.freeze({
          ...source,
        }),
        origin: data.origin
          ? Object.freeze({
              ...data.origin,
            })
          : undefined,
      });
      headerSnapshots.set(key, next);
      return next;
    },
    addCardPhoto: openSourceCardPhoto,
    renameCard: renameSourceCard,
  };
  return {
    commands,
    invalidate() {
      headerSnapshots.clear();
    },
  };
}
