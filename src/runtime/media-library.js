import { cacheActionRowProjection } from './action-row.js';
import { confirmHqAction, dialog, state } from './app.js';
import {
  commitMediaLibraryUpload,
  mediaInUse,
  openMediaLibrary,
  removeUnusedMedia,
} from './media.js';
import { portalEditor } from './portal-cards.js';
import { headshotPreview } from './profile.js';
export // Dialog sessions share the existing Media Library writes and reference rules.
function createMediaLibrarySession(renderer) {
  const restoreId = state.restoreId;
  const photos = cacheActionRowProjection(
    new Map(),
    'photos',
    (state.media ?? []).map((photo, index) => ({
      id: photo.id,
      image: photo.image,
      title: photo.title || `Photo ${index + 1}`,
      inUse: mediaInUse(photo.id),
    })),
  );
  const replacing = dialog.open;
  const fields = portalEditor('Media Library', '', undefined, '');
  let active = true,
    uploading = false;
  const valid = () => active && dialog.open && state.restoreId === restoreId;
  const session = {
    photos,
    async upload(file) {
      if (!valid() || uploading) return;
      uploading = true;
      const originalState = state;
      try {
        const image = await headshotPreview(file);
        if (!valid() || state !== originalState) return;
        commitMediaLibraryUpload(image, file.name);
        openMediaLibrary();
      } catch (error) {
        if (valid() && state === originalState)
          return {
            error: error.message || 'Could not read this image.',
          };
      } finally {
        uploading = false;
      }
    },
    async remove(id) {
      if (!valid() || !photos.some((photo) => photo.id === id)) return;
      if (
        !(await confirmHqAction('Remove this photo from the Media Library?', 'Remove photo')) ||
        !valid()
      )
        return;
      removeUnusedMedia(id);
      openMediaLibrary();
    },
    close() {
      if (active) {
        active = false;
        dialog.close();
      }
    },
    invalidate() {
      active = false;
    },
  };
  renderer.mount(fields, session);
  if (replacing) fields.querySelector('input')?.focus();
  return session;
}
let initialized = false;
export function initializeMediaLibraryModule() {
  if (initialized) return;
  initialized = true;
}
