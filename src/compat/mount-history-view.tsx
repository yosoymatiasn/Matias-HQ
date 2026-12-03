import { captureHistoryLogDraft, restoreHistoryLogDraft } from './history-log-draft';
import { HistoryLog } from '../features/history/HistoryLog';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import type { HistoryViewSnapshot } from '../state/history-view';
import { HistoryCalendar } from '../features/history/HistoryCalendar';
import { HistoryHeading, HistoryWork } from '../features/history/HistoryRecord';
import { HistoryReview } from '../features/history/HistoryReview';

// These roots deliberately do not subscribe to board saves. Log drafts survive marker and check-in updates.
export function mountHistoryView(bridge: HqBridge) {
  const dialog = document.querySelector<HTMLDialogElement>('#daily-history-dialog')!;
  const roots = new Map<
    HTMLElement,
    {
      root: Root;
      fallback: string;
      kind: string;
      initialOpen: boolean;
      initialDate?: string;
      initialType?: 'number' | 'check';
      draft?: ReturnType<typeof captureHistoryLogDraft>;
    }
  >();
  let latest: HistoryViewSnapshot | undefined;
  function focusIdentity() {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !active.closest('[data-history-region]')) return;
    const region = active.closest<HTMLElement>('[data-history-region]')!;
    // All migrated controls retain their fallback attributes and order.
    return {
      kind: region.dataset.historyRegion,
      index: [
        ...region.querySelectorAll('button,input,textarea,select,summary,[tabindex]'),
      ].indexOf(active),
    };
  }
  function restoreFocus(identity: ReturnType<typeof focusIdentity>) {
    if (!identity) return;
    dialog
      .querySelector(`[data-history-region="${identity.kind}"]`)
      ?.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,[tabindex]')
      [identity.index]?.focus({ preventScroll: true });
  }
  function update(data: HistoryViewSnapshot) {
    latest = data;
    flushSync(() => {
      for (const entry of roots.values()) {
        const props = { bridge, data };
        entry.root.render(
          entry.kind === 'calendar' ? (
            <HistoryCalendar
              {...props}
              initialOpen={entry.initialOpen}
              initialDate={entry.initialDate}
            />
          ) : entry.kind === 'heading' ? (
            <HistoryHeading data={data} />
          ) : entry.kind === 'work' ? (
            <HistoryWork {...props} />
          ) : entry.kind === 'log' ? (
            <HistoryLog
              {...props}
              initialOpen={entry.initialOpen}
              initialType={entry.initialType}
            />
          ) : (
            <HistoryReview {...props} initialOpen={entry.initialOpen} />
          ),
        );
      }
    });
  }
  function unmount() {
    const focus = focusIdentity();
    for (const [host, entry] of roots) {
      const draft = entry.kind === 'log' ? captureHistoryLogDraft(host) : undefined;
      const open = host.querySelector('details')?.open;
      const date = host.querySelector<HTMLInputElement>('[data-history-date]')?.value;
      entry.root.unmount();
      if (entry.kind === 'log' && latest) bridge.restoreHistoryLog(host, latest);
      else host.innerHTML = entry.fallback;
      if (draft) restoreHistoryLogDraft(host, draft);
      delete host.dataset.reactOwned;
      delete host.dataset.reactHistoryRegion;
      const details = host.querySelector('details');
      if (details && open !== undefined) details.open = open;
      const field = host.querySelector<HTMLInputElement>('[data-history-date]');
      if (field && date !== undefined) field.value = date;
    }
    roots.clear();
    if (latest) bridge.restoreHistoryViewMarkers(latest);
    restoreFocus(focus);
    latest = undefined;
  }
  return bridge.attachHistoryViewRenderer({
    mount(data) {
      unmount();
      const focus = focusIdentity();
      for (const host of dialog.querySelectorAll<HTMLElement>('[data-history-region]')) {
        const entry = {
          draft: host.dataset.historyRegion === 'log' ? captureHistoryLogDraft(host) : undefined,
          initialType: host.querySelector<HTMLSelectElement>('[name="metricType"]')?.value as
            'number' | 'check' | undefined,
          root: createRoot(host),
          fallback: host.innerHTML,
          kind: host.dataset.historyRegion!,
          initialOpen: host.querySelector('details')?.open ?? false,
          initialDate: host.querySelector<HTMLInputElement>('[data-history-date]')?.value,
        };
        roots.set(host, entry);
        host.dataset.reactOwned = '';
        host.dataset.reactHistoryRegion = entry.kind;
      }
      update(data);
      for (const [host, entry] of roots) if (entry.draft) restoreHistoryLogDraft(host, entry.draft);
      restoreFocus(focus);
    },
    update,
    unmount,
  });
}
