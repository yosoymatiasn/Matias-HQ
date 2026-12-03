import { FocusRow } from '../features/focus/FocusRow';
import type { FocusTarget } from '../state/focus';
import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { ActionRowTarget } from '../state/action-row';
import { ActionRow } from '../features/actions/ActionRow';

export function focusedControl(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return undefined;
  const field = active.closest<HTMLElement>('[data-task-field]')?.dataset.taskField;
  if (field) return `[data-task-field="${field}"] button`;
  for (const selector of [
    'input[type="checkbox"]',
    '[data-inline-task-details]',
    '[data-focus-task]',
    '[data-task-date-trigger]',
    '[data-music-task]',
    '[data-routine-reading]',
    '[data-remove-today]',
    '[data-today-short]',
    'summary',
    '.task-row-title',
  ])
    if (active.matches(selector)) return selector;
  if (active instanceof HTMLAnchorElement)
    return `a[href="${CSS.escape(active.getAttribute('href') ?? '')}"]`;
}
export function actionRowsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: ActionRowTarget | FocusTarget }>();
  return {
    mount() {
      document
        .querySelectorAll<HTMLElement>('[data-action-row-view], [data-focus-row]')
        .forEach((host) => {
          if (
            roots.has(host) ||
            host.closest(
              '[data-react-focus-panel], [data-react-routine-body], [data-react-upcoming-body], [data-react-task-body]',
            )
          )
            return;
          const target = host.dataset.focusRow
            ? bridge.getFocusTarget(host.dataset.focusRow)
            : bridge.getActionRowTarget(host);
          if (!target) return;
          const focus = focusedControl(host),
            root = createRoot(host);
          roots.set(host, { root, target });
          host.dataset.reactActionRow = '';
          flushSync(() =>
            root.render(
              'kind' in target ? (
                <FocusRow bridge={bridge} target={target} />
              ) : (
                <ActionRow bridge={bridge} target={target} />
              ),
            ),
          );
          if (focus) host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
        });
    },
    unmount() {
      bridge.closeActionDate();
      roots.forEach(({ root, target }, host) => {
        const focus = focusedControl(host);
        root.unmount();
        delete host.dataset.reactActionRow;
        if ('kind' in target) bridge.restoreFocusRow(host, target);
        else bridge.restoreActionRow(host, target);
        if (focus) host.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
      });
      roots.clear();
    },
  };
}
