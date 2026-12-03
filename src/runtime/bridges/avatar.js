// @ts-check
import { createAvatarEditorSession } from '../avatar-editor.js';

export function createAvatarBridge() {
  /** @type {import('../../state/avatar-editor').AvatarEditorRenderer | undefined} */
  let avatarEditorRenderer;
  /** @type {import('../../state/avatar-editor').AvatarEditorSession | undefined} */
  let avatarEditorSession;
  function closeAvatarEditorView() {
    avatarEditorSession?.invalidate();
    avatarEditorSession = undefined;
    avatarEditorRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryAvatarEditor" | "closeAvatarEditorView" | "attachAvatarEditorRenderer">} */
  const commands = {
    tryAvatarEditor() {
      if (!avatarEditorRenderer) return false;
      avatarEditorSession = createAvatarEditorSession(avatarEditorRenderer);
      return true;
    },
    closeAvatarEditorView,
    attachAvatarEditorRenderer(next) {
      avatarEditorSession?.close();
      closeAvatarEditorView();
      avatarEditorRenderer = next;
      return () => {
        if (avatarEditorRenderer !== next) return;
        avatarEditorSession?.close();
        closeAvatarEditorView();
        avatarEditorRenderer = undefined;
      };
    },
  };
  return commands;
}
