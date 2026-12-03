// @ts-check

import { createGalleryDialogSession } from '../gallery-dialog.js';

export function createGalleryEditorBridge() {
  /** @type {import('../../state/gallery-dialog').GalleryDialogRenderer | undefined} */
  let galleryDialogRenderer;
  /** @type {import('../../state/gallery-dialog').GalleryDialogSession | undefined} */
  let galleryDialogSession;
  function closeGalleryDialogView() {
    galleryDialogSession?.invalidate();
    galleryDialogSession = undefined;
    galleryDialogRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryGalleryDialog" | "closeGalleryDialogView" | "attachGalleryDialogRenderer">} */
  const commands = {
    tryGalleryDialog(request) {
      if (!galleryDialogRenderer) return false;
      const session = createGalleryDialogSession(request, galleryDialogRenderer);
      if (session) galleryDialogSession = session;
      return Boolean(session);
    },
    closeGalleryDialogView,
    attachGalleryDialogRenderer(next) {
      galleryDialogSession?.close();
      closeGalleryDialogView();
      galleryDialogRenderer = next;
      return () => {
        if (galleryDialogRenderer !== next) return;
        galleryDialogSession?.close();
        closeGalleryDialogView();
        galleryDialogRenderer = undefined;
      };
    },
  };
  return commands;
}
