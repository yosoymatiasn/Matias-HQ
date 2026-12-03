import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { UpcomingSettings } from '../features/card-settings/UpcomingSettings';

export function mountUpcomingFilters(bridge: HqBridge) {
  let root: Root | undefined, host: HTMLElement | undefined;
  return bridge.attachUpcomingFilterRenderer({
    mount(next, session) {
      host = next;
      host.dataset.reactOwned = '';
      host.dataset.reactUpcomingFilters = '';
      root = createRoot(host);
      flushSync(() => root!.render(<UpcomingSettings session={session} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (host) {
        delete host.dataset.reactOwned;
        delete host.dataset.reactUpcomingFilters;
      }
      host = undefined;
    },
  });
}
