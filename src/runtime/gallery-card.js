import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { safeURL, state } from './app.js';
import { dashboardCardPin } from './dashboard.js';
import { photoPreview } from './media.js';
import { portalById, portalCardItems, portalCardLabel } from './portal-cards.js';
import {
  editProfileItem,
  galleryBodyContents,
  galleryFrameShape,
  galleryHasSinglePreview,
  galleryPhotoFrame,
  galleryUsesStrip,
  personalPhotoPortal,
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
  return cacheActionRowProjection(galleryCardSnapshots, JSON.stringify(target), {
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
  });
}
/** @type {typeof import('../compat/runtime-contracts').openGalleryItem} */
export function openGalleryItem(target, itemId, action) {
  const current = currentGalleryCard(target);
  if (!current) return;
  const { owner, card } = current;
  const photoOwner = card.sharedPhotoId ? personalPhotoPortal() : owner;
  const photoCard = card.sharedPhotoId
    ? photoOwner?.cards.find((entry) => entry.type === 'photos' && entry.id === card.sharedPhotoId)
    : card;
  if (!photoCard) return;
  const item = photoCard.items.find((entry) => entry.id === itemId);
  if (itemId !== undefined && !item) return;
  if (action === 'view') {
    if (item)
      viewGalleryPhoto(photoCard, item, card.sharedPhotoId ? photoOwner.id : target.ownerId);
  } else if (action === 'edit') {
    editProfileItem(card.sharedPhotoId ? photoOwner.id : target.ownerId, photoCard, item, card);
  }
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
