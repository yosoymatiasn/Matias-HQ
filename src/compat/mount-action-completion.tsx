import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { CompletionTarget } from '../state/action-completion';
import { ActionCompletion } from '../features/actions/ActionCompletion';

/** Retain each checkbox's position and allow its label to expand the touch target. */
export function actionCompletionRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<
    HTMLElement,
    { root: Root; original: HTMLInputElement; target: CompletionTarget }
  >();
  return {
    mount() {
      document
        .querySelectorAll<HTMLInputElement>('input[data-toggle], input[data-today-priority]')
        .forEach((original) => {
          if (original.closest('[data-react-completion], [data-react-action-row]')) return;
          const focused = document.activeElement === original;
          const target = bridge.getCompletionTarget(original);
          if (!target) return;
          const host = document.createElement('label');
          host.className = 'task-completion';
          host.dataset.reactCompletion = '';
          host.dataset.noReorder = '';
          original.replaceWith(host);
          const root = createRoot(host);
          roots.set(host, { root, original, target });
          flushSync(() => root.render(<ActionCompletion bridge={bridge} target={target} />));
          if (focused) host.querySelector('input')?.focus({ preventScroll: true });
        });
    },
    unmount() {
      roots.forEach(({ root, original, target }, host) => {
        const focused = host.contains(document.activeElement);
        const current = bridge.getCompletion(target);
        root.unmount();
        if (current) {
          original.checked = current.checked;
          original.disabled = current.disabled;
          original.setAttribute('aria-label', `Complete ${current.text}`);
          if (current.title) original.title = current.title;
          else original.removeAttribute('title');
        }
        host.replaceWith(original);
        if (focused) original.focus({ preventScroll: true });
      });
      roots.clear();
    },
  };
}
