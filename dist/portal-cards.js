const PROFILE_ROUTE = '#profile';
const DASHBOARD_PORTAL_ID = '#home';
const commonPortalCardTypes = ['tasks', 'links', 'notes', 'photos', 'upcoming'];
const portalCardTints = {
  neutral: 'Neutral',
  butter: 'Butter',
  peach: 'Peach',
  clay: 'Clay',
  rose: 'Rose',
  sage: 'Sage',
  teal: 'Teal',
  mist: 'Mist blue',
  lavender: 'Lavender',
  slate: 'Slate',
};
const portalTypes = {
  tasks: 'Task list', links: 'Links', routine: 'Routine', notes: 'Note', reading: 'Reading rotation',
  photos: 'Photo gallery', upcoming: 'Upcoming', 'music-favorites': 'Favorites',
};
const legacyNoteCardTypes = new Set(['facts', 'moments']);
const legacyCardTypes = {routine: 'routine', tasks: 'tasks', links: 'links', notes: 'notes'};
const cardWidths = {full: 'Full column', half: 'Half column'};

function supportsCardWidth(card) {
  return ['notes', 'tasks', 'routine', 'links', 'photos', 'reading'].includes(card.type);
}

function isPhotoGallery(card) {
  return card.type === 'photos' && card.photoLayout !== 'single';
}

function canSpanColumns(card) {
  return isPhotoGallery(card) || card.type === 'reading';
}

function validCardWidth(card, width) {
  return supportsCardWidth(card) && (Object.hasOwn(cardWidths, width) || (width === 'wide' && canSpanColumns(card)));
}

function portalCardWidth(card) {
  return card.width ?? card.photoWidth ?? 'full';
}

function halfCardAttributes(card) {
  return portalCardWidth(card) === 'half' ? ` data-card-width="half" data-half-card-type="${esc(card.type)}"` : '';
}

function cardWidthField(card, hidden = false, offerWide = canSpanColumns(card)) {
  const options = offerWide ? {...cardWidths, wide: 'Both columns'} : cardWidths;
  const hideWide = !canSpanColumns(card);
  return `<fieldset class="card-width-field card-icon-field"${hidden ? ' hidden disabled' : ''}>
    <legend>Width</legend>
    <div class="card-icon-options">
      ${Object.entries(options).map(([width, label]) => `<label class="card-icon-option" title="${label}"${width === 'wide' && hideWide ? ' hidden' : ''}>
        <input class="visually-hidden" type="radio" name="cardWidth" value="${width}" aria-label="${label}"${portalCardWidth(card) === width ? ' checked' : ''}${width === 'wide' && hideWide ? ' disabled' : ''}>
        <span class="card-width-icon" data-width-icon="${width}" aria-hidden="true"></span>
      </label>`).join('')}
    </div>
    <p class="quiet-message" data-card-width-note role="status"></p>
  </fieldset>`;
}

function galleryIconField(name, legend, options, selected) {
  return `<fieldset class="card-icon-field">
    <legend>${legend}</legend>
    <div class="card-icon-options">
      ${Object.entries(options).map(([value, label]) => `<label class="card-icon-option" title="${label}">
        <input class="visually-hidden" type="radio" name="${name}" value="${value}" aria-label="${label}"${value === selected ? ' checked' : ''}>
        <span class="gallery-option-icon" data-gallery-option="${value}" aria-hidden="true"></span>
      </label>`).join('')}
    </div>
  </fieldset>`;
}

function setCardWidth(card, width) {
  card.width = width;
  delete card.photoWidth;
}

function portalCardLabel(card) {
  return card.title.trim() || (card.photoLayout === 'single' ? 'Photo' : portalTypes[card.type] ?? 'Card');
}

function makePortalCard(type, title, items = []) {
  return {id: uid(), type, title, items};
}

function basePortalCards(area) {
  const cards = [
    {id: 'routine', type: 'routine', title: 'Daily routine'},
    {id: 'tasks', type: 'tasks', title: 'Next actions'},
    {id: 'links', type: 'links', title: 'Quick launch'},
    {id: 'notes', type: 'notes', title: 'A note to yourself'},
  ];
  if (area.id === 'spanish') cards.unshift({
    id: 'reading', type: 'reading', title: 'Para leer', items: spanishReadings.map(reading => {
      const [kind, title, source, minutes, url] = reading;
      return {id: uid(), kind, title, source, minutes, url};
    }),
  });
  if (area.id === 'acting') {
    const training = ['Record a short baseline for “To be, or not to be”', 'Pick one scene to bring to the next coaching session'];
    const trainingItems = area.tasks.filter(task => training.includes(task.text));
    const references = area.links.filter(link => link.url === 'https://www.folger.edu/explore/shakespeares-works/hamlet/read/3/1/');
    const resources = area.links.filter(link => ['SAG-AFTRA Foundation', 'SAG-AFTRA Production Center'].includes(link.name));
    area.tasks = area.tasks.filter(task => !trainingItems.includes(task));
    area.links = area.links.filter(link => !references.includes(link) && !resources.includes(link));
    cards.find(card => card.id === 'tasks').title = 'Auditions & career';
    cards.find(card => card.id === 'links').title = 'Casting profiles';
    cards.find(card => card.id === 'notes').title = 'Scene notes';
    cards.splice(0, cards.length, cards[2], cards[1], makePortalCard('tasks', 'Training', trainingItems),
      cards[0], makePortalCard('links', 'Scene references', references),
      makePortalCard('links', 'Worth revisiting', resources), cards[3]);
  }
  return cards;
}

