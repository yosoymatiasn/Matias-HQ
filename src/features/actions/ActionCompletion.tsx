import type { ActionsServices } from './services';
import { useCallback, useSyncExternalStore } from 'react';

import type { CompletionTarget } from '../../state/action-completion';

export function ActionCompletion({
  bridge,
  target,
}: {
  bridge: ActionsServices;
  target: CompletionTarget;
}) {
  const read = useCallback(() => bridge.getCompletion(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  if (!data) return null;
  const task = target.kind === 'task' ? target : undefined;
  return (
    <input
      type="checkbox"
      data-react-completion-input=""
      id={task?.inputId}
      aria-label={`Complete ${data.text}`}
      checked={data.checked}
      disabled={data.disabled}
      title={data.title}
      data-toggle={task?.source.type}
      data-area={task?.source.areaId}
      data-card={task?.source.cardId}
      data-id={task?.source.itemId}
      data-action-date={task?.occurrence}
      data-today-priority={target.kind === 'focus' ? target.priorityId : undefined}
      onChange={(event) => {
        bridge.completeAction(target, event.currentTarget.checked);
      }}
    />
  );
}
