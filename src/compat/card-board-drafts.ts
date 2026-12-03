import type { CardDraft } from '../features/boards/CardBoard';
import { focusedControl } from './mount-action-rows';

function controlSelector(panel: HTMLElement, active: HTMLElement) {
  for (const selector of [
    '.add input',
    '.portal-note',
    '[data-today-intention]',
    '[data-edit-card-title]',
    '.card-options',
    '[data-edit="dashboard-routine"]',
    '#today-add-task',
    '#dashboard-upcoming-settings',
    '.completed-tasks > summary',
  ]) {
    if (active.matches(selector)) return selector;
  }
  const row = active.closest<HTMLElement>('[data-task-row], [data-focus-row]');
  const control = row && focusedControl(row);
  if (row && control) {
    const attributes = ['data-task-row', 'data-area', 'data-card', 'data-id', 'data-focus-row'];
    return (
      attributes
        .filter((name) => row.hasAttribute(name))
        .map((name) => `[${name}="${CSS.escape(row.getAttribute(name)!)}"]`)
        .join('') +
      ' ' +
      control
    );
  }
  if (active.tagName === 'SUMMARY') {
    const kind = active.closest<HTMLElement>('[data-roundup-kind]')?.dataset.roundupKind;
    if (kind) return `[data-roundup-kind="${kind}"] > summary`;
  }
  for (const name of ['data-play-music', 'data-remove-music-favorite', 'data-edit']) {
    const value = active.getAttribute(name);
    if (value)
      return (
        `[${name}="${CSS.escape(value)}"]` +
        (active.dataset.id ? `[data-id="${CSS.escape(active.dataset.id)}"]` : '')
      );
  }
  if (active instanceof HTMLAnchorElement)
    return `a[href="${CSS.escape(active.getAttribute('href') ?? '')}"]`;
}
export function captureBoardDrafts(host: HTMLElement) {
  const drafts = new Map<string, CardDraft>();
  const scroll = new Map<string, number>();
  let focus:
    { placement: string; selector: string; start: number | null; end: number | null } | undefined;
  for (const panel of host.querySelectorAll<HTMLElement>(':scope > [data-reorder-item]')) {
    const id = panel.dataset.reorderItem!;
    drafts.set(id, {
      add: panel.querySelector<HTMLInputElement>('.add input')?.value ?? '',
      completed: panel.querySelector<HTMLDetailsElement>('.completed-tasks')?.open ?? false,
      noteOpen: Boolean(panel.querySelector('.routine-note')),
      upcoming: Object.fromEntries(
        [...panel.querySelectorAll<HTMLDetailsElement>('[data-roundup-kind]')].map((item) => [
          item.dataset.roundupKind,
          item.open,
        ]),
      ),
    });
    scroll.set(id, panel.querySelector('.profile-gallery')?.scrollLeft ?? 0);
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !panel.contains(active)) continue;
    const selector = controlSelector(panel, active);
    if (selector)
      focus = {
        placement: id,
        selector,
        start:
          active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
            ? active.selectionStart
            : null,
        end:
          active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement
            ? active.selectionEnd
            : null,
      };
  }
  return { drafts, scroll, focus };
}
export function restoreBoardDrafts(
  host: HTMLElement,
  saved: ReturnType<typeof captureBoardDrafts>,
  native = false,
) {
  for (const panel of host.querySelectorAll<HTMLElement>(':scope > [data-reorder-item]')) {
    const id = panel.dataset.reorderItem!;
    const draft = saved.drafts.get(id);
    const gallery = panel.querySelector('.profile-gallery');
    if (gallery) gallery.scrollLeft = saved.scroll.get(id) ?? 0;
    if (draft && native) {
      const input = panel.querySelector<HTMLInputElement>('.add input');
      if (input) {
        input.value = draft.add;
        panel.querySelector<HTMLButtonElement>('.add button')!.hidden = !draft.add.trim();
      }
      // Commands can expand Completed before rendering; native markup reads the authoritative session state.
      for (const disclosure of panel.querySelectorAll<HTMLDetailsElement>('[data-roundup-kind]')) {
        const open = draft.upcoming[disclosure.dataset.roundupKind as keyof typeof draft.upcoming];
        if (open !== undefined) disclosure.open = open;
      }
    }
    if (saved.focus?.placement !== id) continue;
    const control = panel.querySelector<HTMLElement>(saved.focus.selector);
    control?.focus({ preventScroll: true });
    if (
      (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement) &&
      saved.focus.start !== null
    )
      control.setSelectionRange(saved.focus.start, saved.focus.end);
  }
}
