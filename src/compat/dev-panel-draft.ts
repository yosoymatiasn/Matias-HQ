/** Ephemeral DOM state transferred only when switching renderer ownership. */
export function readDevPanelDraft(host: HTMLDialogElement) {
  const active = host.contains(document.activeElement)
    ? (document.activeElement as HTMLElement)
    : null;
  const selector = active?.id
    ? `#${CSS.escape(active.id)}`
    : active?.dataset.devNote
      ? `[data-dev-note="${CSS.escape(active.dataset.devNote)}"]`
      : undefined;
  const text =
    active instanceof HTMLTextAreaElement
      ? {
          value: active.value,
          start: active.selectionStart,
          end: active.selectionEnd,
          direction: active.selectionDirection,
        }
      : undefined;
  return {
    capture: host.querySelector<HTMLTextAreaElement>('#dev-draft')!.value,
    board: host.querySelector<HTMLInputElement>('#dev-board-url')!.value,
    error: host.querySelector('[data-dev-board-error]')!.textContent ?? '',
    boardOpen: !host.querySelector<HTMLFormElement>('[data-dev-board-form]')!.hidden,
    history: host.querySelector<HTMLDetailsElement>('[data-dev-history]')!.open,
    connections: host.querySelector<HTMLDetailsElement>('.dev-connections')!.open,
    scroll: host.querySelector<HTMLElement>('[data-dev-content]')!.scrollTop,
    selector,
    text,
  };
}
export function restoreDevPanelDraft(
  host: HTMLDialogElement,
  draft: ReturnType<typeof readDevPanelDraft>,
) {
  host.querySelector<HTMLTextAreaElement>('#dev-draft')!.value = draft.capture;
  host.querySelector<HTMLFormElement>('[data-dev-board-form]')!.hidden = !draft.boardOpen;
  host
    .querySelector('[data-dev-board-edit]')!
    .setAttribute('aria-expanded', String(draft.boardOpen));
  host.querySelector<HTMLInputElement>('#dev-board-url')!.value = draft.board;
  host.querySelector('[data-dev-board-error]')!.textContent = draft.error;
  host.querySelector<HTMLDetailsElement>('[data-dev-history]')!.open = draft.history;
  host.querySelector<HTMLDetailsElement>('.dev-connections')!.open = draft.connections;
  host.querySelector<HTMLElement>('[data-dev-content]')!.scrollTop = draft.scroll;
  if (draft.selector) {
    const input = host.querySelector<HTMLElement>(draft.selector);
    if (input instanceof HTMLTextAreaElement && draft.text) input.value = draft.text.value;
    input?.focus({ preventScroll: true });
    if (input instanceof HTMLTextAreaElement && draft.text)
      input.setSelectionRange(draft.text.start, draft.text.end, draft.text.direction);
  }
}
