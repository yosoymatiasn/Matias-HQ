import type { TasksServices } from './services';
import { usePageRefreshState } from '../../state/page-refresh';
import { useCallback, useSyncExternalStore } from 'react';

import type { TaskCardTarget, TaskCardSnapshot } from '../../state/task-card';
import type { ActionRowTarget } from '../../state/action-row';
import { ActionRow } from '../actions/ActionRow';
import { InlineActionAdd } from '../actions/InlineActionAdd';
function TaskRows({
  bridge,
  data,
  rows,
  completed,
  transferable,
}: {
  bridge: TasksServices;
  data: TaskCardSnapshot;
  rows: readonly ActionRowTarget[];
  completed: boolean;
  transferable: boolean;
}) {
  return (
    <div
      className="action-rows"
      data-reorder-group=""
      data-reorder-list={data.type}
      data-reorder-area={data.areaId}
      data-reorder-card={data.cardId}
      data-task-done-group={String(completed)}
      data-reorder-task-transfer={transferable ? '' : undefined}
    >
      {rows.map((row) => (
        <ActionRow key={row.source.itemId} bridge={bridge} target={row} withHost />
      ))}
    </div>
  );
}
export function TaskCard({
  bridge,
  target,
  initialDraft,
  initialExpanded,
}: {
  bridge: TasksServices;
  target: TaskCardTarget;
  initialDraft: string;
  initialExpanded: boolean;
}) {
  const read = useCallback(() => bridge.getTaskCard(target), [bridge, target]);
  const data = useSyncExternalStore(bridge.subscribe, read);
  const [draft, setDraft] = usePageRefreshState(initialDraft);
  const [expanded, setExpanded] = usePageRefreshState(initialExpanded);
  if (!data) return null;
  return (
    <>
      {data.active.length > 0 && (
        <TaskRows
          bridge={bridge}
          data={data}
          rows={data.active}
          completed={false}
          transferable={target.transferable}
        />
      )}
      {data.completed.length > 0 && (
        <details
          className="completed-tasks"
          data-task-disclosure={data.disclosureKey}
          data-react-task-disclosure=""
          open={expanded}
          onToggle={(event) => {
            const open = event.currentTarget.open;
            if (!event.currentTarget.isConnected) return;
            bridge.setTaskCardExpanded(target, open);
            setExpanded(open);
          }}
        >
          <summary>Completed ({data.completed.length})</summary>
          <TaskRows
            bridge={bridge}
            data={data}
            rows={data.completed}
            completed
            transferable={target.transferable}
          />
        </details>
      )}
      <InlineActionAdd
        type={data.type}
        areaId={data.areaId}
        cardId={data.cardId}
        prompt={data.prompt}
        draft={draft}
        onDraft={setDraft}
        onAdd={(text) => bridge.addCardTask(target, text)}
      />
    </>
  );
}
