import { routeHref } from '../../app/navigation';
import type { FocusServices } from './services';
import { usePageRefreshState } from '../../state/page-refresh';
import { useCallback, useSyncExternalStore } from 'react';

import type { FocusTarget } from '../../state/focus';
import { ActionCompletion } from '../actions/ActionCompletion';
import { ActionButtons } from '../actions/ActionButtons';
import { ActionText } from '../actions/ActionText';
import { ActionLinks } from '../actions/ActionLinks';
import { ActionTiming } from '../actions/ActionTiming';
import { ActionReading } from '../actions/ActionReading';
import { ActionMusicButton, ActionMusicProgress } from '../actions/ActionMusic';
export function FocusRow({
  bridge,
  target,
  withHost = false,
}: {
  bridge: FocusServices;
  target: FocusTarget;
  withHost?: boolean;
}) {
  const read = useCallback(() => bridge.getFocusRow(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  const [shortOpen, setShortOpen] = usePageRefreshState(false);
  if (!data) return null;
  const musicSource = data.source ?? target;
  const contents = (
    <>
      <label className="task-completion" data-react-completion="" data-no-reorder="">
        <ActionCompletion bridge={bridge} target={target} />
      </label>
      <div className="task-row-copy focus-priority-copy">
        {data.inline && data.source ? (
          <div data-action-text="" data-react-action-text="" style={{ display: 'contents' }}>
            <ActionText bridge={bridge} source={data.source} />
          </div>
        ) : (
          <>
            <button
              type="button"
              className="task-row-title"
              data-task-open=""
              data-reorder-button=""
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
              data-react-action-button=""
              aria-haspopup="dialog"
              onClick={(event) => {
                event.stopPropagation();
                bridge.focusRowAction(target, 'edit');
              }}
            >
              {data.text}
            </button>
            {data.notes.trim() && (
              <span className="task-note-preview">{data.notes.replace(/\s+/g, ' ')}</span>
            )}
          </>
        )}
        <ActionLinks links={data.links} />
        {data.hasMusic && <ActionMusicProgress bridge={bridge} source={musicSource} compact />}
        {data.reading && data.source && (
          <ActionReading data={data.reading} source={data.source} date={data.occurrence!} />
        )}
        {data.linked && (
          <div className="task-row-meta">
            {data.href && <a href={routeHref(data.href)}>{data.name}</a>}
            {data.timing && <ActionTiming bridge={bridge} data={data.timing} editable={false} />}
            {data.hasMusic && <ActionMusicButton bridge={bridge} source={musicSource} />}
          </div>
        )}
        {data.missing && <small>Original task unavailable</small>}
        {data.unavailable && <small>Scheduled for another day</small>}
        {data.cue && <small>{data.cue}</small>}
        {data.short && (
          <details
            open={shortOpen}
            onToggle={(event) => {
              if (event.currentTarget.isConnected) setShortOpen(event.currentTarget.open);
            }}
          >
            <summary>{data.status === 'short' ? 'Short version done' : 'Short version'}</summary>
            <small>{data.short}</small>
            {data.status !== 'done' && (
              <button
                type="button"
                className="text-button"
                data-today-short={target.priorityId}
                data-react-action-button=""
                onClick={(event) => {
                  event.stopPropagation();
                  bridge.focusRowAction(target, 'short');
                }}
              >
                {data.shortDone ? 'Reopen short version' : 'Mark short version done'}
              </button>
            )}
          </details>
        )}
      </div>
      <div className="focus-task-actions" data-react-action-buttons="">
        <ActionButtons bridge={bridge} target={data.buttons} />
      </div>
    </>
  );
  // During coexistence, the row can live in either a native list or the React Focus panel.
  return withHost ? (
    <li
      className={`focus-priority${data.status === 'done' ? ' focus-priority-done' : ''}`}
      data-focus-row={target.priorityId}
      data-reorder-item={target.priorityId}
      data-task-row={data.source?.type ?? 'focus'}
      data-area={data.source?.areaId ?? ''}
      data-card={data.source?.cardId ?? ''}
      data-id={data.source?.itemId ?? target.priorityId}
      data-inline-task-row={data.inline ? '' : undefined}
      data-react-action-row=""
    >
      {contents}
    </li>
  ) : (
    contents
  );
}
