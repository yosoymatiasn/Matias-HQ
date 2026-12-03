import { useCallback, useSyncExternalStore } from 'react';
import type { HqBridge } from '../../state/contracts';
import type { NycViewTarget } from '../../state/nyc-view';
import { LinkVisual } from '../../components/links/LinkVisual';
import { describeLink } from '../../domain/links';
import { NycUpcomingList } from '../upcoming/NycUpcomingList';
import { NycCategory } from './NycCategory';
import type { NycAction } from './NycCategory';
export function NycView({ bridge, target }: { bridge: HqBridge; target: NycViewTarget }) {
  const read = useCallback(() => bridge.getNycView(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  const act: NycAction = (action, id, opener) => bridge.nycViewAction(target, action, id, opener);
  if (!data) return null;
  if (data.kind === 'category') return <NycCategory data={data} act={act} />;
  if (data.kind === 'filters')
    return (
      <>
        <div className="nyc-filter-group" role="group" aria-label="Filter saved links">
          {data.filters.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className="nyc-filter"
              data-react-nyc-button=""
              data-nyc-filter={filter.id}
              aria-pressed={filter.pressed}
              onClick={() => act('filter', filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
        <span className="visually-hidden" id="nyc-list-status" role="status">
          {data.count} links shown
        </span>
      </>
    );
  if (data.kind === 'archive')
    return (
      <>
        <summary>
          Archive <small>{data.entries.length}</small>
        </summary>
        {data.entries.length ? (
          <ul>
            {data.entries.map((entry) => (
              <li key={entry.id}>
                <a
                  className="nyc-entry-link"
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <LinkVisual visual={describeLink(entry).visual} />
                  <span className="link-visual-text">{entry.name}</span>
                </a>
                <button
                  type="button"
                  className="text-button"
                  data-react-nyc-button=""
                  data-restore-nyc={entry.id}
                  aria-label={`Restore ${entry.name}`}
                  onClick={() => act('restore', entry.id)}
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">No archived links.</p>
        )}
      </>
    );
  return (
    <>
      <div className="panel-head">
        <h2 id="nyc-upcoming-title">Coming up</h2>
        <div className="nyc-filter-group" role="group" aria-label="Event dates">
          {[
            ['upcoming', 'Next 3 days'],
            ['tonight', 'Tonight'],
            ['weekend', 'This weekend'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="nyc-filter"
              data-react-nyc-button=""
              data-nyc-range={id}
              aria-pressed={data.range === id}
              onClick={() => act('range', id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {data.rows.length ? (
        <>
          <NycUpcomingList rows={data.rows} />
          <p className="nyc-upcoming-note">Check the listing before heading out.</p>
        </>
      ) : (
        <p className="empty">No saved events in this range.</p>
      )}
    </>
  );
}
