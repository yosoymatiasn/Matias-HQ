import { useLayoutEffect, useRef, useState } from 'react';
import type { AppServices } from './services';
import { NycPage } from '../features/nyc/NycPage';
import { HelpPage } from '../features/help/HelpPage';

import type { PageView } from '../state/page-view';
import type { CardDraft } from '../features/boards/CardBoard';
import { TopBar } from '../features/page-chrome/TopBar';
import { PortalTabs } from '../features/page-chrome/PortalTabs';
import { DashboardHero } from '../features/page-chrome/DashboardHero';
import { CardBoard } from '../features/boards/CardBoard';
import { AddCardTile } from '../features/boards/AddCardTile';
import { PeopleView } from '../features/people/PeopleView';
import { DashboardCheckInNudge } from '../features/check-ins/DashboardCheckInNudge';

export function AppPage({
  bridge,
  view,
  drafts,
  archiveOpen,
}: {
  bridge: AppServices;
  view: PageView;
  drafts: ReadonlyMap<string, CardDraft>;
  archiveOpen: boolean;
}) {
  const { topBar } = view;
  const grid = useRef<HTMLDivElement>(null);
  const [readingOrder, setReadingOrder] = useState<string[]>([]);
  const boardOwner = view.board?.ownerId;
  useLayoutEffect(() => {
    const host = grid.current;
    if (!host) return;
    let frame: number | undefined;
    function update(event: Event) {
      const active = document.activeElement;
      setReadingOrder((event as CustomEvent<string[]>).detail);
      if (active instanceof HTMLElement && host?.contains(active)) {
        if (frame !== undefined) cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (active.isConnected && document.activeElement === document.body)
            active.focus({ preventScroll: true });
        });
      }
    }
    host.addEventListener('hq-board-reading-order', update);
    return () => {
      host.removeEventListener('hq-board-reading-order', update);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [boardOwner]);
  return (
    <>
      <header
        className={`app-top-bar${topBar.dashboard ? '' : ' app-top-bar--compact'}${topBar.areaPage ? ' app-top-bar--area' : ''}`}
        data-top-bar-title={topBar.title}
        data-top-bar-date={topBar.date}
        data-dashboard={String(topBar.dashboard)}
        data-area-page={String(topBar.areaPage)}
        data-person-id={topBar.personId}
        data-react-top-bar=""
      >
        <TopBar bridge={bridge} data={topBar} dashboardView={view.dashboardHeader} />
      </header>
      {view.help && <HelpPage bridge={bridge} topic={view.help} />}
      {view.nyc && <NycPage bridge={bridge} initial={view.nyc} initialArchiveOpen={archiveOpen} />}
      {view.hero && <DashboardHero bridge={bridge} initial={view.hero} target={view.target} />}
      {topBar.dashboard && <DashboardCheckInNudge bridge={bridge} />}
      {view.tabs && (
        <div className="portal-tab-bar" data-portal-tabs={view.tabs.ownerId} data-react-tabs="">
          <PortalTabs bridge={bridge} data={view.tabs} />
        </div>
      )}
      {view.people?.kind === 'directory' ? (
        <section
          className="people-directory"
          aria-label="People directory"
          data-people-view="directory"
          data-area-id={view.people.areaId}
          data-react-people-view=""
        >
          <PeopleView bridge={bridge} target={view.people} />
        </section>
      ) : (
        view.people && (
          <dl
            className="person-meta"
            aria-label="Person details"
            data-people-view="profile"
            data-person-id={view.people.personId}
            data-react-people-view=""
          >
            <PeopleView bridge={bridge} target={view.people} />
          </dl>
        )
      )}
      {view.board && (
        <>
          <div
            className={view.boardClass}
            data-reorder-group=""
            data-reorder-layout="grid"
            data-reorder-open-slots=""
            data-reorder-portal={view.board.ownerId}
            data-grid-spacing={view.spacing}
            data-react-card-board=""
            ref={grid}
          >
            <CardBoard
              bridge={bridge}
              view={view.board}
              drafts={drafts}
              readingOrder={readingOrder}
            />
          </div>
          <AddCardTile bridge={bridge} target={view.target} dashboard={topBar.dashboard} />
        </>
      )}
    </>
  );
}
