// @ts-check
import { closeQuickTaskDate } from '../task-dates.js';

export function createQuickDateBridge() {
  /** @type {import('../../state/quick-date').QuickDateRenderer | undefined} */
  let quickDateRenderer;
  /** @type {Pick<import('../../state/contracts').HqBridge, "attachQuickDateRenderer" | "mountQuickDate" | "unmountQuickDate">} */
  const commands = {
    attachQuickDateRenderer(renderer) {
      closeQuickTaskDate();
      quickDateRenderer = renderer;
      return () => {
        if (quickDateRenderer !== renderer) return;
        closeQuickTaskDate();
        quickDateRenderer = undefined;
      };
    },
    mountQuickDate(form, session) {
      if (!quickDateRenderer) return false;
      quickDateRenderer.mount(form, session);
      return true;
    },
    unmountQuickDate(form) {
      quickDateRenderer?.unmount(form);
    },
  };
  return commands;
}
