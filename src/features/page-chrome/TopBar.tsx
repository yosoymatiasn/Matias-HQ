import { routeHref, currentRoute } from '../../app/navigation';
import type { PageChromeServices } from './services';
import { backupsHelpRoute, helpLandingRoute, helpTopicFromHash } from '../../domain/help-routes';
import { peopleDirectoryURL } from '../../domain/people-routes';
import { hqBeta } from '../../domain/release-mode';
import { usePageMenu } from '../../components/use-page-menu';
import { DashboardHeader } from './DashboardHeader';
import {
  workspaceAccountEnabled,
  workspaceSyncConfig,
} from '../../persistence/workspace-sync-config';
import { useRef, useState, useSyncExternalStore } from 'react';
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
  const [section, setSection] = useState<'profile' | 'workspace' | null>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const accountName = useSyncExternalStore(bridge.subscribe, bridge.getAccountMenuName);
  const avatar = data.avatar ? (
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
  );
  const closeAccount = () => {
    const opener = menu.current?.querySelector('summary');
    close();
    setSection(null);
    opener?.focus({ preventScroll: true });
    return opener ?? undefined;
  };
  const accountAction = (kind: TopBarAction) => bridge.topBarAction(kind, data, closeAccount());
  const action = (kind: TopBarAction) => {
    close();
    setSection(null);
    bridge.topBarAction(kind, data);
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
                href={routeHref(data.parentHref)}
                aria-label={data.parentLabel}
                title={data.parentLabel}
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
        {!data.storageOK && (
          <div className="workspace-save-warning">
            <small role="status">Your latest changes are only in this tab.</small>
            <button type="button" className="text-button" onClick={bridge.exportBackup}>
              Export backup
            </button>
          </div>
        )}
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
        <details
          className="account-menu"
          id="account-menu"
          ref={menu}
          {...disclosure}
          onToggle={(event) => {
            disclosure.onToggle(event);
            if (!event.currentTarget.open) setSection(null);
          }}
        >
          <summary
            className="account-avatar"
            aria-label="Profile and preferences"
            title="Profile and preferences"
            onClick={() => setSection(null)}
          >
            {avatar}
          </summary>
          <div className="account-menu-panel">
            <div className="account-menu-identity">
              <span className="account-menu-identity-avatar" aria-hidden="true">
                {avatar}
              </span>
              <strong>{accountName}</strong>
            </div>
            <div className="account-menu-section">
              <button
                type="button"
                data-account-section="profile"
                aria-expanded={section === 'profile'}
                aria-controls="account-profile-actions"
                onClick={() => setSection(section === 'profile' ? null : 'profile')}
              >
                Profile
              </button>
              <div
                className="account-menu-group"
                id="account-profile-actions"
                hidden={section !== 'profile'}
              >
                <button
                  type="button"
                  data-open-display-name
                  aria-haspopup="dialog"
                  onClick={() => accountAction('display-name')}
                >
                  Display name
                </button>
                <button
                  type="button"
                  data-edit="profile-avatar"
                  aria-haspopup="dialog"
                  onClick={() => accountAction('profile-avatar')}
                >
                  Profile picture
                </button>
              </div>
              <button
                type="button"
                data-open-appearance
                aria-haspopup="dialog"
                onClick={() => accountAction('appearance')}
              >
                Appearance
              </button>
            </div>
            <div className="account-menu-section">
              <button
                type="button"
                data-edit="media-library"
                aria-haspopup="dialog"
                onClick={() => accountAction('media-library')}
              >
                Media
              </button>
              <a
                href={routeHref(peopleDirectoryURL)}
                aria-current={currentRoute() === peopleDirectoryURL ? 'page' : undefined}
                onClick={closeAccount}
              >
                People
              </a>
            </div>
            <div className="account-menu-section">
              <button
                type="button"
                data-account-section="workspace"
                aria-expanded={section === 'workspace'}
                aria-controls="account-workspace-actions"
                onClick={() => setSection(section === 'workspace' ? null : 'workspace')}
              >
                Workspace
              </button>
              <div
                className="account-menu-group"
                id="account-workspace-actions"
                hidden={section !== 'workspace'}
              >
                {hqBeta && <p className="workspace-local-note">Saved in this browser.</p>}
                <button
                  type="button"
                  onClick={() => {
                    closeAccount();
                    bridge.exportBackup();
                  }}
                >
                  Export backup
                </button>
                <button type="button" onClick={() => backupInput.current?.click()}>
                  Restore backup
                </button>
                <input
                  ref={backupInput}
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(event) => {
                    closeAccount();
                    void bridge.importBackup(event.currentTarget);
                  }}
                />
                {hqBeta && (
                  <a href={routeHref(backupsHelpRoute)} onClick={closeAccount}>
                    How backups work
                  </a>
                )}
                {(workspaceSyncConfig || workspaceAccountEnabled) && (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => {
                      const opener = closeAccount();
                      document.dispatchEvent(
                        new CustomEvent('hq-workspace-sync', { detail: opener }),
                      );
                    }}
                  >
                    Workspace sync
                  </button>
                )}
              </div>
              {hqBeta && (
                <a
                  href={routeHref(helpLandingRoute)}
                  aria-current={
                    helpTopicFromHash(currentRoute()) === 'getting-started' ? 'page' : undefined
                  }
                  onClick={closeAccount}
                >
                  Help
                </a>
              )}
            </div>
          </div>
        </details>
      </div>
    </>
  );
}
