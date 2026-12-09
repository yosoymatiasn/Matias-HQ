import type { FocusServices } from './services';
import { useCallback, useSyncExternalStore } from 'react';

import type { FocusPanelTarget } from '../../state/focus-panel';
import { FocusRow } from './FocusRow';
import { DashboardCheckInNudge } from '../check-ins/DashboardCheckInNudge';
export function FocusPanel({
  bridge,
  target,
}: {
  bridge: FocusServices;
  target: FocusPanelTarget;
}) {
  const read = useCallback(() => bridge.getFocusPanel(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  return (
    <>
      <span
        className="card-grid-grip"
        data-reorder-handle=""
        data-card-grid-grip=""
        tabIndex={0}
        role="group"
        aria-label="Card position"
        aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
        title="Move card with Alt + arrow"
      />
      <div className="panel-head portal-card-head">
        <h2 id="focus-title">Today’s focus</h2>
      </div>
      <div className="focus-intention">
        <textarea
          className="focus-intention-input inline-text-edit"
          data-today-intention={target.day}
          data-react-focus-intention=""
          rows={1}
          maxLength={1000}
          aria-label="Today’s intention"
          placeholder="Set an intention…"
          value={data.intention}
          onChange={(event) => bridge.updateFocusIntention(target, event.currentTarget.value)}
          onBlur={() => bridge.flushFocusIntention()}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (
              event.key === 'Escape' ||
              (event.key === 'Enter' && (event.metaKey || event.ctrlKey))
            ) {
              event.preventDefault();
              event.currentTarget.blur();
            }
          }}
        />
      </div>
      {data.priorities.length > 0 && (
        <ul className="focus-priorities" data-reorder-group="" data-reorder-today="">
          {data.priorities.map((priority) => (
            <FocusRow key={priority.priorityId} bridge={bridge} target={priority} withHost />
          ))}
        </ul>
      )}
      {data.showFirstActionHint && (
        <p className="focus-first-action">What’s one thing you’d like to get done today?</p>
      )}
      <button
        type="button"
        id="today-add-task"
        className="text-button focus-add"
        data-edit="today-task"
        data-react-action-button=""
        onClick={(event) => {
          event.stopPropagation();
          bridge.openFocusPicker();
        }}
      >
        + Add task
      </button>
      <DashboardCheckInNudge bridge={bridge} />
    </>
  );
}
