import { PageRefresh } from '../state/page-refresh';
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
  let currentView: PageView | undefined;
  const flushEdits = () => {
    bridge.flushFocusIntention();
    bridge.flushRoutineNotes();
    bridge.closeActionDate();
  };
  const detach = bridge.attachPageRenderer({
    prepareUpdate: flushEdits,
    render(view) {
      // Capture only when adopting a native/comparison host. Ordinary updates use React state.
      const adopting = !root;
      const board = adopting
        ? main.querySelector<HTMLElement>('.portal-grid[data-reorder-portal]')
        : null;
      const saved =
        board && board.dataset.reorderPortal === view.board?.ownerId
          ? captureBoardDrafts(board)
          : undefined;
      const drafts = saved?.drafts ?? new Map<string, CardDraft>();
      const archiveOpen = adopting
        ? (main.querySelector<HTMLDetailsElement>('[data-nyc-archive]')?.open ?? false)
        : false;
      const nycFocus = adopting && view.nyc ? nycPageFocusSelector(main) : undefined;
      currentView = view;
      main.dataset.reactPage = '';
      root ??= createRoot(main);
      // Ownership changes reset page state; ordinary refreshes preserve element identity.
      const owner = view.board?.ownerId ?? view.target.route;
      const identity = JSON.stringify([owner, view.target.restoreId]);
      flushSync(() =>
        root!.render(
          <PageRefresh value={view}>
            <AppPage
              key={identity}
              bridge={bridge}
              view={view}
              drafts={drafts}
              archiveOpen={archiveOpen}
            />
          </PageRefresh>,
        ),
      );
      const nextBoard = saved ? main.querySelector<HTMLElement>('[data-react-card-board]') : null;
      if (saved && nextBoard) restoreBoardDrafts(nextBoard, saved);
      if (nycFocus) main.querySelector<HTMLElement>(nycFocus)?.focus({ preventScroll: true });
    },
    unmount() {
      if (!root) return;
      flushEdits();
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
