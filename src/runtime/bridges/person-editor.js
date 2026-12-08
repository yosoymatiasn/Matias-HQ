// @ts-check
import { createPersonEditorSession } from '../person-editor.js';

export function createPersonEditorBridge() {
  /** @type {import('../../state/person-editor').PersonEditorRenderer | undefined} */
  let personEditorRenderer;
  /** @type {import('../../state/person-editor').PersonEditorSession | undefined} */
  let personEditorSession;
  function closePersonEditorView() {
    personEditorSession?.invalidate();
    personEditorSession = undefined;
    personEditorRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryPersonEditor" | "closePersonEditorView" | "attachPersonEditorRenderer">} */
  const commands = {
    tryPersonEditor(id, areaId) {
      if (!personEditorRenderer) return false;
      const session = createPersonEditorSession(id, personEditorRenderer, areaId);
      if (!session) return false;
      personEditorSession = session;
      return true;
    },
    closePersonEditorView,
    attachPersonEditorRenderer(next) {
      personEditorSession?.close();
      closePersonEditorView();
      personEditorRenderer = next;
      return () => {
        if (personEditorRenderer !== next) return;
        personEditorSession?.close();
        closePersonEditorView();
        personEditorRenderer = undefined;
      };
    },
  };
  return commands;
}
