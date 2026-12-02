import { useState } from 'react';
import type { CardSettingsSession } from '../../state/card-settings';
import { RoutineScheduleFields, routineScheduleLabel } from '../routines/RoutineScheduleFields';

export function RoutineSettings({ session }: { session: CardSettingsSession }) {
  const routine = session.initial.routine!;
  const [summary, setSummary] = useState(
    routine.schedule ? routineScheduleLabel(routine.schedule) : '',
  );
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
        <div data-routine-schedule>
          <details className="editor-disclosure">
            <summary>
              On Dashboard<span className="editor-disclosure-value">{summary}</span>
            </summary>
            <div className="editor-disclosure-body">
              <RoutineScheduleFields
                schedule={routine.schedule}
                change={session.changeRoutine}
                applied={setSummary}
              />
            </div>
          </details>
        </div>
      )}
    </>
  );
}
