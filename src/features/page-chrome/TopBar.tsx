import type { PageChromeServices } from './services';
import { usePageMenu } from '../../components/use-page-menu';
import { DashboardHeader } from './DashboardHeader';
import { workspaceSyncConfig } from '../../persistence/workspace-sync-config';
import { useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';

import type { TopBarAction, TopBarSnapshot } from '../../state/page-chrome';

export function TopBar({
  bridge,
  data,
  dashboardDetails,
  dashboardView,
}: {
  bridge: PageChromeServices;
  data: TopBarSnapshot;
  dashboardDetails?: HTMLElement | null;
  dashboardView?: import('../../state/dashboard-header').DashboardHeaderView;
}) {
  const { ref: menu, close, disclosure } = usePageMenu(false);
  const theme = useSyncExternalStore(bridge.subscribe, bridge.getThemeLabel);
  const action = (kind: TopBarAction) => {
    if (kind !== 'theme') close();
    bridge.topBarAction(kind, data, menu.current?.querySelector('summary') ?? undefined);
  };
  return (
    <>
      <div className="app-top-content">
        {data.dashboard && (dashboardDetails || dashboardView) ? (
          <DashboardHeader
            bridge={bridge}
            original={dashboardDetails ?? undefined}
            initial={dashboardView}
          />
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
          aria-keyshortcuts="Control+/"
          aria-haspopup="dialog"
          title="Search HQ (Ctrl+/)"
          onClick={() => action('search')}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m15.1 15.1 4.4 4.4" />
          </svg>
          <span className="app-toolbar-label">Search</span>
        </button>
        <details className="account-menu" id="account-menu" ref={menu} {...disclosure}>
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
              <span aria-hidden="true">HQ</span>
            )}
          </summary>
          <div className="account-menu-panel">
            <button
              type="button"
              data-open-display-name
              aria-haspopup="dialog"
              onClick={() => action('display-name')}
            >
              Display name
            </button>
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
              onClick={close}
            >
              Open calendar <span aria-hidden="true">↗</span>
            </a>
            {workspaceSyncConfig && (
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  const opener = menu.current?.querySelector('summary');
                  close();
                  document.dispatchEvent(new CustomEvent('hq-workspace-sync', { detail: opener }));
                }}
              >
                Workspace sync
              </button>
            )}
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
