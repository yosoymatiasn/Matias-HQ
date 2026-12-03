import type { ActionsServices } from './services';
import { useCallback, useSyncExternalStore } from 'react';

import type { ActionButtonsTarget, ActionButtonCommand } from '../../state/action-buttons';

export function ActionButtons({
  bridge,
  target,
}: {
  bridge: ActionsServices;
  target: ActionButtonsTarget;
}) {
  const read = useCallback(() => bridge.getActionButtons(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  const source = target.kind === 'source' ? target.source : target.details;
  const action = (command: ActionButtonCommand, keyboard: boolean) =>
    bridge.actionButton(target, command, keyboard);
  return (
    <>
      {data.showFocus && source && (
        <button
          type="button"
          className="portal-icon-button focus-pick-compact"
          data-react-action-button=""
          data-focus-task={source.type}
          data-area={source.areaId}
          data-card={source.cardId}
          data-id={source.itemId}
          aria-label={`Focus for today: ${data.text}`}
          title={data.selected ? 'Remove from Today’s Focus' : 'Add to Today’s Focus'}
          aria-pressed={data.selected}
          onClick={(e) => {
            e.stopPropagation();
            action('focus', e.detail === 0);
          }}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
            <circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="10" cy="10" r="2.5" fill="currentColor" />
          </svg>
        </button>
      )}
      {data.detailsLabel && (
        <button
          type="button"
          className="portal-icon-button task-row-details item-edit-button"
          data-react-action-button=""
          data-task-open=""
          data-inline-task-details=""
          aria-label={`${data.detailsLabel} for ${data.text}`}
          title={data.detailsLabel}
          aria-haspopup="dialog"
          onClick={(e) => {
            e.stopPropagation();
            action('details', e.detail === 0);
          }}
        >
          <span aria-hidden="true">✎</span>
        </button>
      )}
      {target.kind === 'focus' && (
        <button
          type="button"
          className="portal-icon-button row-remove"
          data-react-action-button=""
          data-remove-today={target.priority.priorityId}
          aria-label={`Remove from Today’s Focus: ${data.text}`}
          onClick={(e) => {
            e.stopPropagation();
            action('remove', e.detail === 0);
          }}
        />
      )}
    </>
  );
}
