import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { UpcomingViewTarget, UpcomingDisclosureState } from '../state/upcoming-view';
import { UpcomingView } from '../features/upcoming/UpcomingView';
import { focusedControl } from './mount-action-rows';
function disclosures(host: HTMLElement): UpcomingDisclosureState {
  return Object.fromEntries(
    [...host.querySelectorAll<HTMLDetailsElement>('[data-roundup-kind]')].map((details) => [
      details.dataset.roundupKind,
      details.open,
    ]),
  );
}
function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  if (active.id === 'dashboard-upcoming-settings') return '#dashboard-upcoming-settings';
  if (active.tagName === 'SUMMARY')
    return `[data-roundup-kind="${active.closest<HTMLElement>('[data-roundup-kind]')?.dataset.roundupKind}"] > summary`;
  const row = active.closest<HTMLElement>('[data-task-row]');
  if (row) {
    const control = focusedControl(row);
    return control
      ? ['task-row', 'area', 'card', 'id']
          .map((name) => `[data-${name}="${CSS.escape(row.getAttribute('data-' + name)!)}"]`)
          .join('') +
          ' ' +
          control
      : undefined;
  }
  if (active instanceof HTMLAnchorElement)
    return `a[href="${CSS.escape(active.getAttribute('href') ?? '')}"]`;
}
export function upcomingRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: UpcomingViewTarget }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-upcoming-body]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const target = bridge.getUpcomingViewTarget(host),
          initialOpen = disclosures(host),
          focus = bookmark(host);
        const root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactOwned = '';
        host.dataset.reactUpcomingBody = '';
        flushSync(() =>
          root.render(<UpcomingView bridge={bridge} target={target} initialOpen={initialOpen} />),
        );
        if (focus) host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      });
    },
    unmount() {
      bridge.closeActionDate();
      roots.forEach(({ root, target }, host) => {
        const open = disclosures(host),
          focus = bookmark(host);
        root.unmount();
        delete host.dataset.reactOwned;
        delete host.dataset.reactUpcomingBody;
        bridge.restoreUpcomingView(host, target, open);
        if (focus) host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      });
      roots.clear();
    },
  };
}
