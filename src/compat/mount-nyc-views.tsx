import { nycFocusSelector } from './nyc-focus';
import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import type { NycViewTarget } from '../state/nyc-view';
import { NycView } from '../features/nyc/NycView';
export function mountNycViews(bridge: HqBridge) {
  const roots = new Map<HTMLElement, { root: Root; target: NycViewTarget }>();
  return bridge.attachNycRenderer({
    mount() {
      document.querySelectorAll<HTMLElement>('[data-nyc-view]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-page]')) return;
        const target = bridge.getNycViewTarget(host),
          focus = nycFocusSelector(host),
          root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactOwned = '';
        host.dataset.reactNycView = '';
        flushSync(() => root.render(<NycView bridge={bridge} target={target} />));
        if (focus) host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      });
    },
    unmount() {
      roots.forEach(({ root, target }, host) => {
        const focus = nycFocusSelector(host);
        root.unmount();
        delete host.dataset.reactOwned;
        delete host.dataset.reactNycView;
        bridge.restoreNycView(host, target);
        if (focus) host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      });
      roots.clear();
    },
  });
}
