// @ts-check
import { createMediaLibrarySession } from '../media-library.js';

export function createMediaLibraryBridge() {
  /** @type {import('../../state/media-library').MediaLibraryRenderer | undefined} */
  let mediaLibraryRenderer;
  /** @type {import('../../state/media-library').MediaLibrarySession | undefined} */
  let mediaLibrarySession;
  function closeMediaLibraryView() {
    mediaLibrarySession?.invalidate();
    mediaLibrarySession = undefined;
    mediaLibraryRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryMediaLibrary" | "closeMediaLibraryView" | "attachMediaLibraryRenderer">} */
  const commands = {
    tryMediaLibrary() {
      if (!mediaLibraryRenderer) return false;
      mediaLibrarySession = createMediaLibrarySession(mediaLibraryRenderer);
      return true;
    },
    closeMediaLibraryView,
    attachMediaLibraryRenderer(next) {
      mediaLibrarySession?.close();
      closeMediaLibraryView();
      mediaLibraryRenderer = next;
      return () => {
        if (mediaLibraryRenderer !== next) return;
        mediaLibrarySession?.close();
        closeMediaLibraryView();
        mediaLibraryRenderer = undefined;
      };
    },
  };
  return commands;
}