function initializePortalCards(data) {
  data.dashboard ??= {cards: []};
  for (const area of data.areas) {
    if (area.cards === undefined) {
      area.cards = basePortalCards(area);
      const reading = area.cards.find(card => card.id === 'reading');
      if (reading) reading.offset = data.spanishReadingOffset ?? 0;
    }
  }
  if (!data.profile) {
    data.profile = {cards: [
      {...makePortalCard('notes', 'Fit notes'), note: [
        'Levi’s 505 · black\nTagged 34 × 36. Actual inseam about 35″.',
        'Ben Sherman Harrington\nLarge · dark navy',
        'David Taylor grid-knit crewneck\nLarge · 23″ pit to pit · 27¾″ long',
      ].join('\n\n')},
      makePortalCard('notes', 'Lately'),
    ]};
  }
  initializeActingTabs(data);
  migrateHqMedia(data);
  separatePhotoGalleries(data);
  arrangeProfileCards(data.profile);
  addObsidianReferences(data);
  return data;
}

function migrateLegacyNoteCards(data) {
  let changed = false;
  for (const owner of hqCardOwners(data)) for (const card of owner.cards ?? []) {
    if (!legacyNoteCardTypes.has(card.type)) continue;
    const sections = card.items.map(item => [[item.date, item.title].filter(Boolean).join(' · '), item.detail]
      .filter(Boolean).join('\n'));
    card.note = [card.note, ...sections].filter(Boolean).join('\n\n');
    card.type = 'notes';
    card.items = [];
    changed = true;
  }
  return changed;
}

function portalById(id) {
  if (id === DASHBOARD_PORTAL_ID) return state.dashboard;
  if (id === DAILY_ROUTINES_ID) return state.daily;
  if (id === PINBOARD_ROUTE) return state.pinboard;
  return personFromURL(id) ?? state.areas.find(area => area.id === id);
}

function portalCardItems(portal, card) {
  if (!portal || !card) return undefined;
  if (card.sharedPhotoId) return personalPhotoPortal()?.cards.find(item => item.type === 'photos' && item.id === card.sharedPhotoId)?.items;
  return Object.hasOwn(legacyCardTypes, card.id) ? portal[card.id] : card.items;
}

function validPortalCards(cards, profile = false) {
  if (cards === undefined) return !profile;
  if (!Array.isArray(cards)) return false;
  const ids = new Set();
  const isText = (object, key) => typeof object[key] === 'string';
  for (const card of cards) {
    if (!card || !isText(card, 'id') || ids.has(card.id) || !isText(card, 'title') || (!Object.hasOwn(portalTypes, card.type) && !legacyNoteCardTypes.has(card.type))) return false;
    ids.add(card.id);
    if (card.type === 'links' && (!validLinkVisual(card.visual) || !validLinkLayout(card.linkLayout))) return false;
    if (card.tabId !== undefined && typeof card.tabId !== 'string') return false;
    if (card.dashboardRoutine !== undefined && (card.type !== 'routine' || !validDashboardRoutine(card.dashboardRoutine))) return false;
    if (card.type === 'routine' && card.note !== undefined && typeof card.note !== 'string') return false;
    if (card.routineResetAt !== undefined && (card.type !== 'routine' || !validRoutineTime(card.routineResetAt))) return false;
    if (card.upcoming !== undefined && (card.type !== 'upcoming' || !validUpcomingSettings(card.upcoming))) return false;
    if (card.tint !== undefined && (typeof card.tint !== 'string' || !Object.hasOwn(portalCardTints, card.tint))) return false;
    if (card.photoUse !== undefined && (card.type !== 'photos' || card.photoUse !== 'headshots')) return false;
    if (card.photoLayout !== undefined && (card.type !== 'photos' || card.photoLayout !== 'single' ||
        card.sharedPhotoId !== undefined || card.items?.length !== 1 || !(card.items[0]?.image || card.items[0]?.mediaId))) return false;
    if (card.photoWidth !== undefined && (card.photoLayout !== 'single' || typeof card.photoWidth !== 'string' ||
        !Object.hasOwn(cardWidths, card.photoWidth))) return false;
    if (card.galleryShape !== undefined && (!isPhotoGallery(card) || !Object.hasOwn(galleryTileShapes, card.galleryShape))) return false;
    if (card.galleryThumbnailSize !== undefined && (!isPhotoGallery(card) || !Object.hasOwn(galleryThumbnailSizes, card.galleryThumbnailSize))) return false;
    if (card.readingPickId !== undefined && (card.type !== 'reading' || !isText(card, 'readingPickId'))) return false;
    if (card.width !== undefined && (typeof card.width !== 'string' || !validCardWidth(card, card.width))) return false;
    if (card.sharedPhotoId !== undefined && (profile || card.type !== 'photos' || typeof card.sharedPhotoId !== 'string' || !card.sharedPhotoId)) return false;
    if (Object.hasOwn(legacyCardTypes, card.id)) {
      if (profile || card.type !== legacyCardTypes[card.id]) return false;
      continue;
    }
    if (!Array.isArray(card.items) || (card.note !== undefined && typeof card.note !== 'string')) return false;
    if (card.offset !== undefined && (!Number.isSafeInteger(card.offset) || card.offset < 0)) return false;
    const itemIds = new Set();
    for (const item of card.items) {
      if (!item || !isText(item, 'id') || itemIds.has(item.id)) return false;
      itemIds.add(item.id);
      if ((card.type === 'routine' || card.type === 'tasks') && !validTaskItem(item)) return false;
      if (card.type === 'links' && (!isText(item, 'name') || !safePortalLink(item.url) || !validLinkVisual(item.visual))) return false;
      if (card.type === 'reading' && !validReadingItem(item)) return false;
      if (['facts', 'moments', 'photos'].includes(card.type) && (!isText(item, 'title') || !isText(item, 'detail'))) return false;
      if (card.type === 'moments' && !nycValidDate(item.date)) return false;
      if (card.type === 'music-favorites' && !validMusicFavorite(item)) return false;
      if (card.type === 'photos' && ((item.image !== undefined && (!isText(item, 'image') || item.image && !hqPreviewPattern.test(item.image))) ||
          (item.mediaId !== undefined && (!isText(item, 'mediaId') || !item.mediaId)) ||
          (!isText(item, 'url') || item.url && !safeURL(item.url)))) return false;
      if (item.galleryCrop !== undefined && (!isPhotoGallery(card) || !validPhotoCropPosition(item.galleryCrop))) return false;
      if (item.photoFrame !== undefined && (card.photoLayout !== 'single' || !validPhotoFrame(item.photoFrame))) return false;
    }
  }
  return true;
}

