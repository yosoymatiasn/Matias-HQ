import { hqBeta } from '../../domain/release-mode';
import type { SidebarServices } from './services';
import { useRef, useSyncExternalStore } from 'react';

import type { SidebarLink } from '../../state/sidebar';

const primary: readonly SidebarLink[] = [
  { id: 'home', href: '#home', icon: '⌂', label: 'Dashboard' },
  { id: 'pinboard', href: '#pinboard', icon: '✧', label: 'Pinboard' },
  { id: 'nyc', href: '#around-nyc', icon: '◇', label: 'Around Town' },
];

/** Keep this root mounted across route and board renders so focus and disclosures survive. */
export function Sidebar({
  bridge,
  backupsOpen,
}: {
  bridge: SidebarServices;
  backupsOpen: boolean;
}) {
  const snapshot = useSyncExternalStore(bridge.subscribe, bridge.getSidebar);
  const file = useRef<HTMLInputElement>(null);
  const link = (item: SidebarLink) => (
    <a
      key={item.id}
      href={item.href}
      aria-current={snapshot.activeHref === item.href ? 'page' : undefined}
    >
      <span className="nav-icon" aria-hidden="true">
        {item.icon === '○' ? '' : item.icon}
      </span>
      <span>{item.label}</span>
    </a>
  );
  return (
    <>
      <div className="sidebar-heading">
        <a className="brand" href="#home" title={snapshot.homeLabel}>
          {snapshot.homeLabel}
        </a>
        <button
          id="sidebar-pin"
          className="sidebar-pin"
          type="button"
          aria-label="Keep sidebar open"
          aria-pressed={snapshot.pinned}
          title={snapshot.pinned ? 'Unpin sidebar' : 'Pin sidebar'}
          onClick={() => bridge.toggleSidebarPin()}
        >
          <span className="pin-icon" aria-hidden="true" />
        </button>
      </div>
      <nav id="nav" aria-label="Main navigation">
        <div className="nav-primary">{primary.map(link)}</div>
        <div className="nav-group" role="group" aria-label="Areas">
          <div className="nav-group-heading">
            <div className="nav-label" aria-hidden="true">
              Areas
            </div>
            <div className="nav-group-actions">
              <button
                className="sidebar-add"
                id="sidebar-area-groups"
                type="button"
                data-edit="area-groups"
                aria-label="Manage Areas"
                title="Manage Areas"
                aria-haspopup="dialog"
                onClick={() => bridge.openSidebarEditor('groups')}
              >
                ⋯
              </button>
              <button
                className="sidebar-add sidebar-add-area"
                type="button"
                data-edit="new-area"
                aria-label="Add area"
                title="Add area"
                aria-haspopup="dialog"
                onClick={() => bridge.openSidebarEditor('area')}
              >
                <span className="sidebar-add-area-symbol" aria-hidden="true">
                  +
                </span>
                <span className="sidebar-add-area-label" aria-hidden="true">
                  Add area
                </span>
              </button>
            </div>
          </div>
          {snapshot.canAddPeople && (
            <button
              type="button"
              className="sidebar-add-people"
              onClick={() => bridge.openSidebarEditor('people')}
            >
              Add People directory
            </button>
          )}
          {snapshot.sections.map((section) =>
            section.id ? (
              <div className="nav-area-group" key={section.id}>
                <button
                  className="nav-area-group-toggle"
                  type="button"
                  data-toggle-area-group={section.id}
                  aria-controls={`sidebar-group-${section.id}`}
                  aria-expanded={!section.collapsed}
                  onClick={() => bridge.toggleSidebarGroup(section.id)}
                >
                  <span className="disclosure-chevron" aria-hidden="true" />
                  <span>{section.label}</span>
                </button>
                <div id={`sidebar-group-${section.id}`} hidden={section.collapsed}>
                  {section.links.map(link)}
                </div>
              </div>
            ) : (
              <div className="nav-loose-areas" key="">
                {section.links.map(link)}
              </div>
            ),
          )}
        </div>
      </nav>
      {!hqBeta && (
        <button
          type="button"
          id="sidebar-dev-open"
          aria-controls="dev-panel"
          aria-haspopup="dialog"
        >
          Dev
        </button>
      )}
      <details className="sidebar-bottom" id="sidebar-backups" open={backupsOpen || undefined}>
        <summary>Backups</summary>
        <button type="button" id="export" onClick={() => bridge.exportBackup()}>
          Export backup ↗
        </button>
        <button type="button" id="import" onClick={() => file.current?.click()}>
          Import backup ↙
        </button>
        <input
          ref={file}
          id="file"
          type="file"
          accept="application/json"
          hidden
          onChange={(event) => {
            void bridge.importBackup(event.currentTarget);
          }}
        />
        <small>Saved in this browser · no sync</small>
      </details>
    </>
  );
}
