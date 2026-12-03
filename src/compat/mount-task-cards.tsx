import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { TaskCardTarget } from '../state/task-card';
import { TaskCard } from '../features/tasks/TaskCard';
import { focusedControl } from './mount-action-rows';

function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  for (const selector of ['.add input'])
    if (active.matches(selector)) {
      const field = active as HTMLTextAreaElement | HTMLInputElement;
      return { selector, start: field.selectionStart, end: field.selectionEnd };
    }
  if (active.tagName === 'SUMMARY') return { selector: '.completed-tasks > summary' };
  const row = active.closest<HTMLElement>('[data-task-row]');
  const selector = row && focusedControl(row);
  return selector
    ? { selector: `[data-task-row][data-id="${CSS.escape(row!.dataset.id!)}"] ${selector}` }
    : undefined;
}
function restoreFocus(host: HTMLElement, focus: ReturnType<typeof bookmark>) {
  if (!focus) return;
  const field = host.querySelector<HTMLElement>(focus.selector);
  field?.focus({ preventScroll: true });
  if (
    (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
    focus.start != null
  )
    field.setSelectionRange(focus.start, focus.end!);
}
export function taskCardsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: TaskCardTarget }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-task-body]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const target = bridge.getTaskCardTarget(host);
        const focus = bookmark(host);
        const initialDraft = host.querySelector<HTMLInputElement>('.add input')?.value ?? '';
        const completed = host.querySelector<HTMLDetailsElement>('.completed-tasks');
        const initialExpanded = completed?.open ?? false;
        const root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactOwned = '';
        host.dataset.reactTaskBody = '';
        flushSync(() =>
          root.render(
            <TaskCard
              bridge={bridge}
              target={target}
              initialDraft={initialDraft}
              initialExpanded={initialExpanded}
            />,
          ),
        );
        restoreFocus(host, focus);
      });
    },
    unmount() {
      // Domain commands can expand Completed before save/render. Never overwrite that
      // shared disclosure state with the pre-render DOM during disposal.
      bridge.closeActionDate();
      roots.forEach(({ root, target }, host) => {
        const focus = bookmark(host);
        const draft = host.querySelector<HTMLInputElement>('.add input')?.value ?? '';
        root.unmount();
        delete host.dataset.reactOwned;
        delete host.dataset.reactTaskBody;
        bridge.restoreTaskCard(host, target);
        const input = host.querySelector<HTMLInputElement>('.add input');
        if (input) {
          input.value = draft;
          host.querySelector<HTMLButtonElement>('.add button')!.hidden = !draft.trim();
        }
        restoreFocus(host, focus);
      });
      roots.clear();
    },
  };
}
