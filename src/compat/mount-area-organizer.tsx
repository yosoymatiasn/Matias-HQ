import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { AreaOrganizer } from '../features/areas/AreaOrganizer';
export function mountAreaOrganizer(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachAreaOrganizerRenderer({
    render(next, view) {
      if (!root) {
        host = next;
        host.dataset.reactAreaOrganizer = '';
        document.querySelector('#edit-heading-action')!.replaceChildren();
        root = createRoot(host);
      }
      flushSync(() => root!.render(<AreaOrganizer bridge={bridge} view={view} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) delete host.dataset.reactAreaOrganizer;
      host = undefined;
    },
  });
}
