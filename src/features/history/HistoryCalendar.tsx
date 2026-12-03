import type { HistoryProps } from '../../state/history-view';

export function HistoryCalendar({
  bridge,
  data,
  initialOpen = false,
  initialDate = data.date,
}: HistoryProps & { initialOpen?: boolean; initialDate?: string }) {
  const act = (action: Parameters<typeof bridge.historyViewAction>[1]) =>
    bridge.historyViewAction(data, action);
  return (
    <nav className="history-calendar" aria-label="History calendar">
      <div className="history-week-nav">
        <button
          type="button"
          className="portal-icon-button"
          data-history-week="-1"
          data-react-history-control=""
          aria-label="Previous week"
          title="Previous week"
          disabled={data.calendar.previousDisabled}
          onClick={(e) => {
            e.stopPropagation();
            act({ historyWeek: '-1' });
          }}
        >
          ‹
        </button>
        <span className="history-week-range">{data.calendar.weekRange}</span>
        <button
          type="button"
          className="portal-icon-button"
          data-history-week="1"
          data-react-history-control=""
          aria-label="Next week"
          title="Next week"
          disabled={data.calendar.nextDisabled}
          onClick={(e) => {
            e.stopPropagation();
            act({ historyWeek: '1' });
          }}
        >
          ›
        </button>
      </div>
      <div className="history-week">
        {data.calendar.days.map((item) => (
          <button
            key={item.date}
            type="button"
            className="history-day"
            data-history-day={item.date}
            data-react-history-control=""
            aria-label={
              item.label +
              (item.date === data.today ? ', today' : '') +
              (item.logged ? ', has a saved entry' : '')
            }
            aria-pressed={item.date === data.date}
            aria-current={item.date === data.today ? 'date' : undefined}
            onClick={(e) => {
              e.stopPropagation();
              act({ historyDay: item.date });
            }}
            onKeyDown={(e) => {
              if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
              e.preventDefault();
              e.stopPropagation();
              const date = new Date(item.date + 'T12:00:00Z');
              date.setUTCDate(date.getUTCDate() + (e.key === 'ArrowRight' ? 1 : -1));
              act({ historyDay: date.toISOString().slice(0, 10) });
            }}
          >
            <small>{item.weekday}</small>
            <strong>{item.number}</strong>
            <span className="history-day-dot" aria-hidden="true" hidden={!item.logged} />
          </button>
        ))}
      </div>
      <div className="history-calendar-links">
        <span className="history-calendar-key">
          <span aria-hidden="true" /> Saved entry
        </span>
        {data.date !== data.today && (
          <button
            type="button"
            className="text-button"
            data-history-today=""
            data-react-history-control=""
            onClick={(e) => {
              e.stopPropagation();
              act({ historyToday: '' });
            }}
          >
            Back to today
          </button>
        )}
        <details className="history-jump" open={initialOpen}>
          <summary>Jump to date</summary>
          <form
            className="history-jump-form"
            data-history-jump=""
            data-react-history-control=""
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              act({ historyDay: new FormData(e.currentTarget).get('selectedDate') as string });
            }}
          >
            <input
              type="date"
              aria-label="Date to open"
              name="selectedDate"
              data-history-date=""
              defaultValue={initialDate}
              max="9999-12-31"
              required
            />
            <button type="submit" className="primary">
              Go
            </button>
          </form>
        </details>
      </div>
    </nav>
  );
}
