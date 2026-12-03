import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { ActionButtonsTarget } from '../state/action-buttons';
import { ActionButtons } from '../features/actions/ActionButtons';

export function actionButtonsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: ActionButtonsTarget }>();
  return {
    mount() {
      document
        .querySelectorAll<HTMLElement>('.task-row-actions, .focus-task-actions')
        .forEach((host) => {
          if (roots.has(host) || host.closest('[data-react-action-row]')) return;
          const target = bridge.getActionButtonsTarget(host);
          if (!target) return;
          const focusIndex = [...host.querySelectorAll('button')].indexOf(
            document.activeElement as HTMLButtonElement,
          );
          const root = createRoot(host);
          roots.set(host, { root, target });
          host.dataset.reactActionButtons = '';
          flushSync(() => root.render(<ActionButtons bridge={bridge} target={target} />));
          if (focusIndex >= 0)
            host.querySelectorAll('button')[focusIndex]?.focus({ preventScroll: true });
        });
    },
    unmount() {
      roots.forEach(({ root, target }, host) => {
        const focusIndex = [...host.querySelectorAll('button')].indexOf(
          document.activeElement as HTMLButtonElement,
        );
        root.unmount();
        delete host.dataset.reactActionButtons;
        bridge.restoreActionButtons(host, target);
        if (focusIndex >= 0)
          host.querySelectorAll('button')[focusIndex]?.focus({ preventScroll: true });
      });
      roots.clear();
    },
  };
}
