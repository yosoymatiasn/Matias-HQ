// Only the classic runtime entry points used by the checked compatibility adapter.
// Other legacy files are still covered by runtime validators and regression tests.
import type { CardOwnerV1, CardMetadataV1, LinksCardV1, LinkV1 } from '../domain/cards';

declare global {
  function portalById(ownerId: string): CardOwnerV1 | undefined;
  function portalCardLabel(card: CardMetadataV1): string;
  function portalCardItems(owner: CardOwnerV1, card: LinksCardV1): LinkV1[];
  function hqMediaAsset(mediaId?: string): { image: string } | undefined;
  function queueInlineEdit(key: string, apply: () => boolean): void;
  function editPortalLink(ownerId: string, cardId: string, id?: string): HTMLElement | undefined;
}
