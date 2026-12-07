import { useEffect, useRef } from 'react';
import type { HistoryProps } from '../../state/history-view';

function HistoryDatePicker({
  data,
  bridge,
  initialOpen = false,
  initialDate = data.date,
}: HistoryProps & { initialOpen?: boolean; initialDate?: string }) {
  const week = data.mode === 'week';
  const picker = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const details = picker.current;
      if (details?.open && event.target instanceof Node && !details.contains(event.target))
        details.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  const label = week
    ? data.calendar.weekRange
    : [data.relative, data.dateLabel].filter(Boolean).join(' · ');
  return (
    <details
      className="history-jump history-date-picker"
      ref={picker}
      open={initialOpen}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.preventDefault();
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }}
    >
      <summary
        aria-label={`Choose date: ${label}`}
        onClick={(event) => {
          event.preventDefault();
          const details = event.currentTarget.parentElement as HTMLDetailsElement;
          details.open = !details.open;
          if (details.open) details.querySelector('input')?.focus();
        }}
      >
        <span className="history-date-icon" aria-hidden="true" />
        <span className="history-calendar-label">{label}</span>
      </summary>
      <form
        className="history-jump-form"
        data-history-jump=""
        data-react-history-control=""
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const date = new FormData(event.currentTarget).get('selectedDate') as string;
          bridge.historyViewAction(data, { historyDay: date });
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
  );
}

export function HistoryCalendar({
  bridge,
  data,
  initialOpen,
  initialDate,
}: HistoryProps & { initialOpen?: boolean; initialDate?: string }) {
  const act = (action: Parameters<typeof bridge.historyViewAction>[1]) =>
    bridge.historyViewAction(data, action);
  return (
    <nav className="history-calendar" aria-label="History calendar">
      <div className="history-week-nav">
        <div className="history-date-controls">
          <HistoryDatePicker
            bridge={bridge}
            data={data}
            initialOpen={initialOpen}
            initialDate={initialDate}
          />
          {data.date !== data.today && (
            <button
              type="button"
              className="text-button"
              data-history-today=""
              data-react-history-control=""
              aria-label="Back to today"
              onClick={(event) => {
                event.stopPropagation();
                act({ historyToday: '' });
              }}
            >
              <span className="history-today-full">Back to today</span>
              <span className="history-today-compact">Today</span>
            </button>
          )}
        </div>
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
    </nav>
  );
}