function validDashboardPortal(portal) {
  if (portal === undefined) return true;
  if (!Array.isArray(portal?.cards) || !validCardGridSlots(portal.slots) || (portal.upcoming !== undefined && !validUpcomingSettings(portal.upcoming)) ||
      !portal.cards.every(card => card && typeof card.id === 'string' &&
      (card.dashboardColumn === undefined || ['left', 'right'].includes(card.dashboardColumn)))) return false;
  const cards = portal.cards.filter(card => card.type !== 'pinned');
  const pins = portal.cards.filter(card => card.type === 'pinned');
  return validPortalCards(cards, true) &&
    cards.every(card => commonPortalCardTypes.includes(card.type) || card.type === 'music-favorites') &&
    pins.every(pin => typeof pin.areaId === 'string' && pin.areaId && typeof pin.cardId === 'string' && pin.cardId) &&
    new Set(portal.cards.map(card => card.id)).size === portal.cards.length &&
    new Set(pins.map(pin => JSON.stringify([pin.areaId, pin.cardId]))).size === pins.length;
}

function portalCardOptions(card) {
  return `<button type="button" class="portal-icon-button card-options" data-edit="card-settings"
    data-card="${esc(card.id)}" aria-label="Options for ${esc(portalCardLabel(card))}" title="Card options"><span aria-hidden="true">⋯</span></button>`;
}

function portalCardTitle(card, portalId, heading = 'h2') {
  const empty = !card.title.trim();
  return `<${heading} class="inline-card-heading"${empty ? ' role="presentation"' : ` aria-label="${esc(card.title)}"`}>
    ${card.type === 'links' ? linkVisualMarkup(card.visual) : ''}<span class="inline-card-title"
      data-title-portal="${esc(portalId)}" data-title-card="${esc(card.id)}"${empty ? ' data-empty' : ''}>
      <button type="button" class="inline-card-title-text" data-edit-card-title data-reorder-button
        aria-label="${empty ? 'Add card title' : `Rename ${esc(card.title)}`}">${empty ? 'Add title…' : esc(card.title)}</button>
      <textarea class="inline-card-title-input inline-text-edit" aria-label="Card title"
        rows="1" maxlength="250" placeholder="Add title…" hidden></textarea>
    </span>
  </${heading}>`;
}

let cardTitleEdit;

function cardAtTitle(editor) {
  const {titlePortal, titleCard} = editor.dataset;
  return portalById(titlePortal)?.cards.find(card => card.id === titleCard);
}

function finishCardTitleEdit({cancel = false, restoreFocus = false, rendering = false} = {}) {
  if (!cardTitleEdit) return;
  const {editor, input, button, original, restoreId} = cardTitleEdit;
  cardTitleEdit = undefined;
  const card = cardAtTitle(editor);
  const value = input.value.replace(/[\r\n]+/g, ' ').trim();
  const changed = !cancel && restoreId === state.restoreId && card && value !== original &&
    value !== card.title;
  if (changed) {
    card.title = value;
    save();
  }
  if (rendering) return;

  input.hidden = true;
  editor.removeAttribute('data-editing');
  if (changed) {
    const {titlePortal, titleCard} = editor.dataset;
    for (const title of document.querySelectorAll('[data-title-card]')) {
      if (title.dataset.titlePortal !== titlePortal || title.dataset.titleCard !== titleCard) continue;
      title.toggleAttribute('data-empty', !value);
      const heading = title.parentElement;
      const label = title.querySelector('[data-edit-card-title]');
      label.textContent = value || 'Add title…';
      label.setAttribute('aria-label', value ? `Rename ${value}` : 'Add card title');
      if (value) {
        heading.removeAttribute('role');
        heading.setAttribute('aria-label', value);
      } else {
        heading.setAttribute('role', 'presentation');
        heading.removeAttribute('aria-label');
      }
      const panel = title.closest('.panel');
      const name = portalCardLabel(card);
      panel.classList.toggle('untitled-note', card.type === 'notes' && !value);
      panel.querySelector('.card-options')?.setAttribute('aria-label', `Options for ${name}`);
      panel.querySelector('[data-inline-note]:not(.routine-note)')?.setAttribute('aria-label', name);
      panel.querySelector('[data-edit="dashboard-routine"]')?.setAttribute('aria-label', `Dashboard schedule for ${name}`);
      const addItem = panel.querySelector('[data-card-item-label]');
      if (addItem) addItem.setAttribute('aria-label', `Add ${addItem.dataset.cardItemLabel} to ${name}`);
    }
    if (titlePortal === DAILY_ROUTINES_ID) {
      const href = dailyRoutineURL(titleCard);
      const link = [...document.querySelectorAll('#nav [data-reorder-item]')].find(item => item.getAttribute('href') === href);
      const name = portalCardLabel(card);
      if (link) link.lastElementChild.textContent = name;
      if (dailyRoutineFromRoute() === card) document.title = name + ' · Matias HQ';
    }
  }
  if (restoreFocus) button.focus({preventScroll: true});
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-edit-card-title]');
  if (!button) return;
  const editor = button.parentElement;
  const card = cardAtTitle(editor);
  if (!card) return;
  finishCardTitleEdit();
  const input = button.nextElementSibling;
  cardTitleEdit = {editor, input, button, original: card.title, restoreId: state.restoreId};
  input.value = card.title;
  input.hidden = false;
  input.focus({preventScroll: true});
  editor.setAttribute('data-editing', '');
  input.setSelectionRange(input.value.length, input.value.length);
});

document.addEventListener('focusout', event => {
  if (event.target === cardTitleEdit?.input) finishCardTitleEdit();
});
document.addEventListener('keydown', event => {
  if (event.target !== cardTitleEdit?.input || event.isComposing) return;
  if (event.key !== 'Enter' && event.key !== 'Escape') return;
  event.preventDefault();
  finishCardTitleEdit({cancel: event.key === 'Escape', restoreFocus: true});
});

