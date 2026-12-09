import { useCallback, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { CardSource } from '../../domain/cards';
import { checkInMark } from '../../domain/check-ins';
import type { HqBridge } from '../../state/contracts';
import type { CheckInCardRow } from '../../state/card-board';
import type { CheckInCardAction } from '../../state/history-log';

function CheckInNoteIcon({ past = false, saved = false }: { past?: boolean; saved?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={past ? 12 : 16}
      height={past ? 12 : 16}
      data-check-in-has-note={past ? '' : undefined}
      aria-hidden="true"
    >
      <path
        d="M4 2.5h5.5l3 3v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1Zm5.5 0v3h3M5.5 8h4M5.5 10.5H8"
        fill="none"
        stroke="currentColor"
        strokeWidth={past ? '1.5' : '1.2'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {saved && <circle cx="12.4" cy="12.4" r="2.3" fill="currentColor" stroke="var(--card)" />}
    </svg>
  );
}

function CheckInRow({
  row,
  today,
  showPrompt,
  instructionsId,
  change,
}: {
  row: CheckInCardRow;
  today: string;
  showPrompt: boolean;
  instructionsId: string;
  change(date: string, action: CheckInCardAction): void;
}) {
  const [activeDay, setActiveDay] = useState<string>();
  const [noteDate, setNoteDate] = useState<string>();
  const { recent } = row;
  const tabbableDay = recent.some(({ date }) => date === activeDay) ? activeDay : today;
  const todayNote = recent.at(-1)!.note;
  const hasNote = Boolean(todayNote.trim());
  const noteOpen = noteDate === today;
  const noteButton = useRef<HTMLButtonElement>(null);
  const noteLabel = hasNote ? 'Edit today’s note' : 'Add today’s note';
  const noteId = useId();
  return (
    <li data-check-in-streak={row.id}>
      {showPrompt && <div className="check-in-prompt">{row.name}</div>}
      <div className="check-in-line">
        <ol className="check-in-recent" aria-label="Last 7 days">
          {recent.map(({ date, label, state, weekday, note }, index) => {
            const hasDayNote = Boolean(note.trim());
            const dayLabel = label + (hasDayNote ? ', has a note' : '');
            return (
              <li key={date}>
                <button
                  type="button"
                  data-check-in-date={date}
                  data-check-in-id={row.id}
                  tabIndex={date === tabbableDay ? 0 : -1}
                  aria-current={date === today ? 'date' : undefined}
                  aria-label={`${row.name}, ${dayLabel}`}
                  aria-describedby={instructionsId}
                  title={dayLabel}
                  onClick={() => change(date, { kind: 'cycle', id: row.id })}
                  onFocus={() => setActiveDay(date)}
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
                  {date !== today && hasDayNote && <CheckInNoteIcon past />}
                </button>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          ref={noteButton}
          className="text-button check-in-note-button"
          aria-label={`${noteLabel} for ${row.name}`}
          title={noteLabel}
          aria-expanded={noteOpen}
          aria-controls={noteId}
          onClick={() => setNoteDate(noteOpen ? undefined : today)}
        >
          <CheckInNoteIcon saved={hasNote} />
        </button>
        <small className="check-in-streak-count" aria-label={`Streak: ${row.days} days`}>
          {row.days} {row.days === 1 ? 'day' : 'days'}
        </small>
      </div>
      <div className="check-in-note check-in-card-note" id={noteId} hidden={!noteOpen}>
        {noteOpen && (
          <textarea
            rows={1}
            maxLength={2000}
            autoFocus
            aria-label={`Today’s check-in note for ${row.name}`}
            data-check-in-note={row.id}
            placeholder="Add a note…"
            value={todayNote}
            onChange={(event) =>
              change(today, {
                kind: 'checkInNote',
                id: row.id,
                value: event.currentTarget.value,
              })
            }
            onKeyDown={(event) => {
              if (event.key !== 'Escape') return;
              event.stopPropagation();
              setNoteDate(undefined);
              noteButton.current?.focus();
            }}
          />
        )}
      </div>
    </li>
  );
}

export function CheckInCard({
  bridge,
  source,
}: {
  bridge: Pick<HqBridge, 'subscribe' | 'getCheckInCard' | 'checkInCardAction'>;
  source: CardSource;
}) {
  const instructionsId = useId();
  const read = useCallback(() => bridge.getCheckInCard(source), [bridge, source]);
  const card = useSyncExternalStore(bridge.subscribe, read);
  if (!card) return null;

  if (!card.rows.length)
    return (
      <p className="check-in-empty-action">
        {card.paused
          ? 'Check-in paused.'
          : card.hasCheckIn
            ? 'No active check-in.'
            : 'Name this card to start checking in.'}
      </p>
    );

  return (
    <>
      <ul className="check-in-streaks" role="list">
        {card.rows.map((row) => (
          <CheckInRow
            key={card.restoreId + ':' + row.id}
            row={row}
            today={card.date}
            showPrompt={card.rows.length > 1}
            instructionsId={instructionsId}
            change={(date, action) =>
              bridge.checkInCardAction(source, { date, restoreId: card.restoreId }, action)
            }
          />
        ))}
      </ul>
      <small className="check-in-legend" aria-hidden="true">
        <span>{checkInMark.met} Yes</span>
        <span>{checkInMark.other} No</span>
        <span>{checkInMark.missing} Not logged</span>
      </small>
      <span className="visually-hidden" id={instructionsId}>
        Activate to cycle through Yes, No, and Not logged.
      </span>
    </>
  );
}
