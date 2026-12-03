import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { MediaLibrary } from '../features/media/MediaLibrary';
export function mountMediaLibrary(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachMediaLibraryRenderer({
    mount(fields, session) {
      host = fields;
      host.dataset.reactMediaLibrary = '';
      root = createRoot(host);
      flushSync(() => root!.render(<MediaLibrary session={session} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) delete host.dataset.reactMediaLibrary;
      host = undefined;
    },
  });
}
