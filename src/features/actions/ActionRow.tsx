import { routeHref } from '../../app/navigation';
import type { ActionsServices } from './services';
import { ActionLinks } from './ActionLinks';
import { useCallback, useSyncExternalStore } from 'react';

import type { ActionRowTarget } from '../../state/action-row';
import { ActionText } from './ActionText';
import { ActionCompletion } from './ActionCompletion';
import { ActionButtons } from './ActionButtons';
import { ActionMusicButton, ActionMusicProgress } from './ActionMusic';
import { ActionTiming } from './ActionTiming';
import { ActionReading } from './ActionReading';

/** Shared row contents; owning React views can also render the original reorder host. */
export function ActionRow({
  bridge,
  target,
  withHost = false,
}: {
  bridge: ActionsServices;
  target: ActionRowTarget;
  withHost?: boolean;
}) {
  const read = useCallback(() => bridge.getActionRow(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  const { source, upcoming } = target;
  const contents = (
    <>
      {data.completion && (
        <label className="task-completion" data-react-completion="" data-no-reorder="">
          <ActionCompletion bridge={bridge} target={data.completion} />
        </label>
      )}
      <div className="task-row-copy">
        {data.inline ? (
          <div data-action-text="" data-react-action-text="" style={{ display: 'contents' }}>
            <ActionText bridge={bridge} source={source} />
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
                bridge.actionButton(data.buttons, 'details');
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
        {data.hasMusic && (
          <ActionMusicProgress bridge={bridge} source={source} compact={Boolean(upcoming)} />
        )}
        {data.reading && (
          <ActionReading data={data.reading} source={source} date={data.occurrence} />
        )}
        {(upcoming || data.timing || data.hasMusic) && (
          <div className="task-row-meta">
            {upcoming &&
              (upcoming.href ? (
                <a href={routeHref(upcoming.href)}>{upcoming.name}</a>
              ) : (
                <span>{upcoming.name}</span>
              ))}
            {data.timing && (
              <ActionTiming bridge={bridge} data={data.timing} editable={data.dateButton} />
            )}
            {data.hasMusic && <ActionMusicButton bridge={bridge} source={source} />}
          </div>
        )}
      </div>
      <div className="task-row-actions" data-react-action-buttons="">
        <ActionButtons bridge={bridge} target={data.buttons} />
      </div>
    </>
  );
  const Host = upcoming ? 'li' : 'div';
  return withHost ? (
    <Host
      className={`row ${data.done ? 'done' : ''}`}
      data-action-row-view={JSON.stringify(upcoming ?? null)}
      data-reorder-item={upcoming ? undefined : source.itemId}
      data-task-row={source.type}
      data-area={source.areaId}
      data-card={source.cardId}
      data-id={source.itemId}
      data-inline-task-row={data.inline ? '' : undefined}
      data-react-action-row=""
    >
      {contents}
    </Host>
  ) : (
    contents
  );
}
