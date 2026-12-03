// @ts-check
import { createLinkEditorSession, editPortalLink } from '../link-editor.js';
import { portalById, portalCardItems } from '../portal-cards.js';

export function createLinkEditorBridge() {
  /** @type {import('../../state/link-editor').LinkEditorRenderer | undefined} */
  let linkEditorRenderer;
  /** @type {import('../../state/link-editor').LinkEditorSession | undefined} */
  let linkEditorSession;
  function closeLinkEditorView() {
    linkEditorSession?.invalidate();
    linkEditorSession = undefined;
    linkEditorRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryLinkEditor" | "closeLinkEditorView" | "attachLinkEditorRenderer" | "openLinkEditor">} */
  const commands = {
    tryLinkEditor(source, id) {
      if (!linkEditorRenderer) return false;
      linkEditorSession = createLinkEditorSession(source, id, linkEditorRenderer);
      return Boolean(linkEditorSession);
    },
    closeLinkEditorView,
    attachLinkEditorRenderer(next) {
      linkEditorSession?.close();
      closeLinkEditorView();
      linkEditorRenderer = next;
      return () => {
        if (linkEditorRenderer !== next) return;
        linkEditorSession?.close();
        closeLinkEditorView();
        linkEditorRenderer = undefined;
      };
    },
    openLinkEditor(source, linkId) {
      const owner = portalById(source.ownerId);
      const card = owner?.cards.find((candidate) => candidate.id === source.cardId);
      if (!owner || card?.type !== 'links') return;
      if (linkId !== undefined && !portalCardItems(owner, card).some((link) => link.id === linkId))
        return;
      editPortalLink(source.ownerId, source.cardId, linkId);
    },
  };
  return commands;
}
