// Gallery projections retain the existing media, crop and shared-source rules.
const galleryCardSnapshots = new Map();
function galleryCardTarget(host) {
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
function currentGalleryCard(target) {
  if (target.restoreId !== state.restoreId) return;
  const owner = portalById(target.ownerId);
  const card = owner?.cards.find((entry) => entry.id === target.cardId);
  if (
    card?.type !== 'photos' ||
    card.sharedPhotoId !== target.sharedPhotoId ||
    (target.pinId && dashboardCardPin(target.ownerId, target.cardId)?.id !== target.pinId)
  )
    return;
  return { owner, card };
}
function readGalleryCard(target) {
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
function openGalleryItem(target, itemId, action) {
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
function restoreGalleryCard(host, target) {
  const current = currentGalleryCard(target);
  host.innerHTML = current
    ? galleryBodyContents(
        target.ownerId,
        current.card,
        portalCardItems(current.owner, current.card),
      )
    : '';
}
