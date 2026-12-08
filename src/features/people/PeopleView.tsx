import type { PeopleServices } from './services';
import { useCallback, useSyncExternalStore } from 'react';

import type { PeopleViewTarget } from '../../state/people-view';

/** Owns only directory contents or metadata; person card grids keep their own roots. */
export function PeopleView({
  bridge,
  target,
}: {
  bridge: PeopleServices;
  target: PeopleViewTarget;
}) {
  const read = useCallback(() => bridge.getPeopleView(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  if (data.kind === 'profile')
    return (
      <>
        {data.birthday && <span>Birthday · {data.birthday}</span>}
        {data.obsidian && <a href={data.obsidian}>Open in Obsidian ↗</a>}
      </>
    );
  return (
    <>
      <div className="people-roster">
        <div className="people-directory-header">
          {data.people.length ? (
            <span className="people-roster-label">Name</span>
          ) : (
            <p>
              Start with a name. Birthdays and dated reminders show up here when they’re coming up.
            </p>
          )}
          <button
            type="button"
            className="primary people-add"
            data-edit="new-person"
            data-react-people-button=""
            onClick={() => bridge.addPersonFromDirectory(target)}
          >
            Add person
          </button>
        </div>
        {data.people.length > 0 && (
          <ul className="people-list">
            {data.people.map((person) => (
              <li key={person.id}>
                <a href={person.href}>
                  <span>{person.name}</span>
                  {person.open > 0 && (
                    <small>
                      {person.open} {person.open === 1 ? 'reminder' : 'reminders'}
                    </small>
                  )}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      {data.upcoming.length > 0 && (
        <section className="people-upcoming" aria-label="Coming up">
          <h2>Coming up</h2>
          <ul className="birthday-list">
            {data.upcoming.map(({ id, title, href, date, dateLabel }) => (
              <li key={id}>
                <a href={href}>
                  <span>{title}</span>
                  <time dateTime={date}>{dateLabel}</time>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
