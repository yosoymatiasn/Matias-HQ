import { sidebarHomeLabel } from '../domain/dashboard-greeting';
import { areaNavigationHref, RELATIONSHIPS_ID } from '../domain/people-routes';
import { comparisonRenderers } from '../compat/rendering-mode';
import { currentPortalId, persistSidebar, save, state, updateSidebar } from './app.js';
import { edit } from './editor-routing.js';
import { renderSidebar, setSidebarMarkup, syncSidebarAreaGroups } from './page-render.js';
import { editAreaOrganizer, sidebarAreaSections } from './area-organizer.js';
import { importHqBackup } from './backup.js';
import { NYC_ROUTE } from './nyc.js';
import { portalById } from './portal-cards.js';
import { SANDBOX_ROUTE } from './sandbox.js';
export let sidebarSnapshotKey;
export let sidebarSnapshot;
/** @type {typeof import('../compat/runtime-contracts').readSidebarSnapshot} */
export function readSidebarSnapshot(activeHref) {
  const sections = sidebarAreaSections()
    .filter((section) => section.areas.length)
    .map((section) => ({
      id: section.id,
      label: section.name ?? '',
      collapsed: Boolean(section.collapsed),
      links: section.areas.map((area) => ({
        id: area.id,
        href: areaNavigationHref(area),
        icon: area.icon,
        label: area.name,
      })),
    }));
  const next = {
    activeHref,
    homeLabel: sidebarHomeLabel(state.preferences.displayName),
    pinned: state.preferences.sidebar.pinned,
    canAddPeople: !state.areas.some(({ id }) => id === RELATIONSHIPS_ID),
    sections,
  };
  const key = JSON.stringify(next);
  if (key === sidebarSnapshotKey) return sidebarSnapshot;
  sidebarSnapshotKey = key;
  sidebarSnapshot = Object.freeze({
    ...next,
    sections: Object.freeze(
      sections.map((section) =>
        Object.freeze({
          ...section,
          links: Object.freeze(section.links.map((link) => Object.freeze(link))),
        }),
      ),
    ),
  });
  return sidebarSnapshot;
}
/** @type {typeof import('../compat/runtime-contracts').toggleSidebarGroup} */
export function toggleSidebarGroup(id) {
  const group = state.areaGroups.find((item) => item.id === id);
  if (!group) return;
  group.collapsed = !group.collapsed;
  const nav = document.querySelector('#nav');
  if (!nav.closest('[data-react-sidebar]')) syncSidebarAreaGroups(nav);
  save();
}
/** @type {typeof import('../compat/runtime-contracts').toggleSidebarPin} */
export function toggleSidebarPin() {
  const preferences = state.preferences.sidebar;
  preferences.pinned = !preferences.pinned;
  persistSidebar();
}
/** @type {typeof import('../compat/runtime-contracts').openSidebarEditor} */
export function openSidebarEditor(kind) {
  if (kind === 'groups') editAreaOrganizer();
  else if (kind === 'area') edit('new-area');
  else if (kind === 'people') edit('new-people-directory');
}
/** @type {typeof import('../compat/runtime-contracts').importSidebarBackup} */
export function importSidebarBackup(input) {
  return importHqBackup({
    currentTarget: input,
  });
}
/** @type {typeof import('../compat/runtime-contracts').restoreLegacySidebar} */
export function restoreLegacySidebar() {
  if (!comparisonRenderers) return;
  setSidebarMarkup('');
  renderSidebar(
    portalById(currentPortalId()),
    location.hash === NYC_ROUTE,
    location.hash === SANDBOX_ROUTE,
  );
  updateSidebar();
}
