import { hqBeta } from '../../domain/release-mode';
import type { PageChromeServices } from './services';
import { usePageRefreshState } from '../../state/page-refresh';
import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties } from 'react';

import type { DashboardHeroView, PageTarget } from '../../state/page-view';
function WelcomeGreetingName({ name, onDone }: { name: string; onDone: () => void }) {
  const letters =
    typeof Intl.Segmenter === 'function'
      ? Array.from(new Intl.Segmenter().segment(name), ({ segment }) => segment)
      : Array.from(name);
  const last = letters.length - 1;
  const step = Math.min(52, 590 / Math.max(1, last));

  return (
    <span className="dashboard-welcome-name" aria-hidden="true">
      {letters.map((letter, index) => (
        <span
          key={index}
          style={{ '--letter-delay': `${100 + index * step}ms` } as CSSProperties}
          onAnimationEnd={index === last ? onDone : undefined}
        >
          {letter}
        </span>
      ))}
    </span>
  );
}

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
  const [welcomeName, setWelcomeName] = usePageRefreshState('');
  useLayoutEffect(
    () =>
      bridge.attachDashboardHero(host.current!, (patch) => {
        if (patch.welcomeName) setWelcomeName(patch.welcomeName);
        setView((previous) => {
          const greeting = patch.greeting ?? previous.greeting;
          const weatherNote = patch.weatherNote ?? previous.weatherNote;
          return greeting.lead === previous.greeting.lead &&
            greeting.name === previous.greeting.name &&
            greeting.emphasizeName === previous.greeting.emphasizeName &&
            weatherNote === previous.weatherNote
            ? previous
            : { ...previous, greeting, weatherNote };
        });
      }),
    [bridge, setView, setWelcomeName],
  );
  const { greeting } = view;
  const animateName = Boolean(welcomeName && greeting.name === welcomeName + '.');
  const name = animateName ? (
    <WelcomeGreetingName name={greeting.name} onDone={() => setWelcomeName('')} />
  ) : (
    greeting.name
  );

  return (
    <section className="hero dashboard-hero" data-react-dashboard-hero="" ref={host}>
      <div className="dashboard-greeting">
        <h1
          data-dashboard-greeting=""
          aria-label={animateName ? greeting.lead + greeting.name : undefined}
        >
          {greeting.lead}
          {greeting.emphasizeName ? <strong>{name}</strong> : name}
        </h1>
        <p className="dashboard-weather-note" data-weather-note="" hidden={!view.weatherNote}>
          {view.weatherNote}
        </p>
        {hqBeta && (
          <button
            type="button"
            className="dashboard-beta-guide"
            data-open-hq-help
            aria-haspopup="dialog"
          >
            Getting started
          </button>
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
