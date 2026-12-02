import type { ActionSource } from '../../domain/actions';
import type { RoutineReadingView } from '../../state/action-row';
/** The shared Reading handler retains selection pinning, stale-pick checks and document opening. */
export function ActionReading({
  data,
  source,
  date,
}: {
  data: RoutineReadingView;
  source: ActionSource;
  date: string;
}) {
  if ('status' in data) return <small className="routine-reading-status">{data.status}</small>;
  const attrs = {
    'data-routine-reading': '',
    'data-area': source.areaId,
    'data-card': source.cardId,
    'data-id': source.itemId,
    'data-date': date,
    'data-reading-item': data.itemId,
  };
  const external = data.url && new URL(data.url).protocol !== 'obsidian:';
  return (
    <div className="task-links">
      {data.hasText ? (
        <button className="routine-reading-link" type="button" aria-haspopup="dialog" {...attrs}>
          {data.title}
        </button>
      ) : (
        <a
          className="routine-reading-link"
          href={data.url}
          {...attrs}
          draggable={false}
          data-no-reorder=""
          target={external ? '_blank' : undefined}
          rel={external ? 'noopener noreferrer' : undefined}
        >
          {data.title}
        </a>
      )}
    </div>
  );
}
