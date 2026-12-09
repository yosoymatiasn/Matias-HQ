import type { NycServices } from './services';
import { usePageRefreshState } from '../../state/page-refresh';
import { useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';

import type { NycPageView } from '../../state/nyc-view';
import { NycView } from './NycView';
import { AddCardTile } from '../boards/AddCardTile';

export function NycPage({
  bridge,
  initial,
  initialArchiveOpen,
}: {
  bridge: NycServices;
  initial: NycPageView;
  initialArchiveOpen: boolean;
}) {
  const [view, setView] = usePageRefreshState(initial);
  const [archiveOpen, setArchiveOpen] = useState(initialArchiveOpen);
  useLayoutEffect(
    () => bridge.attachNycPage((next) => flushSync(() => setView(next))),
    [bridge, setView],
  );
  return (
    <>
      <div
        className="nyc-toolbar"
        data-nyc-view="filters"
        data-react-nyc-view=""
        data-react-owned=""
      >
        <NycView bridge={bridge} target={view.filters} />
      </div>
      <div id="nyc-results" data-react-nyc-page="">
        <section
          className="panel nyc-upcoming"
          aria-labelledby="nyc-upcoming-title"
          data-nyc-view="upcoming"
          data-nyc-now={view.upcoming.now}
          data-react-nyc-view=""
          data-react-owned=""
        >
          <NycView bridge={bridge} target={view.upcoming} />
        </section>
        <section aria-labelledby="nyc-saved-title">
          <div className="section-head nyc-saved-heading">
            <h2 id="nyc-saved-title">Saved links</h2>
            <button
              type="button"
              className="text-button"
              id="nyc-save-link"
              data-edit="nyc"
              aria-haspopup="dialog"
              onClick={(event) => {
                event.stopPropagation();
                bridge.openPageEditor(view.target, 'nyc', event.currentTarget);
              }}
            >
              <span aria-hidden="true">+</span> Add link
            </button>
          </div>
          <div
            className="portal-grid"
            data-reorder-group=""
            data-reorder-layout="grid"
            data-reorder-open-slots=""
            data-reorder-portal="#around-nyc"
            data-grid-spacing={view.spacing}
          >
            {view.categories.map((target) => (
              <section
                key={target.categoryId}
                className="panel nyc-section"
                data-nyc-category={target.categoryId}
                data-reorder-item={target.categoryId}
                data-reorder-handle-only=""
                data-nyc-view="category"
                data-nyc-filtered={String(target.filtered)}
                data-react-nyc-view=""
                data-react-owned=""
              >
                <NycView bridge={bridge} target={target} />
              </section>
            ))}
          </div>
          {view.empty && (
            <div className="nyc-empty-results">
              <p className="empty">No saved links match.</p>
              <button
                type="button"
                className="text-button"
                data-react-nyc-button=""
                onClick={() => bridge.nycViewAction(view.filters, 'clear-filters')}
              >
                Clear filters
              </button>
            </div>
          )}
          <AddCardTile
            bridge={bridge}
            target={view.target}
            action="new-nyc-category"
            label="Add category"
          />
        </section>
        <details
          className="nyc-archive"
          data-nyc-archive=""
          data-nyc-view="archive"
          data-react-nyc-view=""
          data-react-owned=""
          open={archiveOpen}
          onToggle={(event) => {
            if (event.currentTarget.isConnected) setArchiveOpen(event.currentTarget.open);
          }}
        >
          <NycView bridge={bridge} target={view.archive} />
        </details>
      </div>
    </>
  );
}
