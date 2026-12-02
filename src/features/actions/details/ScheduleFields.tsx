import type { ActionDetailsOpening } from '../../../state/action-details';
import { Disclosure } from './Disclosure';
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const order = [1, 2, 3, 4, 5, 6, 0];
const ordinals = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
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
        <div className="recurrence-fields">
          <label>
            Repeat
            <select name="actionRepeat" defaultValue={schedule.repeat}>
              <option value="once">One time</option>
              <option value="daily">Every day</option>
              <option value="weekly">Selected days</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
          <label className="action-due-field">
            Due date
            <input type="date" name="dueDate" defaultValue={dueDate} />
          </label>
          <label className="recurrence-monthly">
            Repeat by
            <select
              name="actionMonthPattern"
              defaultValue={schedule.monthDay === undefined ? 'weekday' : 'date'}
            >
              <option value="weekday">Weekday</option>
              <option value="date">Day of the month</option>
            </select>
          </label>
          <label className="recurrence-monthly recurrence-week-number">
            Week of the month
            <select name="actionWeek" defaultValue={schedule.week ?? 1}>
              {ordinals.map((label, i) => (
                <option key={i} value={i + 1}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="recurrence-monthly recurrence-month-day">
            Day of the month
            <select name="actionMonthDay" defaultValue={schedule.monthDay ?? 1}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
              <option value="last">Last day</option>
            </select>
          </label>
          <fieldset className="recurrence-weekdays">
            <legend>Days of the week</legend>
            {order.map((day) => (
              <label key={day}>
                <input
                  type="checkbox"
                  name={`actionDay${day}`}
                  aria-label={weekdays[day]}
                  defaultChecked={schedule.days?.includes(day)}
                />{' '}
                {weekdays[day].slice(0, 3)}
              </label>
            ))}
          </fieldset>
          <details
            className="editor-disclosure recurrence-date-options"
            open={Boolean(schedule.since || schedule.until) || undefined}
          >
            <summary>Date range</summary>
            <div className="editor-disclosure-body">
              <div className="recurrence-date-fields">
                <label>
                  From date <input type="date" name="actionSince" defaultValue={schedule.since} />
                </label>
                <label>
                  Through date{' '}
                  <input type="date" name="actionUntil" defaultValue={schedule.until} />
                </label>
              </div>
            </div>
          </details>
        </div>
        <p className="action-schedule-error" data-action-schedule-error role="alert">
          {error ? 'Check the selected days, due date, and date range.' : ''}
        </p>
      </fieldset>
    </Disclosure>
  );
}
