import type { HistoryProps } from '../../state/history-view';
export function HistoryReview({
  data,
  bridge,
  initialOpen = false,
}: HistoryProps & { initialOpen?: boolean }) {
  const entries = data.review ?? [];
  return (
    <details className="history-week-review" open={initialOpen}>
      <summary>
        Unfinished priorities
        {entries.length > 0 && (
          <>
            {' '}
            <small>{entries.length}</small>
          </>
        )}
      </summary>
      {entries.length > 0 ? (
        <>
          <p className="history-review-range">From the previous seven days</p>
          <ul className="history-actions">
            {entries.map((item) => (
              <li
                key={item.date + item.id}
                data-history-review-entry={item.id}
                data-history-plan-date={item.date}
                tabIndex={-1}
              >
                <div className="history-review-item">
                  {item.linked ? (
                    <button
                      type="button"
                      className="history-task-link"
                      data-history-task={item.id}
                      data-history-plan-date={item.date}
                      data-react-history-control=""
                      aria-label={'Open task: ' + item.text}
                      onClick={(e) => {
                        e.stopPropagation();
                        bridge.historyViewAction(data, {
                          historyTask: item.id,
                          historyPlanDate: item.date,
                        });
                      }}
                    >
                      {item.text}
                    </button>
                  ) : (
                    <span>{item.text}</span>
                  )}
                  <small>{item.sourceLabel}</small>
                </div>
                {item.active ? (
                  <small className="history-review-status" data-in-focus="">
                    In Today’s Focus
                  </small>
                ) : item.available ? (
                  <button
                    type="button"
                    className="text-button history-review-add"
                    data-history-carry={item.id}
                    data-history-plan-date={item.date}
                    data-react-history-control=""
                    aria-label={'Add to Today’s Focus: ' + item.text}
                    onClick={(e) => {
                      e.stopPropagation();
                      bridge.historyViewAction(data, {
                        historyCarry: item.id,
                        historyPlanDate: item.date,
                      });
                    }}
                  >
                    Add to Focus
                  </button>
                ) : (
                  <small className="history-review-status">
                    {item.linked ? 'Not scheduled today' : 'Source unavailable'}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="empty">No unfinished Focus priorities from the past seven days.</p>
      )}
    </details>
  );
}
