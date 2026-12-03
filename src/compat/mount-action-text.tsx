import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { ActionSource } from '../state/action-text';
import { ActionText } from '../features/actions/ActionText';

export function actionTextRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; source: ActionSource }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-action-text]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-action-row]')) return;
        const row = host.closest<HTMLElement>('[data-task-row]');
        const source = row && bridge.getActionSource(row);
        if (!source) return;
        const root = createRoot(host);
        roots.set(host, { root, source });
        host.dataset.reactActionText = '';
        flushSync(() => root.render(<ActionText bridge={bridge} source={source} />));
      });
    },
    unmount() {
      roots.forEach(({ root, source }, host) => {
        root.unmount();
        delete host.dataset.reactActionText;
        bridge.restoreActionText(host, source);
      });
      roots.clear();
    },
  };
}
