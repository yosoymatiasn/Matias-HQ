// @ts-check
import { createNycCategorySession } from '../nyc-category.js';

export function createNycCategoryBridge() {
  /** @type {import('../../state/nyc-category').NycCategoryRenderer | undefined} */
  let nycCategoryRenderer;
  /** @type {import('../../state/nyc-category').NycCategorySession | undefined} */
  let nycCategorySession;
  function closeNycCategoryView() {
    nycCategorySession?.invalidate();
    nycCategorySession = undefined;
    nycCategoryRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryNycCategory" | "closeNycCategoryView" | "attachNycCategoryRenderer">} */
  const commands = {
    tryNycCategory(id, opener) {
      if (!nycCategoryRenderer) return false;
      const session = createNycCategorySession(id, opener, nycCategoryRenderer);
      if (!session) return false;
      nycCategorySession = session;
      return true;
    },
    closeNycCategoryView,
    attachNycCategoryRenderer(next) {
      nycCategorySession?.close();
      closeNycCategoryView();
      nycCategoryRenderer = next;
      return () => {
        if (nycCategoryRenderer !== next) return;
        nycCategorySession?.close();
        closeNycCategoryView();
        nycCategoryRenderer = undefined;
      };
    },
  };
  return commands;
}
