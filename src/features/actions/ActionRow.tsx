import { useCallback, useSyncExternalStore } from 'react';
import type { HqBridge } from '../../state/contracts';
import type { ActionRowTarget } from '../../state/action-row';
import { ActionText } from './ActionText';
import { ActionCompletion } from './ActionCompletion';
import { ActionButtons } from './ActionButtons';
import { ActionMusicButton, ActionMusicProgress } from './ActionMusic';
import { ActionTiming } from './ActionTiming';
import { ActionReading } from './ActionReading';

/** One React owner for row contents; the retained list host still handles placement and reordering. */
export function ActionRow({ bridge, target }: { bridge: HqBridge; target: ActionRowTarget }) {
  const read = useCallback(() => bridge.getActionRow(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  const { source, upcoming } = target;
  return (
    <>
      {data.completion && (
        <span data-react-completion="" style={{ display: 'contents' }}>
          <ActionCompletion bridge={bridge} target={data.completion} />
        </span>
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
        {data.links.length > 0 && (
          <div className="task-links">
            {data.links.map((link, index) => {
              const external = new URL(link.url).protocol !== 'obsidian:';
              return (
                <a
                  key={index}
                  href={link.url}
                  draggable={false}
                  data-no-reorder=""
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noopener noreferrer' : undefined}
                >
                  {link.name} <span aria-hidden="true">↗</span>
                </a>
              );
            })}
          </div>
        )}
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
                <a href={upcoming.href}>{upcoming.name}</a>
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
}
