import type { HistoryProps } from '../../state/history-view';

export function HistoryInputManager({
  data,
  bridge,
  initialOpen = false,
}: HistoryProps & { initialOpen?: boolean }) {
  const inputs = data.log.inputs.filter(({ legacy }) => legacy);
  if (!inputs.length) return null;
  return (
    <details className="history-manage" open={initialOpen}>
      <summary>Manage legacy inputs</summary>
      <div data-history-input-settings="">
        <fieldset className="history-input-visibility">
          <legend>Active inputs</legend>
          <p className="history-manage-hint">
            Pausing keeps saved answers and notes. Deleting removes them from every date.
          </p>
          {inputs.map((input) => (
            <div key={input.id} className="history-input-setting">
              <label>
                <input
                  type="checkbox"
                  data-history-visibility={input.id}
                  data-react-history-control=""
                  checked={!input.hidden}
                  onChange={(event) => {
                    event.stopPropagation();
                    bridge.historyLogAction(data, {
                      kind: 'visibility',
                      id: input.id,
                      visible: event.currentTarget.checked,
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
                onClick={(event) => {
                  event.stopPropagation();
                  void bridge.removeHistoryLogInput(data, input.id);
                }}
              >
                Delete
              </button>
            </div>
          ))}
        </fieldset>
      </div>
    </details>
  );
}
