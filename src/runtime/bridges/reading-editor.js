// @ts-check

import { createReadingDialogSession } from '../reading-dialog.js';

export function createReadingEditorBridge() {
  /** @type {import('../../state/reading-dialog').ReadingDialogRenderer | undefined} */
  let readingDialogRenderer;
  /** @type {import('../../state/reading-dialog').ReadingDialogSession | undefined} */
  let readingDialogSession;
  function closeReadingDialogView() {
    readingDialogSession?.invalidate();
    readingDialogSession = undefined;
    readingDialogRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryReadingDialog" | "closeReadingDialogView" | "attachReadingDialogRenderer">} */
  const commands = {
    tryReadingDialog(request) {
      if (!readingDialogRenderer) return false;
      readingDialogSession = createReadingDialogSession(request, readingDialogRenderer);
      return Boolean(readingDialogSession);
    },
    closeReadingDialogView,
    attachReadingDialogRenderer(next) {
      readingDialogSession?.close();
      closeReadingDialogView();
      readingDialogRenderer = next;
      return () => {
        if (readingDialogRenderer !== next) return;
        readingDialogSession?.close();
        closeReadingDialogView();
        readingDialogRenderer = undefined;
      };
    },
  };
  return commands;
}
