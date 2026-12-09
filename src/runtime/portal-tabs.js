import { currentRoute, navigateRoute, replaceRoute, routeHref } from '../app/navigation';
import { areaRosterHref, areaTabHref, readAreaRoute } from '../domain/area-routes';
import { comparisonRenderers } from '../compat/rendering-mode';
import { confirmHqAction } from './browser-feedback.js';
import { dialog, save, state } from './app.js';
import { esc } from './html.js';
import { render } from './page-render.js';
import { addPeopleTab, canAddPeopleTab, commitAreaTab } from './area-editor.js';
import {
  RELATIONSHIPS_ID,
  areaHasPeopleTab,
  clearPeopleAreaMemberships,
  isPeopleDirectoryRoute,
} from './people.js';
import { PROFILE_ROUTE, portalById, portalEditor } from './portal-cards.js';
import { reorderEntries } from './reorder.js';
export const actingTabs = [
  {
    id: 'work',
    title: 'Work',
  },
  {
    id: 'materials',
    title: 'Materials',
  },
  {
    id: 'resources',
    title: 'Resources',
  },
];
export const relationshipsOverview = {
  id: 'overview',
  title: 'Overview',
};
export function portalCardTabs(portal) {
  const tabs = portal?.tabs ?? [];
  return portal?.id === RELATIONSHIPS_ID ? [relationshipsOverview, ...tabs] : tabs;
}
export function initializeActingTabs(data) {
  const acting = data.areas.find((area) => area.id === 'acting');
  if (!acting || acting.tabs !== undefined) return;
  acting.tabs = actingTabs.map((tab) => ({
    ...tab,
  }));
  for (const card of acting.cards) {
    if (card.type === 'tasks' || card.type === 'routine') card.tabId = 'work';
    else if (
      card.type === 'photos' ||
      card.id === 'links' ||
      /casting profiles|headshots?|résumé|resume|reel/i.test(card.title)
    ) {
      card.tabId = 'materials';
    } else card.tabId = 'resources';
  }
}
export function validPortalTabs(tabs) {
  if (tabs === undefined) return true;
  return (
    Array.isArray(tabs) &&
    tabs.every(
      (tab) =>
        tab &&
        typeof tab.id === 'string' &&
        tab.id &&
        typeof tab.title === 'string' &&
        tab.title.trim(),
    ) &&
    new Set(tabs.map((tab) => tab.id)).size === tabs.length
  );
}
export function portalTabURL(portalId, tabId) {
  return `#${encodeURIComponent(portalId)}${tabId ? '/tab/' + encodeURIComponent(tabId) : ''}`;
}
export function requestedPortalTabId() {
  const route = readAreaRoute(currentRoute(), state.areas);
  const [, segment, raw = ''] = (route?.suffix ?? currentRoute()).split('/');
  if (segment !== 'tab') return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}
