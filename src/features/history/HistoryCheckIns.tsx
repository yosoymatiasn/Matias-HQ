import type { HistoryProps } from '../../state/history-view';
export function HistoryCheckIns({ data, bridge }: HistoryProps) {
  const visible = data.log.inputs.filter((input) => !input.hidden || input.value !== undefined);
  if (!visible.length) return null;
  return (
    <div className="history-check-ins">
      <h4 id="history-check-ins-title" tabIndex={-1}>
        Check-ins
      </h4>
      {visible.map((input) => {
        const name = (
          <span>
            {input.name}
            {input.unit && (
              <>
                {' '}
                <small>{input.unit}</small>
              </>
            )}
          </span>
        );
        if (input.hidden)
          return (
            <div key={input.id} className="history-input">
              {name}
              <span className="history-input-value">
                {typeof input.value === 'boolean' ? (input.value ? 'Yes' : 'No') : input.value}
              </span>
            </div>
          );
        if (input.type === 'number')
          return (
            <label key={input.id} className="history-input">
              {name}
              <input
                type="number"
                step="any"
                data-history-input={input.id}
                data-react-history-control=""
                defaultValue={typeof input.value === 'number' ? input.value : ''}
                placeholder="—"
                onInput={(e) => {
                  e.stopPropagation();
                  const field = e.currentTarget;
                  if (field.validity.valid)
                    bridge.historyLogAction(data, {
                      kind: 'number',
                      id: input.id,
                      value: field.value ? field.valueAsNumber : undefined,
                    });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.stopPropagation();
                    e.currentTarget.blur();
                  }
                }}
              />
            </label>
          );
        return (
          <div key={input.id} className="history-input history-check-in">
            {name}
            <div
              className="history-options"
              role="group"
              aria-label={input.name}
              data-history-check-in={input.id}
              tabIndex={-1}
            >
              {(
                [
                  ['yes', 'Yes', true],
                  ['no', 'No', false],
                  ['', 'Not logged', undefined],
                ] as const
              ).map(([key, label, value]) => (
                <button
                  key={key}
                  type="button"
                  data-history-choice={input.id}
                  data-history-value={key}
                  data-react-history-control=""
                  aria-label={label + ' · ' + input.name}
                  aria-pressed={
                    value === undefined ? typeof input.value !== 'boolean' : value === input.value
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    bridge.historyLogAction(data, { kind: 'choice', id: input.id, value });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
