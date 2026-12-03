import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import type { HqBridge, LegacyRenderer } from '../state/contracts';
import type { CardBoardView } from '../state/card-board';
import { CardBoard } from '../features/boards/CardBoard';
import { captureBoardDrafts, restoreBoardDrafts } from './card-board-drafts';

export function cardBoardsRenderer(bridge: HqBridge): LegacyRenderer {
  const roots = new Map<HTMLElement, { root: Root; view: CardBoardView }>();
  return {
    mount() {
      document
        .querySelectorAll<HTMLElement>('.portal-grid[data-reorder-portal]')
        .forEach((host) => {
          if (roots.has(host)) return;
          const view = bridge.getCardBoard(host);
          if (!view) return;
          const saved = captureBoardDrafts(host);
          const root = createRoot(host);
          roots.set(host, { root, view });
          host.dataset.reactCardBoard = '';
          flushSync(() =>
            root.render(<CardBoard bridge={bridge} view={view} drafts={saved.drafts} />),
          );
          restoreBoardDrafts(host, saved);
        });
      if (roots.size) bridge.refreshCardLayout();
    },
    unmount() {
      bridge.flushFocusIntention();
      bridge.flushRoutineNotes();
      bridge.closeActionDate();
      roots.forEach(({ root, view }, host) => {
        const saved = captureBoardDrafts(host);
        root.unmount();
        delete host.dataset.reactCardBoard;
        bridge.restoreCardBoard(host, view);
        for (const card of view.cards) {
          if (card.kind !== 'routine' || !saved.drafts.get(card.placementId)?.noteOpen) continue;
          const body = host.querySelector<HTMLElement>(
            `[data-reorder-item="${CSS.escape(card.placementId)}"] [data-routine-body]`,
          );
          if (body)
            bridge.restoreRoutineCard(
              body,
              { ...card.source, restoreId: card.restoreId, scheduled: card.scheduled },
              true,
            );
        }
        restoreBoardDrafts(host, saved, true);
      });
      if (roots.size) bridge.refreshCardLayout();
      roots.clear();
    },
  };
}
