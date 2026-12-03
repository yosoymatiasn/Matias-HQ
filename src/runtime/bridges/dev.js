// @ts-check

import { saveInlineEdits } from '../app.js';
import {
  addDevNote,
  changeDevNote,
  commitDevBoard,
  devNoteText,
  devPanel,
  devStatus,
  queueDevNote,
  readDevPanel,
  renderDevNotes,
  restoreDevNote,
} from '../dev-notes.js';

export function createDevBridge() {
  /** @type {import('../../state/dev-panel').DevPanelRenderer | undefined} */
  let devPanelRenderer;
  /** @type {import('../../state/dev-panel').DevPanelView | undefined} */
  let devPanelView;
  function refreshDevPanel() {
    if (!devPanelRenderer) return false;
    devPanelView = readDevPanel(devPanelView);
    devPanelRenderer.render(devPanel, devPanelView);
    return true;
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "devPanelCommands" | "refreshDevPanel" | "editDevBoard" | "attachDevPanelRenderer">} */
  const commands = {
    devPanelCommands: {
      saveBoard: commitDevBoard,
      add: addDevNote,
      edit: queueDevNote,
      text: devNoteText,
      flush: () => saveInlineEdits(),
      change: changeDevNote,
      undo: restoreDevNote,
      status: devStatus,
    },
    refreshDevPanel,
    editDevBoard(open) {
      if (!devPanelRenderer) return false;
      devPanelRenderer.editBoard(open);
      return true;
    },
    attachDevPanelRenderer(next) {
      devPanelRenderer?.unmount();
      devPanelRenderer = next;
      refreshDevPanel();
      return () => {
        if (devPanelRenderer !== next) return;
        saveInlineEdits();
        devPanelRenderer = undefined;
        next.unmount();
        devPanelView = undefined;
        renderDevNotes();
        devStatus('');
      };
    },
  };
  return commands;
}
