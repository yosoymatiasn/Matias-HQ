import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { PeopleViewTarget } from '../state/people-view';
import { PeopleView } from '../features/people/PeopleView';

function focusedControl(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  return active.matches('a')
    ? `a[href="${CSS.escape(active.getAttribute('href')!)}"]`
    : active.matches('[data-edit="new-person"]')
      ? '[data-edit="new-person"]'
      : undefined;
}
function restoreFocus(host: HTMLElement, selector: string | undefined) {
  if (selector) host.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
}
export function peopleViewsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: PeopleViewTarget }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-people-view]').forEach((host) => {
        if (roots.has(host)) return;
        const target = bridge.getPeopleViewTarget(host);
        const focused = focusedControl(host);
        const root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactPeopleView = '';
        flushSync(() => root.render(<PeopleView bridge={bridge} target={target} />));
        restoreFocus(host, focused);
      });
    },
    unmount() {
      roots.forEach(({ root, target }, host) => {
        const focused = focusedControl(host);
        root.unmount();
        delete host.dataset.reactPeopleView;
        bridge.restorePeopleView(host, target);
        restoreFocus(host, focused);
      });
      roots.clear();
    },
  };
}
