import { confirmHqAction } from './browser-feedback.js';
import { dialog, save, state } from './app.js';
import { uid } from '../domain/id';
import {
  checkInChoices,
  checkInSelection,
  isCheckInCard,
  validCheckInIds,
} from '../domain/check-ins';
import { render } from './page-render.js';
import {
  cardGridLayouts,
  gridSelector,
  removeCardGridSlot,
  retainCardGridIntent,
} from './card-layout.js';
import {
  applyDashboardRoutineSettings,
  dashboardCardPin,
  dashboardGridCardId,
  dashboardPinSource,
  dashboardRoutineSettings,
  validDashboardRoutine,
} from './dashboard.js';
import { editPortalLink } from './link-editor.js';
import { readLinkVisual, validLinkLayout } from './link-visuals.js';
import { photoPreview } from './media.js';
import { isPersonPortal } from './people.js';
import {
  DASHBOARD_PORTAL_ID,
  canMoveCardToArea,
  canSpanColumns,
  cardWidths,
  findCardSettingsOpener,
  finishLiveCardSettings,
  legacyCardTypes,
  liveCardEditor,
  moveCardFromSettings,
  portalById,
  portalCardItems,
  portalCardLabel,
  portalCardTints,
  portalCardWidth,
  setLiveCardWidthNote,
  supportsCardWidth,
  supportsCompactCard,
  syncLiveCardWidthNote,
  validCardWidth,
} from './portal-cards.js';
import { portalCardTabs, tabForCard } from './portal-tabs.js';
import {
  galleryFrameShape,
  galleryFrames,
  galleryHasSinglePreview,
  galleryPhotoCrop,
  galleryThumbnailSizes,
  galleryUsesStrip,
  photoGalleryWidth,
  profileItemName,
} from './profile.js';
import { editReadingPool, readingCopy, readingLocale } from './spanish-reading.js';
import {
  changeUpcomingSettings,
  defaultUpcomingSettings,
  projectUpcomingSettings,
  upcomingNycOptions,
  upcomingNycSelection,
  upcomingTaskOptions,
  upcomingTaskSelection,
} from './upcoming.js';
// Temporary source-bound adapter. React owns form DOM; liveCardEditor owns writes/undo.
/** @type {typeof import('../compat/runtime-contracts').createCardSettingsSession} */
export function createCardSettingsSession(source, pinId, opener) {
  const ownerId = source.ownerId;
  const owner = portalById(ownerId);
  const card = owner?.cards.find((item) => item.id === source.cardId);
  const pin = pinId ? dashboardCardPin(ownerId, source.cardId) : undefined;
  if (
    !card ||
    ![
      'notes',
      'links',
      'reading',
      'tasks',
      'music-favorites',
      'routine',
      'photos',
      'upcoming',
    ].includes(card.type) ||
    (pinId && pin?.id !== pinId)
  )
    return null;
  const restoreId = state.restoreId;
  const currentCard = () =>
    state.restoreId === restoreId
      ? portalById(ownerId)?.cards.find((item) => item.id === source.cardId)
      : undefined;
  const dashboard = ownerId === DASHBOARD_PORTAL_ID;
  const canMove = canMoveCardToArea(owner, ownerId, card);
  const tabs = isPersonPortal(owner) ? [] : portalCardTabs(owner);
  const pinSource = {
    areaId: ownerId,
    cardId: card.id,
  };
  const canScheduleRoutine = card.type === 'routine' && state.areas.includes(owner);
  const canPin = !canScheduleRoutine && state.areas.includes(owner);
  const items = portalCardItems(owner, card);
  const singlePhoto = card.type === 'photos' && galleryHasSinglePreview(items);
  const checkIns = isCheckInCard(card);
  const compactAvailable = supportsCompactCard(card);
  const compactMenu = compactAvailable && !singlePhoto;
  const upcomingConfig =
    card.type === 'upcoming' ? (card.upcoming ?? defaultUpcomingSettings(ownerId)) : null;
  const options = (items, label) =>
    Object.freeze(
      items.map((item, index) =>
        Object.freeze({
          value: item.id,
          label: label(item, index),
        }),
      ),
    );
  const initial = Object.freeze({
    kind: checkIns ? 'check-ins' : card.type,
    title: card.title,
    compactAvailable,
    compactMenu,
    addPhotoLabel:
      compactMenu && card.type === 'photos' && items?.length ? profileItemName(card) : '',
    routine:
      card.type === 'routine'
        ? Object.freeze({
            note: card.note ?? '',
            schedule: canScheduleRoutine
              ? Object.freeze({
                  ...dashboardRoutineSettings(ownerId, card),
                })
              : null,
          })
        : null,
    gallery: projectGallerySettings(owner, card),
    upcoming: upcomingConfig ? projectUpcomingSettings(upcomingConfig) : null,
    checkIns: checkIns
      ? Object.freeze({
          options: Object.freeze(checkInChoices(state.dailyInputs)),
          selected: Object.freeze([...(card.checkInIds ?? [])]),
        })
      : null,
    widthOptions: Object.freeze(
      supportsCardWidth(card)
        ? Object.entries({
            ...cardWidths,
            ...(canSpanColumns(card)
              ? {
                  wide: 'Wide',
                }
              : {}),
          }).map(([value, label]) =>
            Object.freeze({
              value,
              label,
            }),
          )
        : [],
    ),
    compact: card.appearance === 'compact',
    addLink: card.type === 'links' && Boolean(portalCardItems(owner, card)?.length),
    width:
      card.type === 'photos'
        ? photoGalleryWidth(ownerId, card)
        : card.type === 'reading' && ownerId === 'spanish' && card.id === 'reading' && !card.width
          ? 'wide'
          : portalCardWidth(card),
    tint: card.tint ?? 'neutral',
    layout: card.linkLayout ?? 'list',
    tab: tabForCard(owner, card)?.id ?? '',
    icon: card.visual?.icon ?? '',
    mediaId: card.visual?.mediaId ?? '',
    customVisual: Boolean(card.visual),
    canPin,
    pinned: canPin && Boolean(dashboardCardPin(ownerId, card.id)),
    canRemove: !pin,
    readingLabel: readingCopy[readingLocale(ownerId)].manage,
    colors: Object.freeze(
      Object.entries(portalCardTints).map(([value, label]) =>
        Object.freeze({
          value,
          label,
        }),
      ),
    ),
    tabs: options(tabs, (tab) => tab.title),
    destinations: options(
      canMove ? state.areas.filter((area) => area !== owner) : [],
      (area) => area.name,
    ),
    media: options(state.media ?? [], (photo, index) => photo.title || `Photo ${index + 1}`),
  });
  const { editor, apply, isCurrent } = liveCardEditor('Card settings', '', currentCard, {
    opener,
    pinSource,
  });
  const activeCard = () => (isCurrent() ? currentCard() : undefined);
  let widthNote = '';
  const listeners = new Set();
  setLiveCardWidthNote(() => {
    const panel = findCardSettingsOpener(opener)?.closest('.panel');
    const layout = cardGridLayouts.get(panel?.closest(gridSelector));
    const next =
      layout && panel.dataset.cardWidth === 'half' && !panel.hasAttribute('data-card-half')
        ? 'Uses full width here. Half takes effect when there’s more room.'
        : layout?.columns === 2 && canSpanColumns(card) && panel.dataset.cardWidth !== 'half'
          ? 'Full and Wide use the same width here.'
          : '';
    if (next === widthNote) return;
    widthNote = next;
    for (const listener of listeners) listener();
  });
  syncLiveCardWidthNote();
  const session = {
    initial,
    change(name, value) {
      const current = activeCard();
      if (!current) return;
      if (name === 'cardView' && supportsCompactCard(current) && (!value || value === 'compact'))
        apply({
          appearance: value || undefined,
        });
      else if (name === 'compactCardTitle' && compactMenu)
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
            ? photoGalleryWidth(ownerId, current)
            : portalCardWidth(current))
      ) {
        retainCardGridIntent(findCardSettingsOpener(opener)?.closest('.panel'));
        apply({
          width: value,
        });
      } else if (name === 'routineNote' && current.type === 'routine')
        apply({
          note: value.trim() || undefined,
        });
      else if (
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
        portalCardTabs(portalById(ownerId)).some((tab) => tab.id === value)
      )
        apply({
          tabId: value,
        });
    },
    changeRoutine(next) {
      if (activeCard()?.type !== 'routine' || !canScheduleRoutine) return '';
      if (!validDashboardRoutine(next)) return 'Choose two different times to apply this window.';
      applyDashboardRoutineSettings(pinSource, structuredClone(next), apply);
      return '';
    },
    changeUpcoming(sources, days) {
      if (activeCard()?.type !== 'upcoming') return false;
      return changeUpcomingSettings(
        sources,
        days,
        activeCard().upcoming ?? defaultUpcomingSettings(ownerId),
        apply,
      );
    },
    changeCheckIns(ids) {
      const current = activeCard();
      if (!isCheckInCard(current) || !validCheckInIds(ids)) return false;
      apply({ checkInIds: checkInSelection(state.dailyInputs, current.checkInIds ?? [], ids) });
      return true;
    },
    describeUpcoming(sources, days) {
      return describeUpcomingSettings(sources, ownerId, days);
    },
    getGallery() {
      const current = activeCard();
      return current ? projectGallerySettings(portalById(ownerId), current) : null;
    },
    addPhoto() {
      if (activeCard()?.type === 'photos') window.hqBridge.addCardPhoto(source, pinId);
    },
    changeVisual(icon, mediaId) {
      const current = activeCard();
      if (current?.type !== 'links') return;
      apply({
        visual: readLinkVisual(
          {
            linkIcon: {
              value: icon,
            },
            linkMedia: {
              value: mediaId,
            },
          },
          current.visual,
        ),
      });
    },
    setPinned(pinned) {
      if (!activeCard() || !canPin || !dashboardPinSource(pinSource)) return;
      if (pinned !== Boolean(dashboardCardPin(ownerId, card.id)))
        apply(
          {},
          pinned
            ? {
                id: uid(),
                type: 'pinned',
                ...pinSource,
              }
            : null,
        );
      if (pin && !pinned) dialog.close();
    },
    move(destination) {
      if (!activeCard()) return;
      moveCardFromSettings(ownerId, card.id, destination, pinId, opener);
    },
    async remove() {
      if (!activeCard() || pin) return;
      const linked =
        owner.id === state.profile.areaId &&
        card.type === 'photos' &&
        state.areas.some((area) => area.cards.some((item) => item.sharedPhotoId === card.id));
      const label = portalCardLabel(activeCard());
      const message = card.sharedPhotoId
        ? `Remove “${label}” from this portal?`
        : linked
          ? `Remove “${label}”, its contents, and the linked cards in other portals?`
          : `Remove “${label}” and its contents?`;
      if (!(await confirmHqAction(message))) return;
      // Confirmation is asynchronous: never remove from a restored/replaced session.
      const current = activeCard();
      const currentOwner = portalById(ownerId);
      if (!current || !currentOwner) return;
      if (Object.hasOwn(legacyCardTypes, card.id))
        currentOwner[card.id] = card.type === 'notes' ? '' : [];
      currentOwner.cards = currentOwner.cards.filter((item) => item.id !== card.id);
      removeCardGridSlot(currentOwner, dashboard ? dashboardGridCardId(card.id) : card.id);
      if (linked)
        for (const area of state.areas)
          area.cards = area.cards.filter((item) => item.sharedPhotoId !== card.id);
      save();
      dialog.close();
      render();
    },
    addLink() {
      if (activeCard()?.type === 'links') editPortalLink(ownerId, card.id);
    },
    manageReadings() {
      const current = activeCard();
      if (current?.type === 'reading') editReadingPool(ownerId, current);
    },
    close() {
      if (!isCurrent()) return;
      dialog.close();
      finishLiveCardSettings?.();
    },
    subscribeWidth(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getWidthNote: () => widthNote,
  };
  return {
    session,
    hosts: {
      fields: editor,
      heading: document.querySelector('#edit-heading-action'),
      secondary: document.querySelector('#edit-secondary-action'),
    },
  };
}

