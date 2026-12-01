function arrangeProfileCards(profile) {
  if (profile.cardsArranged === true) return;
  const primary = ['photos', 'moments', 'facts'].map(type => profile.cards.find(card => card.type === type)).filter(Boolean);
  profile.cards = [...primary, ...profile.cards.filter(card => !primary.includes(card))];
  profile.cardsArranged = true;
}

function personalPhotoPortal(data = state) {
  return data.areas.find(area => area.id === data.profile.areaId);
}

function migrateProfileCards(data) {
  const {profile} = data;
  if (!profile.cards.length) return false;
  const personal = makeArea(uid(), 'Personal', '○', '');
  personal.cards = profile.cards;
  data.areas.push(personal);
  profile.areaId = personal.id;
  profile.cards = [];

  for (const pin of data.dashboard.cards) {
    if (pin.type === 'pinned' && pin.areaId === PROFILE_ROUTE) pin.areaId = personal.id;
  }
  const moveFocus = source => {
    if (source?.area === PROFILE_ROUTE) source.area = personal.id;
  };
  moveFocus(data.focus?.source);
  const taskIds = new Map(personal.cards.filter(card => card.type === 'tasks').flatMap(card =>
    card.items.map(item => [taskLogId('area-task', PROFILE_ROUTE, card.id, item.id),
      taskLogId('area-task', personal.id, card.id, item.id)])));
  for (const entry of Object.values(data.dayHistory ?? {})) {
    for (const priority of entry.plan?.priorities ?? []) moveFocus(priority.source);
    for (const task of entry.tasks) task.id = taskIds.get(task.id) ?? task.id;
  }
  const moveScope = config => {
    if (config?.taskScope?.[0] === PROFILE_ROUTE) config.taskScope[0] = personal.id;
  };
  moveScope(data.dashboard.upcoming);
  for (const owner of hqCardOwners(data)) for (const card of owner.cards ?? []) moveScope(card.upcoming);
  for (const note of data.dev?.notes ?? []) {
    if (note.page === PROFILE_ROUTE) note.page = portalTabURL(personal.id);
  }
  return true;
}

const centeredPhotoCrop = {x: 50, y: 50};
const defaultAvatarCrop = {...centeredPhotoCrop, zoom: 100};
const photoFrames = {original: 'Original', square: 'Square', landscape: 'Landscape'};
const defaultPhotoFrame = {shape: 'original', ...centeredPhotoCrop};
const galleryTileShapes = {square: 'Square', landscape: 'Landscape', portrait: 'Portrait'};
const galleryThumbnailSizes = {tiny: 'Tiny', small: 'Small', medium: 'Medium', large: 'Large'};

function galleryTileShape(card) {
  return card.galleryShape ?? (card.photoUse === 'headshots' ? 'portrait' : 'square');
}

function galleryTilePosition(item) {
  const {x, y} = item.galleryCrop ?? centeredPhotoCrop;
  return `style="--photo-x:${x}%;--photo-y:${y}%"`;
}

function validPhotoCropPosition(crop) {
  return Boolean(crop && [crop.x, crop.y].every(value => Number.isInteger(value) && value >= 0 && value <= 100));
}

function validPhotoFrame(frame) {
  return validPhotoCropPosition(frame) && Object.hasOwn(photoFrames, frame.shape);
}

function photoCropRange(label, name, value, min = 0, max = 100) {
  return `<label>${label}<input type="range" name="${name}" min="${min}" max="${max}" value="${value}"></label>`;
}

function photoFrameAttributes(frame = defaultPhotoFrame) {
  return `data-photo-frame="${frame.shape}" style="--photo-x:${frame.x}%;--photo-y:${frame.y}%"`;
}

function validProfileAvatar(avatar) {
  if (avatar === undefined) return true;
  if (!avatar || (avatar.mediaId === undefined
    ? typeof avatar.cardId !== 'string' || typeof avatar.photoId !== 'string'
    : typeof avatar.mediaId !== 'string' || !avatar.mediaId)) return false;
  return validPhotoCropPosition(avatar) &&
    Number.isInteger(avatar.zoom) && avatar.zoom >= 100 && avatar.zoom <= 300;
}

function profileAvatarPhoto(profile, avatar = profile.avatar, data = state) {
  if (!avatar) return undefined;
  if (avatar.mediaId) return hqMediaAsset(avatar.mediaId, data);
  const gallery = profile.cards.find(card => card.type === 'photos' && card.id === avatar.cardId);
  const photo = gallery?.items.find(item => item.id === avatar.photoId);
  return photo?.image ? photo : undefined;
}

