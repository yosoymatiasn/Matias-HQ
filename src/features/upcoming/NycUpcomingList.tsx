import type { NycUpcomingRow } from '../../state/upcoming-view';
export function NycUpcomingList({ rows }: { rows: readonly NycUpcomingRow[] }) {
  return (
    <ul className="nyc-upcoming-list">
      {rows.map((row, index) => (
        <li key={index} className="nyc-upcoming-row" data-nyc-ends={row.ends}>
          <a
            className="nyc-upcoming-link"
            href={row.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="nyc-upcoming-when">{row.when}</span>
            <span className="nyc-upcoming-name">
              {row.name}
              {row.subtitle && <small>{row.subtitle}</small>}
            </span>
          </a>
          {row.calendar && (
            <a
              className="nyc-calendar-link"
              href={row.calendar}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={row.calendarName}
            >
              {row.calendarLabel}
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
