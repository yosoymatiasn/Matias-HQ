import type { PageChromeServices } from './services';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createDashboardHeaderStore } from '../../state/dashboard-header';
import type { DashboardHeaderView } from '../../state/dashboard-header';

export function DashboardHeader({
  bridge,
  original,
  initial,
}: {
  bridge: PageChromeServices;
  original?: HTMLElement;
  initial?: DashboardHeaderView;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [store] = useState(() =>
    createDashboardHeaderStore(initial ?? bridge.readDashboardHeader(original!)),
  );
  const view = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useLayoutEffect(() => {
    const detach = bridge.attachDashboardHeader(host.current!, store.update);
    return () => {
      detach();
      if (original) bridge.restoreDashboardHeader(original, store.getSnapshot());
    };
  }, [bridge, original, store]);
  return (
    <div className="app-day-meta" data-react-dashboard-header="" ref={host}>
      <div className="app-date-time">
        <time dateTime={view.dateTime}>{view.date}</time>
        <time data-dashboard-clock="" dateTime={view.clockTime}>
          {view.clock}
        </time>
      </div>
      <div className="dashboard-weather" data-dashboard-weather="">
        <div className="dashboard-weather-main">
          <span
            className="dashboard-weather-current"
            data-weather-current=""
            hidden={!view.weatherVisible}
          >
            <span className="dashboard-weather-icon" data-weather-icon="" aria-hidden="true">
              {view.symbol}
            </span>
            <strong data-weather-temperature="">{view.temperature}</strong>
          </span>
          <button
            type="button"
            className="weather-city"
            data-open-weather-location=""
            aria-haspopup="dialog"
            aria-label={
              view.city ? `Change weather location, ${view.city}` : 'Set weather location'
            }
          >
            {view.city || 'Set weather location'}
            <span className="weather-chevron" aria-hidden="true" />
          </button>
        </div>
        {view.city ? (
          <button
            type="button"
            className="dashboard-weather-forecast"
            data-open-weather-forecast=""
            aria-haspopup="dialog"
            aria-label={`Open forecast for ${view.city}`}
            aria-describedby="dashboard-weather-summary"
          >
            <span id="dashboard-weather-summary" data-weather-summary="">
              {view.summary}
            </span>
            <span className="dashboard-weather-forecast-label">
              Forecast <span aria-hidden="true">›</span>
            </span>
          </button>
        ) : null}
      </div>
    </div>
  );
}
