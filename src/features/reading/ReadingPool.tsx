import { useState } from 'react';
import type { ReadingDialogOpening, ReadingDialogSession } from '../../state/reading-dialog';
import { ReadingLink } from './ReadingLink';
export function ReadingPool({
  opening,
  session,
}: {
  opening: Extract<ReadingDialogOpening, { kind: 'pool' }>;
  session: ReadingDialogSession;
}) {
  const { copy } = opening;
  const [read, setRead] = useState(() =>
    Object.fromEntries(opening.items.map((item) => [item.id, item.read])),
  );
  return (
    <div
      className="reading-pool"
      data-reading-area={opening.source.ownerId}
      data-reading-card={opening.source.cardId}
      lang={opening.lang}
    >
      <div className="reading-pool-head">
        <span>{opening.title}</span>
        <button
          type="button"
          className="text-button"
          data-edit-reading=""
          onClick={() => session.edit()}
        >
          + {copy.add}
        </button>
      </div>
      {opening.items.length ? (
        <ul>
          {opening.items.map((item) => (
            <li key={item.id}>
              <input
                type="checkbox"
                data-pool-read={item.id}
                aria-label={`${read[item.id] ? copy.unread : copy.mark}: ${item.title}`}
                checked={read[item.id]}
                onChange={(event) => {
                  const next = event.currentTarget.checked;
                  if (session.toggle(item.id, next))
                    setRead((previous) => ({ ...previous, [item.id]: next }));
                }}
              />
              <span className="reading-pool-entry">
                {item.hasText ? (
                  <button
                    className="reading-pool-title"
                    type="button"
                    aria-haspopup="dialog"
                    data-open-pool-reading={item.id}
                    onClick={() => session.open(item.id)}
                  >
                    {item.title}
                  </button>
                ) : (
                  <ReadingLink
                    url={item.url}
                    external={item.external}
                    className="reading-pool-title"
                    itemId={item.id}
                  >
                    {item.title}
                  </ReadingLink>
                )}
                {item.meta && <small>{item.meta}</small>}
              </span>
              <button
                type="button"
                className="portal-icon-button item-edit-button"
                data-edit-reading={item.id}
                aria-label={`${copy.edit}: ${item.title}`}
                title={copy.edit}
                onClick={() => session.edit(item.id)}
              >
                <span aria-hidden="true">✎</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">{copy.empty}</p>
      )}
    </div>
  );
}
