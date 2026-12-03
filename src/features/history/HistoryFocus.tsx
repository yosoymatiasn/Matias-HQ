import { useRef, useState } from 'react';
import type { HistoryFocusAction, HistoryProps } from '../../state/history-view';

export function HistoryFocus({ bridge, data }: HistoryProps) {
  const [choice, setChoice] = useState('');
  const picker = useRef<HTMLSelectElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { planning, priorities } = data;
  if (!planning) return null;
  const act = (action: HistoryFocusAction) => bridge.historyViewAction(data, action);
  const selected = planning.choices.some(({ key }) => key === choice) ? choice : '';

  return (
    <section className="history-focus" aria-labelledby="history-focus-title">
      <h3 id="history-focus-title" ref={heading} tabIndex={-1}>
        Plan your focus
      </h3>
      <label>
        Intention
        <textarea
          rows={2}
          maxLength={1000}
          value={planning.intention}
          data-react-history-control=""
          onChange={(event) => act({ kind: 'intention', value: event.target.value })}
          onBlur={() => bridge.flushFocusIntention()}
        />
      </label>
      {priorities.length > 0 && (
        <ol className="history-actions" aria-label="Planned priorities">
          {priorities.map(({ id, text }, index) => (
            <li key={id}>
              <span>{text}</span>
              <div className="history-focus-controls">
                {([-1, 1] as const).map((offset) => {
                  const disabled = !priorities[index + offset];
                  const label = offset < 0 ? 'Move up' : 'Move down';
                  return (
                    <button
                      key={offset}
                      type="button"
                      className="portal-icon-button"
                      data-react-history-control=""
                      aria-label={label + ': ' + text}
                      title={label}
                      aria-disabled={disabled}
                      onClick={() => !disabled && act({ kind: 'movePriority', id, offset })}
                    >
                      {offset < 0 ? '↑' : '↓'}
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="portal-icon-button"
                  data-react-history-control=""
                  aria-label={'Remove priority: ' + text}
                  title="Remove priority"
                  onClick={() => {
                    act({ kind: 'removePriority', id });
                    (picker.current && !picker.current.disabled
                      ? picker.current
                      : heading.current
                    )?.focus({ preventScroll: true });
                  }}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <form
        className="history-focus-picker"
        data-react-history-control=""
        onSubmit={(event) => {
          event.preventDefault();
          if (!selected) return;
          act({ kind: 'addPriority', key: selected });
          setChoice('');
          (picker.current && !picker.current.disabled ? picker.current : heading.current)?.focus({
            preventScroll: true,
          });
        }}
      >
        <select
          ref={picker}
          aria-label="Task to add to Focus"
          value={selected}
          disabled={!planning.choices.length}
          data-react-history-control=""
          onChange={(event) => setChoice(event.target.value)}
        >
          <option value="">
            {planning.choices.length ? 'Choose a task…' : 'No eligible tasks to add'}
          </option>
          {planning.choices.map(({ key, text, area }) => (
            <option key={key} value={key}>
              {text} · {area}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="primary"
          disabled={!selected}
          data-react-history-control=""
        >
          Add priority
        </button>
      </form>
    </section>
  );
}
