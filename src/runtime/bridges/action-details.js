// @ts-check
import { createActionDetailsSession } from '../action-details.js';

export function createActionDetailsBridge() {
  /** @type {import('../../state/action-details').ActionDetailsRenderer | undefined} */
  let actionDetailsRenderer;
  /** @type {import('../../state/action-details').ActionDetailsSession | undefined} */
  let actionDetailsSession;
  function closeActionDetailsView() {
    actionDetailsSession?.invalidate();
    actionDetailsSession = undefined;
    actionDetailsRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryActionDetails" | "closeActionDetailsView" | "attachActionDetailsRenderer">} */
  const commands = {
    tryActionDetails(type, areaId, cardId, id) {
      if (!actionDetailsRenderer) return false;
      actionDetailsSession =
        createActionDetailsSession(type, areaId, cardId, id, actionDetailsRenderer) ?? undefined;
      return Boolean(actionDetailsSession);
    },
    closeActionDetailsView,
    attachActionDetailsRenderer(next) {
      actionDetailsSession?.close();
      closeActionDetailsView();
      actionDetailsRenderer = next;
      return () => {
        if (actionDetailsRenderer !== next) return;
        actionDetailsSession?.close();
        closeActionDetailsView();
        actionDetailsRenderer = undefined;
      };
    },
  };
  return commands;
}
