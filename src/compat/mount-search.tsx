import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { SearchDialog } from '../features/search/SearchDialog';
export function mountSearch(bridge: HqBridge) {
  let root: Root | undefined,
    host: HTMLDialogElement | undefined,
    original = '';
  return bridge.attachSearchRenderer({
    mount(next, session) {
      host = next;
      original = host.innerHTML;
      host.dataset.reactSearch = '';
      root = createRoot(host);
      flushSync(() => root!.render(<SearchDialog session={session} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactSearch;
        host.innerHTML = original;
      }
      host = undefined;
    },
  });
}
