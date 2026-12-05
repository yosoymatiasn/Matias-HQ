import { CheckInAnswer, CheckInNote } from '../check-ins/CheckInResponse';
import type { HistoryProps } from '../../state/history-view';

export function CheckInStatus({ value }: { value?: boolean }) {
  return (
    <span
      className="history-check-status"
      data-response={value === undefined ? undefined : String(value)}
    >
      {value !== undefined && <span aria-hidden="true">{value ? '✓' : '×'} </span>}
      {value === undefined ? 'Not logged' : value ? 'Yes' : 'No'}
    </span>
  );
}

export function HistoryCheckIns({
  data,
  bridge,
  checks,
  onFocusCheck,
}: HistoryProps & {
  checks: HistoryProps['data']['log']['inputs'];
  onFocusCheck(id: string | undefined): void;
}) {
  const numbers = data.log.inputs.filter(
    (input) => input.type === 'number' && (!input.hidden || input.value !== undefined),
  );
  return (
    <>
      {checks.length > 0 && (
        <div className="history-check-ins">
          {checks.map(({ id, name, note, value, hidden }) => {
            const answer = typeof value === 'boolean' ? value : undefined;
            return (
              <details
                key={id}
                className="history-check-row"
                data-history-check-row={id}
                data-history-check-in={id}
                open={data.openCheckIn === id || data.openChecks.includes(id)}
                onFocus={() => onFocusCheck(id)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) onFocusCheck(undefined);
                }}
              >
                <summary>
                  <strong>{name}</strong>
                  <CheckInStatus value={answer} />
                  {note.trim() && <span className="history-check-preview">{note}</span>}
                </summary>
                <div className="history-check-panel">
                  <div className="history-check-toolbar">
                    {hidden ? (
                      <span className="history-module-muted">Paused check-in</span>
                    ) : (
                      <CheckInAnswer
                        id={id}
                        name={name}
                        value={answer}
                        history
                        change={(answer) =>
                          bridge.historyLogAction(data, { kind: 'choice', id, value: answer })
                        }
                      />
                    )}
                    <button
                      type="button"
                      className="text-button history-series-button"
                      data-history-series={id}
                      aria-label={`View history for ${name}`}
                      onClick={() => bridge.historyViewAction(data, { historyCheckIn: id })}
                    >
                      History <span aria-hidden="true">›</span>
                    </button>
                  </div>
                  {hidden ? (
                    note.trim() && <p className="check-in-saved-note">{note}</p>
                  ) : (
                    <CheckInNote
                      id={id}
                      name={name}
                      note={note}
                      change={(value) =>
                        bridge.historyLogAction(data, { kind: 'checkInNote', id, value })
                      }
                    />
                  )}
                </div>
              </details>
            );
          })}
        </div>
      )}
      {numbers.length > 0 && (
        <div className="history-check-ins">
          <h4>Numeric records</h4>
          {numbers.map(({ id, name, unit, hidden, value }) => {
            const label = (
              <span>
                {name}
                {unit && <small>{unit}</small>}
              </span>
            );
            return hidden ? (
              <div key={id} className="history-input">
                {label}
                <span className="history-input-value">
                  {typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value}
                </span>
              </div>
            ) : (
              <label key={id} className="history-input">
                {label}
                <input
                  type="number"
                  step="any"
                  data-history-input={id}
                  data-react-history-control=""
                  defaultValue={typeof value === 'number' ? value : ''}
                  placeholder="—"
                  onInput={(event) => {
                    event.stopPropagation();
                    const field = event.currentTarget;
                    if (field.validity.valid)
                      bridge.historyLogAction(data, {
                        kind: 'number',
                        id,
                        value: field.value ? field.valueAsNumber : undefined,
                      });
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.stopPropagation();
                      event.currentTarget.blur();
                    }
                  }}
                />
              </label>
            );
          })}
        </div>
      )}
    </>
  );
}
