import { comparisonRenderers } from '../compat/rendering-mode';
import { confirmHqAction } from './browser-feedback.js';
import { dialog, esc, save, state } from './app.js';
import { uid } from '../domain/id';
import { portalEditor } from './portal-cards.js';
import { headshotPreview } from './profile.js';
export const maxHqPreviewChars = 2_500_000;
export const hqPreviewPattern = /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i;
export function hqCardOwners(data) {
  return [
    data.profile,
    data.pinboard,
    data.dashboard,
    data.daily,
    ...data.areas,
    ...data.areas.flatMap((area) => area.people ?? []),
  ].filter(Boolean);
}
export function validHqMedia(media) {
  return (
    media === undefined ||
    (Array.isArray(media) &&
      media.every(
        (photo) =>
          photo &&
          typeof photo.id === 'string' &&
          photo.id &&
          typeof photo.title === 'string' &&
          typeof photo.image === 'string' &&
          hqPreviewPattern.test(photo.image),
      ) &&
      new Set(media.map((photo) => photo.id)).size === media.length)
  );
}
/** @type {typeof import('../compat/runtime-contracts').hqMediaAsset} */
export function hqMediaAsset(id, data = state) {
  return id ? data.media?.find((photo) => photo.id === id) : undefined;
}
export function validHqMediaReferences(data) {
  const ids = new Set((data.media ?? []).map((photo) => photo.id));
  if (data.profile?.avatar?.mediaId && !ids.has(data.profile.avatar.mediaId)) return false;
  if (!hqLinkVisuals(data).every((visual) => !visual?.mediaId || ids.has(visual.mediaId)))
    return false;
  return hqCardOwners(data).every(
    (owner) =>
      owner.cards?.every(
        (card) =>
          card.type !== 'photos' ||
          card.items.every((item) => item.mediaId === undefined || ids.has(item.mediaId)),
      ) ?? true,
  );
}
export function photoPreview(item, data = state) {
  return hqMediaAsset(item?.mediaId, data)?.image ?? item?.image ?? '';
}
export function hqPhotoPreviewChars(data) {
  return (data.media ?? []).reduce((total, photo) => total + photo.image.length, 0);
}
export function migrateHqMedia(data) {
  let changed = false;
  const byImage = new Map((data.media ?? []).map((photo) => [photo.image, photo]));
  for (const owner of hqCardOwners(data))
    for (const card of owner.cards ?? []) {
      if (card.type !== 'photos') continue;
      for (const item of card.items) {
        if (!Object.hasOwn(item, 'image')) continue;
        if (item.image) {
          let photo = byImage.get(item.image);
          if (!photo) {
            photo = {
              id: uid(),
              title: item.title,
              image: item.image,
            };
            (data.media ??= []).push(photo);
            byImage.set(item.image, photo);
          }
          item.mediaId = photo.id;
        }
        delete item.image;
        changed = true;
      }
    }
  const avatar = data.profile.avatar;
  if (avatar && !avatar.mediaId) {
    const photo = data.profile.cards
      .find((card) => card.id === avatar.cardId && card.type === 'photos')
      ?.items.find((item) => item.id === avatar.photoId);
    if (photo?.mediaId) {
      data.profile.avatar = {
        mediaId: photo.mediaId,
        x: avatar.x,
        y: avatar.y,
        zoom: avatar.zoom,
      };
      changed = true;
    }
  }
  return changed;
}
export function storeHqPreview(image, title = '') {
  const existing = state.media?.find((photo) => photo.image === image);
  if (existing) return existing.id;
  if (hqPhotoPreviewChars(state) + image.length > maxHqPreviewChars) {
    throw new Error(
      'Photo storage is full. Remove an unused photo from the Media Library to make room.',
    );
  }
  const photo = {
    id: uid(),
    title,
    image,
  };
  (state.media ??= []).push(photo);
  return photo.id;
}
export function mediaInUse(id) {
  return (
    state.profile.avatar?.mediaId === id ||
    hqLinkVisuals(state).some((visual) => visual?.mediaId === id) ||
    hqCardOwners(state).some((owner) =>
      owner.cards?.some(
        (card) => card.type === 'photos' && card.items.some((item) => item.mediaId === id),
      ),
    )
  );
}
export function hqLinkVisuals(data) {
  const cards = hqCardOwners(data)
    .flatMap((owner) => owner.cards ?? [])
    .filter((card) => card.type === 'links');
  return [
    ...(data.nyc ?? []),
    ...(data.nycArchive ?? []),
    ...(data.nycCategories ?? []),
    ...data.areas.flatMap((area) => area.links),
    ...cards.flatMap((card) => [card, ...(card.items ?? [])]),
  ].map((entry) => entry.visual);
}
export function commitMediaLibraryUpload(image, filename) {
  storeHqPreview(image, filename.replace(/\.[^.]+$/, ''));
  save();
}
export function removeUnusedMedia(id) {
  if (mediaInUse(id)) return false;
  state.media = state.media.filter((photo) => photo.id !== id);
  save();
  return true;
}
export function openMediaLibrary() {
  if (window.hqBridge?.tryMediaLibrary()) return;
  if (!comparisonRenderers) return;
  const photos = state.media ?? [];
  const editor = portalEditor(
    'Media Library',
    `
    <label>Upload photo<input type="file" accept="image/*" data-media-upload></label>
    <p class="quiet-message" role="status" data-media-status></p>
    ${
      photos.length
        ? `<div class="media-library-grid">${photos
            .map(
              (photo, index) => `
      <figure>
        <img src="${esc(photo.image)}" alt="${esc(photo.title || `Photo ${index + 1}`)}" loading="lazy">
        <figcaption>${esc(photo.title || `Photo ${index + 1}`)}
          ${mediaInUse(photo.id) ? '<small>In use</small>' : `<button type="button" class="text-button nyc-delete" data-media-remove="${esc(photo.id)}">Remove</button>`}
        </figcaption>
      </figure>`,
            )
            .join('')}</div>`
        : '<p class="empty">No photos yet.</p>'
    }`,
    undefined,
    '',
  );
  editor.querySelector('[data-media-upload]').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const input = event.target;
    input.disabled = true;
    const status = editor.querySelector('[data-media-status]');
    const originalState = state;
    try {
      const image = await headshotPreview(file);
      if (state !== originalState || !input.isConnected || !dialog.open) return;
      commitMediaLibraryUpload(image, file.name);
      openMediaLibrary();
    } catch (error) {
      status.textContent = error.message || 'Could not read this image.';
      input.value = '';
    } finally {
      input.disabled = false;
    }
  });
  for (const button of editor.querySelectorAll('[data-media-remove]')) {
    button.addEventListener('click', async () => {
      const id = button.dataset.mediaRemove;
      if (!(await confirmHqAction('Remove this photo from the Media Library?', 'Remove photo')))
        return;
      removeUnusedMedia(id);
      openMediaLibrary();
    });
  }
}