function profileAvatarMarkup(photo, crop) {
  if (!photo) return '<span aria-hidden="true">M</span>';
  return `<img class="avatar-photo" src="${esc(photo.image)}" alt="" draggable="false"
    style="--avatar-x: ${crop.x}%; --avatar-y: ${crop.y}%; --avatar-zoom: ${crop.zoom / 100}">`;
}

function editProfileAvatar(profile) {
  const choices = state.media ?? [];
  const current = choices.findIndex(photo => photo.id === profile.avatar?.mediaId);
  const crop = current < 0 ? defaultAvatarCrop : profile.avatar;
  const option = (index, photo, label) => `<label class="avatar-picker-option">
    <input type="radio" name="avatarChoice" value="${index}"${index === current ? ' checked' : ''}>
    <span class="avatar-picker-thumbnail" aria-hidden="true">${photo
      ? `<img src="${esc(photo.image)}" alt="" loading="lazy">` : 'M'}</span>
    <span class="visually-hidden">${esc(label)}</span>
  </label>`;
  const editor = portalEditor('Profile picture', `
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
        ${option(-1, null, 'Use initial')}
        ${choices.map((photo, index) => option(index, photo, photo.title || `Photo ${index + 1}`)).join('')}
      </div>
    </fieldset>
    ${choices.length ? '' : '<p class="empty">Upload a photo to the Media Library to use it here.</p>'}`,
    fields => {
      const choice = choices[Number(fields.avatarChoice.value)];
      if (!choice) {
        delete state.profile.avatar;
        return;
      }
      const avatar = {mediaId: choice.id, ...readCrop(fields)};
      if (!profileAvatarPhoto(state.profile, avatar)) {
        toast('This photo is no longer available. Choose another photo.');
        return false;
      }
      state.profile.avatar = avatar;
    });
  const fields = editor.closest('form').elements;
  const preview = editor.querySelector('[data-avatar-preview]');
  const cropControls = editor.querySelector('[data-avatar-crop]');
  function readCrop(fields) {
    return {x: fields.avatarX.valueAsNumber, y: fields.avatarY.valueAsNumber, zoom: fields.avatarZoom.valueAsNumber};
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
      const {x, y, zoom} = readCrop(fields);
      const style = preview.querySelector('img')?.style;
      style?.setProperty('--avatar-x', `${x}%`);
      style?.setProperty('--avatar-y', `${y}%`);
      style?.setProperty('--avatar-zoom', zoom / 100);
    }
  }
  editor.querySelector('.avatar-picker-options').addEventListener('input', updateAvatarPreview);
  cropControls.addEventListener('input', updateAvatarPreview);
}

function separatePhotoGalleries(data) {
  if (data.photoGalleriesSeparated === true) return;
  const profile = data.profile;
  const acting = data.areas.find(area => area.id === 'acting');
  if (acting) {
    const shared = acting.cards.filter(card => card.sharedPhotoId);
    const profileShots = profile.cards.find(card => card.type === 'photos' && /^headshots$/i.test(card.title.trim()));
    const alias = shared.find(card => card.sharedPhotoId === profileShots?.id) ??
      shared.find(card => /^headshots$/i.test(card.title.trim())) ?? (shared.length === 1 ? shared[0] : undefined);
    const source = profileShots ?? profile.cards.find(card => card.type === 'photos' && card.id === alias?.sharedPhotoId);
    let headshots = acting.cards.find(card => card.type === 'photos' && !card.sharedPhotoId &&
      (card.photoUse === 'headshots' || /^headshots$/i.test(card.title.trim())));

    if (!headshots) {
      headshots = alias ?? makePortalCard('photos', 'Headshots');
      if (!alias) {
        headshots.tabId = acting.tabs.find(tab => tab.id === 'materials')?.id ?? acting.tabs[0]?.id;
        acting.cards.push(headshots);
      }
      delete headshots.sharedPhotoId;
    }
    headshots.photoUse = 'headshots';

    if (source) {
      const ids = new Set(headshots.items.map(item => item.id));
      for (const item of source.items) headshots.items.push(ids.has(item.id) ? {...item, id: uid()} : item);
      profile.cards = profile.cards.filter(card => card !== source);
      for (const area of data.areas) area.cards = area.cards.filter(card => card.sharedPhotoId !== source.id);
    }
  }

  if (!profile.cards.some(card => card.type === 'photos')) profile.cards.push(makePortalCard('photos', 'Photos'));
  data.photoGalleriesSeparated = true;
}

