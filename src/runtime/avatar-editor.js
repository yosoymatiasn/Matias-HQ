import { cacheActionRowProjection } from './action-row.js';
import { dialog, state, toast } from './app.js';
import { portalEditor } from './portal-cards.js';
import { defaultAvatarCrop, profileAvatarPhoto, validProfileAvatar } from './profile.js';
export // The native and React editors share the avatar write and current-media validation.
function commitProfileAvatar(mediaId, crop) {
  if (mediaId === undefined) {
    delete state.profile.avatar;
    return true;
  }
  const avatar = {
    mediaId,
    x: crop.x,
    y: crop.y,
    zoom: crop.zoom,
  };
  if (!profileAvatarPhoto(state.profile, avatar)) {
    toast('This photo is no longer available. Choose another photo.');
    return false;
  }
  if (!validProfileAvatar(avatar)) return false;
  state.profile.avatar = avatar;
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createAvatarEditorSession} */
export function createAvatarEditorSession(renderer) {
  const restoreId = state.restoreId;
  const photos = state.media ?? [];
  const current = photos.findIndex((photo) => photo.id === state.profile.avatar?.mediaId);
  const crop = current < 0 ? defaultAvatarCrop : state.profile.avatar;
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    photos: photos.map((photo, index) => ({
      id: photo.id,
      image: photo.image,
      label: photo.title || `Photo ${index + 1}`,
    })),
    current,
    crop: {
      x: crop.x,
      y: crop.y,
      zoom: crop.zoom,
    },
    defaultCrop: {
      ...defaultAvatarCrop,
    },
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor('Profile picture', '', () => submit?.() ?? false);
  let active = true;
  const session = {
    opening,
    commit(draft) {
      if (
        !active ||
        !dialog.open ||
        state.restoreId !== restoreId ||
        (draft.mediaId !== undefined && !opening.photos.some((photo) => photo.id === draft.mediaId))
      )
        return false;
      if (!commitProfileAvatar(draft.mediaId, draft.crop)) return false;
      active = false;
      return true;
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
  submit = renderer.mount(fields, session);
  if (replacing) fields.querySelector('input')?.focus();
  return session;
}
let initialized = false;
export function initializeAvatarEditorModule() {
  if (initialized) return;
  initialized = true;
}