export function activePortalTab(portal) {
  const tabs = portalCardTabs(portal);
  return tabs.find((tab) => tab.id === requestedPortalTabId()) ?? tabs[0];
}
export function tabForCard(portal, card) {
  const tabs = portalCardTabs(portal);
  return tabs.find((tab) => tab.id === card.tabId) ?? tabs[0];
}
export function visiblePortalCards(portal) {
  const active = activePortalTab(portal);
  return active
    ? portal.cards.filter((card) => tabForCard(portal, card)?.id === active.id)
    : portal.cards;
}
export function canRemovePeopleTab(portal) {
  return (
    portal?.id !== RELATIONSHIPS_ID && portal?.peopleTab === true && isPeopleDirectoryRoute(portal)
  );
}
export function renderPortalTabs(portal, portalId) {
  if (portalId === PROFILE_ROUTE) return '';
  const boardTab = activePortalTab(portal);
  const active = boardTab ?? (areaHasPeopleTab(portal) ? relationshipsOverview : undefined);
  if (!active) return '';
  const ownDirectory = portalId === RELATIONSHIPS_ID;
  const overview = ownDirectory || !boardTab;
  const people = isPeopleDirectoryRoute(portal);
  const canRename = !people && active !== relationshipsOverview;
  const canRemove = canRename || canRemovePeopleTab(portal);
  const activeTitle = people ? 'People' : active.title;
  const tabLink = (
    href,
    title,
    current,
    reorder = '',
  ) => `<a href="${routeHref(href)}" draggable="false"
    ${current ? 'aria-current="page"' : ''}${reorder}>${esc(title)}</a>`;
  return `<div class="portal-tab-bar" data-portal-tabs="${esc(portalId)}">
    <div class="portal-tab-controls">
      <nav class="portal-tab-list" aria-label="${esc(portal.name)} tabs" data-reorder-group data-reorder-layout="grid" data-reorder-tabs="${esc(portalId)}">
        ${overview ? tabLink(areaTabHref(portal), relationshipsOverview.title, !people && active === relationshipsOverview) : ''}
        ${ownDirectory ? tabLink(areaRosterHref(portal), 'People', people) : ''}
        ${(portal.tabs ?? []).map((tab) => tabLink(areaTabHref(portal, tab.id), tab.title, !people && tab === active, ` data-reorder-item="${esc(tab.id)}"`)).join('')}
        ${!ownDirectory && areaHasPeopleTab(portal) ? tabLink(areaRosterHref(portal), 'People', people) : ''}
      </nav>
      ${
        !people || canRemove
          ? `<div class="portal-tab-actions">
        ${
          people
            ? ''
            : `<button type="button" class="portal-icon-button portal-tab-add" data-edit="new-tab"
          aria-label="Add tab" title="Add tab" aria-haspopup="dialog"><span aria-hidden="true">+</span></button>`
        }
        ${
          canRemove
            ? `<details class="portal-tab-menu">
          <summary class="portal-icon-button" aria-label="Options for ${esc(activeTitle)}" title="Tab options">⋯</summary>
          <div>
          ${canRename ? '<button type="button" class="text-button" data-edit="rename-tab">Rename tab</button>' : ''}
          <button type="button" class="text-button nyc-delete" data-edit="remove-tab">Remove tab</button></div>
        </details>`
            : ''
        }
      </div>`
          : ''
      }
    </div>
    ${
      canRename
        ? `<form class="portal-tab-editor" id="portal-tab-editor" autocomplete="off" hidden>
      <input name="tabTitle" aria-label="Tab name" placeholder="Tab name" maxlength="250" required>
      <button type="submit" class="primary">Save</button>
      <button type="button" class="text-button" data-cancel-tab-edit>Cancel</button>
    </form>`
        : ''
    }
  </div>`;
}
export function addPortalTab(portal) {
  if (
    window.hqBridge?.tryAreaEditor({
      kind: 'tab',
      id: portal.id,
    })
  )
    return;
  if (!comparisonRenderers) return;
  const restoreId = state.restoreId;
  const form = portalEditor(
    'Add tab',
    '<label>Tab name<input name="tabTitle" maxlength="250" required autofocus></label>' +
      (canAddPeopleTab(portal)
        ? '<button class="text-button area-people-action" type="button" data-add-people-tab>Add People tab</button>'
        : ''),
    (fields) => commitAreaTab(portal.id, fields.tabTitle.value),
    'Add tab',
  );
  form.querySelector('[data-add-people-tab]')?.addEventListener('click', () => {
    if (dialog.open && restoreId === state.restoreId) addPeopleTab(portal.id);
  });
}
export function renamePortalTab(tab) {
  const form = document.querySelector('#portal-tab-editor');
  if (!form) return;
  const input = form.querySelector('[name="tabTitle"]');
  const menu = document.querySelector('.portal-tab-menu');
  const opener = menu?.querySelector('summary');
  if (menu) menu.open = false;
  const cancel = () => {
    form.hidden = true;
    opener?.focus();
  };
  form.querySelector('[data-cancel-tab-edit]').onclick = cancel;
  form.onkeydown = (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    cancel();
  };
  input.oninput = () => input.setCustomValidity('');
  form.onsubmit = (event) => {
    event.preventDefault();
    const title = input.value.trim();
    if (!title) {
      input.setCustomValidity('Enter a tab name.');
      input.reportValidity();
      return;
    }
    savePortalTabTitle(tab, title);
  };
  input.value = tab.title;
  input.setCustomValidity('');
  form.hidden = false;
  input.focus();
  input.select();
}
export function savePortalTabTitle(tab, title) {
  tab.title = title;
  save();
  render();
  document.querySelector('.portal-tab-list [aria-current="page"]')?.focus({
    preventScroll: true,
  });
}
function focusActiveTab() {
  (
    document.querySelector('.portal-tab-list [aria-current="page"]') ??
    document.querySelector('.area-options')
  )?.focus();
}
export async function removePeopleTab(portal) {
  const isCurrent = () => state.areas.includes(portal) && canRemovePeopleTab(portal);
  if (!isCurrent()) return;
  const menu = document.querySelector('.portal-tab-menu');
  if (menu) {
    menu.open = false;
    menu.querySelector('summary')?.focus({ preventScroll: true });
  }
  const restoreId = state.restoreId;
  if (
    !(await confirmHqAction(
      'Remove the People tab and unlink everyone from this Area? Their profiles stay in People.',
    )) ||
    state.restoreId !== restoreId ||
    !isCurrent()
  )
    return;
  delete portal.peopleTab;
  clearPeopleAreaMemberships(portal.id);
  save();
  replaceRoute(areaTabHref(portal));
  render();
  focusActiveTab();
}
export async function removePortalTab(portal, tab) {
  const menu = document.querySelector('.portal-tab-menu');
  if (menu) menu.open = false;
  const remaining = portal.tabs.filter((item) => item !== tab);
  const cards = portal.cards.filter((card) => tabForCard(portal, card) === tab);
  if (
    cards.length &&
    !(await confirmHqAction(
      remaining.length
        ? `Remove “${tab.title}” and move its cards to “${remaining[0].title}”?`
        : `Remove “${tab.title}” and keep its cards in the Area?`,
    ))
  )
    return;
  for (const card of cards) {
    if (remaining.length) card.tabId = remaining[0].id;
    else delete card.tabId;
  }
  portal.tabs = remaining;
  save();
  navigateRoute(areaTabHref(portal, remaining[0]?.id));
  render();
  focusActiveTab();
}
export function movePortalTab(portalId, sourceId, targetId) {
  const portal = portalById(portalId);
  if (!portal?.tabs) return;
  const active = activePortalTab(portal);
  const ordered = reorderEntries(portal.tabs, sourceId, targetId);
  if (ordered === portal.tabs) return;
  for (const card of portal.cards) card.tabId = tabForCard(portal, card)?.id;
  portal.tabs = ordered;
  if (!requestedPortalTabId() && active && active !== ordered[0]) {
    replaceRoute(areaTabHref(portal, active.id));
  }
  save();
  render();
  const index = ordered.findIndex((tab) => tab.id === sourceId);
  document.querySelector('#list-order-status').textContent =
    `${ordered[index].title} moved to position ${index + 1} of ${ordered.length}`;
}
let initialized = false;
export function initializePortalTabsModule() {
  if (initialized) return;
  initialized = true;
  document.addEventListener('click', (event) => {
    const menu = document.querySelector('.portal-tab-menu[open]');
    if (menu && !menu.closest('[data-react-tabs]') && !menu.contains(event.target))
      menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]'))
      return;
    const menu = document.querySelector('.portal-tab-menu[open]');
    if (!menu || menu.closest('[data-react-tabs]')) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary')?.focus({
      preventScroll: true,
    });
  });
}