function profileItemName(card) {
  return card.photoUse === 'headshots' ? 'headshot' : 'photo';
}

function photoGalleryWidth(portalId, card) {
  return card.width ?? (portalId === state.profile.areaId || portalId === 'acting' ? 'full' : 'wide');
}

function photoOriginalLink(item) {
  return safeURL(item?.url)
    ? `<a class="text-button" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Open original ↗</a>`
    : '';
}

function viewGalleryPhoto(card, item) {
  const preview = photoPreview(item);
  if (!preview) return;
  const name = item.title || profileItemName(card);
  const original = photoOriginalLink(item);
  return portalEditor(name, `<img class="gallery-photo-preview" src="${esc(preview)}" alt="${esc(name)}">
    ${original ? `<div class="gallery-photo-original">${original}</div>` : ''}`, null);
}

function profileItemMarkup(portalId, card, item) {
  const label = profileItemName(card);
  const name = item.title || label;
  const preview = photoPreview(item);
  const hasLink = safeURL(item.url);
  const target = `data-card="${esc(card.id)}" data-id="${esc(item.id)}"`;
  const tile = preview
    ? `<button type="button" class="profile-shot-view" data-edit="view-gallery-photo" data-reorder-button
        ${target} aria-label="View ${esc(name)}" aria-haspopup="dialog">
        <img src="${esc(preview)}" alt="" ${galleryTilePosition(item)} draggable="false" loading="lazy">
      </button>`
    : hasLink
      ? `<a class="profile-shot-link" href="${esc(item.url)}" draggable="false"
          target="_blank" rel="noopener noreferrer" aria-label="Open original for ${esc(name)}">↗</a>`
      : '';
  const title = item.title ? `<strong>${esc(item.title)}</strong>` : '';
  const description = item.detail ? `<p>${esc(item.detail)}</p>` : '';
  return `<article class="profile-shot" data-reorder-item="${esc(item.id)}">
      <div class="profile-shot-frame">
        ${tile}
        <button type="button" class="profile-shot-edit" data-edit="profile-item" ${target}
          aria-label="Edit ${esc(name)}" title="Edit ${label}" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>
        <button type="button" class="portal-icon-button row-remove profile-shot-remove" data-remove="card-item"
          data-area="${esc(portalId)}" ${target} aria-label="Delete ${esc(name)}" title="Delete ${label}"></button>
      </div>
      ${title || description ? `<div class="profile-shot-caption">${title}${description}</div>` : ''}
    </article>`;
}

function renderProfileCard(portalId, card, head) {
  const items = portalCardItems(portalById(portalId), card);
  if (!items) {
    return `${head()}<p class="empty">Gallery unavailable.</p>`;
  }
  const label = profileItemName(card);
  const add = `<button type="button" class="portal-icon-button profile-gallery-add" data-edit="profile-item"
    data-card="${esc(card.id)}" aria-label="Add ${label}" title="Add ${label}" aria-haspopup="dialog"><span aria-hidden="true">+</span></button>`;
  return `${head(add)}
    ${items.length ? `<div class="profile-gallery" data-gallery-shape="${galleryTileShape(card)}" style="--gallery-photo-count:${items.length}"
      data-gallery-size="${card.galleryThumbnailSize ?? 'small'}" data-reorder-group
      data-reorder-list="card-item" data-reorder-area="${esc(portalId)}" data-reorder-card="${esc(card.id)}"
      data-reorder-layout="grid">
      ${items.map(item => profileItemMarkup(portalId, card, item)).join('')}
    </div>` : `<p class="empty">No ${label}s yet.</p>`}`;
}

