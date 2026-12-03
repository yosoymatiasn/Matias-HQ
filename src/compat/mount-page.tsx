import { nycPageFocusSelector } from './nyc-focus';
import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { CardDraft } from '../features/boards/CardBoard';
import type { PageView } from '../state/page-view';
import type { Root } from 'react-dom/client';
import type { HqBridge } from '../state/contracts';
import { AppPage } from '../app/AppPage';
import { captureBoardDrafts, restoreBoardDrafts } from './card-board-drafts';

export function mountPage(bridge: HqBridge) {
  const main = document.querySelector<HTMLElement>('#main')!;
  let root: Root | undefined;
  let previousArchiveOpen = false;
  let currentView: PageView | undefined;
  let previousDisclosures: { owner: string; drafts: Map<string, CardDraft> } | undefined;
  const detach = bridge.attachPageRenderer({
    render(view) {
      const board = main.querySelector<HTMLElement>('.portal-grid[data-reorder-portal]');
      const saved =
        board && board.dataset.reorderPortal === view.board?.ownerId
          ? captureBoardDrafts(board)
          : undefined;
      const drafts = saved?.drafts ?? new Map<string, CardDraft>();
      if (!saved && previousDisclosures?.owner === view.board?.ownerId) {
        for (const card of view.board?.cards ?? []) {
          if (card.kind !== 'upcoming') continue;
          const previous = previousDisclosures?.drafts.get(card.placementId);
          if (previous)
            drafts.set(card.placementId, {
              add: '',
              noteOpen: false,
              completed: false,
              upcoming: previous.upcoming,
            });
        }
      }
      const archiveOpen =
        main.querySelector<HTMLDetailsElement>('[data-nyc-archive]')?.open ??
        (currentView?.nyc ? previousArchiveOpen : false);
      const nycFocus = view.nyc ? nycPageFocusSelector(main) : undefined;
      currentView = view;
      main.dataset.reactPage = '';
      root = createRoot(main);
      flushSync(() =>
        root!.render(
          <AppPage bridge={bridge} view={view} drafts={drafts} archiveOpen={archiveOpen} />,
        ),
      );
      const nextBoard = main.querySelector<HTMLElement>('[data-react-card-board]');
      if (saved && nextBoard) restoreBoardDrafts(nextBoard, saved);
      if (nycFocus) main.querySelector<HTMLElement>(nycFocus)?.focus({ preventScroll: true });
    },
    unmount() {
      if (!root) return;
      previousArchiveOpen =
        currentView?.target.route === location.hash &&
        (main.querySelector<HTMLDetailsElement>('[data-nyc-archive]')?.open ?? false);
      const board = main.querySelector<HTMLElement>('[data-react-card-board]');
      previousDisclosures =
        board && currentView?.board
          ? { owner: currentView.board.ownerId, drafts: captureBoardDrafts(board).drafts }
          : undefined;
      bridge.flushFocusIntention();
      bridge.flushRoutineNotes();
      bridge.closeActionDate();
      root.unmount();
      root = undefined;
      delete main.dataset.reactPage;
    },
  });
  return () => {
    const board = main.querySelector<HTMLElement>('[data-react-card-board]');
    const saved = board ? captureBoardDrafts(board) : undefined;
    const view = currentView;
    const archiveOpen = main.querySelector<HTMLDetailsElement>('[data-nyc-archive]')?.open;
    const nycFocus = view?.nyc ? nycPageFocusSelector(main) : undefined;
    detach();
    const archive = main.querySelector<HTMLDetailsElement>('[data-nyc-archive]');
    if (archive && archiveOpen !== undefined) archive.open = archiveOpen;
    if (nycFocus) main.querySelector<HTMLElement>(nycFocus)?.focus({ preventScroll: true });
    const restored = main.querySelector<HTMLElement>('.portal-grid[data-reorder-portal]');
    if (
      !saved ||
      !restored ||
      !view?.board ||
      restored.dataset.reorderPortal !== view.board.ownerId
    )
      return;
    for (const card of view.board.cards) {
      if (card.kind !== 'routine' || !saved.drafts.get(card.placementId)?.noteOpen) continue;
      const body = restored.querySelector<HTMLElement>(
        `[data-reorder-item="${CSS.escape(card.placementId)}"] [data-routine-body]`,
      );
      if (body && !body.hasAttribute('data-react-owned'))
        bridge.restoreRoutineCard(
          body,
          { ...card.source, restoreId: card.restoreId, scheduled: card.scheduled },
          true,
        );
    }
    restoreBoardDrafts(restored, saved, true);
    bridge.refreshCardLayout();
  };
}
