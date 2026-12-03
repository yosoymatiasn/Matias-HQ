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
      <li>
        <button
          type="button"
          className="panel portal-add-card compact-add"
          data-edit="new-person"
          data-react-people-button=""
          aria-label="Add person"
          title="Add person"
          onClick={() => bridge.addPersonFromDirectory(target)}
        >
          <span aria-hidden="true">+</span>
          {data.people.length ? '' : ' Add person'}
        </button>
      </li>
    </ul>
  );
}
