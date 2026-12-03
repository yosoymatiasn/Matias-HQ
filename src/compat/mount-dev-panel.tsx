import { readDevPanelDraft, restoreDevPanelDraft } from './dev-panel-draft';
import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import type { DevPanelView } from '../state/dev-panel';
import { DevPanel } from '../features/dev/DevPanel';
export function mountDevPanel(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLDialogElement | undefined, view: DevPanelView;
  let original: ChildNode[] = [];
  let initial: ReturnType<typeof readDevPanelDraft>;
  let boardEditor = { open: false, revision: 0 };
  const editBoard = (open: boolean) => {
    boardEditor = { open, revision: boardEditor.revision + 1 };
    render();
  };
  const render = () =>
    flushSync(() =>
      root!.render(
        <DevPanel
          host={host!}
          view={view}
          commands={bridge.devPanelCommands}
          boardEditor={boardEditor}
          editBoard={editBoard}
          initialDraft={initial.capture}
          initialBoard={initial}
        />,
      ),
    );
  return bridge.attachDevPanelRenderer({
    render(next, snapshot) {
      view = snapshot;
      if (!root) {
        host = next;
        original = [...host.childNodes];
        initial = readDevPanelDraft(host);
        boardEditor = { open: initial.boardOpen, revision: 0 };
        host.dataset.reactDevPanel = '';
        root = createRoot(host);
      }
      const first = !host!.hasAttribute('data-dev-mounted');
      render();
      if (first) {
        host!.setAttribute('data-dev-mounted', '');
        restoreDevPanelDraft(host!, initial);
      }
    },
    editBoard,
    unmount() {
      if (!host || !root) return;
      const draft = readDevPanelDraft(host);
      root.unmount();
      root = undefined;
      host.replaceChildren(...original);
      delete host.dataset.reactDevPanel;
      host.removeAttribute('data-dev-mounted');
      const restored = host;
      queueMicrotask(() => restoreDevPanelDraft(restored, draft));
      host = undefined;
      original = [];
    },
  });
}
