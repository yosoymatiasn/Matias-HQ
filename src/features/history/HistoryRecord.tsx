import type { HistoryProps, HistoryStatus } from '../../state/history-view';
export function HistoryHeading({ data }: Pick<HistoryProps, 'data'>) {
  return (
    <>
      <div className="history-day-heading" aria-live="polite">
        <h3>{data.relative || data.dateLabel}</h3>
        {data.relative && <p>{data.dateLabel}</p>}
      </div>
      {!data.planning && data.intention && (
        <p className="history-intention">
          <span>Intention</span>
          {data.intention}
        </p>
      )}
      {!data.planning && (
        <p className="history-empty" data-history-empty="" hidden={data.logged}>
          Nothing logged in HQ for this day.
        </p>
      )}
    </>
  );
}
function HistoryStatusLabel({ status }: { status: HistoryStatus }) {
  return (
    <small className="history-status" data-status={status}>
      {{ pending: 'Unfinished', done: 'Done', short: 'Short version done' }[status]}
    </small>
  );
}
export function HistoryWork({ data, bridge }: HistoryProps) {
  return (
    <>
      {data.activity.length > 0 && (
        <section className="history-activity" aria-labelledby="history-activity-title">
          <h3 id="history-activity-title">What you did</h3>
          {data.activity.map((section) => (
            <section key={section.title} className="history-section history-completions">
              <h4>
                {section.title} <span className="history-count">{section.count}</span>
              </h4>
              {section.groups.map((group, index) => (
                <div key={index} className="history-source">
                  {group.source && <h5>{group.source}</h5>}
                  <ul className="history-completed-list">
                    {group.texts.map((text, index) => (
                      <li key={index}>
                        <span aria-hidden="true">✓</span>
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </section>
      )}
      {data.priorities.length > 0 ? (
        <section className="history-plan">
          <h3>Focus priorities</h3>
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
        </section>
      ) : (
        data.legacyFocus && (
          <section className="history-plan">
            <h3>Focus priorities</h3>
            <p className="history-legacy-focus">
              <span>{data.legacyFocus.text}</span>
              <HistoryStatusLabel status={data.legacyFocus.status} />
            </p>
          </section>
        )
      )}
    </>
  );
}
