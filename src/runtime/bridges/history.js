// @ts-check
import { renderDailyHistory, dailyHistoryDialog } from '../daily-history.js';
import { removeHistoryLogInput, restoreHistoryLog } from '../history-log.js';
import { historyViewSnapshot, restoreHistoryViewMarkers } from '../history-view.js';

export function createHistoryBridge() {
  /** @type {import('../../state/history-view').HistoryViewRenderer | undefined} */
  let historyViewRenderer;
  /** @type {Pick<import('../../state/contracts').HqBridge, "removeHistoryLogInput" | "restoreHistoryLog" | "restoreHistoryViewMarkers" | "mountHistoryView" | "updateHistoryView" | "unmountHistoryView" | "attachHistoryViewRenderer">} */
  const commands = {
    removeHistoryLogInput,
    restoreHistoryLog,
    restoreHistoryViewMarkers,
    mountHistoryView(data, reviewOpen) {
      if (!historyViewRenderer) return false;
      historyViewRenderer.mount(data, reviewOpen);
      return true;
    },
    updateHistoryView(data) {
      historyViewRenderer?.update(data);
    },
    unmountHistoryView() {
      historyViewRenderer?.unmount();
    },
    attachHistoryViewRenderer(next) {
      historyViewRenderer?.unmount();
      historyViewRenderer = next;
      if (dailyHistoryDialog.open && historyViewSnapshot) next.mount(historyViewSnapshot);
      return () => {
        if (historyViewRenderer !== next) return;
        next.unmount();
        historyViewRenderer = undefined;
        if (dailyHistoryDialog.open)
          renderDailyHistory({ editingNote: historyViewSnapshot?.log.editingNote });
      };
    },
  };
  return commands;
}
