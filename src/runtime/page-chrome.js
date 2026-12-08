import { areaPeopleURL } from '../domain/people-routes';
import { appearance, openAppearance, openDisplayName, saveAppearance } from './account.js';
import { currentPortalId, state, storageOK } from './app.js';
import { edit } from './editor-routing.js';
import { openDailyHistory } from './daily-history.js';
import { openMediaLibrary } from './media.js';
import {
  RELATIONSHIPS_ID,
  areaHasPeopleTab,
  currentPerson,
  isPeopleDirectoryRoute,
  personReturnLink,
} from './people.js';
import { PROFILE_ROUTE, portalById } from './portal-cards.js';
import {
  activePortalTab,
  addPortalTab,
  canRemovePeopleTab,
  portalTabURL,
  relationshipsOverview,
  removePeopleTab,
  removePortalTab,
  savePortalTabTitle,
} from './portal-tabs.js';
import { editProfileAvatar, profileAvatarPhoto } from './profile.js';
import { openHqSearch } from './search.js';
// Source-bound projections and commands for the React top bar and Area tabs.
export function readTopBarSnapshot(host) {
  return createTopBarSnapshot({
    title: host.dataset.topBarTitle ?? '',
    date: host.dataset.topBarDate ?? '',
    dashboard: host.dataset.dashboard === 'true',
    areaPage: host.dataset.areaPage === 'true',
    personId: host.dataset.personId ?? '',
  });
}
/** @returns {import('../state/page-chrome').TopBarSnapshot} */
export function createTopBarSnapshot({ title, date, dashboard, areaPage, personId }) {
  const photo = profileAvatarPhoto(state.profile);
  const crop = state.profile.avatar;
  const parent = personId ? personReturnLink() : undefined;
  return Object.freeze({
    title,
    date,
    dashboard,
    areaPage,
    ownerId: currentPortalId(),
    personId,
    personLabel: currentPerson()?.name ?? '',
    parentHref: parent?.href ?? '',
    parentLabel: parent?.label ?? '',
    storageOK,
    avatar: photo
      ? Object.freeze({
          image: photo.image,
          x: crop.x,
          y: crop.y,
          zoom: crop.zoom,
        })
      : null,
  });
}
/** @type {typeof import('../compat/runtime-contracts').runTopBarAction} */
export function runTopBarAction(action, source, opener) {
  if (action === 'history') openDailyHistory();
  else if (action === 'search') openHqSearch();
  else if (action === 'theme')
    saveAppearance({
      ...appearance,
      mode: appearance.mode === 'dark' ? 'light' : 'dark',
    });
  else if (action === 'appearance') openAppearance(opener);
  else if (action === 'display-name') openDisplayName(opener);
  else if (action === 'profile-avatar') editProfileAvatar(state.profile);
  else if (action === 'media-library') openMediaLibrary();
  else if (source.ownerId === currentPortalId()) {
    if (action === 'area' && state.areas.some((area) => area.id === source.ownerId)) edit('area');
    else if (action === 'person' && currentPerson()?.id === source.personId)
      edit('person', source.personId);
  }
}
/** @type {typeof import('../compat/runtime-contracts').readPortalTabsSnapshot} */
export function readPortalTabsSnapshot(ownerId) {
  const portal = portalById(ownerId);
  const boardTab = activePortalTab(portal);
  const active = boardTab ?? (areaHasPeopleTab(portal) ? relationshipsOverview : null);
  if (!portal || !active || ownerId === PROFILE_ROUTE) return null;
  const people = isPeopleDirectoryRoute(portal);
  const canRename = !people && active !== relationshipsOverview;
  const links = [];
  if (ownerId === RELATIONSHIPS_ID || !boardTab) {
    links.push({
      id: 'overview',
      href: portalTabURL(ownerId),
      title: relationshipsOverview.title,
      current: !people && active === relationshipsOverview,
    });
  }
  for (const tab of portal.tabs ?? [])
    links.push({
      id: `tab:${tab.id}`,
      href: portalTabURL(ownerId, tab.id),
      title: tab.title,
      current: !people && tab === active,
      reorderId: tab.id,
    });
  if (areaHasPeopleTab(portal))
    links.splice(ownerId === RELATIONSHIPS_ID ? 1 : links.length, 0, {
      id: 'people',
      href: areaPeopleURL(ownerId),
      title: 'People',
      current: people,
    });
  return Object.freeze({
    ownerId,
    restoreId: state.restoreId,
    label: portal.name,
    people,
    canRename,
    canRemove: canRename || canRemovePeopleTab(portal),
    activeId: active.id,
    activeTitle: people ? 'People' : active.title,
    links: Object.freeze(links.map((link) => Object.freeze(link))),
  });
}
/** @type {typeof import('../compat/runtime-contracts').runPortalTabAction} */
export function runPortalTabAction(action, source) {
  if (state.restoreId !== source.restoreId) return;
  const portal = state.areas.find((area) => area.id === source.ownerId);
  if (!portal) return;
  if (action === 'add') return addPortalTab(portal);
  if (action === 'remove' && source.people) return removePeopleTab(portal);
  const tab = portal.tabs?.find((tab) => tab.id === source.activeId);
  if (action === 'remove' && tab) return removePortalTab(portal, tab);
}
/** @type {typeof import('../compat/runtime-contracts').renameSourcePortalTab} */
export function renameSourcePortalTab(source, title) {
  if (state.restoreId !== source.restoreId || !title.trim()) return false;
  const portal = state.areas.find((area) => area.id === source.ownerId);
  const tab = portal?.tabs?.find((tab) => tab.id === source.activeId);
  if (!tab) return false;
  savePortalTabTitle(tab, title.trim());
  return true;
}