async function headshotPreview(file) {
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

function readPhotoFrame(fields) {
  return {shape: fields.photoFrame.value, x: fields.photoX.valueAsNumber, y: fields.photoY.valueAsNumber};
}

function photoFramePositionFields(frame, hidden = false) {
  return `<fieldset class="photo-frame-position" data-photo-position${hidden ? ' hidden' : ''}>
    <legend>Drag the photo or adjust its position</legend>
    ${photoCropRange('Horizontal', 'photoX', frame.x)}
    ${photoCropRange('Vertical', 'photoY', frame.y)}
  </fieldset>`;
}

function bindPhotoFraming(editor) {
  const fields = editor.closest('form').elements;
  const image = editor.querySelector('[data-photo-editor-preview]');
  const position = editor.querySelector('[data-photo-position]');
  const update = () => {
    const {shape, x, y} = readPhotoFrame(fields);
    position.hidden = image.hidden || shape === 'original';
    image.dataset.photoFrame = shape;
    image.style.setProperty('--photo-x', `${x}%`);
    image.style.setProperty('--photo-y', `${y}%`);
  };
  editor.querySelector('.photo-framing').addEventListener('input', update);
  let drag;
  image.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || fields.photoFrame.value === 'original' || !image.naturalWidth) return;
    const {width, height} = image.getBoundingClientRect();
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const overflowX = image.naturalWidth * scale - width;
    const overflowY = image.naturalHeight * scale - height;
    if (overflowX < 1 && overflowY < 1) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY,
      crop:readPhotoFrame(fields), overflowX, overflowY};
    image.setPointerCapture(event.pointerId);
  });
  image.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const clamp = value => Math.max(0, Math.min(100, Math.round(value)));
    if (drag.overflowX >= 1) fields.photoX.value = clamp(drag.crop.x - (event.clientX - drag.x) / drag.overflowX * 100);
    if (drag.overflowY >= 1) fields.photoY.value = clamp(drag.crop.y - (event.clientY - drag.y) / drag.overflowY * 100);
    update();
  });
  image.addEventListener('lostpointercapture', event => {
    if (drag?.id === event.pointerId) drag = undefined;
  });
}

