import { useState } from 'react';
import type { WeatherLocationsSession, WeatherLocationsView } from '../../state/weather-locations';
function PlaceName({ name, region }: { name: string; region: string }) {
  return (
    <>
      <span className="weather-location-name">{name}</span>
      {region && <small>{region}</small>}
    </>
  );
}
export function WeatherLocations({
  session,
  view,
}: {
  session: WeatherLocationsSession;
  view: WeatherLocationsView;
}) {
  const [query, setQuery] = useState('');
  return (
    <>
      <div className="panel-head">
        <h2 id="weather-location-title">Weather location</h2>
        <form method="dialog">
          <button type="submit" className="portal-icon-button" aria-label="Close weather location">
            ×
          </button>
        </form>
      </div>
      <form
        className="weather-location-search"
        autoComplete="off"
        data-weather-location-search
        onSubmit={(e) => {
          e.preventDefault();
          void session.search(query);
        }}
      >
        <input
          type="search"
          name="city"
          placeholder="Search for a city"
          aria-label="Search for a city"
          maxLength={80}
          minLength={2}
          required
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.currentTarget.value);
            session.queryChanged();
          }}
        />
        <button type="submit" className="text-button">
          Search
        </button>
      </form>
      <p className="quiet-message" data-weather-location-status role="status">
        {view.status}
      </p>
      <ul
        className="weather-location-results"
        data-weather-location-results
        aria-label="Matching locations"
      >
        {view.matches.map((p) => (
          <li key={p.index}>
            <div className="weather-location-pick">
              <PlaceName name={p.name} region={p.region} />
            </div>
            <button
              type="button"
              className="text-button weather-place-action"
              data-weather-save={p.index}
              aria-label={p.label}
              disabled={p.saved}
              onClick={() => {
                if (session.save(p.index)) setQuery('');
              }}
            >
              {p.saved ? 'Saved' : 'Save'}
            </button>
          </li>
        ))}
      </ul>
      <section
        className="weather-saved-section"
        data-weather-saved-section
        aria-labelledby="weather-saved-title"
        hidden={!view.saved.length}
      >
        <h3 id="weather-saved-title">Saved places</h3>
        <ul
          className="weather-location-results weather-saved-list"
          data-weather-saved-list
          data-reorder-group
          data-reorder-scroll="vertical"
        >
          {view.saved.map((p, index) => (
            <li
              key={p.key}
              className={p.isDefault ? 'weather-default-row' : undefined}
              data-reorder-item={p.key}
              data-reorder-handle-only
            >
              <button
                type="button"
                className="portal-icon-button weather-place-grip"
                data-reorder-handle
                data-reorder-button
                data-reorder-immediate
                aria-label={`Reorder ${p.fullName}`}
                title="Drag or use arrow keys to reorder"
                disabled={view.saved.length < 2}
                onKeyDown={(e) => {
                  if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
                  e.preventDefault();
                  const target = view.saved[index + (e.key === 'ArrowUp' ? -1 : 1)];
                  if (target) session.move(p.key, target.key, true);
                }}
              >
                <span aria-hidden="true">⠿</span>
              </button>
              <button
                type="button"
                className="weather-location-pick weather-saved-pick"
                data-weather-saved-pick
                onClick={() => session.open(p.key)}
              >
                <span className="weather-saved-name" title={p.fullName}>
                  <PlaceName name={p.name} region={p.region} />
                </span>
                <span
                  className="weather-saved-reading"
                  data-weather-saved-reading
                  title={p.condition}
                >
                  {p.temperature}
                </span>
                <span
                  className={p.isDefault ? 'weather-place-default' : 'weather-time-difference'}
                  title={p.hint}
                >
                  <span aria-hidden="true">{p.isDefault ? 'Default' : p.offsetLabel}</span>
                  <span className="visually-hidden">{p.hint}</span>
                </span>
              </button>
              <button
                type="button"
                className="portal-icon-button weather-place-action"
                data-weather-remove
                aria-label={`Remove ${p.fullName} from saved places`}
                title="Remove saved place"
                onClick={() => session.remove(p.key)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
