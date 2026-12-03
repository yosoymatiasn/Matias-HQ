// @ts-check
import { createCardCreationSession } from '../card-creation.js';

export function createCardCreationBridge() {
  /** @type {import('../../state/card-creation').CardCreationRenderer | undefined} */
  let cardCreationRenderer;
  /** @type {import('../../state/card-creation').CardCreationSession | undefined} */
  let cardCreationSession;
  function closeCardCreationView() {
    cardCreationSession?.invalidate();
    cardCreationSession = undefined;
    cardCreationRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryCardCreation" | "closeCardCreationView" | "attachCardCreationRenderer">} */
  const commands = {
    tryCardCreation(ownerId) {
      if (!cardCreationRenderer) return false;
      cardCreationSession = createCardCreationSession(ownerId, cardCreationRenderer);
      return Boolean(cardCreationSession);
    },
    closeCardCreationView,
    attachCardCreationRenderer(next) {
      cardCreationSession?.close();
      closeCardCreationView();
      cardCreationRenderer = next;
      return () => {
        if (cardCreationRenderer !== next) return;
        cardCreationSession?.close();
        closeCardCreationView();
        cardCreationRenderer = undefined;
      };
    },
  };
  return commands;
}
