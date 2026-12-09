import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { render } from './page-render.js';
import { save, state } from './app.js';
import { hqMediaAsset } from './media.js';
import { nycRangeEvents, nycUpcomingContents, nycUpcomingView } from './nyc-schedules.js';
import {
  editNyc,
  editNycCategory,
  nycArchiveContents,
  nycEntries,
  nycEntryDetail,
  nycEventRange,
  nycFilterLabels,
  nycFilters,
  nycMatches,
  nycSectionContents,
  nycToolbarContents,
  nycUnsorted,
  refreshNycResults,
  restoreNycLink,
  setNycEventRange,
} from './nyc.js';
/** @type {typeof import('../compat/runtime-contracts').nycViewSnapshots} */
export let nycViewSnapshots;
export function toggleNycFilter(flag) {
  if (!Object.hasOwn(nycFilterLabels, flag)) return;
  if (nycFilters.has(flag)) nycFilters.delete(flag);
  else nycFilters.add(flag);
  render();
  document.querySelector(`[data-nyc-filter="${flag}"]`)?.focus();
}
export function clearNycFilters() {
  const flag = nycFilters.values().next().value;
  if (!flag) return;
  nycFilters.clear();
  refreshNycResults();
  document.querySelector(`[data-nyc-filter="${flag}"]`)?.focus();
}
export function setNycRange(range) {
  if (!['upcoming', 'tonight', 'weekend'].includes(range)) return;
  setNycEventRange(range);
  refreshNycResults();
  document.querySelector(`[data-nyc-range="${range}"]`)?.focus();
}
export function toggleNycStar(id) {
  const entry = nycEntries().find((item) => item.id === id);
  if (!entry) return;
  entry.starred = !entry.starred;
  save();
  refreshNycResults();
  const next = [...document.querySelectorAll('[data-nyc-star]')].find(
    (item) => item.dataset.nycStar === id,
  );
  (next ?? document.querySelector('[data-nyc-filter="starred"]'))?.focus({
    preventScroll: true,
  });
}
export function toggleNycCategory(id) {
  const category = state.nycCategories.find((item) => item.id === id);
  if (!category) return;
  category.collapsed = !category.collapsed;
  const button = [...document.querySelectorAll('[data-nyc-collapse]')].find(
    (item) => item.dataset.nycCollapse === id,
  );
  if (!button?.closest('[data-react-nyc-view]')) {
    button?.setAttribute('aria-expanded', String(!category.collapsed));
    const body = document.getElementById(`nyc-card-${id}`);
    if (body) body.hidden = category.collapsed;
  }
  save();
}
/** @type {typeof import('../compat/runtime-contracts').nycViewTarget} */
export function nycViewTarget(host) {
  return Object.freeze({
    kind: host.dataset.nycView,
    categoryId: host.dataset.nycCategory,
    filtered: host.dataset.nycFiltered === 'true',
    now: host.dataset.nycNow ?? new Date().toISOString(),
    restoreId: state.restoreId,
  });
}
export function nycProjectedLink(entry) {
  return {
    id: entry.id,
    name: entry.name,
    url: entry.url,
    visual: entry.visual
      ? {
          ...entry.visual,
        }
      : undefined,
    image: hqMediaAsset(entry.visual?.mediaId)?.image,
    note: entry.note,
    detail: nycEntryDetail(entry),
    starred: Boolean(entry.starred),
  };
}
/** @type {typeof import('../compat/runtime-contracts').readNycView} */
export function readNycView(target) {
  if (target.restoreId !== state.restoreId) return null;
  let projection;
  if (target.kind === 'filters')
    projection = {
      kind: 'filters',
      count: nycEntries().filter(nycMatches).length,
      filters: Object.entries(nycFilterLabels).map(([id, label]) => ({
        id,
        label,
        pressed: nycFilters.has(id),
      })),
    };
  else if (target.kind === 'category') {
    const category =
      target.categoryId === nycUnsorted.id
        ? nycUnsorted
        : state.nycCategories.find((c) => c.id === target.categoryId);
    if (!category) return null;
    projection = {
      kind: 'category',
      id: category.id,
      name: category.name,
      editable: category.id !== nycUnsorted.id,
      collapsed: Boolean(category.collapsed && !target.filtered),
      filtered: target.filtered,
      grid: category.linkLayout === 'grid',
      image: hqMediaAsset(category.visual?.mediaId)?.image,
      icon: category.visual?.icon ?? '',
      entries: nycEntries()
        .filter((e) => e.section === category.id && nycMatches(e))
        .map(nycProjectedLink),
    };
  } else if (target.kind === 'archive')
    projection = {
      kind: 'archive',
      entries: (state.nycArchive ?? []).map(nycProjectedLink),
    };
  else if (target.kind === 'upcoming')
    projection = {
      kind: 'upcoming',
      range: nycEventRange,
      rows: nycRangeEvents(nycEntries().filter(nycMatches), new Date(target.now)).map((event) =>
        nycUpcomingView(event, {
          showEndTime: true,
        }),
      ),
    };
  else return null;
  return cacheActionRowProjection(nycViewSnapshots, JSON.stringify(target), projection);
}
/** @type {typeof import('../compat/runtime-contracts').nycViewAction} */
export function nycViewAction(target, action, id, opener) {
  const data = readNycView(target);
  if (!data) return;
  if (action === 'filter' && data.kind === 'filters') return toggleNycFilter(id);
  if (action === 'clear-filters' && data.kind === 'filters') return clearNycFilters();
  if (action === 'range' && data.kind === 'upcoming') return setNycRange(id);
  if (action === 'restore' && data.kind === 'archive' && data.entries.some((e) => e.id === id))
    return restoreNycLink(id);
  if (data.kind !== 'category') return;
  if (action === 'collapse' && data.editable && !data.filtered) return toggleNycCategory(data.id);
  if (action === 'settings' && data.editable) return editNycCategory(data.id, opener);
  if (action === 'add') return editNyc(undefined, data.id);
  if (!data.entries.some((e) => e.id === id)) return;
  if (action === 'star') return toggleNycStar(id);
  if (action === 'edit') return editNyc(id);
}
/** @type {typeof import('../compat/runtime-contracts').restoreNycView} */
export function restoreNycView(host, target) {
  if (!comparisonRenderers) return;
  const data = readNycView(target);
  if (!data) {
    host.innerHTML = '';
    return;
  }
  if (data.kind === 'filters') host.innerHTML = nycToolbarContents();
  if (data.kind === 'archive') host.innerHTML = nycArchiveContents();
  if (data.kind === 'upcoming')
    host.innerHTML = nycUpcomingContents(nycEntries().filter(nycMatches), new Date(target.now));
  if (data.kind === 'category') {
    const category = data.editable
      ? state.nycCategories.find((c) => c.id === data.id)
      : nycUnsorted;
    host.innerHTML = nycSectionContents(
      category,
      nycEntries().filter((e) => e.section === data.id && nycMatches(e)),
      target.filtered,
    );
  }
}
let initialized = false;
export function initializeNycViewModule() {
  if (initialized) return;
  initialized = true;
  nycViewSnapshots = new Map();
}
