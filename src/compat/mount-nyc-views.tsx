import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import type { NycViewTarget } from '../state/nyc-view';
import { NycView } from '../features/nyc/NycView';
function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  if (active.tagName === 'SUMMARY') return 'summary';
  if (active instanceof HTMLAnchorElement)
    return `a[href="${CSS.escape(active.getAttribute('href')!)}"]`;
  return (
    [
      'data-nyc-filter',
      'data-nyc-range',
      'data-nyc-star',
      'data-nyc-collapse',
      'data-restore-nyc',
      'data-edit',
      'data-id',
      'data-card',
    ]
      .filter((name) => active.hasAttribute(name))
      .map((name) => `[${name}="${CSS.escape(active.getAttribute(name)!)}"]`)
      .join('') || undefined
  );
}
export function mountNycViews(bridge: HqBridge) {
  const roots = new Map<HTMLElement, { root: Root; target: NycViewTarget }>();
  return bridge.attachNycRenderer({
    mount() {
      document.querySelectorAll<HTMLElement>('[data-nyc-view]').forEach((host) => {
        if (roots.has(host)) return;
        const target = bridge.getNycViewTarget(host),
          focus = bookmark(host),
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
        const focus = bookmark(host);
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
