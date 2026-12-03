import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { Appearance } from '../features/profile/Appearance';
export function mountAppearance(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original: ChildNode[] = [];
  return bridge.attachAppearanceRenderer({
    mount(next, session) {
      host = next;
      original = Array.from(host.childNodes);
      host.replaceChildren();
      host.dataset.reactAppearance = '';
      root = createRoot(host);
      flushSync(() => root!.render(<Appearance session={session} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactAppearance;
        host.replaceChildren(...original);
      }
      host = undefined;
      original = [];
    },
  });
}
