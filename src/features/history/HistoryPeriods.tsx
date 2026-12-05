import type { HistoryProps } from '../../state/history-view';
import { CheckInStatus } from './HistoryCheckIns';

export function HistoryWeek({ data, bridge }: HistoryProps) {
  const week = data.week;
  if (!week) return null;
  return (
    <div className="history-period-modules">
      <section className="history-module" aria-label="Weekly check-ins">
        <h3>Check-ins</h3>
        {week.checks.length ? (
          <>
            <div className="history-week-cells history-week-labels" aria-hidden="true">
              {data.calendar.days.map(({ date, weekday }) => (
                <span key={date}>{weekday}</span>
              ))}
            </div>
            {week.checks.map(({ id, name, answers }) => (
              <div className="history-week-check" key={id}>
                <div className="history-module-line">
                  <button
                    type="button"
                    className="text-button history-series-link"
                    data-history-series={id}
                    onClick={() => bridge.historyViewAction(data, { historyCheckIn: id })}
                  >
                    {name}
                  </button>
                  <small>{answers.filter((answer) => answer === true).length} Yes</small>
                </div>
                <div className="history-week-cells">
                  {data.calendar.days.map(({ date, label }, index) => {
                    const answer = answers[index];
                    const upcoming = date > data.today;
                    const status = upcoming
                      ? 'Upcoming'
                      : answer === undefined
                        ? 'Not logged'
                        : answer
                          ? 'Yes'
                          : 'No';
                    return (
                      <button
                        type="button"
                        key={date}
                        data-answer={status}
                        aria-label={`${name}, ${label}, ${status}`}
                        onClick={() =>
                          bridge.historyViewAction(data, { historyOpenDay: date, checkInId: id })
                        }
                      >
                        <span aria-hidden="true">
                          {upcoming ? '–' : answer === undefined ? '·' : answer ? '✓' : '×'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </>
        ) : (
          <p className="history-module-muted">No check-ins for this week.</p>
        )}
      </section>
      {week.highlights.length > 0 && (
        <section className="history-module history-highlights" aria-label="Weekly highlights">
          <h3>Highlights</h3>
          {week.highlights.map(({ date, label, highlight }) => (
            <div
              className="history-module-line history-week-highlight"
              key={date + ':' + highlight.id}
            >
              <p>{highlight.text}</p>
              <button
                type="button"
                className="text-button"
                onClick={() => bridge.historyViewAction(data, { historyOpenDay: date })}
              >
                {label}
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export function HistoryCheckInTimeline({ data, bridge }: HistoryProps) {
  const check = data.checkInHistory;
  return (
    <div className="history-period-modules">
      <div className="history-timeline-heading">
        <button
          type="button"
          className="text-button"
          data-history-check-back=""
          onClick={() => bridge.historyViewAction(data, { historyMode: 'back' })}
        >
          ‹ Back to {data.checkInReturn === 'week' ? 'week' : 'day'}
        </button>
        <h3>{check?.name ?? 'Check-in history'}</h3>
      </div>
      {check?.entries.length ? (
        <ul className="history-timeline" aria-label="Past check-ins">
          {check.entries.map(({ date, label, answer, note }) => (
            <li className="history-module" key={date}>
              <div className="history-module-line">
                <button
                  type="button"
                  className="text-button history-series-link"
                  onClick={() =>
                    bridge.historyViewAction(data, { historyOpenDay: date, checkInId: check.id })
                  }
                >
                  {label}
                </button>
                <CheckInStatus value={answer} />
              </div>
              {note.trim() && <p className="history-note-copy">{note}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="history-module-muted">No saved answers or notes yet.</p>
      )}
    </div>
  );
}