function editProfileItem(portalId, card, item, addCard, galleryCard = card) {
  const label = profileItemName(card);
  const single = card.photoLayout === 'single';
  const frame = single ? item?.photoFrame ?? defaultPhotoFrame
    : {shape: galleryTileShape(galleryCard), ...(item?.galleryCrop ?? centeredPhotoCrop)};
  let preview = photoPreview(item);
  let selectedMedia = item?.mediaId;
  let pending = false;
  let previewRequest = 0;
  const extra = `<label>${single ? item ? 'Replace photo' : 'Photo' : 'Thumbnail'}
    <input type="file" accept="image/*" name="previewFile"></label>
    ${state.media?.length ? `<label>Choose from Media Library<select name="mediaPhoto">
      <option value="">Choose a saved photo</option>
      ${state.media.map((entry, index) => `<option value="${esc(entry.id)}"${entry.id === item?.mediaId ? ' selected' : ''}>${esc(entry.title || `Photo ${index + 1}`)}</option>`).join('')}
    </select></label>` : ''}
    <p class="quiet-message" data-preview-status role="status">${preview && !single ? 'Thumbnail saved.' : ''}</p>
    ${preview && !single ? '<button type="button" class="text-button" data-clear-preview>Remove thumbnail</button>' : ''}
    ${optionalField('Link to the original', 'itemURL', item?.url, 'url')}${photoOriginalLink(item)}`;
  const framing = `<div class="photo-framing">
    <label>Frame<select name="photoFrame">${Object.entries(photoFrames).map(([shape, label]) =>
      `<option value="${shape}"${shape === frame.shape ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
    ${cardWidthField(card)}
    ${photoFramePositionFields(frame, !preview || frame.shape === 'original')}
  </div>`;
  const imagePreview = `<img class="photo-editor-preview photo-frame-image" data-photo-editor-preview alt="Crop preview" draggable="false"
    ${photoFrameAttributes(frame)}${preview ? ` src="${esc(preview)}"` : ' hidden'}>`;
  const cropControls = `<div class="photo-framing"><input type="hidden" name="photoFrame" value="${frame.shape}">
    ${photoFramePositionFields(frame, !preview)}
  </div>`;
  const editor = portalEditor(item ? `Edit ${label}` : `Add ${label}`,
    imagePreview + (single ? extra + framing : cropControls) +
    optionalField(single ? 'Caption' : label === 'headshot' ? 'Look or use' : 'Photo title', 'itemTitle', item?.title) +
    (single ? '' : `<label>Note<textarea name="itemDetail" maxlength="800">${esc(item?.detail)}</textarea></label>`) +
    (single ? '' : extra) + (item && !single ? '<button type="button" class="text-button nyc-delete" data-delete-profile-item>Remove item</button>' : ''),
    fields => {
      const title = fields.itemTitle.value.trim();
      if (pending) return false;
      const currentCard = single && !addCard ? portalById(portalId)?.cards.find(entry => entry.id === card.id) : card;
      const currentItem = single && item ? currentCard?.items.find(entry => entry.id === item.id) : item;
      if (!currentCard || (single && !addCard && !currentItem)) return false;
      const data = {id: item?.id ?? uid(), title, detail: fields.itemDetail?.value.trim() ?? currentItem?.detail ?? ''};
      const original = fields.itemURL.value.trim();
      if (original && !safeURL(original)) {
        toast('Use an http:// or https:// link for the original.');
        return false;
      }
      if (single && !preview) {
        editor.querySelector('[data-preview-status]').textContent = 'Choose a photo for this card.';
        return false;
      }
      if (single) {
        const photoFrame = readPhotoFrame(fields);
        if (!validPhotoFrame(photoFrame) || !Object.hasOwn(cardWidths, fields.cardWidth.value)) return false;
        data.photoFrame = photoFrame;
      } else if (preview) {
        const {x, y} = readPhotoFrame(fields);
        if (!validPhotoCropPosition({x, y})) return false;
        data.galleryCrop = {x, y};
      } else {
        data.galleryCrop = undefined;
      }
      if (!preview && !original) {
        toast('Add a thumbnail or a link to the original.');
        return false;
      }
      try {
        data.mediaId = preview ? hqMediaAsset(selectedMedia)?.id ?? storeHqPreview(preview, title) : undefined;
      } catch (error) {
        editor.querySelector('[data-preview-status]').textContent = error.message;
        return false;
      }
      data.url = original;
      if (single) setCardWidth(currentCard, fields.cardWidth.value);
      if (addCard) return addCard(data);
      if (single && (currentCard.title === (currentItem.title || 'Photo'))) currentCard.title = title;
      if (currentItem) Object.assign(currentItem, data);
      else card.items.push(data);
    }, single && !item ? 'Add photo' : 'Save changes');
  bindPhotoFraming(editor);
  function updatePreview() {
    const image = editor.querySelector('[data-photo-editor-preview]');
    if (preview) image.src = preview;
    else image.removeAttribute('src');
    image.hidden = !preview;
    editor.querySelector('[data-photo-position]').hidden = !preview ||
      editor.querySelector('[name="photoFrame"]').value === 'original';
  }
  editor.querySelector('[name="previewFile"]')?.addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    const status = editor.querySelector('[data-preview-status]');
    const request = ++previewRequest;
    pending = true;
    status.textContent = single ? 'Preparing photo…' : 'Preparing thumbnail…';
    try {
      const result = await headshotPreview(file);
      if (request !== previewRequest) return;
      preview = result;
      selectedMedia = undefined;
      const picker = editor.querySelector('[name="mediaPhoto"]');
      if (picker) picker.value = '';
      updatePreview();
      status.textContent = single ? 'Photo ready.' : 'Thumbnail ready.';
    } catch (error) {
      if (request === previewRequest) {
        event.target.value = '';
        status.textContent = error.message || 'Could not read this image.';
      }
    } finally {
      if (request === previewRequest) pending = false;
    }
  });
  editor.querySelector('[name="mediaPhoto"]')?.addEventListener('change', event => {
    previewRequest++;
    pending = false;
    const saved = hqMediaAsset(event.target.value);
    selectedMedia = saved?.id;
    preview = saved?.image ?? '';
    const file = editor.querySelector('[name="previewFile"]');
    file.value = '';
    updatePreview();
    editor.querySelector('[data-preview-status]').textContent = preview ? 'Saved photo selected.' : '';
  });
  editor.querySelector('[data-clear-preview]')?.addEventListener('click', () => {
    previewRequest++;
    preview = '';
    selectedMedia = undefined;
    const picker = editor.querySelector('[name="mediaPhoto"]');
    if (picker) picker.value = '';
    pending = false;
    updatePreview();
    editor.querySelector('[data-preview-status]').textContent = 'Thumbnail removed.';
  });
  editor.querySelector('[data-delete-profile-item]')?.addEventListener('click', event => {
    dialog.close();
    if (removeListItem(() => collection('card-item', portalId, card.id), item.id, 'Photo') && event.detail === 0) {
      document.querySelector('#toast-undo').focus({preventScroll: true});
    }
  });
}
