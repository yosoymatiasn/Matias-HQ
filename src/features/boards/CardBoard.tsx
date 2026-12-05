import type { BoardsServices } from './services';

import type { BoardCardView, CardBoardView } from '../../state/card-board';
import type { UpcomingDisclosureState } from '../../state/upcoming-view';
import { CardHeader } from '../../components/cards/CardHeader';
import { CardFrame } from './CardFrame';
import { NotesCard } from '../notes/NotesCard';
import { LinksCard } from '../links/LinksCard';
import { ReadingCard } from '../reading/ReadingCard';
import { TaskCard } from '../tasks/TaskCard';
import { RoutineCard } from '../routines/RoutineCard';
import { GalleryCard } from '../gallery/GalleryCard';
import { MusicFavorites } from '../music/MusicFavorites';
import { UpcomingView } from '../upcoming/UpcomingView';
import { FocusPanel } from '../focus/FocusPanel';
import { CheckInCard } from '../check-ins/CheckInCard';

export interface CardDraft {
  readonly add: string;
  readonly completed: boolean;
  readonly noteOpen: boolean;
  readonly upcoming: UpcomingDisclosureState;
}
const emptyDraft: CardDraft = { add: '', completed: false, noteOpen: false, upcoming: {} };
function CardBody({
  bridge,
  card,
  draft,
}: {
  bridge: BoardsServices;
  card: BoardCardView;
  draft: CardDraft;
}) {
  const { source, kind } = card;
  const target = { ...source, restoreId: card.restoreId, pinId: card.pinId };
  const host = {
    'data-owner': source.ownerId,
    'data-card': source.cardId,
    'data-react-owned': '',
    style: { display: 'contents' },
  };
  switch (kind) {
    case 'check-ins':
      return (
        <div {...host} data-check-in-body="">
          <CheckInCard bridge={bridge} source={source} />
        </div>
      );
    case 'notes':
      return (
        <div {...host} data-react-card="notes" data-react-note="">
          <NotesCard bridge={bridge} source={source} />
        </div>
      );
    case 'links':
      return (
        <div {...host} data-react-card="links" data-react-links="">
          <LinksCard bridge={bridge} source={source} />
        </div>
      );
    case 'reading':
      return (
        <div {...host} data-react-card="reading">
          <ReadingCard bridge={bridge} source={source} />
        </div>
      );
    case 'tasks':
      return (
        <div
          {...host}
          data-task-body=""
          data-react-task-body=""
          data-transferable={String(card.transferable)}
        >
          <TaskCard
            bridge={bridge}
            target={{ ...target, transferable: card.transferable }}
            initialDraft={draft.add}
            initialExpanded={draft.completed}
          />
        </div>
      );
    case 'routine':
      return (
        <div
          {...host}
          data-routine-body=""
          data-react-routine-body=""
          data-scheduled={String(card.scheduled)}
        >
          <RoutineCard
            bridge={bridge}
            target={{ ...target, scheduled: card.scheduled }}
            initialDraft={draft.add}
            noteOpen={draft.noteOpen}
          />
        </div>
      );
    case 'photos':
      return (
        <div {...host} data-gallery-body="" data-react-gallery-body="">
          <GalleryCard bridge={bridge} target={{ ...target, sharedPhotoId: card.sharedPhotoId }} />
        </div>
      );
    case 'music-favorites':
      return (
        <div {...host} data-music-favorites-body="" data-react-music-favorites="">
          <MusicFavorites bridge={bridge} target={target} />
        </div>
      );
    case 'upcoming':
      return (
        <div
          {...host}
          data-upcoming-body=""
          data-react-upcoming-body=""
          data-upcoming-context={JSON.stringify(card.upcoming)}
        >
          <UpcomingView bridge={bridge} target={card.upcoming} initialOpen={draft.upcoming} />
        </div>
      );
  }
}
export function CardBoard({
  bridge,
  view,
  drafts,
  readingOrder = [],
}: {
  bridge: BoardsServices;
  view: CardBoardView;
  drafts: ReadonlyMap<string, CardDraft>;
  readingOrder?: readonly string[];
}) {
  const positions = new Map(readingOrder.map((id, index) => [id, index]));
  const cards = view.cards.map((card, layoutOrder) => ({ card, layoutOrder }));
  if (positions.size)
    cards.sort(
      (a, b) =>
        (positions.get(a.card.placementId) ?? cards.length + a.layoutOrder) -
        (positions.get(b.card.placementId) ?? cards.length + b.layoutOrder),
    );
  return cards.map(({ card, layoutOrder }) =>
    card.kind === 'focus' ? (
      <section
        key={card.placementId}
        className="panel focus-panel"
        data-focus-panel=""
        data-react-focus-panel=""
        data-react-card-frame=""
        data-reorder-item={card.placementId}
        data-grid-layout-order={layoutOrder}
        data-reorder-handle-only=""
        data-card-default-column="left"
        aria-labelledby="focus-title"
      >
        <FocusPanel bridge={bridge} target={card.target} />
      </section>
    ) : (
      <CardFrame
        key={JSON.stringify([card.placementId, card.kind, card.source, card.restoreId])}
        card={card}
        layoutOrder={layoutOrder}
      >
        {!card.upcoming.fixed && (
          <div
            className="panel-head portal-card-head"
            data-react-header=""
            data-react-owned=""
            data-owner={card.source.ownerId}
            data-card={card.source.cardId}
            data-pin={card.pinId}
            data-header-variant={card.scheduled ? 'scheduled-routine' : undefined}
          >
            <CardHeader
              bridge={bridge}
              source={card.source}
              pinId={card.pinId}
              variant={card.scheduled ? 'scheduled-routine' : 'standard'}
            />
          </div>
        )}
        <CardBody
          bridge={bridge}
          card={card}
          draft={
            drafts.get(card.placementId) ?? { ...emptyDraft, completed: card.completedExpanded }
          }
        />
      </CardFrame>
    ),
  );
}
