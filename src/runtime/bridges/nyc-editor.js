// @ts-check
import { createNycEditorSession } from '../nyc-editor.js';

export function createNycEditorBridge() {
  /** @type {import('../../state/nyc-editor').NycEditorRenderer | undefined} */
  let nycEditorRenderer;
  /** @type {import('../../state/nyc-editor').NycEditorSession | undefined} */
  let nycEditorSession;
  function closeNycEditorView() {
    nycEditorSession?.invalidate();
    nycEditorSession = undefined;
    nycEditorRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryNycEditor" | "closeNycEditorView" | "attachNycEditorRenderer">} */
  const commands = {
    tryNycEditor(id, categoryId) {
      if (!nycEditorRenderer) return false;
      nycEditorSession = createNycEditorSession(id, categoryId, nycEditorRenderer);
      return Boolean(nycEditorSession);
    },
    closeNycEditorView,
    attachNycEditorRenderer(next) {
      nycEditorSession?.close();
      closeNycEditorView();
      nycEditorRenderer = next;
      return () => {
        if (nycEditorRenderer !== next) return;
        nycEditorSession?.close();
        closeNycEditorView();
        nycEditorRenderer = undefined;
      };
    },
  };
  return commands;
}
