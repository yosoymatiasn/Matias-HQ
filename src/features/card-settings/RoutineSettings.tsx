import { useLayoutEffect, useRef, useState } from 'react';
import type { CardSettingsSession, RoutineSchedule } from '../../state/card-settings';

export function RoutineSettings({ session }: { session: CardSettingsSession }) {
  const routine = session.initial.routine!;
  const fields = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState(routine.schedule?.mode ?? 'off');
  const label = (value: RoutineSchedule) =>
    value.mode === 'window'
      ? `${value.start}–${value.end}`
      : value.mode === 'always'
        ? 'Always'
        : 'Hidden';
  const [summary, setSummary] = useState(routine.schedule ? label(routine.schedule) : '');
  const [error, setError] = useState('');
  // Retain native change timing for time inputs, including partially entered windows.
  useLayoutEffect(() => {
    const host = fields.current;
    const update = () => {
      const form = host?.closest('form');
      if (!form) return;
      const input = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value;
      const mode = input('routineMode') as RoutineSchedule['mode'];
      setMode(mode);
      const next: RoutineSchedule =
        mode === 'window'
          ? { mode, start: input('routineStart'), end: input('routineEnd') }
          : { mode };
      const error = session.changeRoutine(next);
      setError(error);
      if (!error) setSummary(label(next));
    };
    host?.addEventListener('change', update);
    return () => host?.removeEventListener('change', update);
  }, [session]);
  return (
    <>
      <label className="card-routine-note">
        Routine note
        <textarea
          name="routineNote"
          rows={2}
          placeholder="Add a note…"
          defaultValue={routine.note}
          onInput={(event) => {
            if (!(event.nativeEvent as InputEvent).isComposing)
              session.change('routineNote', event.currentTarget.value);
          }}
        />
      </label>
      {routine.schedule && (
        <div data-routine-schedule ref={fields}>
          <details className="editor-disclosure">
            <summary>
              On Dashboard<span className="editor-disclosure-value">{summary}</span>
            </summary>
            <div className="editor-disclosure-body">
              <label>
                Show on Dashboard
                <select name="routineMode" defaultValue={routine.schedule.mode}>
                  <option value="always">Always</option>
                  <option value="window">During a time window</option>
                  <option value="off">Hidden</option>
                </select>
              </label>
              <fieldset
                className="routine-window"
                hidden={mode !== 'window'}
                disabled={mode !== 'window'}
              >
                <legend>Daily window · local time</legend>
                <label>
                  From
                  <input
                    name="routineStart"
                    type="time"
                    defaultValue={routine.schedule.start ?? ''}
                    required
                  />
                </label>
                <label>
                  Until
                  <input
                    name="routineEnd"
                    type="time"
                    defaultValue={routine.schedule.end ?? ''}
                    required
                  />
                </label>
                <p
                  className="quiet-message routine-window-error"
                  data-routine-window-error
                  role="status"
                >
                  {error}
                </p>
              </fieldset>
            </div>
          </details>
        </div>
      )}
    </>
  );
}