function portalCardHead(card, portalId, actions = '', origin = '', heading = 'h2', metadata = '') {
  const title = portalCardTitle(card, portalId, heading);
  return `<div class="panel-head portal-card-head" data-reorder-handle>
    ${origin || metadata ? `<div class="portal-card-heading">${title}${origin}${metadata}</div>` : title}
    <div class="portal-card-actions">${actions}${portalCardOptions(card)}</div>
  </div>`;
}

function portalCardTint(card) {
  return card.tint && card.tint !== 'neutral' ? ` data-card-tint="${esc(card.tint)}"` : '';
}

function portalCardAddButton(card, action, label) {
  return `<button type="button" class="add card-add-item" data-edit="${action}" data-card="${esc(card.id)}"
    data-card-item-label="${esc(label)}" aria-label="Add ${esc(label)} to ${esc(portalCardLabel(card))}" aria-haspopup="dialog">
    <span>Add ${esc(label)}…</span><span class="card-add-plus" aria-hidden="true">+</span>
  </button>`;
}

function portalCardMarkup(portal, portalId, card, pin, time, placement, context = {}) {
  const items = portalCardItems(portal, card);
  const cardId = esc(card.id);
  const person = isPersonPortal(portal);
  const reminderList = person || portalId === PINBOARD_ROUTE;
  const dailyRoutine = portalId === DAILY_ROUTINES_ID;
  const halfWidth = halfCardAttributes(card);
  const reorder = cardGridItemAttributes(placement?.id ?? card.id, placement?.column);
  const origin = pin ? `<a class="dashboard-card-origin" href="${dailyRoutine ? dailyRoutineURL(card.id) : portalTabURL(portalId, tabForCard(portal, card)?.id)}" data-no-reorder>${esc(dailyRoutine ? 'Daily rhythm' : portal.name)} <span aria-hidden="true">›</span></a>` : '';
  if (card.photoLayout === 'single') {
    const photo = items[0];
    return `<section class="panel single-photo-card" ${reorder}
      ${pin ? `data-dashboard-pin="${esc(pin.id)}"` : ''}${halfWidth} data-reorder-handle>
      <img class="photo-frame-image" src="${esc(photoPreview(photo))}" alt="${esc(photo.title || portalCardLabel(card))}"
        ${photoFrameAttributes(photo.photoFrame)} loading="lazy" draggable="false">
      ${origin}<div class="single-photo-title">${portalCardTitle(card, portalId)}</div>
      <div class="single-photo-options">${portalCardOptions(card)}</div>
    </section>`;
  }
  const head = (actions = '', metadata = '') => portalCardHead(card, portalId, actions, origin, dailyRoutine && !pin ? 'h1' : 'h2', metadata);
  const taskDrop = card.type === 'tasks' && !pin && !person && portalId !== PROFILE_ROUTE && portalId !== DASHBOARD_PORTAL_ID;
  let body;
  if (card.type === 'tasks') {
    const type = person ? PERSON_TASK_TYPE : 'area-task';
    const area = person ? RELATIONSHIPS_ID : portalId;
    const listId = person ? personReminderId(card) : card.id;
    const date = actionDate(type, area, listId);
    const available = items.filter(item => actionOccurs(item, type, date));
    const progress = person || !available.length ? '' : `<small>${available.filter(item => actionDone(item, type, area, listId, date)).length}/${available.length} complete</small>`;
    const prompt = reminderList ? 'Add a reminder…' : portalId === DASHBOARD_PORTAL_ID ? 'Add a task…' : 'Add a next action…';
    body = `${head('', progress)}
      ${items.length ? taskCardRows(items, type, area, listId, taskDrop) : ''}
      ${addForm(type, prompt, area, listId)}`;
  } else if (card.type === 'routine') {
    body = `${head()}${routineNoteMarkup(portalId, card)}${routineRows(portalId, card.id, items)}
      ${addForm('routine', 'Add a routine step…', portalId, card.id)}`;
  } else if (card.type === 'links') {
    body = `${head()}
      ${quickLaunchRows(portalId, items, card.id, card.linkLayout)}
      ${portalCardAddButton(card, 'link', 'link')}`;
  } else if (card.type === 'notes') {
    const note = card.id === 'notes' ? portal.notes : card.note;
    body = `${head()}<textarea class="portal-note inline-text-edit" rows="3"
      data-inline-note="${esc(portalId)}" data-card="${cardId}" aria-label="${esc(portalCardLabel(card))}" placeholder="Add a note…">
${esc(note)}</textarea>`;
  } else if (card.type === 'music-favorites') {
    body = head() + renderMusicFavorites(card, portalId);
  } else if (card.type === 'reading') {
    body = renderReadingCard(portalId, card, head);
  } else if (card.type === 'upcoming') {
    const viewKey = JSON.stringify([portalId, placement?.id ?? card.id]);
    const sections = renderUpcomingSections(card.upcoming ?? defaultUpcomingSettings(portalId),
      {now: context.now, hideFocused: context.hideFocused, viewKey});
    if (!sections && context.hideEmpty) return '';
    body = `${context.head ?? head()}${sections || '<p class="empty">Nothing coming up.</p>'}`;
  } else {
    body = renderProfileCard(portalId, card, head);
  }
  const wideGallery = isPhotoGallery(card) && photoGalleryWidth(portalId, card) === 'wide';
  const legacyReading = card.type === 'reading' && portalId === 'spanish' && card.id === 'reading';
  const readingStyle = card.type === 'reading'
    ? ` reading-rotation${(card.width ?? (legacyReading ? 'wide' : 'full')) === 'wide' ? ' reading-rotation--wide' : ''}` : '';
  const untitledNote = card.type === 'notes' && !card.title.trim();
  const style = readingStyle || (wideGallery ? ' profile-photos' : untitledNote ? ' untitled-note' :
    card.type === 'upcoming' ? ' upcoming-card' : '');
  const dropAttributes = taskDrop ? ` data-task-drop-area="${esc(portalId)}" data-task-drop-card="${cardId}"` : '';
  const availability = pin && card.type === 'routine' ? dashboardRoutineAttributes(portalId, card, time) : '';
  const readingAttributes = readingStyle && readingLocale(portalId) === 'es'
    ? ` lang="es-AR"${legacyReading && card.tint === undefined ? ' data-reading-default-tint' : ''}` : '';
  return `<section class="panel${style}"${portalCardTint(card)}${halfWidth} ${reorder}${pin ? ` data-dashboard-pin="${esc(pin.id)}"` : ''}${dropAttributes}${availability}${readingAttributes}>
    ${body}
  </section>`;
}

