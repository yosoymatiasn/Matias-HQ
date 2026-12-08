import { esc, safeURL } from './app.js';
import { nycEventRange, nycURL } from './nyc.js';
import {
  readRecurrenceFields,
  recurrenceDateFields,
  recurrenceFields,
  recurrenceOccurs,
  validCalendarDate,
  validRecurrence,
} from './recurrence.js';
import { singleRecurrenceDate } from '../domain/recurrence';
import { localDateOffset } from './task-dates.js';
import {
  browserEventTimeZone,
  eventTimeZone,
  isEventTimeZone,
  legacyEventTimeZone,
} from '../domain/event-time-zone';

const eventFormatters = new Map();
let localTimeZone;
function formatsFor(timeZone) {
  if (!eventFormatters.has(timeZone)) {
    const clock = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    const offset = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
    eventFormatters.set(timeZone, { clock, offset });
  }
  return eventFormatters.get(timeZone);
}
export let nycShortWeekday;
export let nycUpcomingDate;
export const nycSchedulePicks = {
  'nyc-barge': [
    {
      repeat: 'weekly',
      days: [6, 0],
      time: '14:00',
      endTime: '15:00',
      since: '2026-11-28',
      until: '2026-12-27',
    },
  ],
  'nyc-whitney': [
    {
      label: 'Free Friday Nights',
      repeat: 'weekly',
      days: [5],
      time: '17:00',
      endTime: '22:00',
    },
    {
      label: 'Free Second Sundays',
      repeat: 'monthly',
      days: [0],
      week: 2,
      time: '10:30',
      endTime: '18:00',
    },
  ],
  'nyc-spanish': [
    {
      repeat: 'weekly',
      days: [0],
      time: '11:30',
      endTime: '14:30',
    },
  ],
  'nyc-trivia-league': [
    {
      label: 'Trivia at Le Pistol',
      repeat: 'weekly',
      days: [2],
      time: '19:30',
      url: 'https://nyctrivialeague.com/listings/le-pistol/',
    },
  ],
};
export function addNycSchedules(data) {
  if (data.nycSchedulesAdded === true) return data;
  data.nyc = data.nyc?.map((entry) => {
    const schedules = Object.hasOwn(nycSchedulePicks, entry.id) && nycSchedulePicks[entry.id];
    return Array.isArray(schedules) && entry.schedules === undefined
      ? {
          ...entry,
          schedules,
        }
      : entry;
  });
  data.nycSchedulesAdded = true;
  return data;
}
export function nycClock(now = new Date(), timeZone = legacyEventTimeZone) {
  const parts = Object.fromEntries(
    formatsFor(timeZone)
      .clock.formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}
export function nycDateSignature(entries, now = new Date()) {
  const zones = new Set(
    entries.flatMap((entry) =>
      (entry.schedules ?? []).map((schedule) => eventTimeZone(schedule.timeZone)),
    ),
  );
  return [...zones]
    .sort()
    .map((zone) => `${zone}:${nycClock(now, zone).date}`)
    .join('|');
}

export let nycValidDate;
export function validNycSchedule(schedule) {
  if (!validRecurrence(schedule)) return false;
  const { time, endTime, label, url } = schedule;
  const validTime = (value) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  return (
    (time === undefined || validTime(time)) &&
    (endTime === undefined || (validTime(endTime) && time !== undefined && endTime > time)) &&
    (label === undefined || typeof label === 'string') &&
    (url === undefined || (typeof url === 'string' && safeURL(url)))
  );
}
export function nycOccurrences(entries, now = new Date(), daysAhead = 2) {
  const datesByZone = new Map();
  const events = [];
  for (const entry of entries) {
    for (const schedule of entry.schedules ?? []) {
      const timeZone = eventTimeZone(schedule.timeZone);
      if (!datesByZone.has(timeZone)) datesByZone.set(timeZone, nycClock(now, timeZone).date);
      const today = datesByZone.get(timeZone);
      for (let offset = 0; offset <= daysAhead; offset++) {
        const key = localDateOffset(today, offset);
        if (!recurrenceOccurs(schedule, key)) continue;
        const end =
          offset === 0 && schedule.endTime && nycEventInstant(key, schedule.endTime, timeZone);
        if (end && end <= now) continue;
        events.push({ date: new Date(`${key}T00:00:00Z`), offset, schedule, entry });
      }
    }
  }
  return events.sort(
    (a, b) => a.date - b.date || (a.schedule.time ?? '').localeCompare(b.schedule.time ?? ''),
  );
}
export function nycTimeText(time) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
}
export function nycEventInstant(date, time, timeZone = legacyEventTimeZone) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const day = 24 * 60 * 60 * 1000;
  // Check both sides of a daylight saving change against the requested wall time.
  for (const probe of [wall - day, wall + day]) {
    const offset = formatsFor(timeZone)
      .offset.formatToParts(probe)
      .find((part) => part.type === 'timeZoneName')
      .value.slice(3);
    const candidate = new Date(`${date}T${time}:00${offset || 'Z'}`);
    const local = nycClock(candidate, timeZone);
    if (local.date === date && local.time === time) return candidate;
  }
}
export function nycCalendarDraft({ date, entry, schedule }) {
  const key = date.toISOString().slice(0, 10);
  const url = new URL('https://calendar.google.com/calendar/r/eventedit');
  const params = url.searchParams;
  const source = schedule.url || entry.url;
  params.set('action', 'TEMPLATE');
  params.set('text', schedule.label || entry.name);
  let details = `Source: ${source}`;
  if (schedule.time) {
    const timeZone = eventTimeZone(schedule.timeZone);
    const start = nycEventInstant(key, schedule.time, timeZone);
    if (!start) return;
    const end = schedule.endTime
      ? nycEventInstant(key, schedule.endTime, timeZone)
      : new Date(start.getTime() + 60 * 60 * 1000);
    if (!end || end <= start) return;
    const compact = (value) => value.toISOString().replace(/[-:]/g, '').replace('.000', '');
    params.set('dates', `${compact(start)}/${compact(end)}`);
    params.set('stz', timeZone);
    params.set('etz', timeZone);
    if (!schedule.endTime)
      details += '\n\nThe draft uses one hour. Confirm the end time with the source.';
  } else {
    const tomorrow = localDateOffset(key, 1);
    params.set('dates', `${key.replaceAll('-', '')}/${tomorrow.replaceAll('-', '')}`);
    details += '\n\nThis is an all-day draft. Confirm the start time with the source.';
  }
  params.set('details', details);
  return url.href;
}
export function nycRangeEvents(entries, now = new Date()) {
  const range = nycEventRange;
  const events = nycOccurrences(entries, now, range === 'weekend' ? 6 : 2);
  if (range === 'upcoming') return events;
  return events.filter(({ date, offset, schedule }) => {
    if (range === 'weekend') {
      const today = (date.getUTCDay() - offset + 7) % 7;
      const start = today === 0 ? 0 : 6 - today;
      const end = today === 0 ? 0 : start + 1;
      return offset >= start && offset <= end;
    }
    if (offset !== 0 || !schedule.time || (schedule.endTime || schedule.time) < '17:00')
      return false;
    return (
      schedule.endTime ||
      nycEventInstant(
        date.toISOString().slice(0, 10),
        schedule.time,
        eventTimeZone(schedule.timeZone),
      ) >= now
    );
  });
}
export function nycUpcomingContents(entries, now = new Date()) {
  const events = nycRangeEvents(entries, now);
  return `
    <div class="panel-head"><h2 id="nyc-upcoming-title">Coming up</h2>
      <div class="nyc-filter-group" role="group" aria-label="Event dates">
        ${[
          ['upcoming', 'Next 3 days'],
          ['tonight', 'Tonight'],
          ['weekend', 'This weekend'],
        ]
          .map(
            ([id, label]) =>
              `<button type="button" class="nyc-filter" data-nyc-range="${id}" aria-pressed="${nycEventRange === id}">${label}</button>`,
          )
          .join('')}
      </div>
    </div>
    ${
      events.length
        ? renderNycUpcomingList(events, {
            showEndTime: true,
          })
        : '<p class="empty">No saved events in this range.</p>'
    }
    ${events.length ? '<p class="nyc-upcoming-note">Check the listing before heading out.</p>' : ''}
  `;
}
export function renderNycUpcoming(entries) {
  const now = new Date();
  return `<section class="panel nyc-upcoming" aria-labelledby="nyc-upcoming-title" data-nyc-view="upcoming" data-nyc-now="${now.toISOString()}">${nycUpcomingContents(entries, now)}</section>`;
}
export function nycUpcomingView(
  event,
  { showEndTime = false, showDate = false, quietCalendar = false } = {},
) {
  const { date, offset, entry, schedule } = event;
  const when =
    offset === 0
      ? 'Today'
      : offset === 1
        ? 'Tomorrow'
        : (showDate ? nycUpcomingDate : nycShortWeekday).format(date);
  const time = schedule.time ? nycTimeText(schedule.time) : '';
  const hours = showEndTime && schedule.endTime ? `${time}–${nycTimeText(schedule.endTime)}` : time;
  const calendarLabel = quietCalendar ? '+ Calendar' : 'Add to Google Calendar';
  const name = schedule.label || entry.name;
  const timeZone = eventTimeZone(schedule.timeZone);
  const zoneLabel =
    hours && timeZone !== localTimeZone ? timeZone.split('/').at(-1).replaceAll('_', ' ') : '';
  return {
    when: [when, hours, zoneLabel].filter(Boolean).join(' · '),
    name,
    subtitle: schedule.label && schedule.label !== entry.name ? entry.name : '',
    href: schedule.url || entry.url,
    ends:
      offset === 0 && schedule.endTime
        ? nycEventInstant(
            date.toISOString().slice(0, 10),
            schedule.endTime,
            timeZone,
          )?.toISOString()
        : undefined,
    calendar: nycCalendarDraft(event),
    calendarLabel,
    calendarName: `${quietCalendar ? 'Add to Google Calendar' : calendarLabel} for ${name}`,
  };
}
export function renderNycUpcomingList(events, options = {}) {
  return `<ul class="nyc-upcoming-list">${events
    .map((event) => {
      const view = nycUpcomingView(event, options);
      return `<li class="nyc-upcoming-row"${view.ends ? ` data-nyc-ends="${esc(view.ends)}"` : ''}>
      <a class="nyc-upcoming-link" href="${esc(view.href)}" target="_blank" rel="noopener noreferrer">
        <span class="nyc-upcoming-when">${view.when}</span>
        <span class="nyc-upcoming-name">${esc(view.name)}
          ${view.subtitle ? `<small>${esc(view.subtitle)}</small>` : ''}
        </span>
      </a>
      ${
        view.calendar
          ? `<a class="nyc-calendar-link" href="${esc(view.calendar)}" target="_blank" rel="noopener noreferrer"
        aria-label="${esc(view.calendarName)}">${view.calendarLabel}</a>`
          : ''
      }
    </li>`;
    })
    .join('')}</ul>`;
}
export function nycScheduleFields(schedule = { repeat: 'once', timeZone: browserEventTimeZone() }) {
  const date = singleRecurrenceDate(schedule);
  return `<fieldset class="nyc-schedule-rule">
    <legend>Schedule</legend>
    <label>Event name <input name="schedule-label" maxlength="120" value="${esc(schedule.label)}" placeholder="Uses the saved link’s name"></label>
    ${recurrenceFields(date ? { ...schedule, repeat: 'once' } : schedule, {
      onceFields: `<label class="action-due-field">Event date <input type="date" name="schedule-date" value="${esc(date)}"></label>`,
    })}
    <div class="nyc-schedule-pair">
      <label>Starts at <input type="time" name="schedule-time" value="${esc(schedule.time)}"></label>
      <label>Ends at <input type="time" name="schedule-end-time" value="${esc(schedule.endTime)}"></label>
    </div>
    <label>Time zone <input name="schedule-time-zone" maxlength="64" autocapitalize="none" spellcheck="false" value="${esc(eventTimeZone(schedule.timeZone))}"></label>
    <details class="nyc-schedule-options">
      <summary>Dates & event link</summary>
      ${recurrenceDateFields(schedule)}
      <label>Event link <input name="schedule-url" maxlength="2048" inputmode="url" value="${esc(schedule.url)}" placeholder="Uses the saved link"></label>
    </details>
    <button type="button" class="text-button nyc-delete" data-remove-schedule>Remove schedule</button>
  </fieldset>`;
}
export function readNycScheduleDrafts(editor) {
  return [...editor.querySelectorAll('.nyc-schedule-rule')].map((rule) => {
    const value = (key) => rule.querySelector(`[name="schedule-${key}"]`).value;
    const repeat = readRecurrenceFields(rule.elements);
    return {
      ...repeat,
      date: repeat.repeat === 'once' ? value('date') : undefined,
      label: value('label'),
      time: value('time'),
      endTime: value('end-time'),
      timeZone: value('time-zone'),
      url: value('url'),
    };
  });
}
export function readNycSchedules(editor) {
  return normalizeNycSchedules(readNycScheduleDrafts(editor));
}
export function normalizeNycSchedules(drafts) {
  const schedules = [];
  for (const { date, ...draft } of drafts) {
    if (draft.repeat === 'once' && !validCalendarDate(date))
      return { error: 'Choose a date for the one-time event.' };
    const recurrence = draft.repeat === 'once' ? { repeat: 'daily', since: date, until: date } : {};
    const rawUrl = draft.url?.trim();
    const timeZone = draft.timeZone?.trim();
    if (draft.timeZone !== undefined && !isEventTimeZone(timeZone))
      return { error: 'Enter a time zone such as America/Los_Angeles or Europe/London.' };
    const schedule = {
      ...draft,
      ...recurrence,
      ...(draft.days
        ? {
            days: [...draft.days],
          }
        : {}),
      label: draft.label?.trim() || undefined,
      time: draft.time?.trim() || undefined,
      endTime: draft.endTime?.trim() || undefined,
      timeZone,
      url: rawUrl ? nycURL(rawUrl)?.href : undefined,
    };
    if (rawUrl && !schedule.url)
      return {
        error: 'Enter a valid event link.',
      };
    if (schedule.days && !schedule.days.length)
      return {
        error: 'Choose at least one day for each schedule.',
      };
    if (!validNycSchedule(schedule))
      return {
        error: 'Check the schedule. End times and dates must follow their start.',
      };
    schedules.push(schedule);
  }
  return {
    schedules,
  };
}
export function wireNycScheduleEditor(editor) {
  const rules = editor.querySelector('[data-schedule-rules]');
  const add = editor.querySelector('[data-add-schedule]');
  add.addEventListener('click', () => {
    rules.insertAdjacentHTML('beforeend', nycScheduleFields());
    rules.lastElementChild.querySelector('input').focus();
  });
  rules.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-schedule]');
    if (!button) return;
    button.closest('.nyc-schedule-rule').remove();
    add.focus();
  });
}
let initialized = false;
export function initializeNycSchedulesModule() {
  if (initialized) return;
  initialized = true;
  localTimeZone = browserEventTimeZone();
  nycShortWeekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  });
  nycUpcomingDate = new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  nycValidDate = validCalendarDate;
}
