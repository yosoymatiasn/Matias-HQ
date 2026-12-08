import { helpLandingRoute } from '../../domain/help-routes';
import { hqBeta } from '../../domain/release-mode';
import type { PageChromeServices } from './services';
import { usePageRefreshState } from '../../state/page-refresh';
import { useLayoutEffect, useRef } from 'react';

import type { DashboardHeroView, PageTarget } from '../../state/page-view';
export function DashboardHero({
  bridge,
  initial,
  target,
}: {
  bridge: PageChromeServices;
  initial: DashboardHeroView;
  target: PageTarget;
}) {
  const host = useRef<HTMLElement>(null);
  const [view, setView] = usePageRefreshState(initial);
  useLayoutEffect(
    () =>
      bridge.attachDashboardHero(host.current!, (patch) =>
        setView((previous) => {
          const greeting = patch.greeting ?? previous.greeting;
          const weatherNote = patch.weatherNote ?? previous.weatherNote;
          return greeting.lead === previous.greeting.lead &&
            greeting.name === previous.greeting.name &&
            greeting.emphasizeName === previous.greeting.emphasizeName &&
            weatherNote === previous.weatherNote
            ? previous
            : { ...previous, greeting, weatherNote };
        }),
      ),
    [bridge, setView],
  );
  return (
    <section className="hero dashboard-hero" data-react-dashboard-hero="" ref={host}>
      <div className="dashboard-greeting">
        <h1 data-dashboard-greeting="">
          {view.greeting.lead}
          {view.greeting.emphasizeName ? <strong>{view.greeting.name}</strong> : view.greeting.name}
        </h1>
        <p className="dashboard-weather-note" data-weather-note="" hidden={!view.weatherNote}>
          {view.weatherNote}
        </p>
        {view.starting && hqBeta && (
          <div className="dashboard-beta-help">
            <p>Plan your day and keep your projects, lists, and notes together.</p>
            <div className="dashboard-beta-actions">
              <button type="button" className="primary" data-hq-first-task>
                Add your first task
              </button>
              <button
                type="button"
                className="text-button"
                data-open-hq-help
                aria-haspopup="dialog"
              >
                Start here
              </button>
            </div>
            <p>Your workspace is saved in this browser.</p>
          </div>
        )}
        {hqBeta && !view.starting && (
          <a className="dashboard-beta-guide" href={helpLandingRoute}>
            Getting started
          </a>
        )}
        {view.starting && !hqBeta && (
          <button
            type="button"
            className="primary dashboard-start-area"
            data-edit="new-area"
            aria-haspopup="dialog"
            onClick={(event) => {
              event.stopPropagation();
              bridge.openPageEditor(target, 'new-area', event.currentTarget);
            }}
          >
            Create your first area
          </button>
        )}
      </div>
    </section>
  );
}
