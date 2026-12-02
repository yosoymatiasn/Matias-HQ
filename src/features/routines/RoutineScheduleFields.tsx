import { useLayoutEffect, useRef, useState } from 'react';
import type { RoutineSchedule } from '../../state/routine-schedule';

export function routineScheduleLabel(value: RoutineSchedule) {
  if (value.mode === 'window') return `${value.start}–${value.end}`;
  return value.mode === 'always' ? 'Always' : 'Hidden';
}

/** Shared fields for card settings and the standalone Dashboard schedule dialog. */
export function RoutineScheduleFields({
  schedule,
  change,
  applied,
}: {
  schedule: RoutineSchedule;
  change: (next: RoutineSchedule) => string;
  applied?: (label: string) => void;
}) {
  const modeInput = useRef<HTMLSelectElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const endInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState(schedule.mode);
  const [error, setError] = useState('');
  // Native change preserves partially entered time windows until the field commits.
  useLayoutEffect(() => {
    const inputs = [modeInput.current!, startInput.current!, endInput.current!];
    const update = () => {
      const mode = modeInput.current!.value as RoutineSchedule['mode'];
      setMode(mode);
      const next: RoutineSchedule =
        mode === 'window'
          ? { mode, start: startInput.current!.value, end: endInput.current!.value }
          : { mode };
      const error = change(next);
      setError(error);
      if (!error) applied?.(routineScheduleLabel(next));
    };
    for (const input of inputs) input.addEventListener('change', update);
    return () => {
      for (const input of inputs) input.removeEventListener('change', update);
    };
  }, [change, applied]);
  return (
    <>
      <label>
        Show on Dashboard
        <select ref={modeInput} name="routineMode" defaultValue={schedule.mode}>
          <option value="always">Always</option>
          <option value="window">During a time window</option>
          <option value="off">Hidden</option>
        </select>
      </label>
      <fieldset className="routine-window" hidden={mode !== 'window'} disabled={mode !== 'window'}>
        <legend>Daily window · local time</legend>
        <label>
          From
          <input
            ref={startInput}
            name="routineStart"
            type="time"
            defaultValue={schedule.start ?? ''}
            required
          />
        </label>
        <label>
          Until
          <input
            ref={endInput}
            name="routineEnd"
            type="time"
            defaultValue={schedule.end ?? ''}
            required
          />
        </label>
        <p className="quiet-message routine-window-error" data-routine-window-error role="status">
          {error}
        </p>
      </fieldset>
    </>
  );
}
