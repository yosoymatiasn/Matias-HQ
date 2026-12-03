import { state } from './app.js';
import {
  hqSearchDialog,
  hqSearchIndex,
  matchHqSearchResults,
  openHqSearchResult,
} from './search.js';
export // Search keeps its opening index and existing matching/navigation rules.
function createSearchSession(current, renderer) {
  const entries = hqSearchIndex;
  const restoreId = state.restoreId;
  let active = true;
  const valid = () => active && state.restoreId === restoreId;
  const session = {
    current: current
      ? Object.freeze({
          value: current.id,
          label: current.name,
        })
      : null,
    read(query, scope) {
      const matches = valid() ? matchHqSearchResults(entries, query, scope) : [];
      return Object.freeze({
        rows: Object.freeze(
          matches.slice(0, 40).map(({ entry }) =>
            Object.freeze({
              index: entries.indexOf(entry),
              title: entry.title,
              context: entry.context,
              type: entry.type,
            }),
          ),
        ),
        status: !query.trim()
          ? 'Find a card, link, task, or person.'
          : matches.length > 40
            ? 'Showing the first 40 matches.'
            : matches.length
              ? `${matches.length} ${matches.length === 1 ? 'result' : 'results'}`
              : 'No matches.',
        hidden: Boolean(matches.length && matches.length <= 40),
      });
    },
    open(index) {
      if (valid() && hqSearchDialog.open && Number.isInteger(index) && index >= 0 && entries[index])
        openHqSearchResult(entries[index]);
    },
    close() {
      active = false;
      hqSearchDialog.close();
    },
    invalidate() {
      active = false;
    },
  };
  renderer.mount(hqSearchDialog, session);
  return session;
}
let initialized = false;
export function initializeSearchViewModule() {
  if (initialized) return;
  initialized = true;
}
