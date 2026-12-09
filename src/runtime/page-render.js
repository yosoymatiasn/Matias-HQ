import { currentRoute, replaceRoute, routeHref } from '../app/navigation';
import { areaNavigationHref, readAreaRoute } from '../domain/area-routes';
import {
  areaPeopleURL,
  canonicalPeopleHref,
  isPeopleDirectoryStore,
} from '../domain/people-routes';
import { PINBOARD_ROUTE } from './pinboard.js';
import { helpTopicFromHash, helpTopics } from '../domain/help-routes';
import { hqBeta } from '../domain/release-mode';
import { NYC_ROUTE, renderNyc } from './nyc.js';
import { comparisonRenderers, nativePreviewMarkup } from '../compat/rendering-mode';
import { sidebarAreaSections } from './area-organizer.js';
import { finishCardTitleEdit, portalById, areaPageActions, renderPortal } from './portal-cards.js';
import { finishTaskTextEdit, closeQuickTaskDate } from './task-dates.js';
import { sandboxPreview, SANDBOX_ROUTE, renderSandbox, bindSandboxColumns } from './sandbox.js';
import { refreshPortalLayout } from './card-layout.js';
import { refreshNativeSidebarHomeLabel, renderTopBar } from './account.js';
import { legacyRoutineDestination } from './daily-routines.js';
import {
  RELATIONSHIPS_ID,
  currentPerson,
  peopleDirectoryURL,
  personEditButton,
  personReturnLink,
  renderPersonProfile,
  renderPeopleDirectory,
} from './people.js';
import {
  syncMusicTaskContext,
  syncMusicFavoriteButton,
  loadVisibleMusicAlbumOrders,
} from './music.js';
import { renderDashboard } from './dashboard.js';
import { refreshDashboardWeather } from './weather.js';
import { revealHqTarget } from './search.js';
import { state, currentPortalId } from './app.js';
import { esc } from './html.js';

