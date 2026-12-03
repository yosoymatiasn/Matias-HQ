// @ts-check
import { createAppearanceSession } from '../appearance-view.js';

export function createAppearanceBridge() {
  /** @type {import('../../state/appearance').AppearanceRenderer | undefined} */
  let appearanceRenderer;
  /** @type {import('../../state/appearance').AppearanceSession | undefined} */
  let appearanceSession;
  function closeAppearanceView() {
    appearanceSession?.invalidate();
    appearanceSession = undefined;
    appearanceRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryAppearance" | "closeAppearanceView" | "attachAppearanceRenderer">} */
  const commands = {
    tryAppearance(opener) {
      if (!appearanceRenderer) return false;
      closeAppearanceView();
      appearanceSession = createAppearanceSession(appearanceRenderer, opener);
      return true;
    },
    closeAppearanceView,
    attachAppearanceRenderer(next) {
      appearanceSession?.close();
      closeAppearanceView();
      appearanceRenderer = next;
      return () => {
        if (appearanceRenderer !== next) return;
        appearanceSession?.close();
        closeAppearanceView();
        appearanceRenderer = undefined;
      };
    },
  };
  return commands;
}
