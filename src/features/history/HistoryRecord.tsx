import type { ReactNode } from 'react';
import type {
  HistoryCompletion,
  HistoryHighlight,
  HistoryProps,
  HistoryStatus,
} from '../../state/history-view';
function HistoryStatusLabel({ status }: { status: HistoryStatus }) {
  return (
    <small className="history-status" data-status={status}>
      {{ pending: 'Unfinished', done: 'Done', short: 'Short version done' }[status]}
    </small>
  );
}
function ItemCount({ count }: { count: number }) {
  return (
    <>
      {count} {count === 1 ? 'item' : 'items'}
    </>
  );
}

function CompletedItems({
  items,
  remove,
  highlight,
  highlights,
}: {
  items: readonly HistoryCompletion[];
  remove(id: string): void;
  highlight(id: string, kind: 'task' | 'routine'): void;
  highlights: readonly HistoryHighlight[];
}) {
  if (!items.length) return null;
  return (
    <ul className="history-completed-list">
      {items.map(({ id, text, removable }) => {
        const kind = removable ? 'task' : 'routine';
        const highlighted = highlights.some(
          ({ source }) => source?.id === id && source.kind === kind,
        );
        return (
          <li key={kind + ':' + id}>
            <span aria-hidden="true">✓</span>
            <span>{text}</span>
            <div className="history-completion-actions">
              <button
                type="button"
                className="text-button history-highlight-completion"
                aria-label={(highlighted ? 'Highlighted: ' : 'Highlight ') + text}
                title={highlighted ? 'Highlighted' : 'Add to highlights'}
                aria-pressed={highlighted}
                aria-disabled={highlighted}
                onClick={() => {
                  if (!highlighted) highlight(id, kind);
                }}
              />
              {removable && (
                <button
                  type="button"
                  className="text-button history-remove-completion"
                  data-history-remove-completion={id}
                  data-react-history-control=""
                  aria-label={'Remove from History: ' + text}
                  title="Remove from History"
                  onClick={() => remove(id)}
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function CompletionGroup({
  entry,
  count,
  heading: Heading,
  children,
}: {
  entry: { key: string; title: string; collapsed: boolean; open: boolean };
  count: number;
  heading: 'h4' | 'h5';
  children: ReactNode;
}) {
  const label = (
    <>
      {entry.title}{' '}
      <span className="history-count">
        · <ItemCount count={count} />
      </span>
    </>
  );
  return entry.collapsed ? (
    <details className="history-source" data-history-completion={entry.key} open={entry.open}>
      <summary>{label}</summary>
      {children}
    </details>
  ) : (
    <div className="history-source">
      <Heading>{label}</Heading>
      {children}
    </div>
  );
}

export function HistoryCompleted({ data, bridge }: HistoryProps) {
  const { activity, completedOpen, highlights } = data;
  if (!activity) return null;
  const remove = (id: string) => bridge.historyViewAction(data, { historyRemoveCompletion: id });
  const highlight = (id: string, kind: 'task' | 'routine') =>
    bridge.historyViewAction(data, { historyHighlightCompletion: id, completionKind: kind });
  const controls = { remove, highlight, highlights };
  return (
    <details
      className="history-module history-activity history-completed-module"
      open={completedOpen}
    >
      <summary id="history-activity-title">
        <span>Completed</span>
        <span className="history-count">
          {' '}
          · <ItemCount count={activity.count} />
        </span>
      </summary>
      {activity.boards.map((board) => (
        <CompletionGroup key={board.key} entry={board} count={board.count} heading="h4">
          {board.cards.map((card) => (
            <CompletionGroup key={card.key} entry={card} count={card.items.length} heading="h5">
              <CompletedItems items={card.items} {...controls} />
            </CompletionGroup>
          ))}
          <CompletedItems items={board.unassigned} {...controls} />
        </CompletionGroup>
      ))}
    </details>
  );
}

export function HistoryPriorities({ data, bridge }: HistoryProps) {
  if (!data.priorities.length && !data.legacyFocus && !data.intention) return null;
  return (
    <section className="history-plan history-module" aria-label="Focus">
      <h3>Focus</h3>
      {data.intention && <p className="history-intention">{data.intention}</p>}
      {data.priorities.length > 0 ? (
        <ul className="history-actions">
          {data.priorities.map((item) => (
            <li key={item.id}>
              {item.linked ? (
                <button
                  type="button"
                  className="history-task-link"
                  data-history-task={item.id}
                  data-react-history-control=""
                  aria-label={'Open task: ' + item.text}
                  onClick={(e) => {
                    e.stopPropagation();
                    bridge.historyViewAction(data, { historyTask: item.id });
                  }}
                >
                  {item.text}
                </button>
              ) : (
                <span>{item.text}</span>
              )}
              <HistoryStatusLabel status={item.status} />
            </li>
          ))}
        </ul>
      ) : (
        data.legacyFocus && (
          <p className="history-legacy-focus">
            <span>{data.legacyFocus.text}</span>
            <HistoryStatusLabel status={data.legacyFocus.status} />
          </p>
        )
      )}
    </section>
  );
}
