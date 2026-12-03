// @ts-check
import { createSearchSession } from '../search-view.js';

export function createSearchBridge() {
  /** @type {import('../../state/search').SearchRenderer | undefined} */
  let searchRenderer;
  /** @type {import('../../state/search').SearchSession | undefined} */
  let searchSession;
  function closeSearchView() {
    searchSession?.invalidate();
    searchSession = undefined;
    searchRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "trySearch" | "closeSearchView" | "attachSearchRenderer">} */
  const commands = {
    trySearch(current) {
      if (!searchRenderer) return false;
      closeSearchView();
      searchSession = createSearchSession(current, searchRenderer);
      return true;
    },
    closeSearchView,
    attachSearchRenderer(next) {
      searchSession?.close();
      closeSearchView();
      searchRenderer = next;
      return () => {
        if (searchRenderer !== next) return;
        searchSession?.close();
        closeSearchView();
        searchRenderer = undefined;
      };
    },
  };
  return commands;
}
