import { hqCardOwners } from '../persistence/media-validation';
import { updatePhotoCropAvailability } from '../components/media/photo-crop';
import { comparisonRenderers } from '../compat/rendering-mode';
import { dialog, makeArea, state } from './app.js';
import { esc } from './html.js';
import { safeURL } from '../domain/links';
import { uid } from '../domain/id';
import { commitProfileAvatar } from './avatar-editor.js';
import { taskLogId } from './daily-history.js';
import { commitGalleryPhoto, galleryPhotoPositions, removeGalleryPhoto } from './gallery-dialog.js';
import { hqMediaAsset, photoPreview } from './media.js';
import {
  PROFILE_ROUTE,
  makePortalCard,
  optionalField,
  portalCardAddButton,
  portalCardItems,
  portalEditor,
} from './portal-cards.js';
import { portalTabURL } from './portal-tabs.js';
import { upcomingTaskScopes } from './upcoming.js';
export function arrangeProfileCards(profile) {
  if (profile.cardsArranged === true) return;
  const primary = ['photos', 'moments', 'facts']
    .map((type) => profile.cards.find((card) => card.type === type))
    .filter(Boolean);
  profile.cards = [...primary, ...profile.cards.filter((card) => !primary.includes(card))];
  profile.cardsArranged = true;
}
export function personalPhotoPortal(data = state) {
  return data.areas.find((area) => area.id === data.profile.areaId);
}
export function migrateProfileCards(data) {
  const { profile } = data;
  if (!profile.cards.length) return false;
  const personal = makeArea(uid(), 'Personal', '○', '');
  personal.cards = profile.cards;
  data.areas.push(personal);
  profile.areaId = personal.id;
  profile.cards = [];
  for (const pin of data.dashboard.cards) {
    if (pin.type === 'pinned' && pin.areaId === PROFILE_ROUTE) pin.areaId = personal.id;
  }
  const moveFocus = (source) => {
    if (source?.area === PROFILE_ROUTE) source.area = personal.id;
  };
  moveFocus(data.focus?.source);
  const taskIds = new Map(
    personal.cards
      .filter((card) => card.type === 'tasks')
      .flatMap((card) =>
        card.items.map((item) => [
          taskLogId('area-task', PROFILE_ROUTE, card.id, item.id),
          taskLogId('area-task', personal.id, card.id, item.id),
        ]),
      ),
  );
  for (const entry of Object.values(data.dayHistory ?? {})) {
    for (const priority of entry.plan?.priorities ?? []) moveFocus(priority.source);
    for (const task of entry.tasks) task.id = taskIds.get(task.id) ?? task.id;
  }
  const moveScope = (config) => {
    for (const scope of config ? upcomingTaskScopes(config) : []) {
      if (scope[0] === PROFILE_ROUTE) scope[0] = personal.id;
    }
  };
  moveScope(data.dashboard.upcoming);
  for (const owner of hqCardOwners(data))
    for (const card of owner.cards ?? []) moveScope(card.upcoming);
  for (const note of data.dev?.notes ?? []) {
    if (note.page === PROFILE_ROUTE) note.page = portalTabURL(personal.id);
  }
  return true;
}
export const centeredPhotoCrop = {
  x: 50,
  y: 50,
};
export let defaultAvatarCrop;
export const galleryTileShapes = {
  square: 'Square',
  landscape: 'Landscape',
  portrait: 'Portrait',
};
export let galleryFrames;
export const galleryThumbnailSizes = {
  tiny: 'Tiny',
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
};
export function defaultGalleryTileShape(card) {
  return card.photoUse === 'headshots' ? 'portrait' : 'square';
}
export function galleryFrameShape(card, single = false) {
  const frame = card.galleryFrame ?? 'auto';
  return frame === 'auto' ? (single ? 'original' : defaultGalleryTileShape(card)) : frame;
}
export function galleryHasSinglePreview(items, data = state) {
  return items?.length === 1 && Boolean(photoPreview(items[0], data));
}
export function galleryUsesStrip(card, items) {
  return card.appearance === 'compact' && items.length > 1;
}
export function migratePhotoCards(data) {
  let changed = false;
  const galleries = hqCardOwners(data).flatMap((owner) =>
    (owner.cards ?? []).filter((card) => card.type === 'photos').map((card) => [owner, card]),
  );
  for (const [owner, card] of galleries) {
    const wasSinglePhotoCard = card.photoLayout === 'single';
    const items = portalCardItems(owner, card, data);
    if (card.galleryFrame === undefined) {
      let frame = card.galleryShape;
      if (galleryHasSinglePreview(items, data)) {
        frame =
          items[0].photoFrame?.shape ??
          (wasSinglePhotoCard ? 'original' : (frame ?? defaultGalleryTileShape(card)));
      }
      card.galleryFrame = frame && frame !== 'original' ? frame : 'auto';
      changed = true;
    }
    if (card.galleryShape !== undefined) {
      delete card.galleryShape;
      changed = true;
    }
    if (wasSinglePhotoCard) {
      card.width ??= card.photoWidth ?? 'full';
      delete card.photoLayout;
      delete card.photoWidth;
      changed = true;
    }
    if (card.appearance === 'fill' || card.galleryStrip !== undefined) {
      const count = items?.length ?? 0;
      const fill = card.appearance === 'fill';
      const strip = card.galleryStrip === true;
      // Keep the previous view for the current photo count. An empty card can carry either preference.
      const compact = count > 1 ? strip : count === 1 ? fill : fill || strip;
      if (compact) card.appearance = 'compact';
      else if (fill) delete card.appearance;
      delete card.galleryStrip;
      changed = true;
    }
  }
  // Read every displayed frame before converting photos that other galleries may reference.
  for (const [, card] of galleries)
    for (const item of card.items) {
      if (!item.photoFrame) continue;
      const { x, y } = item.photoFrame;
      item.singleCrop ??= {
        x,
        y,
      };
      delete item.photoFrame;
      changed = true;
    }
  return changed;
}
export function galleryPhotoCrop(item, single) {
  return (
    (single ? (item?.singleCrop ?? item?.galleryCrop) : item?.galleryCrop) ?? centeredPhotoCrop
  );
}
export function galleryPhotoFrame(card, item, single) {
  const { x, y } = galleryPhotoCrop(item, single);
  return { shape: galleryFrameShape(card, single), x, y };
}
export function galleryTilePosition(item) {
  const { x, y } = galleryPhotoCrop(item, false);
  return `style="--photo-x:${x}%;--photo-y:${y}%"`;
}
export function validPhotoCropPosition(crop) {
  return Boolean(
    crop &&
    [crop.x, crop.y].every((value) => Number.isInteger(value) && value >= 0 && value <= 100),
  );
}
export function validLegacyPhotoFrame(frame) {
  return (
    validPhotoCropPosition(frame) &&
    (frame.shape === 'original' || Object.hasOwn(galleryTileShapes, frame.shape))
  );
}
export function photoCropRange(label, name, value, min = 0, max = 100) {
  return `<label>${label}<input type="range" name="${name}" min="${min}" max="${max}" value="${value}"></label>`;
}
export function photoFrameAttributes(frame) {
  return `data-photo-frame="${frame.shape}" style="--photo-x:${frame.x}%;--photo-y:${frame.y}%"`;
}
export function validProfileAvatar(avatar) {
  if (avatar === undefined) return true;
  if (
    !avatar ||
    (avatar.mediaId === undefined
      ? typeof avatar.cardId !== 'string' || typeof avatar.photoId !== 'string'
      : typeof avatar.mediaId !== 'string' || !avatar.mediaId)
  )
    return false;
  return (
    validPhotoCropPosition(avatar) &&
    Number.isInteger(avatar.zoom) &&
    avatar.zoom >= 100 &&
    avatar.zoom <= 300
  );
}
export function profileAvatarPhoto(profile, avatar = profile.avatar, data = state) {
  if (!avatar) return undefined;
  if (avatar.mediaId) return hqMediaAsset(avatar.mediaId, data);
  const gallery = profile.cards.find((card) => card.type === 'photos' && card.id === avatar.cardId);
  const photo = gallery?.items.find((item) => item.id === avatar.photoId);
  return photo?.image ? photo : undefined;
}
export function profileAvatarMarkup(photo, crop) {
  if (!photo) return '<span aria-hidden="true">HQ</span>';
  return `<img class="avatar-photo" src="${esc(photo.image)}" alt="" draggable="false"
    style="--avatar-x: ${crop.x}%; --avatar-y: ${crop.y}%; --avatar-zoom: ${crop.zoom / 100}">`;
}
export function editProfileAvatar(profile) {
  if (window.hqBridge?.tryAvatarEditor()) return;
  if (!comparisonRenderers) return;
  const choices = state.media ?? [];
  const current = choices.findIndex((photo) => photo.id === profile.avatar?.mediaId);
  const crop = current < 0 ? defaultAvatarCrop : profile.avatar;
  const option = (index, photo, label) => `<label class="avatar-picker-option">
    <input type="radio" name="avatarChoice" value="${index}"${index === current ? ' checked' : ''}>
    <span class="avatar-picker-thumbnail" aria-hidden="true">${photo ? `<img src="${esc(photo.image)}" alt="" loading="lazy">` : 'HQ'}</span>
    <span class="visually-hidden">${esc(label)}</span>
  </label>`;
  const editor = portalEditor(
    'Profile picture',
    `
    <div class="avatar-picker-preview-row">
      <div class="account-avatar avatar-picker-preview" data-avatar-preview aria-hidden="true">${profileAvatarMarkup(choices[current], crop)}</div>
      <fieldset class="avatar-picker-crop" aria-label="Crop" data-avatar-crop${current < 0 ? ' hidden' : ''}>
        ${photoCropRange('Zoom', 'avatarZoom', crop.zoom, 100, 300)}
        ${photoCropRange('Horizontal position', 'avatarX', crop.x)}
        ${photoCropRange('Vertical position', 'avatarY', crop.y)}
      </fieldset>
    </div>
    <fieldset class="avatar-picker-options">
      <legend>Choose a photo</legend>
      <div class="avatar-picker-gallery">
        ${option(-1, null, 'Use default avatar')}
        ${choices.map((photo, index) => option(index, photo, photo.title || `Photo ${index + 1}`)).join('')}
      </div>
    </fieldset>
    ${choices.length ? '' : '<p class="empty">Upload a photo to the Media Library to use it here.</p>'}`,
    (fields) => {
      const choice = choices[Number(fields.avatarChoice.value)];
      return commitProfileAvatar(choice?.id, readCrop(fields));
    },
  );
  const fields = editor.closest('form').elements;
  const preview = editor.querySelector('[data-avatar-preview]');
  const cropControls = editor.querySelector('[data-avatar-crop]');
  function readCrop(fields) {
    return {
      x: fields.avatarX.valueAsNumber,
      y: fields.avatarY.valueAsNumber,
      zoom: fields.avatarZoom.valueAsNumber,
    };
  }
  function updateAvatarPreview(event) {
    const choice = choices[Number(fields.avatarChoice.value)];
    if (event.target.name === 'avatarChoice') {
      const next = Number(fields.avatarChoice.value) === current ? crop : defaultAvatarCrop;
      fields.avatarX.value = next.x;
      fields.avatarY.value = next.y;
      fields.avatarZoom.value = next.zoom;
      cropControls.hidden = !choice;
      preview.innerHTML = profileAvatarMarkup(choice, next);
    } else if (event.target.type === 'range') {
      const { x, y, zoom } = readCrop(fields);
      const style = preview.querySelector('img')?.style;
      style?.setProperty('--avatar-x', `${x}%`);
      style?.setProperty('--avatar-y', `${y}%`);
      style?.setProperty('--avatar-zoom', zoom / 100);
    }
  }
  editor.querySelector('.avatar-picker-options').addEventListener('input', updateAvatarPreview);
  cropControls.addEventListener('input', updateAvatarPreview);
}
export function separatePhotoGalleries(data) {
  if (data.photoGalleriesSeparated === true) return;
  const profile = data.profile;
  const acting = data.areas.find((area) => area.id === 'acting');
  if (acting) {
    const shared = acting.cards.filter((card) => card.sharedPhotoId && !card.sharedPhotoOwnerId);
    const profileShots = profile.cards.find(
      (card) => card.type === 'photos' && /^headshots$/i.test(card.title.trim()),
    );
    const alias =
      shared.find((card) => card.sharedPhotoId === profileShots?.id) ??
      shared.find((card) => /^headshots$/i.test(card.title.trim())) ??
      (shared.length === 1 ? shared[0] : undefined);
    const source =
      profileShots ??
      profile.cards.find((card) => card.type === 'photos' && card.id === alias?.sharedPhotoId);
    let headshots = acting.cards.find(
      (card) =>
        card.type === 'photos' &&
        !card.sharedPhotoId &&
        (card.photoUse === 'headshots' || /^headshots$/i.test(card.title.trim())),
    );
    if (!headshots) {
      headshots = alias ?? makePortalCard('photos', 'Headshots');
      if (!alias) {
        headshots.tabId =
          acting.tabs.find((tab) => tab.id === 'materials')?.id ?? acting.tabs[0]?.id;
        acting.cards.push(headshots);
      }
      delete headshots.sharedPhotoId;
    }
    headshots.photoUse = 'headshots';
    if (source) {
      const ids = new Set(headshots.items.map((item) => item.id));
      for (const item of source.items)
        headshots.items.push(
          ids.has(item.id)
            ? {
                ...item,
                id: uid(),
              }
            : item,
        );
      profile.cards = profile.cards.filter((card) => card !== source);
      for (const area of data.areas)
        area.cards = area.cards.filter(
          (card) => card.sharedPhotoOwnerId || card.sharedPhotoId !== source.id,
        );
    }
  }
  if (!profile.cards.some((card) => card.type === 'photos'))
    profile.cards.push(makePortalCard('photos', 'Photos'));
  data.photoGalleriesSeparated = true;
}
export function profileItemName(card) {
  return card.photoUse === 'headshots' ? 'headshot' : 'photo';
}
export function photoGalleryWidth(portalId, card) {
  return (
    card.width ?? (portalId === state.profile.areaId || portalId === 'acting' ? 'full' : 'wide')
  );
}
export function photoOriginalLink(item) {
  return safeURL(item?.url)
    ? `<a class="text-button" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Open original ↗</a>`
    : '';
}
export function viewGalleryPhoto(card, item, portalId) {
  const preview = photoPreview(item);
  if (!preview) return;
  if (
    portalId !== undefined &&
    window.hqBridge?.tryGalleryDialog({
      source: {
        ownerId: portalId,
        cardId: card.id,
      },
      kind: 'view',
      itemId: item?.id,
    })
  )
    return;
  if (!comparisonRenderers) return;
  const name = item.title || profileItemName(card);
  const original = photoOriginalLink(item);
  return portalEditor(
    name,
    `<img class="gallery-photo-preview" src="${esc(preview)}" alt="${esc(name)}">
    ${item.detail ? `<p class="gallery-photo-note">${esc(item.detail)}</p>` : ''}
    ${original ? `<div class="gallery-photo-original">${original}</div>` : ''}`,
    null,
  );
}
export function galleryPhotoMarkup(card, item, featured) {
  const label = profileItemName(card);
  const name = item.title || label;
  const preview = photoPreview(item);
  const hasLink = safeURL(item.url);
  const target = `data-card="${esc(card.id)}" data-id="${esc(item.id)}"`;
  const tile = preview
    ? `<button type="button" class="profile-shot-view" data-edit="view-gallery-photo"${featured ? '' : ' data-reorder-button'}
        ${target} aria-label="View ${esc(name)}" aria-haspopup="dialog">
        <img src="${esc(preview)}" alt="" ${featured ? `class="photo-frame-image" ${photoFrameAttributes(galleryPhotoFrame(card, item, true))}` : galleryTilePosition(item)} draggable="false" loading="lazy">
      </button>`
    : hasLink
      ? `<a class="profile-shot-link" href="${esc(item.url)}" draggable="false"
          target="_blank" rel="noopener noreferrer" aria-label="Open original for ${esc(name)}">↗</a>`
      : '';
  const title =
    item.title && (!featured || item.title !== card.title)
      ? `<strong>${esc(item.title)}</strong>`
      : '';
  const description = item.detail ? `<p>${esc(item.detail)}</p>` : '';
  return `<article class="profile-shot" data-reorder-item="${esc(item.id)}">
      <div class="profile-shot-frame">
        ${tile}
        <button type="button" class="profile-shot-edit item-edit-button" data-edit="profile-item" ${target}
          aria-label="Edit ${esc(name)}" title="Edit ${label}" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>
      </div>
      ${title || description ? `<div class="profile-shot-caption">${title}${description}</div>` : ''}
    </article>`;
}
export function galleryTileAttributes(card, count, strip) {
  return `data-gallery-shape="${galleryFrameShape(card)}" data-gallery-size="${card.galleryThumbnailSize ?? 'small'}"
    style="--gallery-photo-count:${count}"${strip ? ' data-gallery-strip' : ''}`;
}
export function gallerySettingsPreview(card, items) {
  if (galleryHasSinglePreview(items)) {
    const item = items[0];
    return `<img class="gallery-single-setting-preview photo-frame-image" src="${esc(photoPreview(item))}" alt=""
      ${photoFrameAttributes(galleryPhotoFrame(card, item, true))}>`;
  }
  const sample = items.slice(0, 4);
  return `<div class="profile-gallery" ${galleryTileAttributes(card, sample.length, galleryUsesStrip(card, items))}>
    ${sample
      .map((item) => {
        const preview = photoPreview(item);
        return `<div class="profile-shot"><div class="profile-shot-frame">${preview ? `<img src="${esc(preview)}" alt="" ${galleryTilePosition(item)}>` : '<span class="profile-shot-link">↗</span>'}</div></div>`;
      })
      .join('')}
  </div>`;
}
export function galleryBodyContents(portalId, card, items) {
  if (!items) return '<p class="empty">Gallery unavailable.</p>';
  if (!items.length) return portalCardAddButton(card, 'profile-item', profileItemName(card));
  const featured = galleryHasSinglePreview(items);
  const strip = galleryUsesStrip(card, items);
  const layout = featured
    ? 'data-featured-photo'
    : galleryTileAttributes(card, items.length, strip);
  return `<div class="profile-gallery" ${layout}${strip ? ' data-reorder-scroll="horizontal"' : ''} data-reorder-group
    data-reorder-list="card-item" data-reorder-area="${esc(portalId)}" data-reorder-card="${esc(card.id)}"
    data-reorder-layout="grid">${items.map((item) => galleryPhotoMarkup(card, item, featured)).join('')}</div>`;
}
export function renderGalleryCard(portalId, card, items, head) {
  const label = profileItemName(card);
  const showAdd =
    items?.length && (card.appearance !== 'compact' || galleryHasSinglePreview(items));
  const add = showAdd
    ? `<button type="button" class="portal-icon-button" data-edit="profile-item"
    data-card="${esc(card.id)}" aria-label="Add ${label}" title="Add ${label}" aria-haspopup="dialog"><span aria-hidden="true">+</span></button>`
    : '';
  return `${head(add)}<div data-gallery-body data-owner="${esc(portalId)}" data-card="${esc(card.id)}" style="display: contents">${galleryBodyContents(portalId, card, items)}</div>`;
}
export async function headshotPreview(file) {
  if (!file || !file.type.startsWith('image/') || file.size > 20_000_000) {
    throw new Error('Choose an image under 20 MB.');
  }
  const url = URL.createObjectURL(file);
  try {
    const photo = new Image();
    photo.src = url;
    await photo.decode();
    const scale = Math.min(1, 560 / Math.max(photo.naturalWidth, photo.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.75);
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function readPhotoCrop(fields) {
  return {
    x: fields.photoX.valueAsNumber,
    y: fields.photoY.valueAsNumber,
  };
}
export function photoPositionFields(crop, hidden) {
  return `<fieldset class="photo-frame-position" data-photo-position${hidden ? ' hidden' : ''}>
    <legend>Drag the photo or adjust its position</legend>
    ${photoCropRange('Horizontal', 'photoX', crop.x)}
    ${photoCropRange('Vertical', 'photoY', crop.y)}
  </fieldset>`;
}
export function bindPhotoFraming(editor) {
  const fields = editor.closest('form').elements;
  const image = editor.querySelector('[data-photo-editor-preview]');
  const position = editor.querySelector('[data-photo-position]');
  const update = () => {
    const { x, y } = readPhotoCrop(fields);
    image.style.setProperty('--photo-x', `${x}%`);
    image.style.setProperty('--photo-y', `${y}%`);
  };
  position.addEventListener('input', update);
  for (const type of ['load', 'error', 'pointerenter'])
    image.addEventListener(type, () => updatePhotoCropAvailability(image));
  let drag;
  image.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const overflow = updatePhotoCropAvailability(image);
    if (!overflow) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      crop: readPhotoCrop(fields),
      overflowX: overflow.x,
      overflowY: overflow.y,
    };
    image.setPointerCapture(event.pointerId);
  });
  image.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const clamp = (value) => Math.max(0, Math.min(100, Math.round(value)));
    if (drag.overflowX >= 1)
      fields.photoX.value = clamp(drag.crop.x - ((event.clientX - drag.x) / drag.overflowX) * 100);
    if (drag.overflowY >= 1)
      fields.photoY.value = clamp(drag.crop.y - ((event.clientY - drag.y) / drag.overflowY) * 100);
    update();
  });
  image.addEventListener('lostpointercapture', (event) => {
    if (drag?.id === event.pointerId) drag = undefined;
  });
}
export function editProfileItem(portalId, card, item, galleryCard = card) {
  const label = profileItemName(card);
  const single = card.items.length === (item ? 1 : 0);
  const frame = galleryPhotoFrame(galleryCard, item, single);
  const canCrop = frame.shape !== 'original';
  if (
    window.hqBridge?.tryGalleryDialog({
      source: {
        ownerId: portalId,
        cardId: card.id,
      },
      kind: 'edit',
      itemId: item?.id,
      frame,
    })
  )
    return;
  if (!comparisonRenderers) return;
  let preview = photoPreview(item);
  let selectedMedia = item?.mediaId;
  let pending = false;
  let previewRequest = 0;
  const photoFields = `<label>${preview ? 'Replace photo' : 'Photo'}
    <input type="file" accept="image/*" name="previewFile"></label>
    ${
      state.media?.length
        ? `<label>Choose from Media Library<select name="mediaPhoto">
      <option value="">Choose a saved photo</option>
      ${state.media.map((entry, index) => `<option value="${esc(entry.id)}"${entry.id === item?.mediaId ? ' selected' : ''}>${esc(entry.title || `Photo ${index + 1}`)}</option>`).join('')}
    </select></label>`
        : ''
    }
    <p class="quiet-message" data-preview-status role="status"></p>
    ${preview ? '<button type="button" class="text-button" data-clear-preview>Remove preview</button>' : ''}
    ${optionalField('Link to the original', 'itemURL', item?.url, 'url')}${photoOriginalLink(item)}`;
  const framing = photoPositionFields(frame, !preview || !canCrop);
  const positions = galleryPhotoPositions(card.items, item);
  const photoOrder = positions.length
    ? `<label>Position in gallery<select name="photoOrder">${positions
        .map(
          ({ value, label }) =>
            `<option value="${esc(value)}"${value === item.id ? ' selected' : ''}>${esc(label)}</option>`,
        )
        .join('')}</select></label>`
    : '';
  const imagePreview = `<img class="photo-editor-preview photo-frame-image" data-photo-editor-preview alt="Crop preview" draggable="false"
    ${photoFrameAttributes(frame)}${preview ? ` src="${esc(preview)}"` : ' hidden'}>`;
  const editor = portalEditor(
    item ? `Edit ${label}` : `Add ${label}`,
    imagePreview +
      photoFields +
      framing +
      optionalField(label === 'headshot' ? 'Look or use' : 'Caption', 'itemTitle', item?.title) +
      `<label>Note<textarea name="itemDetail" maxlength="800">${esc(item?.detail)}</textarea></label>` +
      photoOrder,
    (fields) => {
      if (pending) return false;
      const result = commitGalleryPhoto(
        {
          ownerId: portalId,
          cardId: card.id,
        },
        item?.id,
        {
          title: fields.itemTitle.value,
          detail: fields.itemDetail.value,
          url: fields.itemURL.value,
          preview,
          mediaId: selectedMedia,
          moveToPhotoId: fields.photoOrder?.value,
          crop: readPhotoCrop(fields),
        },
        {
          single,
          canCrop,
        },
      );
      if (result.error) editor.querySelector('[data-preview-status]').textContent = result.error;
      return result.ok;
    },
    item ? 'Save changes' : `Add ${label}`,
    {
      secondaryAction: item
        ? '<button type="button" class="text-button item-remove-action" data-remove-gallery-photo>Remove photo</button>'
        : '',
    },
  );
  bindPhotoFraming(editor);
  function updatePreview() {
    const image = editor.querySelector('[data-photo-editor-preview]');
    if (preview) image.src = preview;
    else image.removeAttribute('src');
    image.hidden = !preview;
    editor.querySelector('[data-photo-position]').hidden = !preview || !canCrop;
  }
  editor.querySelector('[name="previewFile"]')?.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const status = editor.querySelector('[data-preview-status]');
    const request = ++previewRequest;
    pending = true;
    status.textContent = 'Preparing photo…';
    try {
      const result = await headshotPreview(file);
      if (request !== previewRequest) return;
      preview = result;
      selectedMedia = undefined;
      const picker = editor.querySelector('[name="mediaPhoto"]');
      if (picker) picker.value = '';
      updatePreview();
      status.textContent = 'Photo ready.';
    } catch (error) {
      if (request === previewRequest) {
        event.target.value = '';
        status.textContent = error.message || 'Could not read this image.';
      }
    } finally {
      if (request === previewRequest) pending = false;
    }
  });
  editor.querySelector('[name="mediaPhoto"]')?.addEventListener('change', (event) => {
    previewRequest++;
    pending = false;
    const saved = hqMediaAsset(event.target.value);
    selectedMedia = saved?.id;
    preview = saved?.image ?? '';
    const file = editor.querySelector('[name="previewFile"]');
    file.value = '';
    updatePreview();
    editor.querySelector('[data-preview-status]').textContent = preview
      ? 'Saved photo selected.'
      : '';
  });
  editor.querySelector('[data-clear-preview]')?.addEventListener('click', () => {
    previewRequest++;
    preview = '';
    selectedMedia = undefined;
    const picker = editor.querySelector('[name="mediaPhoto"]');
    if (picker) picker.value = '';
    pending = false;
    updatePreview();
    editor.querySelector('[data-preview-status]').textContent = 'Preview removed.';
  });
  if (item)
    dialog.querySelector('[data-remove-gallery-photo]').onclick = (event) => {
      removeGalleryPhoto(
        {
          ownerId: portalId,
          cardId: card.id,
        },
        item.id,
        event.detail === 0,
      );
    };
}
let initialized = false;
export function initializeProfileModule() {
  if (initialized) return;
  initialized = true;
  defaultAvatarCrop = {
    ...centeredPhotoCrop,
    zoom: 100,
  };
  galleryFrames = {
    auto: 'Auto',
    ...galleryTileShapes,
  };
}
