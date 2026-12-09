import { routeHref } from '../../app/navigation';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { personSearchText } from '../../domain/person-details';
import { AddTile } from '../boards/AddCardTile';
import type {
  PeopleDirectorySnapshot,
  PeopleEntry,
  PeopleViewTarget,
} from '../../state/people-view';
import type { PeopleServices } from './services';

function PeopleList({
  people,
  areaName,
  remove,
}: {
  people: readonly PeopleEntry[];
  areaName?: string;
  remove(id: string): boolean;
}) {
  return (
    <ul className="people-list">
      {people.map((person) => (
        <li className="panel people-card" data-card-compact="" key={person.id}>
          <a href={routeHref(person.href)}>
            <span className="people-entry-copy">
              <span className="people-entry-name">{person.name}</span>
              {person.open > 0 && (
                <small>
                  {person.open} {person.open === 1 ? 'reminder' : 'reminders'}
                </small>
              )}
            </span>
          </a>
          {areaName && (
            <button
              type="button"
              className="text-button people-remove"
              aria-label={'Remove ' + person.name + ' from ' + areaName}
              onClick={(event) => {
                const directory = event.currentTarget.closest('.people-directory');
                if (remove(person.id))
                  directory?.querySelector<HTMLElement>('[data-edit="new-person"]')?.focus();
              }}
            >
              Remove from Area
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function PeopleDirectory({
  data,
  onAdd,
  onRemove,
}: {
  data: PeopleDirectorySnapshot;
  onAdd(): void;
  onRemove(id: string): boolean;
}) {
  const [query, setQuery] = useState('');
  const [byArea, setByArea] = useState(false);
  const term = personSearchText(query);
  const matching = data.people.filter(({ name, areas }) =>
    personSearchText([name, ...areas.map((area) => area.name)].join(' ')).includes(term),
  );
  const matchingIds = new Set(matching.map(({ id }) => id));
  return (
    <>
      {data.upcoming.length > 0 && (
        <section className="panel people-upcoming" aria-label="Coming up">
          <h2>Coming up</h2>
          <ul className="birthday-list">
            {data.upcoming.map(({ id, title, href, date, dateLabel }) => (
              <li key={id}>
                <a href={routeHref(href)}>
                  <span>{title}</span>
                  <time dateTime={date}>{dateLabel}</time>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="people-roster">
        <div className="people-directory-header">
          {data.area ? (
            <>
              <h2>People</h2>
              <a className="text-button people-directory-link" href={routeHref(data.directoryHref)}>
                All people
              </a>
            </>
          ) : (
            data.people.length > 0 && (
              <>
                <div className="people-search">
                  <input
                    type="search"
                    aria-label="Search people"
                    placeholder="Search people"
                    value={query}
                    onChange={(event) => setQuery(event.currentTarget.value)}
                  />
                </div>
                <div className="people-view-modes" role="group" aria-label="Browse people">
                  <button
                    type="button"
                    className="text-button"
                    aria-pressed={!byArea}
                    onClick={() => setByArea(false)}
                  >
                    Everyone
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    aria-pressed={byArea}
                    onClick={() => setByArea(true)}
                  >
                    By Area
                  </button>
                </div>
              </>
            )
          )}
          {data.people.length === 0 && <p>{data.emptyMessage}</p>}
        </div>
        {data.people.length > 0 &&
          (matching.length === 0 ? (
            <p className="people-no-results" role="status">
              No matching people.
            </p>
          ) : byArea ? (
            data.groups.map(({ area, people }) => {
              const members = people.filter(({ id }) => matchingIds.has(id));
              return members.length ? (
                <section
                  className="people-roster-group"
                  key={area ? 'area:' + area.id : 'unassigned'}
                >
                  <h2>{area ? <a href={routeHref(area.href)}>{area.name}</a> : 'No Area'}</h2>
                  <PeopleList people={members} remove={onRemove} />
                </section>
              ) : null;
            })
          ) : (
            <PeopleList people={matching} areaName={data.area?.name} remove={onRemove} />
          ))}
      </div>
      <AddTile action="new-person" label="Add person" onAdd={onAdd} />
    </>
  );
}

/** Owns directory contents or metadata; the profile card grid keeps its own root. */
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
  if (data.kind === 'profile') {
    return (
      <>
        {data.details.map(({ key, label, value }) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </>
    );
  }
  return (
    <PeopleDirectory
      key={data.area ? 'area:' + data.area.id : 'directory'}
      data={data}
      onAdd={() => bridge.addPersonFromDirectory(target)}
      onRemove={(id) => bridge.removePersonFromDirectory(target, id)}
    />
  );
}
