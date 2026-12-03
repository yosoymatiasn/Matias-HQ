import { useCallback, useState, useSyncExternalStore } from 'react';
import type { CardSource } from '../../domain/cards';
import { checkInMark } from '../../domain/check-ins';
import type { CheckInStreak } from '../../domain/check-ins';
import type { HqBridge } from '../../state/contracts';

function RecentCheckIns({ id, name, recent }: CheckInStreak) {
  const [active, setActive] = useState(recent.length - 1);
  return (
    <ol className="check-in-recent" aria-label={`${name}, last seven days`}>
      {recent.map(({ date, label, state, weekday }, index) => (
        <li key={date}>
          <button
            type="button"
            data-open-daily-history="check-in"
            data-check-in-date={date}
            data-check-in-id={id}
            tabIndex={index === active ? 0 : -1}
            aria-haspopup="dialog"
            aria-label={`${name}, ${label}`}
            title={label}
            onFocus={() => setActive(index)}
            onKeyDown={(event) => {
              let next = index;
              if (event.key === 'ArrowLeft') next--;
              else if (event.key === 'ArrowRight') next++;
              else if (event.key === 'Home') next = 0;
              else if (event.key === 'End') next = recent.length - 1;
              else return;
              event.preventDefault();
              event.currentTarget
                .closest('ol')
                ?.querySelectorAll('button')
                [Math.max(0, Math.min(next, recent.length - 1))]?.focus();
            }}
          >
            <span className="check-in-weekday" aria-hidden="true">
              {weekday}
            </span>
            <time dateTime={date} data-check-in-day={state} aria-hidden="true">
              {checkInMark[state]}
            </time>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function CheckInCard({
  bridge,
  source,
  pinId,
}: {
  bridge: Pick<HqBridge, 'subscribe' | 'getCheckInCard' | 'openCardSettings'>;
  source: CardSource;
  pinId?: string;
}) {
  const read = useCallback(() => bridge.getCheckInCard(source), [bridge, source]);
  const card = useSyncExternalStore(bridge.subscribe, read);
  if (!card) return null;

  if (!card.rows.length)
    return card.canChoose ? (
      <button
        type="button"
        className="text-button check-in-empty-action"
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          bridge.openCardSettings(source, pinId, event.currentTarget);
        }}
      >
        Choose check-ins
      </button>
    ) : (
      <button
        type="button"
        className="text-button check-in-empty-action"
        data-open-daily-history="check-in-setup"
        aria-haspopup="dialog"
      >
        Set up a check-in
      </button>
    );

  return (
    <ul className="check-in-streaks">
      {card.rows.map((row) => (
        <li key={row.id} data-check-in-streak={row.id}>
          <div className="check-in-streak-heading">
            <span>{row.name}</span>
            <strong>
              {row.days} {row.days === 1 ? 'day' : 'days'}
            </strong>
          </div>
          <RecentCheckIns {...row} />
        </li>
      ))}
    </ul>
  );
}