function areaPageActions() {
  return `<button type="button" class="portal-icon-button area-options" data-edit="area" aria-label="Portal details" title="Portal details" aria-haspopup="dialog">
    <span aria-hidden="true">⋯</span></button>`;
}

function renderPortal(portal, id) {
  if (id === PINBOARD_ROUTE) return renderPortalCardGrid(portal, id, portal.cards);
  const people = id === RELATIONSHIPS_ID && isPeopleDirectoryRoute();
  return renderPortalTabs(portal, id) +
    (people ? renderPeopleDirectory(portal) : renderPortalCardGrid(portal, id, visiblePortalCards(portal)));
}

function renderPortalCardGrid(portal, id, cards) {
  const pinboard = id === PINBOARD_ROUTE;
  return `<div class="portal-grid${pinboard ? ' pinboard-grid' : ''}" ${cardGridAttributes(id)}>${cards.map(card => portalCardMarkup(portal, id, card)).join('')}</div>
  ${renderAddCardTile()}`;
}

function renderAddCardTile(action = 'new-card', label = 'Add card', id = '') {
  return `<div class="portal-card-footer">
    <button type="button" class="panel portal-add-card"${id ? ` id="${esc(id)}"` : ''} data-edit="${action}"
      aria-haspopup="dialog"><span aria-hidden="true">+</span> ${esc(label)}</button>
  </div>`;
}

let finishLiveCardSettings;
let syncLiveCardWidthNote;

function portalEditor(title, markup, submit, label = 'Save changes', {
  headingAction = '', secondaryAction = '', liveSettings = false,
} = {}) {
  finishLiveCardSettings?.();
  if (liveSettings) dialog.dataset.liveCardSettings = 'true';
  else delete dialog.dataset.liveCardSettings;
  document.querySelector('#edit-title').textContent = title;
  const editor = document.querySelector('#fields');
  editor.innerHTML = markup;
  document.querySelector('#edit-heading-action').innerHTML = headingAction;
  document.querySelector('#edit-secondary-action').innerHTML = secondaryAction;
  const primary = document.querySelector('#edit-form [type="submit"]');
  primary.textContent = label;
  primary.hidden = !submit;
  primary.disabled = !submit;
  document.querySelector('#cancel').textContent = liveSettings ? 'Done' : submit ? 'Cancel' : 'Close';
  onEdit = submit;
  if (!dialog.open) dialog.showModal();
  else editor.querySelector('input, button, select, textarea')?.focus();
  return editor;
}

function sameCardSetting(a, b) {
  return a === b || (a && b && typeof a === 'object' && typeof b === 'object' &&
    JSON.stringify(a) === JSON.stringify(b));
}

function findCardSettingsOpener(opener) {
  if (!opener || opener.isConnected) return opener;
  const pin = opener.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
  return [...document.querySelectorAll('button[data-edit]')].find(button =>
    button.dataset.edit === opener.dataset.edit && button.dataset.card === opener.dataset.card &&
    button.dataset.id === opener.dataset.id && button.id === opener.id &&
    button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === pin);
}

function liveCardEditor(title, markup, currentOwner, {opener, pinSource, ...actions} = {}) {
  const restoreId = state.restoreId;
  const fields = new Map();
  let pinChange;
  const currentOwnerForSession = () => state.restoreId === restoreId ? currentOwner() : undefined;
  const currentPin = () => dashboardCardPin(pinSource.areaId, pinSource.cardId) ?? null;
  const writePin = next => {
    const pins = state.dashboard.cards;
    const index = pins.indexOf(currentPin());
    if (index >= 0) pins.splice(index, 1, ...(next ? [next] : []));
    else if (next && pinChange?.before?.id === next.id) {
      restoreListPosition(pins, next, pinChange.index, pinChange.previousId, pinChange.nextId);
    } else if (next) pins.push(next);
  };
  const write = (owner, key, value) => {
    if (value === undefined) delete owner[key];
    else owner[key] = value;
  };
  const refresh = () => {
    save();
    render();
  };
  const editor = portalEditor(title, markup, null, '', {...actions, liveSettings: true});
  document.querySelector('#edit-title').focus({preventScroll: true});
  const finish = () => {
    finishLiveCardSettings = undefined;
    syncLiveCardWidthNote = undefined;
    delete dialog.dataset.liveCardSettings;
    if (!dialog.open && opener) {
      (findCardSettingsOpener(opener) ?? document.querySelector('.portal-card-footer .portal-add-card'))
        ?.focus({preventScroll: true});
    }
    const changes = [...fields].filter(([, change]) => !sameCardSetting(change.before, change.after));
    const changedPin = pinChange && !sameCardSetting(pinChange.before?.id, pinChange.after?.id);
    if ((!changes.length && !changedPin) || !storageOK || !currentOwnerForSession()) return;
    toast('Card settings updated.', () => {
      const owner = currentOwnerForSession();
      if (!owner) return toast('Card settings are unavailable.');
      if (changes.some(([key, change]) => !sameCardSetting(owner[key], change.after)) ||
          (changedPin && currentPin()?.id !== pinChange.after?.id)) {
        return toast('Card settings have changed since then.');
      }
      for (const [key, {before}] of changes) write(owner, key, before);
      if (changedPin) writePin(pinChange.before);
      refresh();
      if (storageOK) toast('Card settings restored.');
    });
  };
  finishLiveCardSettings = finish;
  const apply = (patch, pin) => {
    if (finishLiveCardSettings !== finish) return;
    const owner = currentOwnerForSession();
    if (!owner) return;
    let changed = false;
    for (const [key, value] of Object.entries(patch)) {
      if (sameCardSetting(owner[key], value)) continue;
      const entry = fields.get(key) ?? {before: owner[key]};
      entry.after = value;
      fields.set(key, entry);
      write(owner, key, value);
      changed = true;
    }
    if (pinSource && pin !== undefined && currentPin()?.id !== pin?.id) {
      if (!pinChange) {
        const before = currentPin();
        const pins = state.dashboard.cards;
        const index = pins.indexOf(before);
        pinChange = {before, index, previousId: pins[index - 1]?.id, nextId: pins[index + 1]?.id};
      }
      pinChange.after = pin && pinChange.before ? pinChange.before : pin;
      writePin(pinChange.after);
      changed = true;
    }
    if (changed) refresh();
  };
  return {editor, apply};
}

