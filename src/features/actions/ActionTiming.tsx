import type { ActionsServices } from './services';
import { useState } from 'react';
import type { ActionTiming as Timing } from '../../state/action-row';

function TimingLabel({ data }: { data: Timing }) {
  if (data.kind === 'repeat') return <small className="action-repeat-label">{data.label}</small>;
  return (
    <time className="task-deadline" dateTime={data.date} title={`Due ${data.shortDate}`}>
      <span className="task-deadline-label" data-urgency={data.urgency || undefined}>
        {data.label}
      </span>
      {data.urgency === 'overdue' && (
        <>
          {' '}
          <span className="task-deadline-date">{data.shortDate}</span>
        </>
      )}
    </time>
  );
}
export function ActionTiming({
  bridge,
  data,
  editable,
}: {
  bridge: ActionsServices;
  data: Timing;
  editable: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  return editable ? (
    <button
      type="button"
      className="task-date-trigger"
      data-task-date-trigger=""
      aria-haspopup="dialog"
      aria-expanded={expanded}
      title="Change due date"
      onClick={(event) => {
        event.stopPropagation();
        bridge.openActionDate(event.currentTarget, setExpanded);
      }}
    >
      <TimingLabel data={data} />
    </button>
  ) : (
    <TimingLabel data={data} />
  );
}
