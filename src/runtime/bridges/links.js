// @ts-check
import { hqMediaAsset } from '../media.js';
import { portalById, portalCardItems, portalCardLabel } from '../portal-cards.js';
export function createLinksBridge() {
  /** @type {Map<string, import('../../domain/cards').LinksSnapshot>} */
  const linkSnapshots = new Map();
  /** @type {Pick<import('../../state/contracts').HqBridge, "getLinks">} */
  const commands = {
    getLinks(source) {
      const owner = portalById(source.ownerId);
      const card = owner?.cards.find((candidate) => candidate.id === source.cardId);
      if (!owner || card?.type !== 'links') return null;
      const key = JSON.stringify([source.ownerId, source.cardId]);
      const previous = linkSnapshots.get(key);
      const items = portalCardItems(owner, card).map((link, index) => {
        const before = previous?.items[index];
        const image = hqMediaAsset(link.visual?.mediaId)?.image;
        if (
          before &&
          before.id === link.id &&
          before.name === link.name &&
          before.url === link.url &&
          before.image === image &&
          before.visual?.icon === link.visual?.icon &&
          before.visual?.mediaId === link.visual?.mediaId &&
          before.visual?.hideFavicon === link.visual?.hideFavicon
        )
          return before;
        return Object.freeze({
          id: link.id,
          name: link.name,
          url: link.url,
          image,
          visual: link.visual
            ? Object.freeze({
                ...link.visual,
              })
            : undefined,
        });
      });
      const label = portalCardLabel(card);
      const layout = card.linkLayout === 'grid' ? 'grid' : 'list';
      const compact = card.appearance === 'compact';
      if (
        previous &&
        previous.label === label &&
        previous.layout === layout &&
        previous.compact === compact &&
        previous.items.length === items.length &&
        items.every((item, index) => item === previous.items[index])
      )
        return previous;
      const next = Object.freeze({
        source: Object.freeze({
          ...source,
        }),
        label,
        layout,
        compact,
        items: Object.freeze(items),
      });
      linkSnapshots.set(key, next);
      return next;
    },
  };
  return {
    commands,
    invalidate() {
      linkSnapshots.clear();
    },
  };
}
