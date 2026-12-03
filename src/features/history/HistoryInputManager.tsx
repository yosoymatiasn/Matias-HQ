import { useState } from 'react';
import type { HistoryProps } from '../../state/history-view';
export function HistoryInputManager({
  data,
  bridge,
  initialOpen = false,
  initialType = 'number',
}: HistoryProps & { initialOpen?: boolean; initialType?: 'number' | 'check' }) {
  const [type, setType] = useState(initialType);
  return (
    <details className="history-manage" open={initialOpen}>
      <summary>{data.log.inputs.length ? 'Manage inputs' : 'Add an input'}</summary>
      <div data-history-input-settings="">
        {data.log.inputs.length ? (
          <fieldset className="history-input-visibility">
            <legend>Show in daily log</legend>
            <p className="history-manage-hint">
              Hiding keeps saved values. Deleting removes them from every date.
            </p>
            {data.log.inputs.map((input) => (
              <div key={input.id} className="history-input-setting">
                <label>
                  <input
                    type="checkbox"
                    data-history-visibility={input.id}
                    data-react-history-control=""
                    checked={!input.hidden}
                    onChange={(e) => {
                      e.stopPropagation();
                      bridge.historyLogAction(data, {
                        kind: 'visibility',
                        id: input.id,
                        visible: e.currentTarget.checked,
                      });
                    }}
                  />{' '}
                  {input.name}
                </label>
                <button
                  type="button"
                  className="text-button history-delete-input"
                  data-history-delete-input={input.id}
                  data-react-history-control=""
                  aria-label={'Delete ' + input.name}
                  onClick={(e) => {
                    e.stopPropagation();
                    void bridge.removeHistoryLogInput(data, input.id);
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
          </fieldset>
        ) : (
          <p className="history-manage-hint">
            Add a Yes or No check-in or a number to track by day.
          </p>
        )}
      </div>
      <form
        className="history-input-form"
        data-add-history-input=""
        data-react-history-control=""
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const form = e.currentTarget;
          const field = form.elements.namedItem('metricName') as HTMLInputElement;
          if (!field.value.trim()) {
            field.value = '';
            field.reportValidity();
            return;
          }
          bridge.historyLogAction(data, {
            kind: 'add',
            name: field.value,
            type,
            unit: (form.elements.namedItem('metricUnit') as HTMLInputElement).value,
          });
        }}
      >
        <label>
          Input name
          <input name="metricName" required maxLength={250} placeholder="e.g. Spanish speaking" />
        </label>
        <label>
          Answer type
          <select
            name="metricType"
            data-react-history-control=""
            value={type}
            onChange={(e) => {
              e.stopPropagation();
              setType(e.currentTarget.value as 'number' | 'check');
            }}
          >
            <option value="number">Number</option>
            <option value="check">Yes or No</option>
          </select>
        </label>
        <label data-history-unit="" hidden={type !== 'number'}>
          Unit (optional)
          <input name="metricUnit" maxLength={500} placeholder="e.g. minutes" />
        </label>
        <button type="submit" className="primary">
          Add input
        </button>
      </form>
    </details>
  );
}