// Preview projections share the same framing and scope selectors as the native forms.
export function projectGallerySettings(owner, card) {
  if (card.type !== 'photos') return null;
  const items = portalCardItems(owner, card) ?? [];
  const single = galleryHasSinglePreview(items);
  const choices = (values) =>
    Object.freeze(
      Object.entries(values).map(([value, label]) =>
        Object.freeze({
          value,
          label,
        }),
      ),
    );
  return Object.freeze({
    frame: card.galleryFrame ?? 'auto',
    size: card.galleryThumbnailSize ?? 'small',
    shape: galleryFrameShape(card, single),
    strip: galleryUsesStrip(card, items),
    single,
    multi: items.length > 1,
    frames: choices(galleryFrames),
    sizes: choices(galleryThumbnailSizes),
    photos: Object.freeze(
      (single || items.length > 1 ? items.slice(0, 4) : []).map((item) =>
        Object.freeze({
          image: photoPreview(item),
          ...galleryPhotoCrop(item, single),
        }),
      ),
    ),
  });
}
export function describeUpcomingSettings(sources, ownerId, days) {
  const taskOptions = upcomingTaskOptions(sources.tasks, ownerId);
  const categories = upcomingNycOptions(sources.nyc);
  const tasks = sources.tasks && upcomingTaskSelection(sources.tasks, taskOptions);
  const nyc = sources.nyc && upcomingNycSelection(sources.nyc, categories);
  return {
    summary: [
      ...(tasks ? [`Tasks (${tasks})`] : []),
      ...(nyc ? [`Around NYC (${sources.nyc.length ? nyc : 'all categories'})`] : []),
      `${days} days`,
    ],
    groups: [
      {
        kind: 'tasks',
        label: 'Tasks',
        all: 'All HQ',
        selection: tasks ?? '',
        options: taskOptions.map(([value, label]) => ({
          value: JSON.stringify(value),
          label,
        })),
      },
      {
        kind: 'nyc',
        label: 'Around NYC',
        all: 'All categories',
        selection: nyc ?? '',
        options: categories.map(({ id, name }) => ({
          value: JSON.stringify(id),
          label: name,
        })),
      },
    ],
  };
}
