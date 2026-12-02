import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import type { HqBridge } from '../../state/contracts';
import type { TopBarAction, TopBarSnapshot } from '../../state/page-chrome';

/** This explicit island retains the clock/weather DOM and its existing update lifecycle. */
function DashboardDetails({ original }: { original: HTMLElement }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    host.current?.replaceChildren(...original.childNodes);
  }, [original]);
  return <div className="app-day-meta" data-native-dashboard-details ref={host} />;
}
export function TopBar({
  bridge,
  data,
  dashboardDetails,
}: {
  bridge: HqBridge;
  data: TopBarSnapshot;
  dashboardDetails: HTMLElement | null;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const theme = useSyncExternalStore(bridge.subscribe, bridge.getThemeLabel);
  useLayoutEffect(() => {
    const click = (event: MouseEvent) => {
      if (menu.current?.open && !menu.current.contains(event.target as Node))
        menu.current.open = false;
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('click', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('click', click);
      document.removeEventListener('keydown', key);
    };
  }, []);
  const action = (kind: TopBarAction) => {
    if (menu.current && kind !== 'theme') menu.current.open = false;
    bridge.topBarAction(kind, data, menu.current?.querySelector('summary') ?? undefined);
  };
  return (
    <>
      <div className="app-top-content">
        {data.dashboard && dashboardDetails ? (
          <DashboardDetails original={dashboardDetails} />
        ) : data.title ? (
          <div className="app-page-title">
            {data.parentHref && (
              <a
                className="portal-icon-button app-parent-link"
                href={data.parentHref}
                aria-label="Back to People"
                title="Back to People"
              >
                ←
              </a>
            )}
            <h1>{data.title}</h1>
            {data.personId ? (
              <button
                type="button"
                id="edit-person"
                className="portal-icon-button portal-details"
                data-edit="person"
                data-id={data.personId}
                aria-label={`Edit ${data.personLabel}`}
                title="Edit person"
                onClick={() => action('person')}
              >
                ✎
              </button>
            ) : (
              data.areaPage && (
                <button
                  type="button"
                  className="portal-icon-button area-options"
                  data-edit="area"
                  aria-label="Portal details"
                  title="Portal details"
                  aria-haspopup="dialog"
                  onClick={() => action('area')}
                >
                  <span aria-hidden="true">⋯</span>
                </button>
              )
            )}
          </div>
        ) : null}
        {!data.storageOK && <small>Export to keep your changes</small>}
      </div>
      <div className="app-top-actions">
        <button
          type="button"
          className="app-toolbar-button"
          data-open-daily-history
          aria-haspopup="dialog"
          aria-label={`Open daily history, ${data.date}`}
          title="Daily history"
          onClick={() => action('history')}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M3 12a9 9 0 1 1 2.7 6.4M3 12V6m0 6h6m3-5v5l3 2" />
          </svg>
          <span className="app-toolbar-label">History</span>
        </button>
        <button
          type="button"
          className="app-toolbar-button"
          data-open-hq-search
          aria-label="Search HQ"
          aria-keyshortcuts="/"
          aria-haspopup="dialog"
          title="Search HQ (/)"
          onClick={() => action('search')}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m15.1 15.1 4.4 4.4" />
          </svg>
          <span className="app-toolbar-label">Search</span>
        </button>
        <details className="account-menu" id="account-menu" ref={menu}>
          <summary
            className="account-avatar"
            aria-label="Profile and preferences"
            title="Profile and preferences"
          >
            {data.avatar ? (
              <img
                className="avatar-photo"
                src={data.avatar.image}
                alt=""
                draggable={false}
                style={
                  {
                    '--avatar-x': `${data.avatar.x}%`,
                    '--avatar-y': `${data.avatar.y}%`,
                    '--avatar-zoom': data.avatar.zoom / 100,
                  } as CSSProperties
                }
              />
            ) : (
              <span aria-hidden="true">M</span>
            )}
          </summary>
          <div className="account-menu-panel">
            <button
              type="button"
              data-edit="profile-avatar"
              aria-haspopup="dialog"
              onClick={() => action('profile-avatar')}
            >
              Profile picture
            </button>
            <button
              type="button"
              data-edit="media-library"
              aria-haspopup="dialog"
              onClick={() => action('media-library')}
            >
              Media Library
            </button>
            <a
              href="https://calendar.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (menu.current) menu.current.open = false;
              }}
            >
              Open calendar <span aria-hidden="true">↗</span>
            </a>
            <button type="button" data-toggle-theme onClick={() => action('theme')}>
              {theme}
            </button>
            <button
              type="button"
              data-open-appearance
              aria-haspopup="dialog"
              onClick={() => action('appearance')}
            >
              Appearance
            </button>
          </div>
        </details>
      </div>
    </>
  );
}
