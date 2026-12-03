import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { ConfirmationDialog } from '../components/ConfirmationDialog';
export function mountConfirmation(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachConfirmationRenderer({
    render(next, view) {
      if (!root) {
        host = next;
        original = [...host.childNodes];
        host.dataset.reactConfirmation = '';
        root = createRoot(host);
      }
      flushSync(() => root!.render(<ConfirmationDialog view={view} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        host.replaceChildren(...original);
        delete host.dataset.reactConfirmation;
      }
      host = undefined;
      original = [];
    },
  });
}
