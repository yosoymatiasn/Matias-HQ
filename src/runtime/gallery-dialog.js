import { cacheActionRowProjection } from './action-row.js';
import { dialog, removeListItem, safeURL, state, toast, uid } from './app.js';
import { hqMediaAsset, photoPreview, storeHqPreview } from './media.js';
import { portalById, portalEditor } from './portal-cards.js';
import {
  galleryPhotoFrame,
  headshotPreview,
  profileItemName,
  validPhotoCropPosition,
} from './profile.js';
export // Shared save/remove transactions; React owns drafts, upload races and crop gestures.
function galleryEditorCard(source) {
  const card = portalById(source.ownerId)?.cards.find((entry) => entry.id === source.cardId);
  return card?.type === 'photos' ? card : undefined;
}
export function commitGalleryPhoto(source, id, draft, { single, canCrop }) {
  const card = galleryEditorCard(source);
  const item = id === undefined ? undefined : card?.items.find((entry) => entry.id === id);
  if (!card || (id !== undefined && !item))
    return {
      ok: false,
    };
  const title = draft.title.trim(),
    original = draft.url.trim();
  if (original && !safeURL(original)) {
    toast('Use an http:// or https:// link for the original.');
    return {
      ok: false,
    };
  }
  if (!draft.preview && !original)
    return {
      ok: false,
      error: 'Add a photo or a link to the original.',
    };
  const data = {
    id: item?.id ?? uid(),
    title,
    detail: draft.detail.trim(),
    url: original,
  };
  if (draft.preview && canCrop) {
    if (!validPhotoCropPosition(draft.crop))
      return {
        ok: false,
      };
    data[single ? 'singleCrop' : 'galleryCrop'] = {
      x: draft.crop.x,
      y: draft.crop.y,
    };
  }
  try {
    data.mediaId = draft.preview
      ? (hqMediaAsset(draft.mediaId)?.id ?? storeHqPreview(draft.preview, title))
      : undefined;
  } catch (error) {
    return {
      ok: false,
      error: error.message,
    };
  }
  if (item) {
    Object.assign(item, data);
    delete item.image;
  } else card.items.push(data);
  return {
    ok: true,
  };
}
export function removeGalleryPhoto(source, id, keyboard) {
  dialog.close();
  const removed = removeListItem(() => galleryEditorCard(source)?.items, id, 'Photo', {
    removed: 'Photo removed.',
  });
  if (removed && keyboard)
    document.querySelector('#toast-undo').focus({
      preventScroll: true,
    });
  return removed;
}
/** @type {typeof import('../compat/runtime-contracts').createGalleryDialogSession} */
export function createGalleryDialogSession(request, renderer) {
  const source = {
      ...request.source,
    },
    id = request.itemId;
  const card = galleryEditorCard(source);
  const item = id === undefined ? undefined : card?.items.find((entry) => entry.id === id);
  if (!card || (id !== undefined && !item)) return;
  const restoreId = state.restoreId;
  const preview = photoPreview(item),
    label = profileItemName(card);
  if (request.kind === 'view' && (!item || !preview)) return;
  const single = card.items.length === (item ? 1 : 0);
  const frame = {
    ...(request.frame ?? galleryPhotoFrame(card, item, single)),
  };
  const opening = cacheActionRowProjection(
    new Map(),
    'opening',
    request.kind === 'view'
      ? {
          kind: 'view',
          name: item.title || label,
          preview,
          detail: item.detail,
          url: safeURL(item.url) ? item.url : '',
        }
      : {
          kind: 'edit',
          editing: Boolean(item),
          label,
          frame,
          initial: {
            title: item?.title ?? '',
            detail: item?.detail ?? '',
            url: item?.url ?? '',
            preview,
            mediaId: item?.mediaId,
            crop: {
              x: frame.x,
              y: frame.y,
            },
          },
          originalURL: safeURL(item?.url) ? item.url : '',
          media: (state.media ?? []).map((photo, index) => ({
            value: photo.id,
            label: photo.title || `Photo ${index + 1}`,
          })),
        },
  );
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor(
    request.kind === 'view' ? opening.name : `${item ? 'Edit' : 'Add'} ${label}`,
    '',
    request.kind === 'view' ? null : () => submit?.() ?? false,
    item ? 'Save changes' : `Add ${label}`,
  );
  let active = true;
  const valid = () =>
    active &&
    dialog.open &&
    state.restoreId === restoreId &&
    Boolean(galleryEditorCard(source)) &&
    (id === undefined || galleryEditorCard(source).items.some((entry) => entry.id === id));
  const session = {
    opening,
    commit(draft) {
      if (!valid() || opening.kind !== 'edit')
        return {
          ok: false,
        };
      const result = commitGalleryPhoto(source, id, draft, {
        single,
        canCrop: frame.shape !== 'original',
      });
      if (result.ok) active = false;
      return result;
    },
    async prepare(file) {
      if (!valid() || opening.kind !== 'edit') return;
      const result = await headshotPreview(file);
      return valid() ? result : undefined;
    },
    media(mediaId) {
      if (!valid() || opening.kind !== 'edit') return;
      const photo = hqMediaAsset(mediaId);
      return photo
        ? Object.freeze({
            id: photo.id,
            image: photo.image,
          })
        : undefined;
    },
    remove(keyboard) {
      if (!valid() || opening.kind !== 'edit' || id === undefined) return false;
      active = false;
      return removeGalleryPhoto(source, id, keyboard);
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
  submit = renderer.mount(
    {
      fields,
      secondary: document.querySelector('#edit-secondary-action'),
    },
    session,
  );
  if (replacing) fields.querySelector('input, button, select, textarea')?.focus();
  return session;
}
let initialized = false;
export function initializeGalleryDialogModule() {
  if (initialized) return;
  initialized = true;
}
