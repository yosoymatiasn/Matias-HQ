import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import { FocusPanel } from '../features/focus/FocusPanel';
import { focusedControl } from './mount-action-rows';
function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  if (active.matches('[data-today-intention]'))
    return {
      selector: '[data-today-intention]',
      start: (active as HTMLTextAreaElement).selectionStart,
      end: (active as HTMLTextAreaElement).selectionEnd,
    };
  if (active.id === 'today-add-task') return { selector: '#today-add-task' };
  const row = active.closest<HTMLElement>('[data-focus-row]');
  const selector = row && focusedControl(row);
  return selector
    ? { selector: `[data-focus-row="${CSS.escape(row!.dataset.focusRow!)}"] ${selector}` }
    : undefined;
}
function restoreFocus(host: HTMLElement, focus: ReturnType<typeof bookmark>) {
  if (!focus) return;
  const control = host.querySelector<HTMLElement>(focus.selector);
  control?.focus({ preventScroll: true });
  if (control instanceof HTMLTextAreaElement && focus.start !== undefined)
    control.setSelectionRange(focus.start, focus.end!);
}
export function focusPanelRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, Root>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-focus-panel]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const focus = bookmark(host);
        const target = bridge.getFocusPanelTarget();
        const root = createRoot(host);
        roots.set(host, root);
        host.dataset.reactFocusPanel = '';
        flushSync(() => root.render(<FocusPanel bridge={bridge} target={target} />));
        restoreFocus(host, focus);
      });
    },
    unmount() {
      bridge.flushFocusIntention();
      roots.forEach((root, host) => {
        const focus = bookmark(host);
        root.unmount();
        delete host.dataset.reactFocusPanel;
        bridge.restoreFocusPanel(host);
        restoreFocus(host, focus);
      });
      roots.clear();
    },
  };
}
