import { useLayoutEffect, useRef, useState } from 'react';
import type { NycScheduleDraft } from '../../state/nyc-editor';
import { RecurrenceFields, RecurrenceDates } from '../../components/schedule/RecurrenceFields';
import { Disclosure } from '../../components/editor/Disclosure';
import { singleRecurrenceDate } from '../../domain/recurrence';
import { browserEventTimeZone, eventTimeZone } from '../../domain/event-time-zone';
export function NycScheduleFields({
  initial,
  error,
}: {
  initial: readonly NycScheduleDraft[];
  error: string;
}) {
  const nextKey = useRef(initial.length),
    pending = useRef<number | 'add' | undefined>(undefined);
  const [rows, setRows] = useState(() => initial.map((schedule, key) => ({ schedule, key })));
  const host = useRef<HTMLDivElement>(null),
    add = useRef<HTMLButtonElement>(null),
    details = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    if (error && details.current) details.current.open = true;
  }, [error]);
  useLayoutEffect(() => {
    if (pending.current === 'add') add.current?.focus();
    else if (pending.current !== undefined)
      host.current
        ?.querySelector<HTMLInputElement>(`[data-schedule-key="${pending.current}"] input`)
        ?.focus();
    pending.current = undefined;
  }, [rows]);
  return (
    <Disclosure
      label="Schedule"
      summary={
        initial.length
          ? `${initial.length} ${initial.length === 1 ? 'schedule' : 'schedules'}`
          : undefined
      }
      detailsRef={details}
    >
      <div ref={host} data-schedule-rules>
        {rows.map(({ schedule, key }) => (
          <fieldset key={key} className="nyc-schedule-rule" data-schedule-key={key}>
            <legend>Schedule</legend>
            <label>
              Event name{' '}
              <input
                name="schedule-label"
                maxLength={120}
                defaultValue={schedule.label}
                placeholder="Uses the saved link’s name"
              />
            </label>
            <RecurrenceFields
              schedule={singleRecurrenceDate(schedule) ? { ...schedule, repeat: 'once' } : schedule}
              once
              onceFields={
                <label className="action-due-field">
                  Event date{' '}
                  <input
                    type="date"
                    name="schedule-date"
                    defaultValue={singleRecurrenceDate(schedule)}
                  />
                </label>
              }
            />
            <div className="nyc-schedule-pair">
              <label>
                Starts at <input type="time" name="schedule-time" defaultValue={schedule.time} />
              </label>
              <label>
                Ends at{' '}
                <input type="time" name="schedule-end-time" defaultValue={schedule.endTime} />
              </label>
            </div>
            <label>
              Time zone
              <input
                name="schedule-time-zone"
                maxLength={64}
                autoCapitalize="none"
                spellCheck={false}
                defaultValue={eventTimeZone(schedule.timeZone)}
              />
            </label>
            <details className="nyc-schedule-options">
              <summary>Dates &amp; event link</summary>
              <RecurrenceDates schedule={schedule} />
              <label>
                Event link{' '}
                <input
                  name="schedule-url"
                  maxLength={2048}
                  inputMode="url"
                  defaultValue={schedule.url}
                  placeholder="Uses the saved link"
                />
              </label>
            </details>
            <button
              type="button"
              className="text-button nyc-delete"
              data-remove-schedule
              onClick={() => {
                pending.current = 'add';
                setRows(rows.filter((r) => r.key !== key));
              }}
            >
              Remove schedule
            </button>
          </fieldset>
        ))}
      </div>
      <p className="nyc-schedule-error" data-schedule-error role="alert">
        {error}
      </p>
      <button
        ref={add}
        type="button"
        className="text-button"
        data-add-schedule
        onClick={() => {
          const key = nextKey.current++;
          pending.current = key;
          setRows([
            ...rows,
            { key, schedule: { repeat: 'once', timeZone: browserEventTimeZone() } },
          ]);
        }}
      >
        + Add schedule
      </button>
    </Disclosure>
  );
}
