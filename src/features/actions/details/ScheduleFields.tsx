import { RecurrenceFields, RecurrenceDates } from '../../../components/schedule/RecurrenceFields';
import type { ActionDetailsOpening } from '../../../state/action-details';
import { Disclosure } from '../../../components/editor/Disclosure';
export function ScheduleFields({
  opening,
  error,
}: {
  opening: ActionDetailsOpening;
  error: boolean;
}) {
  const { schedule, dueDate } = opening.initial;
  return (
    <Disclosure label="Schedule" summary={opening.scheduleSummary}>
      <fieldset className="action-schedule">
        <legend className="visually-hidden">Schedule</legend>
        <RecurrenceFields
          schedule={schedule}
          once
          onceFields={
            <label className="action-due-field">
              Due date
              <input type="date" name="dueDate" defaultValue={dueDate} />
            </label>
          }
          dateFields={
            <details
              className="editor-disclosure recurrence-date-options"
              open={Boolean(schedule.since || schedule.until) || undefined}
            >
              <summary>Date range</summary>
              <div className="editor-disclosure-body">
                <RecurrenceDates schedule={schedule} />
              </div>
            </details>
          }
        />
        <p className="action-schedule-error" data-action-schedule-error role="alert">
          {error ? 'Check the selected days, due date, and date range.' : ''}
        </p>
      </fieldset>
    </Disclosure>
  );
}
