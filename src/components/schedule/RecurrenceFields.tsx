import type { ReactNode } from 'react';
import type { ActionSchedule } from '../../state/action-details';
import {
  recurrenceModes,
  recurrenceOrdinals,
  recurrenceWeekdayOrder,
  recurrenceWeekdays,
} from '../../domain/recurrence';
export function RecurrenceFields({
  schedule,
  once = false,
  onceFields,
  dateFields,
}: {
  schedule: ActionSchedule;
  once?: boolean;
  onceFields?: ReactNode;
  dateFields?: ReactNode;
}) {
  return (
    <div className="recurrence-fields">
      <label>
        Repeat
        <select name="actionRepeat" defaultValue={schedule.repeat}>
          {once && <option value="once">One time</option>}
          {Object.entries(recurrenceModes).map(([mode, label]) => (
            <option key={mode} value={mode}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {onceFields}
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
          {recurrenceOrdinals.map((label, i) => (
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
        {recurrenceWeekdayOrder.map((day) => (
          <label key={day}>
            <input
              type="checkbox"
              name={`actionDay${day}`}
              aria-label={recurrenceWeekdays[day]}
              defaultChecked={schedule.days?.includes(day)}
            />{' '}
            {recurrenceWeekdays[day].slice(0, 3)}
          </label>
        ))}
      </fieldset>
      {dateFields}
    </div>
  );
}
export function RecurrenceDates({ schedule }: { schedule: ActionSchedule }) {
  return (
    <div className="recurrence-date-fields">
      <label>
        From date <input type="date" name="actionSince" defaultValue={schedule.since} />
      </label>
      <label>
        Through date <input type="date" name="actionUntil" defaultValue={schedule.until} />
      </label>
    </div>
  );
}
