import { comparisonRenderers } from '../compat/rendering-mode';
import { localDateOffset } from '../domain/calendar';
import {
  activeCheckIns,
  checkInAnswer,
  checkInNote,
  checkInStreaks,
  isCheckInCard,
} from '../domain/check-ins';
import { hqCardOwners } from '../persistence/media-validation';
import { cacheActionRowProjection } from './action-row.js';
import { expandedTaskDetails } from './task-dates.js';
import { taskCardIdentity } from './task-card.js';
import { day, state } from './app.js';
import {
  dashboardGridCardId,
  dashboardPinSource,
  dashboardRoutineGridId,
  dashboardRoutineSettings,
  dashboardRoutineTime,
  dashboardRoutineVisible,
  renderDashboardBoard,
  scheduledDashboardRoutines,
} from './dashboard.js';
import { isPersonPortal } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  DASHBOARD_PORTAL_ID,
  PROFILE_ROUTE,
  portalById,
  portalCardItems,
  portalCardMarkup,
  portalCardWidth,
} from './portal-cards.js';
import { visiblePortalCards } from './portal-tabs.js';
import { galleryHasSinglePreview, photoGalleryWidth } from './profile.js';
import { readingLocale } from './spanish-reading.js';

const supported = new Set([
  'notes',
  'links',
  'reading',
  'tasks',
  'routine',
  'photos',
  'upcoming',
  'check-ins',
  'music-favorites',
]);
const checkInSnapshots = new WeakMap();
/** @type {import('../state/contracts').HqBridge['getCheckInCard']} */
export function readCheckInCard(source) {
  const card = portalById(source.ownerId)?.cards.find(({ id }) => id === source.cardId);
  if (!isCheckInCard(card)) return null;
  const date = day();
  return cacheActionRowProjection(checkInSnapshots, card, {
    date,
    restoreId: state.restoreId,
    rows: checkInStreaks(state.dailyInputs, state.dayHistory, card.checkInIds ?? [], date).map(
      (row) => ({
        ...row,
        recent: row.recent.map((item) => ({
          ...item,
          value: checkInAnswer(state.dayHistory, item.date, row.id),
          note: checkInNote(state.dayHistory, item.date, row.id),
        })),
      }),
    ),
    hasCheckIn: Boolean(card.checkInIds.length),
    paused: state.dailyInputs.some(
      ({ id, hidden, type }) => type === 'check' && hidden && card.checkInIds.includes(id),
    ),
  });
}
/** @type {import('../state/contracts').HqBridge['getMissingYesterdayCheckIns']} */
export function readMissingYesterdayCheckIns() {
  const tracked = new Set();
  for (const owner of hqCardOwners(state))
    for (const card of owner.cards ?? [])
      if (isCheckInCard(card)) for (const id of card.checkInIds ?? []) tracked.add(id);
  if (!tracked.size) return 0;
  const yesterday = localDateOffset(day(), -1);
  return activeCheckIns(state.dailyInputs).filter(
    ({ id, startedOn }) =>
      tracked.has(id) &&
      (startedOn === undefined || startedOn <= yesterday) &&
      checkInAnswer(state.dayHistory, yesterday, id) === undefined,
  ).length;
}
function projectCard(owner, ownerId, card, now, options = {}) {
  const {
    pin,
    placementId = card.id,
    column,
    scheduled = false,
    fixed = false,
    dashboard = false,
  } = options;
  const reading = card.type === 'reading';
  const legacyReading = reading && ownerId === 'spanish' && card.id === 'reading';
  const checkIns = isCheckInCard(card);
  const compact = !checkIns && card.appearance === 'compact';
  const fill =
    compact && card.type === 'photos' && galleryHasSinglePreview(portalCardItems(owner, card));
  const availability = scheduled || Boolean(pin && card.type === 'routine');
  const source = Object.freeze({ ownerId, cardId: card.id });
  return Object.freeze({
    kind: checkIns ? 'check-ins' : card.type,
    source,
    restoreId: state.restoreId,
    placementId,
    column,
    pinId: pin?.id,
    tint: card.tint && card.tint !== 'neutral' ? card.tint : undefined,
    className:
      'panel' +
      (checkIns
        ? ' check-ins-card'
        : reading
          ? ' reading-rotation'
          : card.type === 'notes' && !checkIns && !card.title.trim()
            ? ' untitled-note'
            : card.type === 'upcoming'
              ? ' upcoming-card'
              : ''),
    half: portalCardWidth(card) === 'half',
    wide:
      (card.type === 'photos' && photoGalleryWidth(ownerId, card) === 'wide') ||
      (reading && (card.width ?? (legacyReading ? 'wide' : 'full')) === 'wide'),
    compact: compact && !fill,
    fill,
    spanish: reading && readingLocale(ownerId) === 'es',
    defaultReadingTint: legacyReading && card.tint === undefined,
    transferable:
      card.type === 'tasks' &&
      !pin &&
      !isPersonPortal(owner) &&
      ownerId !== PROFILE_ROUTE &&
      ownerId !== DASHBOARD_PORTAL_ID,
    completedExpanded:
      card.type === 'tasks' &&
      expandedTaskDetails.has(taskCardIdentity(ownerId, card).disclosureKey),
    scheduled,
    availability,
    hidden:
      availability &&
      !dashboardRoutineVisible(dashboardRoutineSettings(ownerId, card), dashboardRoutineTime(now)),
    sharedPhotoId: card.sharedPhotoId,
    upcoming: Object.freeze({
      ...source,
      now: now.toISOString(),
      viewKey: JSON.stringify([ownerId, placementId]),
      hideFocused: dashboard,
      currentDailyOnly: fixed,
      fixed,
      restoreId: state.restoreId,
    }),
  });
}
/** @type {import('../state/contracts').HqBridge['getCardBoard']} */
export function readCardBoard(host) {
  const ownerId = host.dataset.reorderPortal;
  // Retain the board's original occurrence instant while replacing its renderer.
  const context = host.querySelector('[data-upcoming-context]')?.dataset.upcomingContext;
  const now = context ? new Date(JSON.parse(context).now) : new Date();
  return projectCardBoard(ownerId, now);
}
/** @returns {import('../state/card-board').CardBoardView | null} */
export function projectCardBoard(ownerId, now = new Date()) {
  const owner = portalById(ownerId);
  if (!owner) return null;
  let cards;
  if (ownerId === DASHBOARD_PORTAL_ID) {
    const routines = scheduledDashboardRoutines().map(({ board, id, card }) =>
      projectCard(board, id, card, now, {
        scheduled: true,
        placementId: dashboardRoutineGridId(id, card.id),
        column: 'right',
        dashboard: true,
      }),
    );
    const entries = owner.cards.flatMap((entry, index) => {
      const source = entry.type === 'pinned' ? dashboardPinSource(entry) : undefined;
      if (entry.type === 'pinned' && !source) return [];
      const card = source?.card ?? entry;
      const scheduled = Boolean(source && card.type === 'routine');
      return [
        projectCard(source?.area ?? owner, source?.areaId ?? ownerId, card, now, {
          pin: source ? entry : undefined,
          placementId: scheduled
            ? dashboardRoutineGridId(source.areaId, card.id)
            : dashboardGridCardId(entry.id),
          column: entry.dashboardColumn ?? (scheduled || index % 2 === 0 ? 'right' : 'left'),
          dashboard: true,
        }),
      ];
    });
    const roundup = projectCard(
      owner,
      ownerId,
      { id: 'dashboard:upcoming', title: 'Coming up', type: 'upcoming' },
      now,
      { column: 'left', fixed: true, dashboard: true },
    );
    cards = [
      Object.freeze({
        kind: 'focus',
        placementId: 'dashboard:focus',
        target: Object.freeze({ day: day(), restoreId: state.restoreId }),
      }),
      ...routines,
      ...entries.filter((card) => card.availability),
      roundup,
      ...entries.filter((card) => !card.availability),
    ];
  } else {
    const visible =
      ownerId === PINBOARD_ROUTE || isPersonPortal(owner) ? owner.cards : visiblePortalCards(owner);
    cards = visible.map((card) => projectCard(owner, ownerId, card, now));
  }
  // Old import-only card types keep their comparison path until their migrations normalize them.
  if (cards.some((card) => card.kind !== 'focus' && !supported.has(card.kind))) return null;
  return Object.freeze({ ownerId, now: now.toISOString(), cards: Object.freeze(cards) });
}
/** @type {import('../state/contracts').HqBridge['restoreCardBoard']} */
export function restoreCardBoard(host, view) {
  if (!comparisonRenderers) return;
  if (view.ownerId === DASHBOARD_PORTAL_ID) {
    const template = document.createElement('template');
    template.innerHTML = renderDashboardBoard(new Date(view.now));
    host.replaceChildren(...template.content.firstElementChild.childNodes);
  } else {
    const owner = portalById(view.ownerId);
    host.innerHTML = view.cards
      .map((viewCard) => {
        const card = owner?.cards.find((card) => card.id === viewCard.source?.cardId);
        return card ? portalCardMarkup(owner, view.ownerId, card) : '';
      })
      .join('');
  }
}