let pressedCardSettingsBackdrop = false;
function onCardSettingsBackdrop(event) {
  if (!dialog.dataset.liveCardSettings || event.target !== dialog) return false;
  const {left, top, right, bottom} = dialog.getBoundingClientRect();
  return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
}
document.querySelector('#editor').addEventListener('pointerdown', event => {
  pressedCardSettingsBackdrop = onCardSettingsBackdrop(event);
});
document.querySelector('#editor').addEventListener('click', event => {
  if (pressedCardSettingsBackdrop && onCardSettingsBackdrop(event)) event.currentTarget.close();
  pressedCardSettingsBackdrop = false;
});

document.querySelector('#editor').addEventListener('invalid', event => {
  for (let section = event.target.closest('details'); section; section = section.parentElement.closest('details')) {
    section.open = true;
  }
}, true);

function editorDisclosure(label, content, summary = '') {
  return `<details class="editor-disclosure">
    <summary>${esc(label)}${summary ? `<span class="editor-disclosure-value">${esc(summary)}</span>` : ''}</summary>
    <div class="editor-disclosure-body">${content}</div>
  </details>`;
}

function optionalField(label, name, value = '', type = 'text') {
  return `<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" maxlength="500"></label>`;
}

function portalCardChoices(portal, portalId) {
  const person = isPersonPortal(portal);
  const pinboard = portalId === PINBOARD_ROUTE;
  const types = [...commonPortalCardTypes];
  if (state.areas.includes(portal)) types.push('routine', 'reading');
  if (pinboard) types.unshift(types.splice(types.indexOf('notes'), 1)[0]);
  return types.flatMap(type => {
    const name = type === 'tasks' && (person || pinboard) ? 'Reminders' : portalTypes[type];
    return type === 'photos' ? [['photo', 'Photo'], [type, name]] : [[type, name]];
  });
}

function movePortalCard(card, source, target) {
  const oldId = card.id;
  const fromDashboard = source === state.dashboard;
  const pin = fromDashboard ? undefined : dashboardCardPin(source.id, oldId);
  if (target.cards.some(item => item.id === oldId)) card.id = uid();
  delete card.tabId;
  delete card.dashboardColumn;
  removeCardGridSlot(source, fromDashboard ? dashboardGridCardId(oldId) : oldId);
  source.cards = source.cards.filter(item => item !== card);
  target.cards.push(card);
  if (pin) {
    pin.areaId = target.id;
    pin.cardId = card.id;
  }
}

