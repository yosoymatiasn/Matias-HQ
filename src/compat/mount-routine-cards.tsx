import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { RoutineCardTarget } from '../state/routine-card';
import { RoutineCard } from '../features/routines/RoutineCard';
import { focusedControl } from './mount-action-rows';

function bookmark(host: HTMLElement) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !host.contains(active)) return;
  for (const selector of ['.routine-note', '.add input'])
    if (active.matches(selector)) {
      const field = active as HTMLTextAreaElement | HTMLInputElement;
      return { selector, start: field.selectionStart, end: field.selectionEnd };
    }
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
export function routineCardsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; target: RoutineCardTarget }>();
  return {
    mount() {
      document.querySelectorAll<HTMLElement>('[data-routine-body]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const target = bridge.getRoutineCardTarget(host);
        const focus = bookmark(host);
        const initialDraft = host.querySelector<HTMLInputElement>('.add input')?.value ?? '';
        const noteOpen = Boolean(host.querySelector('.routine-note'));
        const root = createRoot(host);
        roots.set(host, { root, target });
        host.dataset.reactOwned = '';
        host.dataset.reactRoutineBody = '';
        flushSync(() =>
          root.render(
            <RoutineCard
              bridge={bridge}
              target={target}
              initialDraft={initialDraft}
              noteOpen={noteOpen}
            />,
          ),
        );
        restoreFocus(host, focus);
      });
    },
    unmount() {
      bridge.flushRoutineNotes();
      bridge.closeActionDate();
      roots.forEach(({ root, target }, host) => {
        const focus = bookmark(host);
        const draft = host.querySelector<HTMLInputElement>('.add input')?.value ?? '';
        const noteOpen = Boolean(host.querySelector('.routine-note'));
        root.unmount();
        delete host.dataset.reactOwned;
        delete host.dataset.reactRoutineBody;
        bridge.restoreRoutineCard(host, target, noteOpen);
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
