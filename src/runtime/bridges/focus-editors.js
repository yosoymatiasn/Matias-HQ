// @ts-check

import { createFocusEditorSession } from '../focus-controls.js';
import { createFocusDialogSession } from '../focus-dialog.js';

export function createFocusEditorsBridge() {
  /** @type {import('../../state/focus').FocusEditorRenderer | undefined} */
  let focusEditorRenderer;
  /** @type {import('../../state/focus').FocusEditorSession | undefined} */
  let focusEditorSession;
  function closeFocusEditorView() {
    focusEditorSession?.invalidate();
    focusEditorSession = undefined;
    focusEditorRenderer?.unmount();
  }
  /** @type {import('../../state/focus-dialog').FocusDialogRenderer | undefined} */
  let focusDialogRenderer;
  /** @type {import('../../state/focus-dialog').FocusDialogSession | undefined} */
  let focusDialogSession;
  function closeFocusDialogView() {
    focusDialogSession?.invalidate();
    focusDialogSession = undefined;
    focusDialogRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryFocusDialog" | "closeFocusDialogView" | "attachFocusDialogRenderer" | "tryFocusEditor" | "closeFocusEditorView" | "attachFocusEditorRenderer">} */
  const commands = {
    tryFocusDialog(mode, draft) {
      if (!focusDialogRenderer) return false;
      focusDialogSession = createFocusDialogSession(mode, draft, focusDialogRenderer) ?? undefined;
      return Boolean(focusDialogSession);
    },
    closeFocusDialogView,
    attachFocusDialogRenderer(next) {
      focusDialogSession?.close();
      closeFocusDialogView();
      focusDialogRenderer = next;
      return () => {
        if (focusDialogRenderer !== next) return;
        focusDialogSession?.close();
        closeFocusDialogView();
        focusDialogRenderer = undefined;
      };
    },
    tryFocusEditor(id) {
      if (!focusEditorRenderer) return false;
      focusEditorSession = createFocusEditorSession(id, focusEditorRenderer) ?? undefined;
      return Boolean(focusEditorSession);
    },
    closeFocusEditorView,
    attachFocusEditorRenderer(next) {
      focusEditorSession?.close();
      closeFocusEditorView();
      focusEditorRenderer = next;
      return () => {
        if (focusEditorRenderer !== next) return;
        focusEditorSession?.close();
        closeFocusEditorView();
        focusEditorRenderer = undefined;
      };
    },
  };
  return commands;
}
