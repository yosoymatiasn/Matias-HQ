// @ts-check
import { portalCardLabel } from '../portal-cards.js';
import {
  currentReading,
  readingCardAction,
  readingCardAt,
  readingCopy,
  readingLocale,
  readingMeta,
} from '../spanish-reading.js';
export function createReadingBridge() {
  /** @type {Map<string, import('../../domain/cards').ReadingSnapshot>} */
  const readingSnapshots = new Map();
  const readingLabels = Object.freeze({
    en: Object.freeze({
      ...readingCopy.en,
    }),
    es: Object.freeze({
      ...readingCopy.es,
    }),
  });
  /** @type {Pick<import('../../state/contracts').HqBridge, "getReading" | "readingAction">} */
  const commands = {
    getReading(source) {
      const card = readingCardAt(source.ownerId, source.cardId);
      if (!card) return null;
      const key = JSON.stringify([source.ownerId, source.cardId]);
      const previous = readingSnapshots.get(key);
      const selected = currentReading(card);
      const locale = readingLocale(source.ownerId);
      const item = selected
        ? {
            id: selected.id,
            title: selected.title,
            url: selected.url,
            meta: readingMeta(selected, locale),
            hasText: Boolean(selected.text),
          }
        : null;
      const total = card.items.length;
      const unread = card.items.filter((entry) => !entry.read).length;
      const label = portalCardLabel(card);
      if (
        previous &&
        previous.label === label &&
        previous.total === total &&
        previous.unread === unread &&
        previous.item?.id === item?.id &&
        previous.item?.title === item?.title &&
        previous.item?.url === item?.url &&
        previous.item?.meta === item?.meta &&
        previous.item?.hasText === item?.hasText
      )
        return previous;
      const next = Object.freeze({
        source: Object.freeze({
          ...source,
        }),
        label,
        total,
        unread,
        copy: readingLabels[locale],
        item: item ? Object.freeze(item) : null,
      });
      readingSnapshots.set(key, next);
      return next;
    },
    readingAction(source, action, itemId, pinId) {
      readingCardAction(source.ownerId, source.cardId, action, itemId, pinId);
    },
  };
  return {
    commands,
    invalidate() {
      readingSnapshots.clear();
    },
  };
}