function editPortalCard(portal, card, portalId, pin, opener) {
  const person = isPersonPortal(portal);
  const dashboard = portalId === DASHBOARD_PORTAL_ID;
  const standalone = portalId === DAILY_ROUTINES_ID;
  const single = card?.photoLayout === 'single';
  const choices = portalCardChoices(portal, portalId);
  const titleField = card ? '' : '<label>Title<input name="cardTitle" maxlength="250"></label>';
  const initialType = {type: choices[0][0]};
  const widthCard = card && isPhotoGallery(card) ? {...card, width: photoGalleryWidth(portalId, card)}
    : card?.type === 'reading' && portalId === 'spanish' && card.id === 'reading' && !card.width ? {...card, width: 'wide'} : card;
  const width = card ? (supportsCardWidth(card) ? cardWidthField(widthCard) : '')
    : cardWidthField(initialType, !supportsCardWidth(initialType), true);
  const tabs = person ? [] : portalCardTabs(portal);
  const selected = tabs.length ? (card ? tabForCard(portal, card) : activePortalTab(portal))?.id : undefined;
  const types = card ? '' : `<label>Type<select name="cardType">
    ${choices.map(([type, name]) => `<option value="${type}">${name}</option>`).join('')}
  </select></label>`;
  const tabPicker = tabs.length ? `<label>Tab<select name="cardTab">
    ${tabs.map(tab => `<option value="${esc(tab.id)}" ${tab.id === selected ? 'selected' : ''}>${esc(tab.title)}</option>`).join('')}
  </select></label>` : '';
  const colors = single ? '' : `<fieldset class="card-colors">
    <legend>Card color</legend>
    ${Object.entries(portalCardTints).map(([value, name]) => `<label class="card-color">
      <input class="visually-hidden" type="radio" name="cardTint" value="${value}"${value === (card?.tint ?? 'neutral') ? ' checked' : ''}>
      <span class="card-color-swatch" data-card-tint="${value}" aria-hidden="true"></span><span class="card-color-name">${name}</span>
    </label>`).join('')}
  </fieldset>`;
  const canMove = card && (dashboard || (card.type === 'music-favorites' && state.areas.includes(portal)));
  const destinations = canMove ? state.areas.filter(area => area !== portal) : [];
  const destination = destinations.length ? `<div class="card-move">
    <label>Move to<select name="cardDestination">
      <option value="">Choose an area…</option>
      ${destinations.map(area => `<option value="${esc(area.id)}">${esc(area.name)}</option>`).join('')}
    </select></label><button type="button" class="text-button" data-move-card disabled>Move card</button>
  </div>` : '';
  const canScheduleRoutine = card?.type === 'routine' && (standalone || state.areas.includes(portal));
  const routineNote = card?.type === 'routine' ? `<label class="card-routine-note">Routine note
    <textarea name="routineNote" rows="2" placeholder="Add a note…">${esc(card.note)}</textarea>
  </label>` : '';
  const schedule = canScheduleRoutine ? `<div data-routine-schedule>${editorDisclosure('On Dashboard',
    dashboardRoutineFields(portalId, card), dashboardRoutineLabel(dashboardRoutineSettings(portalId, card)))}</div>` : '';
  const canPin = card && !canScheduleRoutine && state.areas.includes(portal);
  const pinned = canPin && Boolean(dashboardCardPin(portalId, card.id));
  const pinHint = active => active ? 'Unpin from Dashboard' : 'Pin to Dashboard';
  const headingAction = canPin ? `<button type="button" class="card-settings-pin" data-card-dashboard-pin
    aria-label="Pin to Dashboard" aria-pressed="${pinned}">
    <span class="pin-icon" aria-hidden="true"></span>
    <span class="card-pin-hint" aria-hidden="true">${pinHint(pinned)}</span>
  </button>` : '';
  const secondaryAction = card && !pin ? `<button type="button" class="card-settings-remove" data-delete-card>Remove ${standalone ? 'routine' : 'card'}</button>` : '';
  const editsUpcoming = card?.type === 'upcoming';
  const upcoming = editsUpcoming ? upcomingFields(card.upcoming ?? defaultUpcomingSettings(portalId), portalId)
    : !card && choices.some(([type]) => type === 'upcoming')
      ? `<fieldset class="upcoming-config" data-upcoming-config hidden disabled>${upcomingFields(defaultUpcomingSettings(portalId), portalId, true)}</fieldset>`
      : '';
  const group = contents => contents ? `<div class="card-settings-group">${contents}</div>` : '';
  const photoAction = single ? '<button class="card-settings-action" type="button" data-edit-single-photo><span>Edit photo</span><span aria-hidden="true">›</span></button>' : '';
  const linkLayout = card?.type === 'links' ? linkLayoutField(card.linkLayout) : '';
  const readingAction = card?.type === 'reading' ? `<button class="card-settings-action" type="button" data-manage-readings>
    <span>${readingCopy[readingLocale(portalId)].manage}</span><span aria-hidden="true">›</span></button>` : '';
  const galleryLayout = card && isPhotoGallery(card) ? `<div class="gallery-card-settings">
    ${width}
    ${galleryIconField('galleryShape', 'Tile shape', galleryTileShapes, galleryTileShape(card))}
    ${galleryIconField('galleryThumbnailSize', 'Thumbnail size', galleryThumbnailSizes, card.galleryThumbnailSize ?? 'small')}
  </div>` : '';
  const linkIcon = card?.type === 'links' ? linkVisualFields(card.visual, false, 'Card icon') : '';
  const settingsFields = card
    ? group(photoAction + readingAction + upcoming + routineNote + schedule + linkLayout)
      + group(galleryLayout) + group((galleryLayout ? '' : width) + colors + linkIcon) + group(tabPicker + destination)
    : types + titleField + upcoming + width + colors + tabPicker;
  const markup = `<div class="card-editor-fields${card ? ' card-settings-fields' : ''}">
      ${settingsFields}
    </div>`;
  if (!card) {
    const editor = portalEditor('Add a card', markup, fields => {
      const type = fields.cardType.value;
      const owner = portalById(portalId);
      if (!owner || !choices.some(([key]) => key === type)) return false;
      if (type === 'photo') {
        const next = makePortalCard('photos', '');
        next.photoLayout = 'single';
        if (fields.cardTab) next.tabId = fields.cardTab.value;
        editProfileItem(portalId, next, undefined, photo => {
          const current = portalById(portalId);
          if (!current) return false;
          next.title = photo.title;
          next.items.push(photo);
          current.cards.push(next);
        });
        return false;
      }
      const title = fields.cardTitle.value.trim();
      const tint = fields.cardTint?.value;
      const next = makePortalCard(type, title);
      if (type === 'reading') next.readingPickId = '';
      if (supportsCardWidth(next) && fields.cardWidth) {
        if (!validCardWidth(next, fields.cardWidth.value)) return false;
        setCardWidth(next, fields.cardWidth.value);
      }
      if (type === 'upcoming') {
        next.upcoming = readUpcomingFields(fields);
        if (!next.upcoming) return false;
      }
      if (Object.hasOwn(portalCardTints, tint)) next.tint = tint;
      if (fields.cardTab) next.tabId = fields.cardTab.value;
      owner.cards.push(next);
    }, 'Add card');
    const picker = editor.querySelector('[name="cardType"]');
    const title = editor.querySelector('[name="cardTitle"]');
    const width = editor.querySelector('.card-width-field');
    const wide = width.querySelector('[value="wide"]');
    const swatches = editor.querySelector('.card-colors');
    const submit = dialog.querySelector('[type="submit"]');
    const filters = editor.querySelector('[data-upcoming-config]');
    const syncUpcomingSubmit = bindUpcomingFields(editor, submit, portalId, filters);
    picker.addEventListener('change', () => {
      const photo = picker.value === 'photo';
      const scheduling = picker.value === 'upcoming';
      title.closest('label').hidden = title.disabled = photo;
      const type = {type: picker.value};
      width.hidden = width.disabled = !supportsCardWidth(type);
      wide.closest('label').hidden = wide.disabled = !canSpanColumns(type);
      if (wide.disabled && wide.checked) width.querySelector('[value="full"]').checked = true;
      swatches.hidden = swatches.disabled = photo;
      if (filters) filters.hidden = filters.disabled = !scheduling;
      syncUpcomingSubmit();
      submit.textContent = photo ? 'Choose photo…' : 'Add card';
    });
    return;
  }
  const currentCard = () => portalById(portalId)?.cards.find(item => item.id === card.id);
  const pinSource = {areaId: portalId, cardId: card.id};
  const {editor, apply} = liveCardEditor('Card settings', markup, currentCard, {
    opener, pinSource, headingAction, secondaryAction,
  });
  editor.querySelector('[data-manage-readings]')?.addEventListener('click', () => {
    const current = currentCard();
    if (current) editReadingPool(portalId, current);
  });
  if (editsUpcoming) bindLiveUpcomingFields(editor, portalId, currentCard, apply);
  const widthNote = editor.querySelector('[data-card-width-note]');
  if (widthNote) {
    syncLiveCardWidthNote = () => {
      const panel = findCardSettingsOpener(opener)?.closest('.panel');
      const layout = cardGridLayouts.get(panel?.closest('.portal-masonry'));
      let message = '';
      if (layout && panel.dataset.cardWidth === 'half' && !panel.hasAttribute('data-card-half')) {
        message = 'Full width here. Half width takes effect when there’s more room.';
      } else if (layout?.columns === 2 && canSpanColumns(card) && panel.dataset.cardWidth !== 'half') {
        message = 'Full column and Both columns use the same width here.';
      }
      if (widthNote.textContent !== message) widthNote.textContent = message;
    };
    syncLiveCardWidthNote();
  }
  if (canScheduleRoutine) bindDashboardRoutineFields(editor, pinSource, apply);
  editor.querySelector('[data-edit-single-photo]')?.addEventListener('click', () => {
    const current = currentCard();
    if (current) editProfileItem(portalId, current, current.items[0]);
  });
  editor.querySelector('[name="routineNote"]')?.addEventListener('input', event => {
    if (!event.isComposing) apply({note: event.target.value.trim() || undefined});
  });
  function updateSetting({target}) {
    const current = currentCard();
    if (!current) return;
    const {name, value} = target;
    if (name === 'cardTint' && Object.hasOwn(portalCardTints, value)) apply({tint: value});
    else if (name === 'cardWidth' && validCardWidth(current, value)) apply({width: value, photoWidth: undefined});
    else if (name === 'galleryShape' && isPhotoGallery(current) && Object.hasOwn(galleryTileShapes, value)) apply({galleryShape: value});
    else if (name === 'galleryThumbnailSize' && isPhotoGallery(current) && Object.hasOwn(galleryThumbnailSizes, value)) apply({galleryThumbnailSize: value});
    else if (name === 'linkLayout' && current.type === 'links' && validLinkLayout(value)) apply({linkLayout: value});
    else if (name === 'cardTab' && portalCardTabs(portalById(portalId)).some(tab => tab.id === value)) apply({tabId: value});
  }
  for (const control of editor.querySelectorAll('[name="cardTint"], [name="cardTab"], [name="cardWidth"], [name="linkLayout"], [name="galleryShape"], [name="galleryThumbnailSize"]')) {
    control.addEventListener('change', updateSetting);
  }
  if (card.type === 'links') {
    const saveVisual = event => {
      if (!event.isComposing) apply({visual: readLinkVisual(editor.closest('form').elements, currentCard()?.visual)});
    };
    editor.querySelector('[name="linkIcon"]')?.addEventListener('input', saveVisual);
    editor.querySelector('[name="linkMedia"]')?.addEventListener('change', saveVisual);
  }
  const move = editor.querySelector('[data-move-card]');
  if (move && destinations.length) {
    const select = editor.querySelector('[name="cardDestination"]');
    select.addEventListener('change', () => { move.disabled = !select.value; });
    move.addEventListener('click', () => {
      const current = currentCard();
      const source = portalById(portalId);
      const target = state.areas.find(area => area.id === select.value && area !== source);
      if (!current || !target) return;
      if (dashboard) moveDashboardCard(current, target);
      else movePortalCard(current, source, target);
      save();
      dialog.close();
      render();
      const focus = pin
        ? [...document.querySelectorAll('.card-options')].find(button =>
          button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === pin.id)
        : document.querySelector('.portal-card-footer .portal-add-card');
      focus?.focus({preventScroll: true});
      if (!dashboard && storageOK) toast(`Moved to ${target.name}.`);
    });
  }
  dialog.querySelector('[data-card-dashboard-pin]')?.addEventListener('click', ({currentTarget: button}) => {
    const source = {areaId: portalId, cardId: card.id};
    if (!dashboardPinSource(source)) return;
    const currentPin = dashboardCardPin(source.areaId, source.cardId);
    const nextPinned = button.getAttribute('aria-pressed') !== 'true';
    if (nextPinned !== Boolean(currentPin)) apply({}, nextPinned ? {id: uid(), type: 'pinned', ...source} : null);
    button.setAttribute('aria-pressed', String(nextPinned));
    button.querySelector('.card-pin-hint').textContent = pinHint(nextPinned);
    if (pin && !nextPinned) dialog.close();
  });
  dialog.querySelector('[data-delete-card]')?.addEventListener('click', async () => {
    const owner = portalById(portalId);
    if (!owner?.cards.some(item => item.id === card.id)) return;
    const linked = portal.id === state.profile.areaId && card.type === 'photos' &&
      state.areas.some(area => area.cards.some(item => item.sharedPhotoId === card.id));
    const label = portalCardLabel(card);
    const message = card.sharedPhotoId ? `Remove “${label}” from this portal?`
      : linked ? `Remove “${label}”, its contents, and the linked cards in other portals?`
      : `Remove “${label}” and its contents?`;
    if (!await confirmHqAction(message)) return;
    if (Object.hasOwn(legacyCardTypes, card.id)) owner[card.id] = card.type === 'notes' ? '' : [];
    owner.cards = owner.cards.filter(item => item.id !== card.id);
    removeCardGridSlot(owner, portalId === DASHBOARD_PORTAL_ID ? dashboardGridCardId(card.id) : card.id);
    if (linked) for (const area of state.areas) area.cards = area.cards.filter(item => item.sharedPhotoId !== card.id);
    save();
    dialog.close();
    if (standalone) location.hash = DASHBOARD_PORTAL_ID;
    render();
  });
}