export let sidebarMarkup;
export function renderSidebar(area, nyc, sandbox = false, help = false) {
  const pinboard = currentRoute() === PINBOARD_ROUTE;
  const activeHref =
    sandbox || help || currentRoute() === peopleDirectoryURL || (!area && currentPerson())
      ? ''
      : nyc
        ? NYC_ROUTE
        : pinboard
          ? PINBOARD_ROUTE
          : area
            ? areaNavigationHref(area)
            : '#home';
  if (window.hqBridge?.renderSidebar(activeHref)) return;
  if (!comparisonRenderers) return;
  refreshNativeSidebarHomeLabel();
  const link = (href, icon, label) => `<a href="${routeHref(href)}">
    <span class="nav-icon" aria-hidden="true">${esc(icon)}</span><span>${esc(label)}</span>
  </a>`;
  const areaLink = (item) =>
    link(areaNavigationHref(item), item.icon === '○' ? '' : item.icon, item.name);
  const sections = sidebarAreaSections();
  const grouped = sections.slice(0, -1).filter((group) => group.areas.length);
  const ungrouped = sections.at(-1).areas;
  const groupMarkup = grouped
    .map(
      (group) => `<div class="nav-area-group">
    <button class="nav-area-group-toggle" type="button" data-toggle-area-group="${esc(group.id)}"
      aria-controls="sidebar-group-${esc(group.id)}"><span class="disclosure-chevron" aria-hidden="true"></span><span>${esc(group.name)}</span></button>
    <div id="sidebar-group-${esc(group.id)}">${group.areas.map(areaLink).join('')}</div>
  </div>`,
    )
    .join('');
  const markup = `<div class="nav-primary">
    ${link('#home', '⌂', 'Dashboard')}
    ${link(PINBOARD_ROUTE, '✧', 'Pinboard')}
    ${link(NYC_ROUTE, '◇', 'Around Town')}
  </div><div class="nav-group" role="group" aria-label="Areas">
    <div class="nav-group-heading"><div class="nav-label" aria-hidden="true">Areas</div>
      <div class="nav-group-actions">
        <button class="sidebar-add" id="sidebar-area-groups" type="button"
          data-edit="area-groups" aria-label="Manage Areas" title="Manage Areas" aria-haspopup="dialog">⋯</button>
        <button class="sidebar-add sidebar-add-area" type="button" data-edit="new-area" aria-label="Add area" title="Add area" aria-haspopup="dialog">
          <span class="sidebar-add-area-symbol" aria-hidden="true">+</span><span class="sidebar-add-area-label" aria-hidden="true">Add area</span>
        </button>
      </div>
    </div>
    ${groupMarkup}
    ${ungrouped.length ? `<div class="nav-loose-areas">${ungrouped.map(areaLink).join('')}</div>` : ''}
  </div>`;
  const nav = document.querySelector('#nav');
  if (sidebarMarkup !== markup) {
    nav.innerHTML = markup;
    sidebarMarkup = markup;
  }
  syncSidebarAreaGroups(nav);
  const currentLink = nav.querySelector('[aria-current="page"]');
  const activeLink = activeHref ? nav.querySelector(`a[href="${routeHref(activeHref)}"]`) : null;
  if (currentLink === activeLink) return;
  currentLink?.removeAttribute('aria-current');
  activeLink?.setAttribute('aria-current', 'page');
}
export function syncSidebarAreaGroups(nav) {
  for (const button of nav.querySelectorAll('[data-toggle-area-group]')) {
    const group = state.areaGroups.find((item) => item.id === button.dataset.toggleAreaGroup);
    if (!group) continue;
    button.setAttribute('aria-expanded', String(!group.collapsed));
    button.nextElementSibling.hidden = group.collapsed;
  }
}
export function render() {
  window.hqBridge?.beforeRender();
  finishCardTitleEdit({
    rendering: true,
  });
  finishTaskTextEdit({
    rendering: true,
  });
  closeQuickTaskDate();
  const main = document.querySelector('#main');
  if (nativePreviewMarkup && sandboxPreview && sandboxPreview.group !== 'Pages') {
    window.hqBridge?.releasePage();
    document.title = sandboxPreview.label + ' · Sandbox';
    main.innerHTML =
      sandboxPreview.render?.() ??
      (sandboxPreview.group === 'Dialogs'
        ? '<div class="sandbox-dialog-launch"><button type="button" class="text-button" data-sandbox-reopen>Open dialog</button></div>'
        : '');
    window.hqBridge?.afterRender();
    refreshPortalLayout();
    return;
  }
  if (!sandboxPreview && currentRoute() === SANDBOX_ROUTE) {
    replaceRoute(SANDBOX_ROUTE);
    window.hqBridge?.releasePage();
    document.title = 'Sandbox · Personal HQ';
    renderSidebar(undefined, false, true);
    main.innerHTML =
      renderTopBar({
        title: 'Sandbox',
      }) + renderSandbox();
    bindSandboxColumns();
    window.hqBridge?.afterRender();
    return;
  }
  const peopleHref = canonicalPeopleHref(currentRoute());
  if (peopleHref !== currentRoute()) replaceRoute(peopleHref);
  const legacyRoutine = legacyRoutineDestination(currentRoute());
  if (legacyRoutine) replaceRoute(legacyRoutine.href);
  const nyc = currentRoute() === NYC_ROUTE;
  const id = currentPortalId();
  const help = hqBeta && !sandboxPreview ? helpTopicFromHash(currentRoute()) : undefined;
  const candidate =
    nyc || help || currentRoute() === peopleDirectoryURL ? undefined : portalById(id);
  const hiddenStore = isPeopleDirectoryStore(candidate);
  if (
    (hiddenStore && currentRoute() === '#' + encodeURIComponent(candidate.id)) ||
    ((!candidate || hiddenStore) && currentRoute() === areaPeopleURL(RELATIONSHIPS_ID))
  )
    replaceRoute(peopleDirectoryURL);
  const portal = hiddenStore ? undefined : candidate;
  const areaRoute = portal && readAreaRoute(currentRoute(), state.areas);
  if (areaRoute && areaRoute.area === portal) {
    const canonical = areaNavigationHref(portal, areaRoute.suffix);
    if (canonical !== currentRoute()) replaceRoute(canonical);
  }
  replaceRoute(currentRoute());
  const centralPeople = currentRoute() === peopleDirectoryURL;
  const person = id === RELATIONSHIPS_ID ? currentPerson() : undefined;
  const home = !portal && !person && !nyc && !help && !centralPeople;
  const pinboard = id === PINBOARD_ROUTE;
  const areaPage = !home && !nyc && !help && !person && !pinboard && !centralPeople;
  const title = help
    ? 'Help Center'
    : centralPeople
      ? 'People'
      : (person?.name ?? (nyc ? 'Around Town' : pinboard ? 'Pinboard' : portal?.name));
  document.title = title
    ? (help ? helpTopics[help] + ' · ' : '') + title + ' · Personal HQ'
    : 'Personal HQ';
  renderSidebar(portal, nyc, false, Boolean(help));
  syncMusicTaskContext();
  syncMusicFavoriteButton();
  if (
    !window.hqBridge?.tryPageView({ home, nyc, help, id, personId: person?.id, title, areaPage }) &&
    comparisonRenderers
  ) {
    const parent = person ? personReturnLink() : undefined;
    const beforeTitle = parent
      ? `<a class="portal-icon-button app-parent-link" href="${esc(routeHref(parent.href))}" aria-label="${esc(parent.label)}" title="${esc(parent.label)}">←</a>`
      : '';
    const pageActions = person ? personEditButton(person) : areaPage ? areaPageActions() : '';
    const content = help
      ? ''
      : home
        ? renderDashboard()
        : nyc
          ? renderNyc()
          : person
            ? renderPersonProfile(person)
            : centralPeople
              ? renderPeopleDirectory()
              : renderPortal(portal, id);
    main.innerHTML =
      renderTopBar({
        dashboard: home,
        areaPage,
        title,
        beforeTitle,
        pageActions,
        personId: person?.id,
      }) + content;
  }
  window.hqBridge?.afterRender();
  loadVisibleMusicAlbumOrders();
  refreshPortalLayout();
  if (home && !sandboxPreview) refreshDashboardWeather();
  if (legacyRoutine)
    return revealHqTarget({
      cardId: legacyRoutine.card.id,
    });
}
export function setSidebarMarkup(next) {
  return (sidebarMarkup = next);
}
