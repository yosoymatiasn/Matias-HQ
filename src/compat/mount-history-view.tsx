import { captureHistoryLogDraft, restoreHistoryLogDraft } from './history-log-draft';
import { HistoryView } from '../features/history/HistoryView';
import type { HistoryInitialState } from '../features/history/HistoryView';
import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import type { HistoryViewSnapshot } from '../state/history-view';

// History refreshes independently of board saves; marker updates retain local drafts and field DOM.
export function mountHistoryView(bridge: HqBridge) {
  const host = document.querySelector<HTMLElement>('[data-history-content]')!;
  const navigationHost = document.querySelector<HTMLElement>('[data-history-mode-host]')!;
  let root: Root | undefined;
  let initial: HistoryInitialState = {};
  let retainedReviewOpen = false;
  function capture() {
    const active = document.activeElement;
    const region =
      active instanceof HTMLElement ? active.closest<HTMLElement>('[data-history-region]') : null;
    const log = host.querySelector<HTMLElement>('[data-history-region="log"]');
    return {
      kind: region?.dataset.historyRegion,
      index: region
        ? [...region.querySelectorAll('button,input,textarea,select,summary,[tabindex]')].indexOf(
            active!,
          )
        : -1,
      draft: log ? captureHistoryLogDraft(log) : undefined,
      openCheckInNotes: Array.from(
        log?.querySelectorAll<HTMLDetailsElement>('[data-check-in-note-editor][open]') ?? [],
        (note) => note.dataset.checkInNoteEditor,
      ),
      initial: {
        calendarOpen: host.querySelector<HTMLDetailsElement>('.history-jump')?.open,
        calendarDate: host.querySelector<HTMLInputElement>('[data-history-date]')?.value,
        logOpen: log?.querySelector<HTMLDetailsElement>('.history-manage')?.open,
        reviewOpen: host.querySelector<HTMLDetailsElement>('.history-week-review')?.open,
      },
    };
  }
  function restore(saved: ReturnType<typeof capture>) {
    const log = host.querySelector<HTMLElement>('[data-history-region="log"]');
    if (log && saved.draft) restoreHistoryLogDraft(log, saved.draft);
    for (const note of log?.querySelectorAll<HTMLDetailsElement>('[data-check-in-note-editor]') ??
      [])
      note.open = saved.openCheckInNotes.includes(note.dataset.checkInNoteEditor);
    for (const [selector, open] of [
      ['.history-jump', saved.initial.calendarOpen],
      ['.history-manage', saved.initial.logOpen],
      ['.history-week-review', saved.initial.reviewOpen],
    ] as const) {
      const details = host.querySelector<HTMLDetailsElement>(selector);
      if (details && open !== undefined) details.open = open;
    }
    const date = host.querySelector<HTMLInputElement>('[data-history-date]');
    if (date && saved.initial.calendarDate) date.value = saved.initial.calendarDate;
    if (saved.kind)
      host
        .querySelector(`[data-history-region="${saved.kind}"]`)
        ?.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,[tabindex]')
        [saved.index]?.focus({ preventScroll: true });
  }
  function update(data: HistoryViewSnapshot) {
    if (root)
      flushSync(() =>
        root!.render(
          <HistoryView
            bridge={bridge}
            data={data}
            initial={initial}
            navigationHost={navigationHost}
          />,
        ),
      );
  }
  function unmount() {
    if (root)
      retainedReviewOpen =
        host.querySelector<HTMLDetailsElement>('.history-week-review')?.open ?? false;
    root?.unmount();
    root = undefined;
  }
  const detach = bridge.attachHistoryViewRenderer({
    mount(data, reviewOpen) {
      const saved = capture();
      unmount();
      initial = {
        ...saved.initial,
        reviewOpen: reviewOpen ?? saved.initial.reviewOpen ?? retainedReviewOpen,
      };
      root = createRoot(host);
      update(data);
      restore(saved);
    },
    update,
    unmount,
  });
  return () => {
    const saved = capture();
    detach();
    restore(saved);
  };
}
