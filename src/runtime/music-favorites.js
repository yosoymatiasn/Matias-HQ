import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { currentPortalId, dialog, state } from './app.js';
import { dashboardCardPin } from './dashboard.js';
import {
  musicCommand,
  musicFavoritesCard,
  removeMusicFavorite,
  renderMusicFavorites,
  showMusicDock,
  spotifyReference,
} from './music.js';
import { DASHBOARD_PORTAL_ID, makePortalCard, portalById, portalEditor } from './portal-cards.js';
import { activePortalTab, portalCardTabs } from './portal-tabs.js';
/** @type {typeof import('../compat/runtime-contracts').musicFavoritesSnapshots} */
export let musicFavoritesSnapshots;
/** @type {typeof import('../compat/runtime-contracts').musicFavoritesTarget} */
export function musicFavoritesTarget(host) {
  return Object.freeze({
    ownerId: host.dataset.owner,
    cardId: host.dataset.card,
    restoreId: state.restoreId,
    pinId: host.closest('[data-dashboard-pin]')?.dataset.dashboardPin,
  });
}
export function currentMusicFavorites(target) {
  if (target.restoreId !== state.restoreId) return;
  const card = portalById(target.ownerId)?.cards.find((card) => card.id === target.cardId);
  if (
    card?.type !== 'music-favorites' ||
    (target.pinId && dashboardCardPin(target.ownerId, target.cardId)?.id !== target.pinId)
  )
    return;
  return card;
}
/** @type {typeof import('../compat/runtime-contracts').readMusicFavorites} */
export function readMusicFavorites(target) {
  const card = currentMusicFavorites(target);
  return card
    ? cacheActionRowProjection(musicFavoritesSnapshots, JSON.stringify(target), {
        items: card.items.map(({ id, title, artist }) => ({
          id,
          title,
          artist,
        })),
      })
    : null;
}
/** @type {typeof import('../compat/runtime-contracts').musicFavoriteAction} */
export function musicFavoriteAction(target, id, action, keyboard = false) {
  const card = currentMusicFavorites(target);
  const item = card?.items.find((item) => item.id === id);
  if (!item) return;
  if (action === 'play') {
    const uri = spotifyReference(item.id);
    if (uri) {
      showMusicDock(true);
      void musicCommand('play', uri, item.title);
    }
  } else if (action === 'remove')
    removeMusicFavoriteFromView(card, id, target.ownerId, target.pinId, keyboard);
}
export function removeMusicFavoriteFromView(card, id, ownerId, pinId, keyboard) {
  if (!removeMusicFavorite(card, id, ownerId)) return;
  if (keyboard)
    return document.querySelector('#toast-undo').focus({
      preventScroll: true,
    });
  const panel = [
    ...document.querySelectorAll(pinId ? '[data-dashboard-pin]' : '[data-reorder-item]'),
  ].find((panel) =>
    pinId ? panel.dataset.dashboardPin === pinId : panel.dataset.reorderItem === card.id,
  );
  (
    panel?.querySelector('[data-play-music]') ?? panel?.querySelector('[data-edit-card-title]')
  )?.focus({
    preventScroll: true,
  });
}
/** @type {typeof import('../compat/runtime-contracts').restoreMusicFavorites} */
export function restoreMusicFavorites(host, target) {
  if (!comparisonRenderers) return;
  const card = currentMusicFavorites(target);
  host.innerHTML = card ? renderMusicFavorites(card, target.ownerId) : '';
}
export function commitFavoritePlacement(track, destination) {
  const portal = portalById(destination);
  if (destination !== DASHBOARD_PORTAL_ID && !state.areas.includes(portal)) return false;
  const existing = musicFavoritesCard();
  if (existing) {
    if (!existing.items.some((item) => item.id === track.id))
      existing.items.unshift({
        ...track,
      });
    return true;
  }
  const card = makePortalCard('music-favorites', 'Favorites', [
    {
      ...track,
    },
  ]);
  const tab =
    destination === currentPortalId() ? activePortalTab(portal) : portalCardTabs(portal)[0];
  if (tab) card.tabId = tab.id;
  portal.cards.unshift(card);
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').createFavoritePlacementSession} */
export function createFavoritePlacementSession(renderer, track) {
  const restoreId = state.restoreId;
  const savedTrack = {
    ...track,
  };
  const opening = cacheActionRowProjection(new Map(), 'opening', {
    choices: [
      {
        id: DASHBOARD_PORTAL_ID,
        name: 'Dashboard',
      },
      ...state.areas.map(({ id, name }) => ({
        id,
        name,
      })),
    ],
    selected: state.areas.some((area) => area.id === currentPortalId())
      ? currentPortalId()
      : DASHBOARD_PORTAL_ID,
  });
  let submit;
  const replacing = dialog.open;
  const fields = portalEditor('Place Favorites', '', () => submit?.() ?? false, 'Save track');
  let active = true;
  const session = {
    opening,
    commit(destination) {
      if (
        !active ||
        !dialog.open ||
        state.restoreId !== restoreId ||
        !opening.choices.some((choice) => choice.id === destination)
      )
        return false;
      if (!commitFavoritePlacement(savedTrack, destination)) return false;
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
  if (replacing) fields.querySelector('select')?.focus();
  return session;
}
let initialized = false;
export function initializeMusicFavoritesModule() {
  if (initialized) return;
  initialized = true;
  musicFavoritesSnapshots = new Map();
}
