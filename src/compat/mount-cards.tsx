import { cardBoardsRenderer } from './mount-card-boards';
import { musicFavoritesRenderer } from './mount-music-favorites';
import { peopleViewsRenderer } from './mount-people-views';
import { galleryCardsRenderer } from './mount-gallery-cards';
import { taskCardsRenderer } from './mount-task-cards';
import { upcomingRenderer } from './mount-upcoming';
import { routineCardsRenderer } from './mount-routine-cards';
import { focusPanelRenderer } from './mount-focus-panel';
import { actionRowsRenderer } from './mount-action-rows';
import { actionButtonsRenderer } from './mount-action-buttons';
import { actionCompletionRenderer } from './mount-action-completion';
import { actionTextRenderer } from './mount-action-text';
import { pageChromeRenderer } from './mount-page-chrome';
import { CardHeader } from '../components/cards/CardHeader';
import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import { NotesCard } from '../features/notes/NotesCard';
import { ReadingCard } from '../features/reading/ReadingCard';
import { LinksCard } from '../features/links/LinksCard';
import type { CardSource, HqBridge } from '../state/contracts';

/** Each host belongs to legacy rendering; only its contents belong to React. */
export function mountCards(bridge: HqBridge) {
  const boards = cardBoardsRenderer(bridge);
  const roots = new Map<HTMLElement, Root>();
  const focus = focusPanelRenderer(bridge);
  const tasks = taskCardsRenderer(bridge);
  const favorites = musicFavoritesRenderer(bridge);
  const galleries = galleryCardsRenderer(bridge);
  const routines = routineCardsRenderer(bridge);
  const upcoming = upcomingRenderer(bridge);
  const rows = actionRowsRenderer(bridge);
  const buttons = actionButtonsRenderer(bridge);
  const completion = actionCompletionRenderer(bridge);
  const actions = actionTextRenderer(bridge);
  const chrome = pageChromeRenderer(bridge);
  const people = peopleViewsRenderer(bridge);
  return bridge.attachRenderer({
    mount() {
      if (document.querySelector('#main[data-react-page]')) return;
      chrome.mount();
      people.mount();
      boards.mount();
      focus.mount();
      tasks.mount();
      routines.mount();
      galleries.mount();
      favorites.mount();
      upcoming.mount();
      rows.mount();
      actions.mount();
      completion.mount();
      buttons.mount();
      document.querySelectorAll<HTMLElement>('[data-react-header]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const { owner, card, pin, headerVariant } = host.dataset;
        if (owner === undefined || card === undefined) return;
        const source = Object.freeze({ ownerId: owner, cardId: card });
        const root = createRoot(host);
        roots.set(host, root);
        host.dataset.reactOwned = '';
        flushSync(() =>
          root.render(
            <CardHeader
              bridge={bridge}
              source={source}
              pinId={pin}
              variant={headerVariant === 'scheduled-routine' ? 'scheduled-routine' : 'standard'}
            />,
          ),
        );
      });
      document.querySelectorAll<HTMLElement>('[data-react-card]').forEach((host) => {
        if (roots.has(host) || host.closest('[data-react-card-board]')) return;
        const { owner, card, reactCard } = host.dataset;
        if (
          owner === undefined ||
          card === undefined ||
          !['notes', 'links', 'reading'].includes(reactCard ?? '')
        )
          return;
        const source: CardSource = Object.freeze({ ownerId: owner, cardId: card });
        const root = createRoot(host);
        roots.set(host, root);
        host.dataset.reactOwned = '';
        // Legacy layout measures immediately after render. Commit real content first.
        flushSync(() =>
          root.render(
            reactCard === 'notes' ? (
              <NotesCard bridge={bridge} source={source} />
            ) : reactCard === 'reading' ? (
              <ReadingCard bridge={bridge} source={source} />
            ) : (
              <LinksCard bridge={bridge} source={source} />
            ),
          ),
        );
      });
    },
    unmount() {
      chrome.unmount();
      people.unmount();
      actions.unmount();
      buttons.unmount();
      completion.unmount();
      rows.unmount();
      focus.unmount();
      tasks.unmount();
      routines.unmount();
      galleries.unmount();
      favorites.unmount();
      upcoming.unmount();
      roots.forEach((root, host) => {
        root.unmount();
        delete host.dataset.reactOwned;
      });
      roots.clear();
      boards.unmount();
    },
  });
}
