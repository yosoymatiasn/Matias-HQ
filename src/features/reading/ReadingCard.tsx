import type { ReadingServices } from './services';
import type { MouseEvent } from 'react';
import type { ReadingAction } from '../../domain/cards';
import type { CardFeatureProps } from '../../state/contracts';
import { useReading } from '../../state/use-reading';

/** Reading progress and dialog commands remain shared with routine steps. */
export function ReadingCard({ bridge, source }: CardFeatureProps<ReadingServices>) {
  const card = useReading(bridge, source);
  if (!card) return null;
  const { item, copy } = card;
  const act = (action: ReadingAction) => (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const pinId =
      event.currentTarget.closest<HTMLElement>('[data-dashboard-pin]')?.dataset.dashboardPin;
    bridge.readingAction(source, action, item?.id, pinId);
  };
  const external = item?.url && new URL(item.url).protocol !== 'obsidian:';
  return (
    <div
      className="reading-rotation-content"
      data-reading-area={source.ownerId}
      data-reading-card={source.cardId}
    >
      {item ? (
        <>
          <div className="reading-rotation-pick">
            <h3>{item.title}</h3>
            {item.meta && <p>{item.meta}</p>}
          </div>
          <div className="reading-rotation-actions">
            {item.hasText ? (
              <button
                className="primary"
                type="button"
                aria-haspopup="dialog"
                data-reading-action="open"
                data-reading-item={item.id}
                onClick={act('open')}
              >
                {copy.read}
              </button>
            ) : (
              <a
                className="primary"
                href={item.url}
                data-reading-action="open"
                data-reading-item={item.id}
                draggable={false}
                data-no-reorder=""
                target={external ? '_blank' : undefined}
                rel={external ? 'noopener noreferrer' : undefined}
              >
                {copy.read}
              </a>
            )}
            <button
              type="button"
              className="text-button"
              data-reading-action="read"
              data-reading-item={item.id}
              onClick={act('read')}
            >
              {copy.mark}
            </button>
            {card.unread > 1 && (
              <button
                type="button"
                className="text-button"
                data-reading-action="another"
                onClick={act('another')}
              >
                {copy.another}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="reading-rotation-empty">
          <p>{card.total ? copy.caughtUp : copy.empty}</p>
          <button
            type="button"
            className="text-button"
            data-reading-action={card.total ? 'manage' : 'add'}
            onClick={act(card.total ? 'manage' : 'add')}
          >
            {card.total ? copy.manage : copy.add}
          </button>
        </div>
      )}
    </div>
  );
}
