import { save, state } from './app.js';
import { dashboardCardPin, editDashboardRoutine } from './dashboard.js';
import { hqMediaAsset } from './media.js';
import {
  cardBoardHref,
  cardBoardLabel,
  editPortalCard,
  galleryCardSource,
  isDashboardPinBoard,
  portalById,
  portalCardItems,
  portalCardLabel,
  renameCardTitle,
  taskCardProgress,
} from './portal-cards.js';
import { editProfileItem, galleryHasSinglePreview, profileItemName } from './profile.js';
import { isCheckInCard } from '../domain/check-ins';
export let reactHeaderCardTypes;
export let reactCardSettingsOpeners;
export function findReactCardSettingsOpener(opener) {
  const source = reactCardSettingsOpeners.get(opener);
  return [...document.querySelectorAll('[data-react-header]')]
    .find(
      (header) =>
        header.dataset.owner === source.ownerId &&
        header.dataset.card === source.cardId &&
        header.dataset.pin === source.pinId &&
        (header.dataset.headerVariant ?? 'standard') === (source.variant ?? 'standard'),
    )
    ?.querySelector(
      source.variant === 'scheduled-routine' ? '[data-edit="dashboard-routine"]' : '.card-options',
    );
}
/** @type {typeof import('../compat/runtime-contracts').cardHeaderData} */
export function cardHeaderData(source, pinId, variant = 'standard') {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!card || !reactHeaderCardTypes.has(card.type)) return null;
  const pin = pinId && dashboardCardPin(source.ownerId, source.cardId);
  if (pinId && pin?.id !== pinId) return null;
  if (
    variant === 'scheduled-routine' &&
    (card.type !== 'routine' || pinId || !isDashboardPinBoard(source.ownerId))
  )
    return null;
  const items = card.type === 'photos' ? portalCardItems(owner, card) : undefined;
  const addPhotoLabel =
    items?.length && (card.appearance !== 'compact' || galleryHasSinglePreview(items))
      ? profileItemName(card)
      : undefined;
  return {
    source: {
      ...source,
    },
    variant,
    progress: card.type === 'tasks' ? taskCardProgress(owner, source.ownerId, card) : '',
    addPhotoLabel,
    title: card.title,
    label: portalCardLabel(card),
    kind: isCheckInCard(card) ? 'check-ins' : card.type,
    restoreId: state.restoreId,
    icon: card.type === 'links' ? card.visual?.icon : undefined,
    image: card.type === 'links' ? hqMediaAsset(card.visual?.mediaId)?.image : undefined,
    origin:
      pin || variant === 'scheduled-routine'
        ? {
            label: cardBoardLabel(source.ownerId, owner),
            href: cardBoardHref(source.ownerId, owner, card),
          }
        : undefined,
  };
}
/** @type {typeof import('../compat/runtime-contracts').renameSourceCard} */
export function renameSourceCard(source, text, restoreId) {
  if (restoreId !== state.restoreId) return;
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!card) return;
  const title = text.replace(/[\r\n]+/g, ' ').trim();
  if (!renameCardTitle(card, title)) return;
  // The outer panel still belongs to legacy layout; React owns the header/body.
  for (const header of document.querySelectorAll('[data-react-header]')) {
    if (header.dataset.owner !== source.ownerId || header.dataset.card !== source.cardId) continue;
    const panel = header.closest('.panel');
    panel?.classList.toggle(
      'untitled-note',
      card.type === 'notes' && !isCheckInCard(card) && !title,
    );
    // Keep the native Gallery fallback label current; React observes the source snapshot.
    const add = panel?.querySelector('[data-card-item-label]');
    if (add && !add.closest('[data-react-owned]'))
      add.setAttribute(
        'aria-label',
        `Add ${add.dataset.cardItemLabel} to ${portalCardLabel(card)}`,
      );
  }
  save();
}
/** @type {typeof import('../compat/runtime-contracts').openSourceCardSettings} */
export function openSourceCardSettings(source, pinId, opener) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  const pin = pinId ? dashboardCardPin(source.ownerId, source.cardId) : undefined;
  if (!card || (pinId && pin?.id !== pinId)) return;
  if (opener)
    reactCardSettingsOpeners.set(opener, {
      ...source,
      pinId,
    });
  return editPortalCard(owner, card, source.ownerId, pin, opener);
}
/** @type {typeof import('../compat/runtime-contracts').openSourceCardPhoto} */
export function openSourceCardPhoto(source, pinId) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (
    card?.type !== 'photos' ||
    (pinId && dashboardCardPin(source.ownerId, source.cardId)?.id !== pinId)
  )
    return;
  const gallery = galleryCardSource(source.ownerId, card);
  if (gallery) editProfileItem(gallery.ownerId, gallery.card, undefined, card);
}
/** @type {typeof import('../compat/runtime-contracts').openSourceRoutineSchedule} */
export function openSourceRoutineSchedule(source, opener) {
  const owner = portalById(source.ownerId);
  const card = owner?.cards.find((card) => card.id === source.cardId);
  if (!isDashboardPinBoard(source.ownerId) || card?.type !== 'routine') return;
  if (opener)
    reactCardSettingsOpeners.set(opener, {
      ...source,
      variant: 'scheduled-routine',
    });
  editDashboardRoutine(source.ownerId, source.cardId, opener);
}
let initialized = false;
export function initializeCardControlsModule() {
  if (initialized) return;
  initialized = true;
  reactHeaderCardTypes = new Set([
    'notes',
    'links',
    'reading',
    'tasks',
    'routine',
    'photos',
    'upcoming',
    'music-favorites',
  ]);
  reactCardSettingsOpeners = new WeakMap();
}
