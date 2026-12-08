import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { state } from './app.js';
import { safeURL } from '../domain/links';
import { dashboardCardPin } from './dashboard.js';
import { photoPreview } from './media.js';
import { galleryCardSource, portalById, portalCardItems, portalCardLabel } from './portal-cards.js';
import {
  editProfileItem,
  galleryBodyContents,
  galleryFrameShape,
  galleryHasSinglePreview,
  galleryPhotoFrame,
  galleryUsesStrip,
  profileItemName,
  viewGalleryPhoto,
} from './profile.js';
/** @type {typeof import('../compat/runtime-contracts').galleryCardSnapshots} */
export let galleryCardSnapshots;
/** @type {typeof import('../compat/runtime-contracts').galleryCardTarget} */
export function galleryCardTarget(host) {
  const { owner, card } = host.dataset;
  const source = portalById(owner)?.cards.find((entry) => entry.id === card);
  return Object.freeze({
    ownerId: owner,
    cardId: card,
    restoreId: state.restoreId,
    sharedPhotoId: source?.sharedPhotoId,
    pinId: host.closest('[data-dashboard-pin]')?.dataset.dashboardPin,
  });
}
export function currentGalleryCard(target) {
  if (target.restoreId !== state.restoreId) return;
  const owner = portalById(target.ownerId);
  const card = owner?.cards.find((entry) => entry.id === target.cardId);
  if (
    card?.type !== 'photos' ||
    card.sharedPhotoId !== target.sharedPhotoId ||
    (target.pinId && dashboardCardPin(target.ownerId, target.cardId)?.id !== target.pinId)
  )
    return;
  return {
    owner,
    card,
  };
}
/** @type {typeof import('../compat/runtime-contracts').readGalleryCard} */
export function readGalleryCard(target) {
  const current = currentGalleryCard(target);
  if (!current) return null;
  const { owner, card } = current;
  const items = portalCardItems(owner, card);
  const featured = galleryHasSinglePreview(items);
  const next = {
    label: profileItemName(card),
    title: card.title,
    cardLabel: portalCardLabel(card),
    featured,
    strip: Boolean(items && galleryUsesStrip(card, items)),
    shape: galleryFrameShape(card),
    size: card.galleryThumbnailSize ?? 'small',
    items: items
      ? items.map((item) => ({
          id: item.id,
          title: item.title,
          detail: item.detail ?? '',
          preview: photoPreview(item),
          url: safeURL(item.url) ? item.url : '',
          frame: galleryPhotoFrame(card, item, featured),
        }))
      : null,
  };
  const key = JSON.stringify(target);
  const previous = galleryCardSnapshots.get(key)?.value;
  if (next.items?.some(({ preview }, index) => preview !== previous?.items?.[index]?.preview))
    galleryCardSnapshots.delete(key);
  // Preview data URLs can be megabytes. Compare them directly and serialize only metadata.
  const signature = JSON.stringify({
    ...next,
    items: next.items?.map(({ preview, ...item }) => item) ?? null,
  });
  return cacheActionRowProjection(galleryCardSnapshots, key, next, signature);
}
/** @type {typeof import('../compat/runtime-contracts').openGalleryItem} */
export function openGalleryItem(target, itemId, action) {
  const current = currentGalleryCard(target);
  if (!current) return;
  const { card } = current;
  const gallery = galleryCardSource(target.ownerId, card);
  if (!gallery) return;
  const item = gallery.card.items.find((entry) => entry.id === itemId);
  if (itemId !== undefined && !item) return;
  if (action === 'view' && item) viewGalleryPhoto(gallery.card, item, gallery.ownerId);
  else if (action === 'edit') editProfileItem(gallery.ownerId, gallery.card, item, card);
}
/** @type {typeof import('../compat/runtime-contracts').restoreGalleryCard} */
export function restoreGalleryCard(host, target) {
  if (!comparisonRenderers) return;
  const current = currentGalleryCard(target);
  host.innerHTML = current
    ? galleryBodyContents(
        target.ownerId,
        current.card,
        portalCardItems(current.owner, current.card),
      )
    : '';
}
let initialized = false;
export function initializeGalleryCardModule() {
  if (initialized) return;
  initialized = true;
  galleryCardSnapshots = new Map();
}
