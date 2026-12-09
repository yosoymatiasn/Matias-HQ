import { currentRoute } from '../app/navigation';
import { state } from './app.js';
import { gridSpacingFor } from './card-layout.js';
import { NYC_ROUTE, nycEntries, nycFilters, nycMatches, nycUnsorted } from './nyc.js';

/** @returns {import('../state/nyc-view').NycPageView} */
export function projectNycPage(now = new Date()) {
  const entries = nycEntries().filter(nycMatches);
  const filtered = Boolean(nycFilters.size);
  const common = { filtered, now: now.toISOString(), restoreId: state.restoreId };
  const categories = state.nycCategories
    .filter((category) => !filtered || entries.some((entry) => entry.section === category.id))
    .map((category) => Object.freeze({ ...common, kind: 'category', categoryId: category.id }));
  if (entries.some((entry) => entry.section === nycUnsorted.id))
    categories.push(Object.freeze({ ...common, kind: 'category', categoryId: nycUnsorted.id }));
  return Object.freeze({
    target: Object.freeze({ route: currentRoute(), restoreId: state.restoreId }),
    filters: Object.freeze({ ...common, kind: 'filters' }),
    upcoming: Object.freeze({ ...common, kind: 'upcoming' }),
    archive: Object.freeze({ ...common, kind: 'archive' }),
    categories: Object.freeze(categories),
    empty: filtered && !entries.length,
    spacing: gridSpacingFor(NYC_ROUTE, state.preferences),
  });
}
