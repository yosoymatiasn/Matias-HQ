// @ts-check
import { createAreaEditorSession } from '../area-editor.js';

export function createAreaEditorBridge() {
  /** @type {import('../../state/area-editor').AreaEditorRenderer | undefined} */
  let areaEditorRenderer;
  /** @type {import('../../state/area-editor').AreaEditorSession | undefined} */
  let areaEditorSession;
  function closeAreaEditorView() {
    areaEditorSession?.invalidate();
    areaEditorSession = undefined;
    areaEditorRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryAreaEditor" | "closeAreaEditorView" | "attachAreaEditorRenderer">} */
  const commands = {
    tryAreaEditor(request) {
      if (!areaEditorRenderer) return false;
      const session = createAreaEditorSession(request, areaEditorRenderer);
      if (!session) return false;
      areaEditorSession = session;
      return true;
    },
    closeAreaEditorView,
    attachAreaEditorRenderer(next) {
      areaEditorSession?.close();
      closeAreaEditorView();
      areaEditorRenderer = next;
      return () => {
        if (areaEditorRenderer !== next) return;
        areaEditorSession?.close();
        closeAreaEditorView();
        areaEditorRenderer = undefined;
      };
    },
  };
  return commands;
}
