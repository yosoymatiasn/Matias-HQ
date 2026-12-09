import { navigateRoute, currentRoute } from '../app/navigation';
import { helpTopics } from '../domain/help-routes';
import { hqBeta } from '../domain/release-mode';
import { isCheckInCard } from '../domain/check-ins';
import { normalizeSearchText } from '../domain/search-text';
import { isPeopleDirectoryStore, peopleDirectoryURL } from '../domain/people-routes';
import { comparisonRenderers } from '../compat/rendering-mode';
import { currentPortalId, save, state } from './app.js';
import { esc } from './html.js';
import { render } from './page-render.js';
import { NYC_ROUTE, nycEntries, nycFilters, nycMatches, nycUnsorted } from './nyc.js';
import { currentPerson, personAreaIds, personURL, relationshipsArea } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  DASHBOARD_PORTAL_ID,
  portalById,
  portalCardItems,
  portalCardLabel,
} from './portal-cards.js';
import { tabForCard } from './portal-tabs.js';
import { areaNavigationHref, areaTabHref, readAreaRoute } from '../domain/area-routes';
import { readingCardAt, readingDocument } from './spanish-reading.js';
export let hqSearchDialog;
export let hqSearchIndex;
export let pendingSearchResult;
export function hqSearchText(value) {
  return normalizeSearchText(value);
}
export function collectHqSearchResults() {
  const results = [
    {
      title: 'People',
      context: 'HQ',
      type: 'Directory',
      keywords: 'people directory',
      href: peopleDirectoryURL,
      scope: peopleDirectoryURL,
    },
  ];
  if (hqBeta) {
    for (const [topic, title] of Object.entries(helpTopics)) {
      results.push({
        title: topic === 'getting-started' ? 'Help Center' : title,
        context: 'HQ Help',
        type: 'Page',
        href: '#help/' + topic,
        scope: '#help',
        keywords: topic === 'getting-started' ? 'getting started help guide' : undefined,
      });
    }
  }
  const people = relationshipsArea()?.people ?? [];
  const portals = [
    {
      portal: state.dashboard,
      href: DASHBOARD_PORTAL_ID,
      scope: DASHBOARD_PORTAL_ID,
      name: 'Dashboard',
    },
    {
      portal: state.pinboard,
      href: PINBOARD_ROUTE,
      scope: PINBOARD_ROUTE,
      name: 'Pinboard',
    },
    ...state.areas
      .filter((area) => !isPeopleDirectoryStore(area))
      .map((portal) => ({
        portal,
        href: areaTabHref(portal),
        scope: portal.id,
        name: portal.name,
        tabs: true,
      })),
    ...people.map((portal) => ({
      portal,
      href: personURL(portal.id),
      scope: personURL(portal.id),
      name: portal.name,
      person: true,
    })),
  ];
  for (const { portal, href, scope, name, tabs, person } of portals) {
    const areaIds = person ? personAreaIds(portal) : undefined;
    const context = person ? `People › ${name}` : name;
    results.push({
      title: name,
      context: person ? 'People' : 'HQ',
      type: person ? 'Person' : 'Page',
      href,
      scope,
      person,
      areaIds,
    });
    for (const card of portal.cards) {
      if (card.type === 'pinned') continue;
      const tab = tabs ? tabForCard(portal, card) : undefined;
      const destination = tab ? areaTabHref(portal, tab.id) : href;
      const trail = tab ? `${context} › ${tab.title}` : context;
      const defaultPersonTitle =
        card.type === 'tasks' ? 'reminders' : card.type === 'notes' ? 'notes' : '';
      const cardLabel = portalCardLabel(card);
      const owner = person && defaultPersonTitle === hqSearchText(card.title) ? name : undefined;
      results.push({
        title:
          card.type === 'notes' && !isCheckInCard(card) && !card.title.trim()
            ? 'Untitled note'
            : cardLabel,
        context: trail,
        type: card.type === 'routine' ? 'Routine' : 'Card',
        href: destination,
        scope,
        person,
        areaIds,
        cardId: card.id,
        owner,
        keywords:
          card.type === 'notes' ? (card.id === 'notes' ? portal.notes : card.note) : undefined,
      });
      if (card.type === 'reading') {
        for (const item of card.items)
          results.push({
            title: item.title,
            context: `${trail} › ${cardLabel}`,
            type: 'Reading',
            href: destination,
            scope,
            person,
            areaIds,
            cardId: card.id,
            itemId: item.id,
            keywords: [item.kind, item.source, item.text].join(' '),
            addresses: item.url,
          });
        continue;
      }
      const photos = scope === PINBOARD_ROUTE && card.type === 'photos';
      if (!['tasks', 'routine', 'links'].includes(card.type) && !photos) continue;
      for (const item of portalCardItems(portal, card) ?? []) {
        const attachedLinks =
          card.type === 'tasks' || card.type === 'routine' ? (item.links ?? []) : [];
        results.push({
          title: card.type === 'links' ? item.name : photos ? item.title || 'Photo' : item.text,
          context: `${trail} › ${cardLabel}`,
          type:
            card.type === 'links'
              ? 'Link'
              : card.type === 'routine'
                ? 'Routine step'
                : photos
                  ? 'Photo'
                  : person || scope === PINBOARD_ROUTE
                    ? 'Reminder'
                    : 'Task',
          href: destination,
          scope,
          person,
          areaIds,
          cardId: card.id,
          itemId: item.id,
          keywords: photos ? item.detail : attachedLinks.map((link) => link.name).join(' '),
          addresses: photos
            ? undefined
            : [item.url, ...attachedLinks.map((link) => link.url)].join(' '),
        });
      }
    }
  }
  results.push({
    title: 'Around Town',
    context: 'HQ',
    type: 'Page',
    href: NYC_ROUTE,
    scope: NYC_ROUTE,
  });
  for (const category of [...state.nycCategories, nycUnsorted]) {
    const entries = nycEntries().filter((entry) => entry.section === category.id);
    if (category === nycUnsorted && !entries.length) continue;
    const target = {
      href: NYC_ROUTE,
      scope: NYC_ROUTE,
      cardId: category.id,
    };
    results.push({
      title: category.name,
      context: 'Around Town',
      type: 'Category',
      ...target,
    });
    for (const entry of entries) {
      results.push({
        title: entry.name,
        context: `Around Town › ${category.name}`,
        type: 'Link',
        ...target,
        itemId: entry.id,
        keywords: [entry.neighborhood, entry.tags, entry.note].join(' '),
        addresses: entry.url,
      });
    }
  }
  return results.map((entry) => ({ ...entry, search: normalizedSearchFields(entry) }));
}
function normalizedSearchFields(entry) {
  return {
    title: hqSearchText(entry.title),
    keywords: hqSearchText(entry.keywords ?? ''),
    addresses: hqSearchText(entry.addresses ?? ''),
    context: hqSearchText(entry.context),
    owner: entry.owner ? hqSearchText(entry.owner) : '',
  };
}
export function currentHqSearchScope() {
  if (currentRoute() === PINBOARD_ROUTE)
    return {
      id: PINBOARD_ROUTE,
      name: 'Pinboard',
    };
  if (currentRoute() === NYC_ROUTE)
    return {
      id: NYC_ROUTE,
      name: 'Around Town',
    };
  const person = currentPerson();
  if (person)
    return {
      id: personURL(person.id),
      name: person.name,
    };
  if (currentRoute() === peopleDirectoryURL) return { id: peopleDirectoryURL, name: 'People' };
  const area = portalById(currentPortalId());
  return area
    ? {
        id: area.id,
        name: area.name,
      }
    : undefined;
}
export function matchHqSearchResults(entries, query, scope) {
  const normalized = hqSearchText(query).replace(/\s+/g, ' ');
  if (!normalized) return [];
  const terms = normalized.split(' ');
  const find = (includeAddresses) =>
    entries.flatMap((entry) => {
      if (
        scope &&
        entry.scope !== scope &&
        entry.href !== peopleDirectoryURL &&
        !(scope === peopleDirectoryURL && entry.person) &&
        !entry.areaIds?.includes(scope)
      )
        return [];
      const { title, keywords, addresses, context, owner } =
        entry.search ?? normalizedSearchFields(entry);
      const matchesText = (term) => title.includes(term) || keywords.includes(term);
      const matchesItem = (term) =>
        matchesText(term) || (includeAddresses && addresses.includes(term));
      if (
        owner &&
        scope !== entry.scope &&
        !terms.some(
          (term) => !title.includes(term) && (keywords.includes(term) || owner.includes(term)),
        )
      )
        return [];
      // A breadcrumb can narrow a content match, but it cannot return an item by itself.
      if (
        !terms.some(matchesItem) ||
        !terms.every((term) => matchesItem(term) || context.includes(term))
      )
        return [];
      let rank =
        title === normalized
          ? 0
          : title.startsWith(normalized)
            ? 1
            : terms.every((term) => title.includes(term))
              ? 2
              : terms.every((term) => matchesText(term) || context.includes(term))
                ? 3
                : 4;
      if (entry.type === 'Person' && (rank === 0 || (rank === 1 && normalized.length >= 3)))
        rank -= 2;
      return [{ entry, rank }];
    });
  // An address typed into search can match directly. Otherwise it is only a fallback,
  // so a name found inside a saved link's path does not compete with the person.
  const addressQuery = /^(?:[a-z][a-z\d+.-]*:\/\/|mailto:|www\.)/.test(normalized);
  const matches = find(addressQuery);
  return (matches.length || addressQuery ? matches : find(true)).sort(
    (a, b) => a.rank - b.rank || a.entry.title.localeCompare(b.entry.title),
  );
}
export function renderHqSearchResults() {
  if (hqSearchDialog.dataset.reactSearch !== undefined) return;
  const query = hqSearchDialog.querySelector('#hq-search-input').value;
  const scope = hqSearchDialog.querySelector('#hq-search-scope').value;
  const matches = matchHqSearchResults(hqSearchIndex, query, scope);
  const container = hqSearchDialog.querySelector('#hq-search-results');
  container.innerHTML = matches
    .slice(0, 40)
    .map(
      ({ entry }) => `<button type="button" class="hq-search-result"
    data-hq-result="${hqSearchIndex.indexOf(entry)}"><span><strong>${esc(entry.title)}</strong><small>${esc(entry.context)}</small></span>
    <small class="hq-result-type">${esc(entry.type)}</small></button>`,
    )
    .join('');
  const status = hqSearchDialog.querySelector('#hq-search-status');
  status.textContent = !query.trim()
    ? 'Find a card, link, task, or person.'
    : matches.length > 40
      ? 'Showing the first 40 matches.'
      : matches.length
        ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
        : 'No matches.';
  status.classList.toggle('visually-hidden', Boolean(matches.length && matches.length <= 40));
  hqSearchDialog.querySelector('.hq-search-widen').hidden =
    !scope || !query.trim() || matches.length > 0;
}
export function openHqSearch() {
  if (document.querySelector('dialog[open]')) return;
  const current = currentHqSearchScope();
  hqSearchIndex = collectHqSearchResults();
  if (window.hqBridge?.trySearch(current)) {
    hqSearchDialog.showModal();
    hqSearchDialog.querySelector('#hq-search-input').focus();
    return;
  }
  if (!comparisonRenderers) return;
  const scope = hqSearchDialog.querySelector('#hq-search-scope');
  scope.innerHTML = `${current ? `<option value="${esc(current.id)}">${esc(current.name)}</option>` : ''}<option value="">All HQ</option>`;
  const input = hqSearchDialog.querySelector('#hq-search-input');
  input.value = '';
  renderHqSearchResults();
  hqSearchDialog.showModal();
  input.focus();
}
export function revealHqTarget({ cardId, itemId }) {
  const main = document.querySelector('#main');
  const card = cardId
    ? [...main.querySelectorAll('[data-reorder-item], [data-nyc-category]')].find(
        (element) =>
          element.dataset.nycCategory === cardId ||
          (element.classList.contains('panel') && element.dataset.reorderItem === cardId),
      )
    : undefined;
  const item =
    itemId && card
      ? [...card.querySelectorAll('[data-reorder-item]')].find(
          (element) => element.dataset.reorderItem === itemId,
        )
      : undefined;
  const target = item ?? card ?? main.querySelector('h1');
  if (!target) return false;
  const completed = target.closest('.completed-tasks');
  if (completed) completed.open = true;
  target.classList.add('hq-search-highlight');
  target.setAttribute('tabindex', '-1');
  target.focus({
    preventScroll: true,
  });
  target.scrollIntoView({
    block: 'center',
    behavior: 'instant',
  });
  return true;
}
export function revealHqSearchResult() {
  if (!pendingSearchResult || pendingSearchResult.href !== currentRoute()) return false;
  const result = pendingSearchResult;
  pendingSearchResult = undefined;
  if (!revealHqTarget(result)) return false;
  const { cardId, itemId, scope, type } = result;
  if (type === 'Reading') {
    const rotation = readingCardAt(scope, cardId);
    const reading = rotation?.items.find((item) => item.id === itemId);
    if (reading) readingDocument(scope, rotation, reading);
  }
  return true;
}
export function openHqSearchResult(result) {
  if (!result) return;
  if (result.scope === NYC_ROUTE && result.cardId) {
    const entry = nycEntries().find((link) => link.id === result.itemId);
    if (!entry || !nycMatches(entry)) nycFilters.clear();
    const category = state.nycCategories.find((item) => item.id === result.cardId);
    if (category?.collapsed) {
      category.collapsed = false;
      save();
    }
  }
  hqSearchDialog.close();
  navigateToHqTarget(result);
}
export function navigateToHqTarget(result) {
  const areaRoute = readAreaRoute(result.href, state.areas);
  const href = areaRoute ? areaNavigationHref(areaRoute.area, areaRoute.suffix) : result.href;
  pendingSearchResult = { ...result, href };
  if (currentRoute() === href) {
    render();
    revealHqSearchResult();
  } else navigateRoute(href);
}
let initialized = false;
export function initializeSearchModule() {
  if (initialized) return;
  initialized = true;
  hqSearchDialog = document.querySelector('#hq-search');
  hqSearchIndex = [];
  document.addEventListener('click', (event) => {
    if (
      event.target.closest('[data-open-hq-search]') &&
      !event.target.closest('[data-react-top-bar]')
    )
      openHqSearch();
  });
  hqSearchDialog.addEventListener('input', (event) => {
    if (hqSearchDialog.dataset.reactSearch !== undefined) return;
    if (event.target.id === 'hq-search-input') renderHqSearchResults();
  });
  hqSearchDialog.addEventListener('change', (event) => {
    if (hqSearchDialog.dataset.reactSearch !== undefined) return;
    if (event.target.id === 'hq-search-scope') renderHqSearchResults();
  });
  hqSearchDialog.addEventListener('click', (event) => {
    if (hqSearchDialog.dataset.reactSearch !== undefined) return;
    if (event.target.closest('.hq-search-widen')) {
      const scope = hqSearchDialog.querySelector('#hq-search-scope');
      scope.value = '';
      renderHqSearchResults();
      scope.focus();
      return;
    }
    const result = event.target.closest('[data-hq-result]');
    if (result) openHqSearchResult(hqSearchIndex[Number(result.dataset.hqResult)]);
  });
  hqSearchDialog.addEventListener('keydown', (event) => {
    const input = hqSearchDialog.querySelector('#hq-search-input');
    const buttons = [...hqSearchDialog.querySelectorAll('[data-hq-result]')];
    if (event.key === 'Enter' && event.target === input && !event.isComposing) {
      event.preventDefault();
      buttons[0]?.click();
    }
    const index = buttons.indexOf(event.target);
    if (event.key === 'ArrowDown' && (event.target === input || index >= 0) && buttons.length) {
      event.preventDefault();
      buttons[Math.min(index + 1, buttons.length - 1)].focus();
    } else if (event.key === 'ArrowUp' && index >= 0) {
      event.preventDefault();
      (buttons[index - 1] ?? input).focus();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (
      event.key !== '/' ||
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      event.metaKey ||
      !event.ctrlKey ||
      event.altKey ||
      document.querySelector('dialog[open]') ||
      event.target.closest(
        'input, select, textarea, [contenteditable]:not([contenteditable="false"])',
      )
    )
      return;
    event.preventDefault();
    openHqSearch();
  });
  hqSearchDialog.addEventListener('close', () => {
    if (!hqSearchDialog.open) window.hqBridge?.closeSearchView();
  });
}
