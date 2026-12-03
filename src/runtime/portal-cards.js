import { hqCardOwners, hqPreviewPattern } from '../persistence/media-validation';
import { comparisonRenderers } from '../compat/rendering-mode';
import {
  checkInChoices,
  checkInMark,
  checkInSelection,
  checkInStreaks,
  isCheckInCard,
} from '../domain/check-ins';
import { actionDate, actionDone, actionOccurs } from './action-schedule.js';
import { confirmHqAction, toast } from './browser-feedback.js';
import {
  day,
  dialog,
  esc,
  restoreListPosition,
  safeURL,
  save,
  setEditorSubmit,
  state,
  storageOK,
} from './app.js';
import { uid } from '../domain/id';
import { edit } from './editor-routing.js';
import { quickLaunchRows } from './task-view.js';
import { render } from './page-render.js';
import {
  findReactCardSettingsOpener,
  reactCardSettingsOpeners,
  reactHeaderCardTypes,
} from './card-controls.js';
import { commitPortalCardCreation } from './card-creation.js';
import {
  cardGridAttributes,
  cardGridGripMarkup,
  cardGridItemAttributes,
  cardGridLayouts,
  gridSelector,
  removeCardGridSlot,
  retainCardGridIntent,
  validCardGridSlots,
} from './card-layout.js';
import {
  bindDashboardRoutineFields,
  dashboardCardPin,
  dashboardGridCardId,
  dashboardPinSource,
  dashboardRoutineAttributes,
  dashboardRoutineFields,
  dashboardRoutineLabel,
  dashboardRoutineSettings,
  moveDashboardCard,
  validDashboardRoutine,
  validRoutineTime,
} from './dashboard.js';
import {
  linkVisualFields,
  linkVisualMarkup,
  readLinkVisual,
  validLinkLayout,
  validLinkVisual,
} from './link-visuals.js';
import { migrateHqMedia } from './media.js';
import { renderMusicFavorites, validMusicFavorite } from './music.js';
import { nycValidDate } from './nyc-schedules.js';
import { addObsidianReferences, safePortalLink } from './obsidian-references.js';
import {
  RELATIONSHIPS_ID,
  isPeopleDirectoryRoute,
  isPersonPortal,
  personFromURL,
  renderPeopleDirectory,
} from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  activePortalTab,
  initializeActingTabs,
  portalCardTabs,
  portalTabURL,
  renderPortalTabs,
  tabForCard,
  visiblePortalCards,
} from './portal-tabs.js';
import {
  arrangeProfileCards,
  galleryFrames,
  galleryHasSinglePreview,
  gallerySettingsPreview,
  galleryThumbnailSizes,
  galleryTileShapes,
  personalPhotoPortal,
  photoGalleryWidth,
  profileItemName,
  renderGalleryCard,
  separatePhotoGalleries,
  validLegacyPhotoFrame,
  validPhotoCropPosition,
} from './profile.js';
import { routineBodyMarkup } from './routine-card.js';
import {
  editReadingPool,
  readingCopy,
  readingLocale,
  renderReadingCard,
  spanishReadings,
  validReadingItem,
} from './spanish-reading.js';
import { taskBodyMarkup } from './task-card.js';
import { validTaskItem } from './task-dates.js';
import { upcomingBodyMarkup } from './upcoming-view.js';
import {
  bindLiveUpcomingFields,
  bindUpcomingFields,
  defaultUpcomingSettings,
  readUpcomingFields,
  upcomingFields,
  validUpcomingSettings,
} from './upcoming.js';
export const PROFILE_ROUTE = '#profile';
/** @type {typeof import('../compat/runtime-contracts').DASHBOARD_PORTAL_ID} */
export const DASHBOARD_PORTAL_ID = '#home';
export const commonPortalCardTypes = ['tasks', 'links', 'notes', 'photos', 'upcoming'];
export const portalCardTints = {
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
export const portalTypes = {
  tasks: 'Task list',
  links: 'Links',
  routine: 'Routine',
  notes: 'Note',
  reading: 'Reading rotation',
  photos: 'Gallery',
  upcoming: 'Upcoming',
  'music-favorites': 'Favorites',
};
export let legacyNoteCardTypes;
export const legacyCardTypes = {
  routine: 'routine',
  tasks: 'tasks',
  links: 'links',
  notes: 'notes',
};
export const cardWidths = {
  half: 'Half',
  full: 'Full',
};
export function supportsCardWidth(card) {
  return ['notes', 'tasks', 'routine', 'links', 'photos', 'reading', 'check-ins'].includes(
    card.type,
  );
}
export function supportsCompactCard(card) {
  return card?.type === 'notes' || card?.type === 'links' || card?.type === 'photos';
}
export function canSpanColumns(card) {
  return card.type === 'photos' || card.type === 'reading';
}
export function validCardWidth(card, width) {
  return (
    supportsCardWidth(card) &&
    (Object.hasOwn(cardWidths, width) || (width === 'wide' && canSpanColumns(card)))
  );
}
export function portalCardWidth(card) {
  return card.width ?? 'full';
}
export function halfCardAttributes(card) {
  return portalCardWidth(card) === 'half'
    ? ` data-card-width="half" data-half-card-type="${esc(card.type)}"`
    : '';
}
export function cardChoice(name, value, label, checked, icon = '', hidden = false) {
  return `<label class="card-icon-option"${hidden ? ' hidden' : ''}>
    <input class="visually-hidden" type="radio" name="${name}" value="${value}" aria-label="${label}"${checked ? ' checked' : ''}${hidden ? ' disabled' : ''}>
    ${icon}<span class="card-choice-label">${label}</span>
  </label>`;
}
export function cardWidthField(card, hidden = false, offerWide = canSpanColumns(card)) {
  const options = offerWide
    ? {
        ...cardWidths,
        wide: 'Wide',
      }
    : cardWidths;
  const hideWide = !canSpanColumns(card);
  return `<fieldset class="card-width-field card-icon-field"${hidden ? ' hidden disabled' : ''}>
    <legend>Width</legend>
    <div class="card-icon-options">
      ${Object.entries(options)
        .map(([width, label]) =>
          cardChoice(
            'cardWidth',
            width,
            label,
            portalCardWidth(card) === width,
            `<span class="card-width-icon" data-width-icon="${width}" aria-hidden="true"></span>`,
            width === 'wide' && hideWide,
          ),
        )
        .join('')}
    </div>
    <p class="quiet-message" data-card-width-note role="status"></p>
  </fieldset>`;
}
export function cardChoiceField(name, legend, options, selected, iconFor = () => '') {
  return `<fieldset class="card-icon-field">
    <legend>${legend}</legend>
    <div class="card-icon-options">
      ${Object.entries(options)
        .map(([value, label]) => cardChoice(name, value, label, value === selected, iconFor(value)))
        .join('')}
    </div>
  </fieldset>`;
}
/** @type {typeof import('../compat/runtime-contracts').portalCardLabel} */
export function portalCardLabel(card) {
  return (
    card.title.trim() || (isCheckInCard(card) ? 'Check-ins' : portalTypes[card.type]) || 'Card'
  );
}
export function makePortalCard(type, title, items = []) {
  return {
    id: uid(),
    type,
    title,
    items,
    ...(type === 'photos'
      ? {
          galleryFrame: 'auto',
        }
      : {}),
  };
}
export function basePortalCards(area) {
  const cards = [
    {
      id: 'routine',
      type: 'routine',
      title: 'Daily routine',
    },
    {
      id: 'tasks',
      type: 'tasks',
      title: 'Next actions',
    },
    {
      id: 'links',
      type: 'links',
      title: 'Quick launch',
    },
    {
      id: 'notes',
      type: 'notes',
      title: 'A note to yourself',
    },
  ];
  if (area.id === 'spanish')
    cards.unshift({
      id: 'reading',
      type: 'reading',
      title: 'Para leer',
      items: spanishReadings.map((reading) => {
        const [kind, title, source, minutes, url] = reading;
        return {
          id: uid(),
          kind,
          title,
          source,
          minutes,
          url,
        };
      }),
    });
  if (area.id === 'acting') {
    const training = [
      'Record a short baseline for “To be, or not to be”',
      'Pick one scene to bring to the next coaching session',
    ];
    const trainingItems = area.tasks.filter((task) => training.includes(task.text));
    const references = area.links.filter(
      (link) => link.url === 'https://www.folger.edu/explore/shakespeares-works/hamlet/read/3/1/',
    );
    const resources = area.links.filter((link) =>
      ['SAG-AFTRA Foundation', 'SAG-AFTRA Production Center'].includes(link.name),
    );
    area.tasks = area.tasks.filter((task) => !trainingItems.includes(task));
    area.links = area.links.filter(
      (link) => !references.includes(link) && !resources.includes(link),
    );
    cards.find((card) => card.id === 'tasks').title = 'Auditions & career';
    cards.find((card) => card.id === 'links').title = 'Casting profiles';
    cards.find((card) => card.id === 'notes').title = 'Scene notes';
    cards.splice(
      0,
      cards.length,
      cards[2],
      cards[1],
      makePortalCard('tasks', 'Training', trainingItems),
      cards[0],
      makePortalCard('links', 'Scene references', references),
      makePortalCard('links', 'Worth revisiting', resources),
      cards[3],
    );
  }
  return cards;
}
export function initializePortalCards(data) {
  data.dashboard ??= {
    cards: [],
  };
  for (const area of data.areas) {
    if (area.cards === undefined) {
      area.cards = basePortalCards(area);
      const reading = area.cards.find((card) => card.id === 'reading');
      if (reading) reading.offset = data.spanishReadingOffset ?? 0;
    }
  }
  if (!data.profile) {
    data.profile = {
      cards: [
        {
          ...makePortalCard('notes', 'Fit notes'),
          note: [
            'Levi’s 505 · black\nTagged 34 × 36. Actual inseam about 35″.',
            'Ben Sherman Harrington\nLarge · dark navy',
            'David Taylor grid-knit crewneck\nLarge · 23″ pit to pit · 27¾″ long',
          ].join('\n\n'),
        },
        makePortalCard('notes', 'Lately'),
      ],
    };
  }
  initializeActingTabs(data);
  migrateHqMedia(data);
  separatePhotoGalleries(data);
  arrangeProfileCards(data.profile);
  addObsidianReferences(data);
  return data;
}
export function migrateLegacyNoteCards(data) {
  let changed = false;
  for (const owner of hqCardOwners(data))
    for (const card of owner.cards ?? []) {
      if (!legacyNoteCardTypes.has(card.type)) continue;
      const sections = card.items.map((item) =>
        [[item.date, item.title].filter(Boolean).join(' · '), item.detail]
          .filter(Boolean)
          .join('\n'),
      );
      card.note = [card.note, ...sections].filter(Boolean).join('\n\n');
      card.type = 'notes';
      card.items = [];
      changed = true;
    }
  return changed;
}
/** @type {typeof import('../compat/runtime-contracts').portalById} */
export function portalById(id) {
  if (id === DASHBOARD_PORTAL_ID) return state.dashboard;
  if (id === PINBOARD_ROUTE) return state.pinboard;
  return personFromURL(id) ?? state.areas.find((area) => area.id === id);
}
/** @type {typeof import('../compat/runtime-contracts').portalCardItems} */
export function portalCardItems(portal, card, data = state) {
  if (!portal || !card) return undefined;
  if (card.sharedPhotoId)
    return personalPhotoPortal(data)?.cards.find(
      (item) => item.type === 'photos' && item.id === card.sharedPhotoId,
    )?.items;
  return Object.hasOwn(legacyCardTypes, card.id) ? portal[card.id] : card.items;
}
export function validPortalCards(cards, profile = false) {
  if (cards === undefined) return !profile;
  if (!Array.isArray(cards)) return false;
  const ids = new Set();
  const isText = (object, key) => typeof object[key] === 'string';
  for (const card of cards) {
    if (
      !card ||
      !isText(card, 'id') ||
      ids.has(card.id) ||
      !isText(card, 'title') ||
      (!Object.hasOwn(portalTypes, card.type) && !legacyNoteCardTypes.has(card.type))
    )
      return false;
    ids.add(card.id);
    if (
      card.type === 'links' &&
      (!validLinkVisual(card.visual) || !validLinkLayout(card.linkLayout))
    )
      return false;
    if (card.tabId !== undefined && typeof card.tabId !== 'string') return false;
    if (
      card.dashboardRoutine !== undefined &&
      (card.type !== 'routine' || !validDashboardRoutine(card.dashboardRoutine))
    )
      return false;
    if (card.type === 'routine' && card.note !== undefined && typeof card.note !== 'string')
      return false;
    if (
      card.routineResetAt !== undefined &&
      (card.type !== 'routine' || !validRoutineTime(card.routineResetAt))
    )
      return false;
    if (
      card.legacyRoutineId !== undefined &&
      (card.type !== 'routine' || !isText(card, 'legacyRoutineId'))
    )
      return false;
    if (
      card.upcoming !== undefined &&
      (card.type !== 'upcoming' || !validUpcomingSettings(card.upcoming))
    )
      return false;
    if (
      card.tint !== undefined &&
      (typeof card.tint !== 'string' || !Object.hasOwn(portalCardTints, card.tint))
    )
      return false;
    if (
      card.appearance !== undefined &&
      !(card.appearance === 'compact' && supportsCompactCard(card)) &&
      !(card.appearance === 'fill' && card.type === 'photos')
    )
      return false;
    if (card.photoUse !== undefined && (card.type !== 'photos' || card.photoUse !== 'headshots'))
      return false;
    // Startup and backup restore validate legacy Photo cards before normalizing them.
    if (
      card.photoLayout !== undefined &&
      (card.type !== 'photos' ||
        card.photoLayout !== 'single' ||
        card.sharedPhotoId !== undefined ||
        card.items?.length !== 1 ||
        !(card.items[0]?.image || card.items[0]?.mediaId))
    )
      return false;
    if (
      card.photoWidth !== undefined &&
      (card.photoLayout !== 'single' ||
        typeof card.photoWidth !== 'string' ||
        !Object.hasOwn(cardWidths, card.photoWidth))
    )
      return false;
    if (
      card.galleryShape !== undefined &&
      (card.type !== 'photos' || !Object.hasOwn(galleryTileShapes, card.galleryShape))
    )
      return false;
    if (
      card.galleryFrame !== undefined &&
      (card.type !== 'photos' || !Object.hasOwn(galleryFrames, card.galleryFrame))
    )
      return false;
    if (
      card.galleryThumbnailSize !== undefined &&
      (card.type !== 'photos' || !Object.hasOwn(galleryThumbnailSizes, card.galleryThumbnailSize))
    )
      return false;
    if (
      card.galleryStrip !== undefined &&
      (card.type !== 'photos' || typeof card.galleryStrip !== 'boolean')
    )
      return false;
    if (
      card.readingPickId !== undefined &&
      (card.type !== 'reading' || !isText(card, 'readingPickId'))
    )
      return false;
    if (
      card.width !== undefined &&
      (typeof card.width !== 'string' || !validCardWidth(card, card.width))
    )
      return false;
    if (
      card.sharedPhotoId !== undefined &&
      (profile ||
        card.type !== 'photos' ||
        typeof card.sharedPhotoId !== 'string' ||
        !card.sharedPhotoId)
    )
      return false;
    if (Object.hasOwn(legacyCardTypes, card.id)) {
      if (profile || card.type !== legacyCardTypes[card.id]) return false;
      continue;
    }
    if (!Array.isArray(card.items) || (card.note !== undefined && typeof card.note !== 'string'))
      return false;
    if (card.offset !== undefined && (!Number.isSafeInteger(card.offset) || card.offset < 0))
      return false;
    const itemIds = new Set();
    for (const item of card.items) {
      if (!item || !isText(item, 'id') || itemIds.has(item.id)) return false;
      itemIds.add(item.id);
      if ((card.type === 'routine' || card.type === 'tasks') && !validTaskItem(item)) return false;
      if (
        card.type === 'links' &&
        (!isText(item, 'name') || !safePortalLink(item.url) || !validLinkVisual(item.visual))
      )
        return false;
      if (card.type === 'reading' && !validReadingItem(item)) return false;
      if (
        ['facts', 'moments', 'photos'].includes(card.type) &&
        (!isText(item, 'title') || !isText(item, 'detail'))
      )
        return false;
      if (card.type === 'moments' && !nycValidDate(item.date)) return false;
      if (card.type === 'music-favorites' && !validMusicFavorite(item)) return false;
      if (
        card.type === 'photos' &&
        ((item.image !== undefined &&
          (!isText(item, 'image') || (item.image && !hqPreviewPattern.test(item.image)))) ||
          (item.mediaId !== undefined && (!isText(item, 'mediaId') || !item.mediaId)) ||
          !isText(item, 'url') ||
          (item.url && !safeURL(item.url)))
      )
        return false;
      if (
        item.galleryCrop !== undefined &&
        (card.type !== 'photos' || !validPhotoCropPosition(item.galleryCrop))
      )
        return false;
      if (
        item.singleCrop !== undefined &&
        (card.type !== 'photos' || !validPhotoCropPosition(item.singleCrop))
      )
        return false;
      if (
        item.photoFrame !== undefined &&
        (card.type !== 'photos' || !validLegacyPhotoFrame(item.photoFrame))
      )
        return false;
    }
  }
  return true;
}
export function validDashboardPortal(portal) {
  if (portal === undefined) return true;
  if (
    !Array.isArray(portal?.cards) ||
    !validCardGridSlots(portal.slots) ||
    (portal.upcoming !== undefined && !validUpcomingSettings(portal.upcoming)) ||
    !portal.cards.every(
      (card) =>
        card &&
        typeof card.id === 'string' &&
        (card.dashboardColumn === undefined || ['left', 'right'].includes(card.dashboardColumn)),
    )
  )
    return false;
  const cards = portal.cards.filter((card) => card.type !== 'pinned');
  const pins = portal.cards.filter((card) => card.type === 'pinned');
  return (
    validPortalCards(cards, true) &&
    cards.every(
      (card) => commonPortalCardTypes.includes(card.type) || card.type === 'music-favorites',
    ) &&
    pins.every(
      (pin) =>
        typeof pin.areaId === 'string' &&
        pin.areaId &&
        typeof pin.cardId === 'string' &&
        pin.cardId,
    ) &&
    new Set(portal.cards.map((card) => card.id)).size === portal.cards.length &&
    new Set(pins.map((pin) => JSON.stringify([pin.areaId, pin.cardId]))).size === pins.length
  );
}
export function portalCardOptions(card) {
  return `<button type="button" class="portal-icon-button card-options" data-edit="card-settings"
    data-card="${esc(card.id)}" aria-label="Options for ${esc(portalCardLabel(card))}" title="Card options"><span aria-hidden="true">⋯</span></button>`;
}
export function portalCardTitle(card, portalId) {
  const empty = !card.title.trim();
  return `<h2 class="inline-card-heading"${empty ? ' role="presentation"' : ` aria-label="${esc(card.title)}"`}>
    ${card.type === 'links' ? linkVisualMarkup(card.visual) : ''}<span class="inline-card-title"
      data-title-portal="${esc(portalId)}" data-title-card="${esc(card.id)}"${empty ? ' data-empty' : ''}>
      <button type="button" class="inline-card-title-text" data-edit-card-title
        aria-label="${empty ? 'Add card title' : `Rename ${esc(card.title)}`}">${empty ? 'Add title…' : esc(card.title)}</button>
      <textarea class="inline-card-title-input inline-text-edit" aria-label="Card title"
        rows="1" maxlength="250" placeholder="Add title…" hidden></textarea>
    </span>
  </h2>`;
}
export let cardTitleEdit;
export function cardAtTitle(editor) {
  const { titlePortal, titleCard } = editor.dataset;
  return portalById(titlePortal)?.cards.find((card) => card.id === titleCard);
}
/** @type {typeof import('../compat/runtime-contracts').finishCardTitleEdit} */
export function finishCardTitleEdit({
  cancel = false,
  restoreFocus = false,
  rendering = false,
} = {}) {
  window.hqBridge?.finishTitleEdit({
    cancel,
    restoreFocus,
    rendering,
  });
  if (!cardTitleEdit) return;
  const { editor, input, button, original, restoreId } = cardTitleEdit;
  cardTitleEdit = undefined;
  const card = cardAtTitle(editor);
  const value = input.value.replace(/[\r\n]+/g, ' ').trim();
  const changed =
    !cancel && restoreId === state.restoreId && card && value !== original && value !== card.title;
  if (changed) {
    card.title = value;
    save();
  }
  if (rendering) return;
  input.hidden = true;
  editor.removeAttribute('data-editing');
  if (changed) {
    const { titlePortal, titleCard } = editor.dataset;
    for (const title of document.querySelectorAll('[data-title-card]')) {
      if (title.dataset.titlePortal !== titlePortal || title.dataset.titleCard !== titleCard)
        continue;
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
      panel.classList.toggle(
        'untitled-note',
        card.type === 'notes' && !isCheckInCard(card) && !value,
      );
      panel.querySelector('.card-options')?.setAttribute('aria-label', `Options for ${name}`);
      panel
        .querySelector('[data-inline-note]:not(.routine-note)')
        ?.setAttribute('aria-label', name);
      panel
        .querySelector('[data-edit="dashboard-routine"]')
        ?.setAttribute('aria-label', `Dashboard schedule for ${name}`);
      const addItem = panel.querySelector('[data-card-item-label]');
      if (addItem)
        addItem.setAttribute('aria-label', `Add ${addItem.dataset.cardItemLabel} to ${name}`);
    }
  }
  if (restoreFocus)
    button.focus({
      preventScroll: true,
    });
}
export function portalCardHead(card, portalId, actions = '', origin = '', metadata = '', pin) {
  const title = portalCardTitle(card, portalId);
  const react = reactHeaderCardTypes.has(card.type)
    ? ` data-react-header data-owner="${esc(portalId)}" data-card="${esc(card.id)}"${pin ? ` data-pin="${esc(pin.id)}"` : ''}`
    : '';
  return `<div class="panel-head portal-card-head"${react}>
    ${origin || metadata ? `<div class="portal-card-heading">${title}${origin}${metadata}</div>` : title}
    <div class="portal-card-actions">${actions}${portalCardOptions(card)}</div>
  </div>`;
}
export function portalCardTint(card) {
  return card.tint && card.tint !== 'neutral' ? ` data-card-tint="${esc(card.tint)}"` : '';
}
export function portalCardAddButton(card, action, label) {
  return `<button type="button" class="add card-add-item" data-edit="${action}" data-card="${esc(card.id)}"
    data-card-item-label="${esc(label)}" aria-label="Add ${esc(label)} to ${esc(portalCardLabel(card))}" aria-haspopup="dialog">
    <span>Add ${esc(label)}…</span><span class="card-add-plus" aria-hidden="true">+</span>
  </button>`;
}

// Shared by both header renderers; recurrence and completion stay in their domain helpers.
export function taskCardProgress(portal, portalId, card) {
  if (isPersonPortal(portal)) return '';
  const items = portalCardItems(portal, card);
  const date = actionDate('area-task', portalId, card.id);
  const available = items.filter((item) => actionOccurs(item, 'area-task', date));
  return available.length
    ? `${available.filter((item) => actionDone(item, 'area-task', portalId, card.id, date)).length}/${available.length} complete`
    : '';
}
function renderCheckInCard(card) {
  const rows = checkInStreaks(state.dailyInputs, state.dayHistory, card.checkInIds ?? [], day());
  if (!rows.length)
    return checkInChoices(state.dailyInputs).length
      ? `<button type="button" class="text-button check-in-empty-action" aria-haspopup="dialog" data-edit="card-settings" data-card="${esc(card.id)}">Choose check-ins</button>`
      : '<button type="button" class="text-button check-in-empty-action" aria-haspopup="dialog" data-open-daily-history="check-in-setup">Set up a check-in</button>';
  const list = rows
    .map(
      ({ id, name, days, recent }) =>
        `<li data-check-in-streak="${esc(id)}"><div class="check-in-streak-heading">
      <span>${esc(name)}</span>
      <strong>${days} ${days === 1 ? 'day' : 'days'}</strong>
    </div><ol class="check-in-recent" aria-label="${esc(name)}, last seven days">
      ${recent
        .map(
          ({ date, state, label, weekday }) => `<li>
        <button type="button" aria-haspopup="dialog" aria-label="${esc(name)}, ${esc(label)}" title="${esc(label)}"
          data-open-daily-history="check-in" data-check-in-date="${date}" data-check-in-id="${esc(id)}">
          <span class="check-in-weekday" aria-hidden="true">${weekday}</span>
          <time datetime="${date}" data-check-in-day="${state}" aria-hidden="true">${checkInMark[state]}</time>
        </button></li>`,
        )
        .join('')}
    </ol></li>`,
    )
    .join('');
  return `<ul class="check-in-streaks">${list}</ul>`;
}
export function portalCardMarkup(portal, portalId, card, pin, time, placement, context = {}) {
  const items = portalCardItems(portal, card);
  const cardId = esc(card.id);
  const person = isPersonPortal(portal);
  const checkIns = isCheckInCard(card);
  const compact = card.appearance === 'compact';
  const fill = compact && card.type === 'photos' && galleryHasSinglePreview(items);
  const halfWidth = halfCardAttributes(card);
  const reorder = cardGridItemAttributes(placement?.id ?? card.id, placement?.column);
  const origin = pin
    ? `<a class="dashboard-card-origin" href="${portalTabURL(portalId, tabForCard(portal, card)?.id)}" data-no-reorder>${esc(portal.name)} <span aria-hidden="true">›</span></a>`
    : '';
  const head = (actions = '', metadata = '') =>
    portalCardHead(card, portalId, actions, origin, metadata, pin);
  const taskDrop =
    card.type === 'tasks' &&
    !pin &&
    !person &&
    portalId !== PROFILE_ROUTE &&
    portalId !== DASHBOARD_PORTAL_ID;
  let body;
  if (card.type === 'tasks') {
    const progressText = taskCardProgress(portal, portalId, card);
    const progress = progressText ? `<small>${esc(progressText)}</small>` : '';
    body = head('', progress) + taskBodyMarkup(portalId, card, taskDrop);
  } else if (card.type === 'routine') {
    body = head() + routineBodyMarkup(portalId, card);
  } else if (card.type === 'links') {
    body = `${head()}<div data-react-card="links" data-react-links data-owner="${esc(portalId)}" data-card="${cardId}" style="display: contents">
      ${quickLaunchRows(portalId, items, card.id, card.linkLayout)}
      ${!compact || !items.length ? portalCardAddButton(card, 'link', 'link') : ''}</div>`;
  } else if (checkIns) {
    body =
      head() + `<div data-check-in-body style="display: contents">${renderCheckInCard(card)}</div>`;
  } else if (card.type === 'notes') {
    const note = card.id === 'notes' ? portal.notes : card.note;
    body = `${head()}<div data-react-card="notes" data-react-note data-owner="${esc(portalId)}" data-card="${cardId}" style="display: contents"><textarea class="portal-note inline-text-edit" rows="${compact ? 1 : 3}"
      data-inline-note="${esc(portalId)}" data-card="${cardId}" aria-label="${esc(portalCardLabel(card))}" placeholder="Add a note…">
${esc(note)}</textarea></div>`;
  } else if (card.type === 'music-favorites') {
    body = `${head()}<div data-music-favorites-body data-owner="${esc(portalId)}" data-card="${cardId}" style="display: contents">${renderMusicFavorites(card, portalId)}</div>`;
  } else if (card.type === 'reading') {
    body = renderReadingCard(portalId, card, head);
  } else if (card.type === 'upcoming') {
    const viewKey = JSON.stringify([portalId, placement?.id ?? card.id]);
    body =
      (context.fixedUpcoming ? '' : head()) +
      upcomingBodyMarkup(portalId, card, {
        now: context.now,
        hideFocused: Boolean(context.hideFocused),
        currentDailyOnly: Boolean(context.currentDailyOnly),
        viewKey,
        fixed: Boolean(context.fixedUpcoming),
      });
  } else {
    body = renderGalleryCard(portalId, card, items, head);
  }
  const wideGallery = card.type === 'photos' && photoGalleryWidth(portalId, card) === 'wide';
  const legacyReading = card.type === 'reading' && portalId === 'spanish' && card.id === 'reading';
  const reading = card.type === 'reading';
  const wide =
    wideGallery || (reading && (card.width ?? (legacyReading ? 'wide' : 'full')) === 'wide');
  const untitledNote = card.type === 'notes' && !checkIns && !card.title.trim();
  const style = checkIns
    ? ' check-ins-card'
    : reading
      ? ' reading-rotation'
      : untitledNote
        ? ' untitled-note'
        : card.type === 'upcoming'
          ? ' upcoming-card'
          : '';
  const dropAttributes = taskDrop
    ? ` data-task-drop-area="${esc(portalId)}" data-task-drop-card="${cardId}"`
    : '';
  const availability =
    pin && card.type === 'routine' ? dashboardRoutineAttributes(portalId, card, time) : '';
  const readingAttributes =
    reading && readingLocale(portalId) === 'es'
      ? ` lang="es-AR"${legacyReading && card.tint === undefined ? ' data-reading-default-tint' : ''}`
      : '';
  const appearance = fill ? ' data-gallery-fill' : compact ? ' data-card-compact' : '';
  return `<section class="panel${style}"${portalCardTint(card)}${halfWidth}${wide ? ' data-card-wide' : ''}${appearance} ${reorder}${pin ? ` data-dashboard-pin="${esc(pin.id)}"` : ''}${dropAttributes}${availability}${readingAttributes}>
    ${cardGridGripMarkup()}
    ${body}
  </section>`;
}
export function areaPageActions() {
  return `<button type="button" class="portal-icon-button area-options" data-edit="area" aria-label="Portal details" title="Portal details" aria-haspopup="dialog">
    <span aria-hidden="true">⋯</span></button>`;
}
export function renderPortal(portal, id) {
  if (id === PINBOARD_ROUTE) return renderPortalCardGrid(portal, id, portal.cards);
  const people = id === RELATIONSHIPS_ID && isPeopleDirectoryRoute();
  return (
    renderPortalTabs(portal, id) +
    (people
      ? renderPeopleDirectory(portal)
      : renderPortalCardGrid(portal, id, visiblePortalCards(portal)))
  );
}
export function renderPortalCardGrid(portal, id, cards) {
  const pinboard = id === PINBOARD_ROUTE;
  return `<div class="portal-grid${pinboard ? ' pinboard-grid' : ''}" ${cardGridAttributes(id)}>${cards.map((card) => portalCardMarkup(portal, id, card)).join('')}</div>
  ${renderAddCardTile()}`;
}
export function renderAddCardTile(action = 'new-card', label = 'Add card', id = '') {
  return `<div class="portal-card-footer">
    <button type="button" class="panel portal-add-card"${id ? ` id="${esc(id)}"` : ''} data-edit="${action}"
      aria-haspopup="dialog"><span aria-hidden="true">+</span> ${esc(label)}</button>
  </div>`;
}
export let finishLiveCardSettings;
export let syncLiveCardWidthNote;
export function portalEditor(
  title,
  markup,
  submit,
  label = 'Save changes',
  { headingAction = '', secondaryAction = '', liveSettings = false } = {},
) {
  finishLiveCardSettings?.();
  window.hqBridge?.closeCardSettingsView();
  window.hqBridge?.closeRoutineScheduleView();
  window.hqBridge?.closeUpcomingFilterView();
  window.hqBridge?.closeActionDetailsView();
  window.hqBridge?.closeFocusEditorView();
  window.hqBridge?.closeFocusDialogView();
  window.hqBridge?.closeCardCreationView();
  window.hqBridge?.closeLinkEditorView();
  window.hqBridge?.closeNycEditorView();
  window.hqBridge?.closeReadingDialogView();
  window.hqBridge?.closeGalleryDialogView();
  window.hqBridge?.closeMediaLibraryView();
  window.hqBridge?.closeAvatarEditorView();
  window.hqBridge?.closeFavoritePlacementView();
  window.hqBridge?.closePersonEditorView();
  window.hqBridge?.closeAreaEditorView();
  window.hqBridge?.closeAreaOrganizerView();
  window.hqBridge?.closeNycCategoryView();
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
  document.querySelector('#cancel').textContent = liveSettings
    ? 'Done'
    : submit
      ? 'Cancel'
      : 'Close';
  setEditorSubmit(submit);
  if (!dialog.open) dialog.showModal();
  else editor.querySelector('input, button, select, textarea')?.focus();
  return editor;
}
export function sameCardSetting(a, b) {
  return (
    a === b ||
    (a &&
      b &&
      typeof a === 'object' &&
      typeof b === 'object' &&
      JSON.stringify(a) === JSON.stringify(b))
  );
}
export function findCardSettingsOpener(opener) {
  if (opener && reactCardSettingsOpeners.has(opener)) return findReactCardSettingsOpener(opener);
  if (!opener || opener.isConnected) return opener;
  const pin = opener.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
  return [...document.querySelectorAll('button[data-edit]')].find(
    (button) =>
      button.dataset.edit === opener.dataset.edit &&
      button.dataset.card === opener.dataset.card &&
      button.dataset.id === opener.dataset.id &&
      button.id === opener.id &&
      button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === pin,
  );
}
export function liveCardEditor(
  title,
  markup,
  currentOwner,
  { opener, pinSource, ...actions } = {},
) {
  const restoreId = state.restoreId;
  const fields = new Map();
  let pinChange;
  const currentOwnerForSession = () => (state.restoreId === restoreId ? currentOwner() : undefined);
  const currentPin = () => dashboardCardPin(pinSource.areaId, pinSource.cardId) ?? null;
  const writePin = (next) => {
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
  const editor = portalEditor(title, markup, null, '', {
    ...actions,
    liveSettings: true,
  });
  document.querySelector('#edit-title').focus({
    preventScroll: true,
  });
  const finish = () => {
    finishLiveCardSettings = undefined;
    syncLiveCardWidthNote = undefined;
    delete dialog.dataset.liveCardSettings;
    window.hqBridge?.closeCardSettingsView();
    window.hqBridge?.closeRoutineScheduleView();
    window.hqBridge?.closeUpcomingFilterView();
    if (!dialog.open && opener) {
      (
        findCardSettingsOpener(opener) ??
        document.querySelector('.portal-card-footer .portal-add-card')
      )?.focus({
        preventScroll: true,
      });
    }
    const changes = [...fields].filter(
      ([, change]) => !sameCardSetting(change.before, change.after),
    );
    const changedPin = pinChange && !sameCardSetting(pinChange.before?.id, pinChange.after?.id);
    if ((!changes.length && !changedPin) || !storageOK || !currentOwnerForSession()) return;
    toast('Card settings updated.', () => {
      const owner = currentOwnerForSession();
      if (!owner) return toast('Card settings are unavailable.');
      if (
        changes.some(([key, change]) => !sameCardSetting(owner[key], change.after)) ||
        (changedPin && currentPin()?.id !== pinChange.after?.id)
      ) {
        return toast('Card settings have changed since then.');
      }
      for (const [key, { before }] of changes) write(owner, key, before);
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
      const entry = fields.get(key) ?? {
        before: owner[key],
      };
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
        pinChange = {
          before,
          index,
          previousId: pins[index - 1]?.id,
          nextId: pins[index + 1]?.id,
        };
      }
      pinChange.after = pin && pinChange.before ? pinChange.before : pin;
      writePin(pinChange.after);
      changed = true;
    }
    if (changed) refresh();
  };
  return {
    editor,
    apply,
    isCurrent: () => finishLiveCardSettings === finish,
  };
}
export let pressedCardSettingsBackdrop;
export function onCardSettingsBackdrop(event) {
  if (!dialog.dataset.liveCardSettings || event.target !== dialog) return false;
  const { left, top, right, bottom } = dialog.getBoundingClientRect();
  return (
    event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom
  );
}
export function editorDisclosure(label, content, summary = '') {
  return `<details class="editor-disclosure">
    <summary>${esc(label)}${summary ? `<span class="editor-disclosure-value">${esc(summary)}</span>` : ''}</summary>
    <div class="editor-disclosure-body">${content}</div>
  </details>`;
}
export function optionalField(label, name, value = '', type = 'text') {
  return `<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" maxlength="500"></label>`;
}
export function portalCardChoices(portal, portalId) {
  const person = isPersonPortal(portal);
  const pinboard = portalId === PINBOARD_ROUTE;
  const types = [...commonPortalCardTypes, 'check-ins'];
  if (state.areas.includes(portal)) types.push('routine', 'reading');
  if (pinboard) types.unshift(types.splice(types.indexOf('notes'), 1)[0]);
  return types.map((type) => {
    const name =
      type === 'check-ins'
        ? 'Check-ins'
        : type === 'tasks' && (person || pinboard)
          ? 'Reminders'
          : portalTypes[type];
    return [type, name];
  });
}
export function movePortalCard(card, source, target) {
  const oldId = card.id;
  const fromDashboard = source === state.dashboard;
  const pin = fromDashboard ? undefined : dashboardCardPin(source.id, oldId);
  if (target.cards.some((item) => item.id === oldId)) card.id = uid();
  delete card.tabId;
  delete card.dashboardColumn;
  removeCardGridSlot(source, fromDashboard ? dashboardGridCardId(oldId) : oldId);
  source.cards = source.cards.filter((item) => item !== card);
  target.cards.push(card);
  if (pin) {
    pin.areaId = target.id;
    pin.cardId = card.id;
  }
}
export function canMoveCardToArea(owner, ownerId, card) {
  return Boolean(
    card &&
    (ownerId === DASHBOARD_PORTAL_ID ||
      (card.type === 'music-favorites' && state.areas.includes(owner))),
  );
}

// Both settings renderers use the same source move, history repair and focus return.
export function moveCardFromSettings(ownerId, cardId, destinationId, pinId, opener) {
  const source = portalById(ownerId);
  const card = source?.cards.find((item) => item.id === cardId);
  const target = state.areas.find((area) => area.id === destinationId && area !== source);
  if (!target || !canMoveCardToArea(source, ownerId, card)) return;
  if (pinId && dashboardCardPin(ownerId, cardId)?.id !== pinId) return;
  const dashboard = ownerId === DASHBOARD_PORTAL_ID;
  if (dashboard) moveDashboardCard(card, target);
  else movePortalCard(card, source, target);
  // The close event follows render. Keep its focus target current after owner/ID changes.
  if (pinId && opener && reactCardSettingsOpeners.has(opener))
    reactCardSettingsOpeners.set(opener, {
      ownerId: target.id,
      cardId: card.id,
      pinId,
    });
  save();
  dialog.close();
  render();
  const focus = pinId
    ? [...document.querySelectorAll('.card-options')].find(
        (button) => button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === pinId,
      )
    : document.querySelector('.portal-card-footer .portal-add-card');
  focus?.focus({
    preventScroll: true,
  });
  if (!dashboard && storageOK) toast(`Moved to ${target.name}.`);
}
export function editPortalCard(portal, card, portalId, pin, opener) {
  if (!card && window.hqBridge?.tryCardCreation(portalId)) return;
  if (
    card &&
    window.hqBridge?.tryCardSettings(
      {
        ownerId: portalId,
        cardId: card.id,
      },
      pin?.id,
      opener,
    )
  )
    return;
  if (!comparisonRenderers) return;
  const person = isPersonPortal(portal);
  const dashboard = portalId === DASHBOARD_PORTAL_ID;
  const items = card && portalCardItems(portal, card);
  const galleryCard = card?.type === 'photos';
  const multiPhoto = galleryCard && items?.length > 1;
  const singlePhoto = galleryCard && galleryHasSinglePreview(items);
  const showGalleryPreview = multiPhoto || singlePhoto;
  const compactAvailable = supportsCompactCard(card);
  const compactMenu = compactAvailable && !singlePhoto;
  const choices = portalCardChoices(portal, portalId);
  const titleField = card ? '' : '<label>Title<input name="cardTitle" maxlength="250"></label>';
  const initialType = {
    type: choices[0][0],
  };
  const widthCard =
    card?.type === 'photos'
      ? {
          ...card,
          width: photoGalleryWidth(portalId, card),
        }
      : card?.type === 'reading' && portalId === 'spanish' && card.id === 'reading' && !card.width
        ? {
            ...card,
            width: 'wide',
          }
        : card;
  const width = card
    ? supportsCardWidth(card)
      ? cardWidthField(widthCard)
      : ''
    : cardWidthField(initialType, !supportsCardWidth(initialType), true);
  const tabs = person ? [] : portalCardTabs(portal);
  const selected = tabs.length
    ? (card ? tabForCard(portal, card) : activePortalTab(portal))?.id
    : undefined;
  const types = card
    ? ''
    : `<label>Type<select name="cardType">
    ${choices.map(([type, name]) => `<option value="${type}">${name}</option>`).join('')}
  </select></label>`;
  const tabPicker = tabs.length
    ? `<label>Tab<select name="cardTab">
    ${tabs.map((tab) => `<option value="${esc(tab.id)}" ${tab.id === selected ? 'selected' : ''}>${esc(tab.title)}</option>`).join('')}
  </select></label>`
    : '';
  const colors = `<fieldset class="card-colors">
    <legend>Card color</legend>
    ${Object.entries(portalCardTints)
      .map(
        ([value, name]) => `<label class="card-color">
      <input class="visually-hidden" type="radio" name="cardTint" value="${value}"${value === (card?.tint ?? 'neutral') ? ' checked' : ''}>
      <span class="card-color-swatch" data-card-tint="${value}" aria-hidden="true"></span><span class="card-color-name">${name}</span>
    </label>`,
      )
      .join('')}
  </fieldset>`;
  const canMove = canMoveCardToArea(portal, portalId, card);
  const destinations = canMove ? state.areas.filter((area) => area !== portal) : [];
  const destination = destinations.length
    ? `<div class="card-move">
    <label>Move to<select name="cardDestination">
      <option value="">Choose an area…</option>
      ${destinations.map((area) => `<option value="${esc(area.id)}">${esc(area.name)}</option>`).join('')}
    </select></label><button type="button" class="text-button" data-move-card disabled>Move card</button>
  </div>`
    : '';
  const canScheduleRoutine = card?.type === 'routine' && state.areas.includes(portal);
  const routineNote =
    card?.type === 'routine'
      ? `<label class="card-routine-note">Routine note
    <textarea name="routineNote" rows="2" placeholder="Add a note…">${esc(card.note)}</textarea>
  </label>`
      : '';
  const schedule = canScheduleRoutine
    ? `<div data-routine-schedule>${editorDisclosure('On Dashboard', dashboardRoutineFields(portalId, card), dashboardRoutineLabel(dashboardRoutineSettings(portalId, card)))}</div>`
    : '';
  const canPin = card && !canScheduleRoutine && state.areas.includes(portal);
  const pinned = canPin && Boolean(dashboardCardPin(portalId, card.id));
  const pinHint = (active) => (active ? 'Unpin from Dashboard' : 'Pin to Dashboard');
  const headingAction = canPin
    ? `<button type="button" class="card-settings-pin" data-card-dashboard-pin
    aria-label="Pin to Dashboard" aria-pressed="${pinned}">
    <span class="pin-icon" aria-hidden="true"></span>
    <span class="card-pin-hint" aria-hidden="true">${pinHint(pinned)}</span>
  </button>`
    : '';
  const secondaryAction =
    card && !pin
      ? '<button type="button" class="card-settings-remove" data-delete-card>Remove card</button>'
      : '';
  const editsCheckIns = isCheckInCard(card);
  const checkIns =
    editsCheckIns || (!card && choices.some(([type]) => type === 'check-ins'))
      ? `<fieldset class="check-in-choices" data-card-check-ins${editsCheckIns ? '' : ' hidden disabled'}>
      <legend>Check-ins to show</legend>
      ${
        checkInChoices(state.dailyInputs)
          .map(
            ({ value, label }) =>
              `<label><input type="checkbox" name="cardCheckIn" value="${esc(value)}"${card?.checkInIds?.includes(value) ? ' checked' : ''}><span>${esc(label)}</span></label>`,
          )
          .join('') || '<p class="empty">Use the card to set up a Yes or No check-in.</p>'
      }
    </fieldset>`
      : '';
  const readCheckInChoices = (fields) =>
    Array.from(fields.querySelectorAll('[name="cardCheckIn"]:checked'), (input) => input.value);
  const editsUpcoming = card?.type === 'upcoming';
  const upcoming = editsUpcoming
    ? upcomingFields(card.upcoming ?? defaultUpcomingSettings(portalId), portalId)
    : !card && choices.some(([type]) => type === 'upcoming')
      ? `<fieldset class="upcoming-config" data-upcoming-config hidden disabled>${upcomingFields(defaultUpcomingSettings(portalId), portalId, true)}</fieldset>`
      : '';
  const group = (contents) =>
    contents ? `<div class="card-settings-group">${contents}</div>` : '';
  const compact = card?.appearance === 'compact';
  const compactAdd =
    compactMenu &&
    items?.length &&
    (card.type === 'links' ? 'link' : card.type === 'photos' ? profileItemName(card) : '');
  const view = compactAvailable
    ? cardChoiceField(
        'cardView',
        'View',
        {
          '': 'Standard',
          compact: 'Compact',
        },
        compact ? 'compact' : '',
      )
    : '';
  const compactActions = compactMenu
    ? `<div data-compact-card-actions${compact ? '' : ' hidden'}>
    ${
      compactAdd
        ? `<button type="button" class="card-settings-action" data-add-compact-item
      aria-haspopup="dialog"><span>Add ${compactAdd}</span><span aria-hidden="true">›</span></button>`
        : ''
    }
    <label>Title<input name="compactCardTitle" value="${esc(card.title)}" maxlength="250"></label>
  </div>`
    : '';
  const linkLayout =
    card?.type === 'links'
      ? cardChoiceField(
          'linkLayout',
          'Link layout',
          {
            list: 'List',
            grid: 'Tiles',
          },
          card.linkLayout ?? 'list',
        )
      : '';
  const readingAction =
    card?.type === 'reading'
      ? `<button class="card-settings-action" type="button" data-manage-readings>
    <span>${readingCopy[readingLocale(portalId)].manage}</span><span aria-hidden="true">›</span></button>`
      : '';
  const galleryIcon = (value) =>
    `<span class="gallery-option-icon" data-gallery-option="${value}" aria-hidden="true"></span>`;
  const galleryLayout = galleryCard
    ? `<div class="gallery-card-settings">
    ${cardChoiceField('galleryFrame', 'Frame', galleryFrames, card.galleryFrame ?? 'auto', galleryIcon)}
    ${multiPhoto ? cardChoiceField('galleryThumbnailSize', 'Thumbnail size', galleryThumbnailSizes, card.galleryThumbnailSize ?? 'small', galleryIcon) : ''}
    ${showGalleryPreview ? `<div class="gallery-display-preview" data-gallery-settings-preview aria-hidden="true">${gallerySettingsPreview(card, items)}</div>` : ''}
  </div>`
    : '';
  const display =
    view || width || linkLayout || galleryLayout
      ? `<section class="card-display-settings" aria-labelledby="card-display-title">
      <h3 id="card-display-title">Display</h3>
      <div class="card-display-choices">${view}${linkLayout}${width}</div>
      ${galleryLayout}
    </section>`
      : '';
  const linkIcon = card?.type === 'links' ? linkVisualFields(card.visual, false, 'Card icon') : '';
  const settingsFields = card
    ? group(display + compactActions) +
      group(readingAction + upcoming + checkIns + routineNote + schedule) +
      group(colors + linkIcon) +
      group(tabPicker + destination)
    : types + titleField + upcoming + checkIns + width + colors + tabPicker;
  const markup = `<div class="card-editor-fields${card ? ' card-settings-fields' : ''}">
      ${settingsFields}
    </div>`;
  if (!card) {
    const editor = portalEditor(
      'Add a card',
      markup,
      (fields) => {
        return commitPortalCardCreation(portalId, {
          type: fields.cardType.value,
          title: fields.cardTitle.value,
          width: fields.cardWidth?.value,
          tint: fields.cardTint?.value,
          tab: fields.cardTab?.value,
          upcoming: fields.cardType.value === 'upcoming' ? readUpcomingFields(fields) : undefined,
          checkInIds:
            fields.cardType.value === 'check-ins' ? readCheckInChoices(fields.cardType.form) : [],
        });
      },
      'Add card',
    );
    const picker = editor.querySelector('[name="cardType"]');
    const width = editor.querySelector('.card-width-field');
    const wide = width.querySelector('[value="wide"]');
    const submit = dialog.querySelector('[type="submit"]');
    const filters = editor.querySelector('[data-upcoming-config]');
    const checkInFields = editor.querySelector('[data-card-check-ins]');
    const syncUpcomingSubmit = bindUpcomingFields(editor, submit, portalId, filters);
    picker.addEventListener('change', () => {
      const scheduling = picker.value === 'upcoming';
      const type = {
        type: picker.value,
      };
      width.hidden = width.disabled = !supportsCardWidth(type);
      wide.closest('label').hidden = wide.disabled = !canSpanColumns(type);
      if (wide.disabled && wide.checked) width.querySelector('[value="full"]').checked = true;
      if (filters) filters.hidden = filters.disabled = !scheduling;
      if (checkInFields)
        checkInFields.hidden = checkInFields.disabled = picker.value !== 'check-ins';
      syncUpcomingSubmit();
    });
    return;
  }
  const currentCard = () => portalById(portalId)?.cards.find((item) => item.id === card.id);
  const pinSource = {
    areaId: portalId,
    cardId: card.id,
  };
  const { editor, apply } = liveCardEditor('Card settings', markup, currentCard, {
    opener,
    pinSource,
    headingAction,
    secondaryAction,
  });
  editor.querySelector('[data-manage-readings]')?.addEventListener('click', () => {
    const current = currentCard();
    if (current) editReadingPool(portalId, current);
  });
  if (editsUpcoming) bindLiveUpcomingFields(editor, portalId, currentCard, apply);
  if (editsCheckIns)
    editor.querySelector('[data-card-check-ins]').addEventListener('change', () => {
      const current = currentCard();
      if (current)
        apply({
          checkInIds: checkInSelection(
            state.dailyInputs,
            current.checkInIds ?? [],
            readCheckInChoices(editor),
          ),
        });
    });
  const widthNote = editor.querySelector('[data-card-width-note]');
  if (widthNote) {
    syncLiveCardWidthNote = () => {
      const panel = findCardSettingsOpener(opener)?.closest('.panel');
      const layout = cardGridLayouts.get(panel?.closest(gridSelector));
      let message = '';
      if (layout && panel.dataset.cardWidth === 'half' && !panel.hasAttribute('data-card-half')) {
        message = 'Uses full width here. Half takes effect when there’s more room.';
      } else if (
        layout?.columns === 2 &&
        canSpanColumns(card) &&
        panel.dataset.cardWidth !== 'half'
      ) {
        message = 'Full and Wide use the same width here.';
      }
      if (widthNote.textContent !== message) widthNote.textContent = message;
    };
    syncLiveCardWidthNote();
  }
  if (canScheduleRoutine) bindDashboardRoutineFields(editor, pinSource, apply);
  const compactEditor = compactMenu ? editor.querySelector('[data-compact-card-actions]') : null;
  const galleryPreview = showGalleryPreview
    ? editor.querySelector('[data-gallery-settings-preview]')
    : null;
  if (compactAdd)
    compactEditor.querySelector('[data-add-compact-item]').onclick = () => {
      const current = currentCard();
      if (current)
        edit(card.type === 'photos' ? 'profile-item' : 'link', undefined, current.id, pin);
    };
  editor.querySelector('[name="routineNote"]')?.addEventListener('input', (event) => {
    if (!event.isComposing)
      apply({
        note: event.target.value.trim() || undefined,
      });
  });
  function updateSetting({ target }) {
    const current = currentCard();
    if (!current) return;
    const { name, value } = target;
    if (name === 'cardView' && compactAvailable && (!value || value === 'compact')) {
      apply({
        appearance: value || undefined,
      });
      if (compactEditor) compactEditor.hidden = value !== 'compact';
    } else if (name === 'compactCardTitle' && compactMenu)
      apply({
        title: value.trim(),
      });
    else if (name === 'cardTint' && Object.hasOwn(portalCardTints, value))
      apply({
        tint: value,
      });
    else if (
      name === 'cardWidth' &&
      validCardWidth(current, value) &&
      value !==
        (current.type === 'photos'
          ? photoGalleryWidth(portalId, current)
          : portalCardWidth(current))
    ) {
      retainCardGridIntent(findCardSettingsOpener(opener)?.closest('.panel'));
      apply({
        width: value,
      });
    } else if (
      name === 'galleryFrame' &&
      current.type === 'photos' &&
      Object.hasOwn(galleryFrames, value)
    )
      apply({
        galleryFrame: value,
      });
    else if (
      name === 'galleryThumbnailSize' &&
      current.type === 'photos' &&
      Object.hasOwn(galleryThumbnailSizes, value)
    )
      apply({
        galleryThumbnailSize: value,
      });
    else if (name === 'linkLayout' && current.type === 'links' && validLinkLayout(value))
      apply({
        linkLayout: value,
      });
    else if (
      name === 'cardTab' &&
      portalCardTabs(portalById(portalId)).some((tab) => tab.id === value)
    )
      apply({
        tabId: value,
      });
    if (galleryPreview && ['cardView', 'galleryFrame', 'galleryThumbnailSize'].includes(name)) {
      galleryPreview.innerHTML = gallerySettingsPreview(
        current,
        portalCardItems(portalById(portalId), current) ?? [],
      );
    }
  }
  for (const control of editor.querySelectorAll(
    '[name="cardView"], [name="compactCardTitle"], [name="cardTint"], [name="cardTab"], [name="cardWidth"], [name="linkLayout"], [name="galleryFrame"], [name="galleryThumbnailSize"]',
  )) {
    control.addEventListener('change', updateSetting);
  }
  if (card.type === 'links') {
    const saveVisual = (event) => {
      if (!event.isComposing)
        apply({
          visual: readLinkVisual(editor.closest('form').elements, currentCard()?.visual),
        });
    };
    editor.querySelector('[name="linkIcon"]')?.addEventListener('input', saveVisual);
    editor.querySelector('[name="linkMedia"]')?.addEventListener('change', saveVisual);
  }
  const move = editor.querySelector('[data-move-card]');
  if (move && destinations.length) {
    const select = editor.querySelector('[name="cardDestination"]');
    select.addEventListener('change', () => {
      move.disabled = !select.value;
    });
    move.addEventListener('click', () => {
      moveCardFromSettings(portalId, card.id, select.value, pin?.id, opener);
    });
  }
  dialog
    .querySelector('[data-card-dashboard-pin]')
    ?.addEventListener('click', ({ currentTarget: button }) => {
      const source = {
        areaId: portalId,
        cardId: card.id,
      };
      if (!dashboardPinSource(source)) return;
      const currentPin = dashboardCardPin(source.areaId, source.cardId);
      const nextPinned = button.getAttribute('aria-pressed') !== 'true';
      if (nextPinned !== Boolean(currentPin))
        apply(
          {},
          nextPinned
            ? {
                id: uid(),
                type: 'pinned',
                ...source,
              }
            : null,
        );
      button.setAttribute('aria-pressed', String(nextPinned));
      button.querySelector('.card-pin-hint').textContent = pinHint(nextPinned);
      if (pin && !nextPinned) dialog.close();
    });
  dialog.querySelector('[data-delete-card]')?.addEventListener('click', async () => {
    const owner = portalById(portalId);
    if (!owner?.cards.some((item) => item.id === card.id)) return;
    const linked =
      portal.id === state.profile.areaId &&
      card.type === 'photos' &&
      state.areas.some((area) => area.cards.some((item) => item.sharedPhotoId === card.id));
    const label = portalCardLabel(card);
    const message = card.sharedPhotoId
      ? `Remove “${label}” from this portal?`
      : linked
        ? `Remove “${label}”, its contents, and the linked cards in other portals?`
        : `Remove “${label}” and its contents?`;
    if (!(await confirmHqAction(message))) return;
    if (Object.hasOwn(legacyCardTypes, card.id)) owner[card.id] = card.type === 'notes' ? '' : [];
    owner.cards = owner.cards.filter((item) => item.id !== card.id);
    removeCardGridSlot(
      owner,
      portalId === DASHBOARD_PORTAL_ID ? dashboardGridCardId(card.id) : card.id,
    );
    if (linked)
      for (const area of state.areas)
        area.cards = area.cards.filter((item) => item.sharedPhotoId !== card.id);
    save();
    dialog.close();
    render();
  });
}
export function setLiveCardWidthNote(next) {
  return (syncLiveCardWidthNote = next);
}
let initialized = false;
export function initializePortalCardsModule() {
  if (initialized) return;
  initialized = true;
  legacyNoteCardTypes = new Set(['facts', 'moments']);
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-edit-card-title]');
    if (!button || button.closest('[data-react-owned]')) return;
    const editor = button.parentElement;
    const card = cardAtTitle(editor);
    if (!card) return;
    finishCardTitleEdit();
    const input = button.nextElementSibling;
    cardTitleEdit = {
      editor,
      input,
      button,
      original: card.title,
      restoreId: state.restoreId,
    };
    input.value = card.title;
    input.hidden = false;
    input.focus({
      preventScroll: true,
    });
    editor.setAttribute('data-editing', '');
    input.setSelectionRange(input.value.length, input.value.length);
  });
  document.addEventListener('focusout', (event) => {
    if (event.target === cardTitleEdit?.input) finishCardTitleEdit();
  });
  document.addEventListener('keydown', (event) => {
    if (event.target !== cardTitleEdit?.input || event.isComposing) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    finishCardTitleEdit({
      cancel: event.key === 'Escape',
      restoreFocus: true,
    });
  });
  pressedCardSettingsBackdrop = false;
  document.querySelector('#editor').addEventListener('pointerdown', (event) => {
    pressedCardSettingsBackdrop = onCardSettingsBackdrop(event);
  });
  document.querySelector('#editor').addEventListener('click', (event) => {
    if (pressedCardSettingsBackdrop && onCardSettingsBackdrop(event)) event.currentTarget.close();
    pressedCardSettingsBackdrop = false;
  });
  document.querySelector('#editor').addEventListener(
    'invalid',
    (event) => {
      for (
        let section = event.target.closest('details');
        section;
        section = section.parentElement.closest('details')
      ) {
        section.open = true;
      }
    },
    true,
  );
}
