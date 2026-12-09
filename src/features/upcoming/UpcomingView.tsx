import { routeHref } from '../../app/navigation';
import type { UpcomingServices } from './services';
import { useCallback, useState, useSyncExternalStore } from 'react';

import type { UpcomingViewTarget, UpcomingDisclosureState } from '../../state/upcoming-view';
import { ActionRow } from '../actions/ActionRow';
import { NycUpcomingList } from './NycUpcomingList';
export function UpcomingView({
  bridge,
  target,
  initialOpen,
}: {
  bridge: UpcomingServices;
  target: UpcomingViewTarget;
  initialOpen: UpcomingDisclosureState;
}) {
  const read = useCallback(() => bridge.getUpcomingView(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  const [open, setOpen] = useState(initialOpen);
  if (!data) return null;
  return (
    <>
      {target.fixed && (
        <div className="panel-head portal-card-head">
          <h2>Coming up</h2>
          <button
            type="button"
            className="portal-icon-button card-options"
            id="dashboard-upcoming-settings"
            data-edit="dashboard-upcoming"
            aria-label="Coming up filters"
            aria-haspopup="dialog"
            title="Coming up filters"
            data-react-action-button=""
            onClick={(event) => {
              event.stopPropagation();
              bridge.openUpcomingFilters(event.currentTarget);
            }}
          >
            ⋯
          </button>
        </div>
      )}
      {data.sections.length ? (
        <div className="roundup-sections" data-upcoming-view={target.viewKey}>
          {data.sections.map((section) =>
            section.kind === 'birthdays' ? (
              <section className="roundup-section" key={section.kind}>
                <h3>Birthdays</h3>
                <ul className="birthday-list">
                  {section.rows.map((row) => (
                    <li key={row.id}>
                      <a href={routeHref(row.href)}>
                        <span>{row.name}</span>
                        <time dateTime={row.date}>{row.label}</time>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section className="roundup-section" key={section.kind}>
                <details
                  className="roundup-disclosure"
                  data-roundup-kind={section.kind}
                  open={open[section.kind] ?? section.kind !== 'nyc'}
                  onToggle={(event) => {
                    const value = event.currentTarget.open;
                    setOpen((previous) =>
                      previous[section.kind] === value
                        ? previous
                        : { ...previous, [section.kind]: value },
                    );
                  }}
                >
                  <summary>
                    <strong>{section.label}</strong>
                    <small>· {section.rows.length}</small>
                  </summary>
                  {section.kind === 'nyc' ? (
                    <NycUpcomingList rows={section.rows} />
                  ) : (
                    <ul className="upcoming-task-list">
                      {section.rows.map((row) => (
                        <ActionRow
                          key={JSON.stringify([row.source, row.upcoming?.date])}
                          bridge={bridge}
                          target={row}
                          withHost
                        />
                      ))}
                    </ul>
                  )}
                </details>
              </section>
            ),
          )}
        </div>
      ) : (
        <p className="empty">Nothing in the next {data.days} days.</p>
      )}
    </>
  );
}
