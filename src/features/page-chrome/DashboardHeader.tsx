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
        <span className="app-date-weekday" aria-hidden="true">
          {view.weekday}
        </span>
        <div className="app-date-line">
          <time dateTime={view.dateTime} title={view.date} aria-label={view.date}>
            {view.monthDay}
          </time>
          <time data-dashboard-clock="" dateTime={view.clockTime}>
            {view.clock}
          </time>
        </div>
      </div>
      <div className="dashboard-weather" data-dashboard-weather="">
        <button
          type="button"
          className="dashboard-weather-forecast"
          data-open-weather-forecast=""
          aria-haspopup="dialog"
          aria-label={`Open forecast for ${view.city}`}
          aria-describedby="dashboard-weather-reading"
          title={view.summary || undefined}
          hidden={!view.city}
        >
          <span className="dashboard-weather-reading" id="dashboard-weather-reading">
            <span className="dashboard-weather-details">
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
              <span className="visually-hidden" data-weather-summary="">
                {view.summary}
              </span>
            </span>
            <span className="dashboard-weather-forecast-label" aria-hidden="true">
              Forecast
            </span>
          </span>
        </button>
        <button
          type="button"
          className="weather-city"
          data-open-weather-location=""
          data-unset={!view.city || undefined}
          aria-haspopup="dialog"
          aria-label={view.city ? `Change weather location, ${view.city}` : 'Set weather location'}
          title={view.city || undefined}
        >
          <span>{view.city || 'Weather'}</span>
          <span className="weather-chevron" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
