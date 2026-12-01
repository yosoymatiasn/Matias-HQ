const nycWeekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const nycOrdinals = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
const nycTimeZone = 'America/New_York';
const nycDateFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: nycTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const nycOffsetFormat = new Intl.DateTimeFormat('en-US', {timeZone: nycTimeZone, timeZoneName: 'longOffset'});
const nycShortWeekday = new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short'});
const nycUpcomingDate = new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'});

const nycSchedulePicks = {
  'nyc-barge': [
    {repeat: 'weekly', days: [6, 0], time: '14:00', endTime: '15:00', since: '2026-11-28', until: '2026-12-27'},
  ],
  'nyc-whitney': [
    {label: 'Free Friday Nights', repeat: 'weekly', days: [5], time: '17:00', endTime: '22:00'},
    {label: 'Free Second Sundays', repeat: 'monthly', days: [0], week: 2, time: '10:30', endTime: '18:00'},
  ],
  'nyc-spanish': [
    {repeat: 'weekly', days: [0], time: '11:30', endTime: '14:30'},
  ],
  'nyc-trivia-league': [
    {label: 'Trivia at Le Pistol', repeat: 'weekly', days: [2], time: '19:30',
      url: 'https://nyctrivialeague.com/listings/le-pistol/'},
  ],
};

function addNycSchedules(data) {
  if (data.nycSchedulesAdded === true) return data;
  data.nyc = data.nyc?.map(entry => {
    const schedules = Object.hasOwn(nycSchedulePicks, entry.id) && nycSchedulePicks[entry.id];
    return Array.isArray(schedules) && entry.schedules === undefined ? {...entry, schedules} : entry;
  });
  data.nycSchedulesAdded = true;
  return data;
}

function nycClock(now = new Date()) {
  const parts = Object.fromEntries(nycDateFormat.formatToParts(now).map(part => [part.type, part.value]));
  return {date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`};
}

function nycValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validNycSchedule(schedule) {
  if (!schedule || !['weekly', 'monthly'].includes(schedule.repeat)) return false;
  const {days, week, time, endTime, since, until, label, url} = schedule;
  const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  return Array.isArray(days) && days.length > 0 && days.length <= 7 &&
    days.every(day => Number.isInteger(day) && day >= 0 && day <= 6) &&
    (schedule.repeat === 'weekly' || (Number.isInteger(week) && week >= 1 && week <= 5)) &&
    (time === undefined || validTime(time)) &&
    (endTime === undefined || (validTime(endTime) && time !== undefined && endTime > time)) &&
    (since === undefined || nycValidDate(since)) &&
    (until === undefined || nycValidDate(until)) &&
    (!since || !until || since <= until) &&
    (label === undefined || typeof label === 'string') &&
    (url === undefined || (typeof url === 'string' && safeURL(url)));
}

function nycOccurrences(entries, now = new Date(), daysAhead = 2) {
  const clock = nycClock(now);
  const today = new Date(`${clock.date}T00:00:00Z`);
  const events = [];
  for (let offset = 0; offset <= daysAhead; offset++) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() + offset);
    const key = date.toISOString().slice(0, 10);
    const weekday = date.getUTCDay();
    const week = Math.ceil(date.getUTCDate() / 7);
    const daily = [];
    for (const entry of entries) {
      for (const schedule of entry.schedules ?? []) {
        if (!schedule.days.includes(weekday) ||
            (schedule.repeat === 'monthly' && schedule.week !== week) ||
            (schedule.since && key < schedule.since) ||
            (schedule.until && key > schedule.until) ||
            (offset === 0 && schedule.endTime && clock.time >= schedule.endTime)) continue;
        daily.push({date, offset, schedule, entry});
      }
    }
    daily.sort((a, b) => (a.schedule.time ?? '').localeCompare(b.schedule.time ?? ''));
    events.push(...daily);
  }
  return events;
}

function nycTimeText(time) {
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}${minute ? `:${String(minute).padStart(2, '0')}` : ''} ${hour < 12 ? 'am' : 'pm'}`;
}

function nycEventInstant(date, time) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const halfDay = 12 * 60 * 60 * 1000;
  // Try the offsets on both sides of a possible daylight saving change and confirm the local time.
  for (const probe of [wall - halfDay, wall + halfDay]) {
    const offset = nycOffsetFormat.formatToParts(probe).find(part => part.type === 'timeZoneName').value.slice(3);
    const candidate = new Date(`${date}T${time}:00${offset}`);
    const local = nycClock(candidate);
    if (local.date === date && local.time === time) return candidate;
  }
}

function nycCalendarDraft({date, entry, schedule}) {
  const key = date.toISOString().slice(0, 10);
  const url = new URL('https://calendar.google.com/calendar/r/eventedit');
  const params = url.searchParams;
  const source = schedule.url || entry.url;
  params.set('action', 'TEMPLATE');
  params.set('text', schedule.label || entry.name);
  let details = `Source: ${source}`;
  if (schedule.time) {
    const start = nycEventInstant(key, schedule.time);
    if (!start) return;
    const end = schedule.endTime ? nycEventInstant(key, schedule.endTime) : new Date(start.getTime() + 60 * 60 * 1000);
    if (!end || end <= start) return;
    const compact = value => value.toISOString().replace(/[-:]/g, '').replace('.000', '');
    params.set('dates', `${compact(start)}/${compact(end)}`);
    params.set('stz', nycTimeZone);
    params.set('etz', nycTimeZone);
    if (!schedule.endTime) details += '\n\nThe draft uses one hour. Confirm the end time with the source.';
  } else {
    const tomorrow = localDateOffset(key, 1);
    params.set('dates', `${key.replaceAll('-', '')}/${tomorrow.replaceAll('-', '')}`);
    details += '\n\nThis is an all-day draft. Confirm the start time with the source.';
  }
  params.set('details', details);
  return url.href;
}

function renderNycUpcoming(entries) {
  const now = new Date();
  const clock = nycClock(now);
  const weekday = new Date(`${clock.date}T00:00:00Z`).getUTCDay();
  const weekendStart = weekday === 0 ? 0 : 6 - weekday;
  const weekendEnd = weekday === 0 ? 0 : weekendStart + 1;
  let events = nycOccurrences(entries, now, nycEventRange === 'weekend' ? weekendEnd : 2);
  if (nycEventRange === 'weekend') events = events.filter(event => event.offset >= weekendStart);
  if (nycEventRange === 'tonight') events = events.filter(({offset, schedule}) =>
    offset === 0 && schedule.time && (schedule.endTime || schedule.time) >= '17:00' &&
      (schedule.endTime ? schedule.endTime > clock.time : schedule.time >= clock.time));
  return `<section class="panel nyc-upcoming" aria-labelledby="nyc-upcoming-title">
    <div class="panel-head"><h2 id="nyc-upcoming-title">Coming up</h2>
      <div class="nyc-filter-group" role="group" aria-label="Event dates">
        ${[['upcoming', 'Next 3 days'], ['tonight', 'Tonight'], ['weekend', 'This weekend']].map(([id, label]) =>
          `<button type="button" class="nyc-filter" data-nyc-range="${id}" aria-pressed="${nycEventRange === id}">${label}</button>`).join('')}
      </div>
    </div>
    ${events.length ? renderNycUpcomingList(events, {showEndTime: true}) : '<p class="empty">No saved events in this range.</p>'}
    ${events.length ? '<p class="nyc-upcoming-note">Check the listing before heading out.</p>' : ''}
  </section>`;
}

function renderNycUpcomingList(events, {showEndTime = false, showDate = false, quietCalendar = false} = {}) {
  return `<ul class="nyc-upcoming-list">
      ${events.map(event => {
        const {date, offset, entry, schedule} = event;
        const when = offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : (showDate ? nycUpcomingDate : nycShortWeekday).format(date);
        const time = schedule.time ? nycTimeText(schedule.time) : '';
        const hours = showEndTime && schedule.endTime ? `${time}–${nycTimeText(schedule.endTime)}` : time;
        const draft = nycCalendarDraft(event);
        const calendarLabel = quietCalendar ? '+ Calendar' : 'Add to calendar';
        const calendarName = quietCalendar ? 'Add to Google Calendar' : calendarLabel;
        return `<li class="nyc-upcoming-row"${offset === 0 && schedule.endTime ? ` data-nyc-ends="${esc(schedule.endTime)}"` : ''}>
          <a class="nyc-upcoming-link" href="${esc(schedule.url || entry.url)}" target="_blank" rel="noopener noreferrer">
            <span class="nyc-upcoming-when">${when}${hours ? ` · ${hours}` : ''}</span>
            <span class="nyc-upcoming-name">${esc(schedule.label || entry.name)}
              ${schedule.label && schedule.label !== entry.name ? `<small>${esc(entry.name)}</small>` : ''}
            </span>
          </a>
          ${draft ? `<a class="nyc-calendar-link" href="${esc(draft)}" target="_blank" rel="noopener noreferrer"
            aria-label="${calendarName} for ${esc(schedule.label || entry.name)}">${calendarLabel}</a>` : ''}
        </li>`;
      }).join('')}
    </ul>`;
}

function nycScheduleFields(schedule = {}) {
  const monthly = schedule.repeat === 'monthly';
  return `<fieldset class="nyc-schedule-rule">
    <legend>Schedule</legend>
    <label>Event name <input name="schedule-label" maxlength="120" value="${esc(schedule.label)}" placeholder="Uses the saved link’s name"></label>
    <label>Repeats <select name="schedule-repeat">
      <option value="weekly" ${monthly ? '' : 'selected'}>Weekly</option>
      <option value="monthly" ${monthly ? 'selected' : ''}>Monthly</option>
    </select></label>
    <label data-schedule-week ${monthly ? '' : 'hidden'}>Week of the month
      <select name="schedule-week">
        ${nycOrdinals.map((name, index) => `<option value="${index + 1}" ${schedule.week === index + 1 ? 'selected' : ''}>${name}</option>`).join('')}
      </select>
    </label>
    <fieldset class="nyc-checkboxes nyc-schedule-days">
      <legend>Days</legend>
      ${[1, 2, 3, 4, 5, 6, 0].map(index => `<label>
        <input type="checkbox" name="schedule-day" value="${index}" ${schedule.days?.includes(index) ? 'checked' : ''} aria-label="${nycWeekdays[index]}">
        ${nycWeekdays[index].slice(0, 3)}
      </label>`).join('')}
    </fieldset>
    <div class="nyc-schedule-pair">
      <label>Starts at <input type="time" name="schedule-time" value="${esc(schedule.time)}"></label>
      <label>Ends at <input type="time" name="schedule-end-time" value="${esc(schedule.endTime)}"></label>
    </div>
    <details class="nyc-schedule-options">
      <summary>Dates & event link</summary>
      <div class="nyc-schedule-pair">
        <label>From date <input type="date" name="schedule-since" value="${esc(schedule.since)}"></label>
        <label>Through date <input type="date" name="schedule-until" value="${esc(schedule.until)}"></label>
      </div>
      <label>Event link <input name="schedule-url" maxlength="2048" inputmode="url" value="${esc(schedule.url)}" placeholder="Uses the saved link"></label>
    </details>
    <button type="button" class="text-button nyc-delete" data-remove-schedule>Remove schedule</button>
  </fieldset>`;
}

function readNycSchedules(editor) {
  const schedules = [];
  for (const rule of editor.querySelectorAll('.nyc-schedule-rule')) {
    const value = key => rule.querySelector(`[name="schedule-${key}"]`).value.trim() || undefined;
    const rawUrl = value('url');
    const schedule = {
      repeat: value('repeat'),
      days: [...rule.querySelectorAll('[name="schedule-day"]:checked')].map(day => Number(day.value)),
      label: value('label'),
      time: value('time'),
      endTime: value('end-time'),
      since: value('since'),
      until: value('until'),
      url: rawUrl ? nycURL(rawUrl)?.href : undefined,
    };
    if (schedule.repeat === 'monthly') schedule.week = Number(value('week'));
    if (rawUrl && !schedule.url) return {error: 'Enter a valid event link.'};
    if (!schedule.days.length) return {error: 'Choose at least one day for each schedule.'};
    if (!validNycSchedule(schedule)) return {error: 'Check the schedule. End times and dates must follow their start.'};
    schedules.push(schedule);
  }
  return {schedules};
}

function wireNycScheduleEditor(editor) {
  const rules = editor.querySelector('[data-schedule-rules]');
  const add = editor.querySelector('[data-add-schedule]');
  add.addEventListener('click', () => {
    rules.insertAdjacentHTML('beforeend', nycScheduleFields());
    rules.lastElementChild.querySelector('input').focus();
  });
  rules.addEventListener('click', event => {
    const button = event.target.closest('[data-remove-schedule]');
    if (!button) return;
    button.closest('.nyc-schedule-rule').remove();
    add.focus();
  });
  rules.addEventListener('change', event => {
    if (event.target.name !== 'schedule-repeat') return;
    event.target.closest('.nyc-schedule-rule').querySelector('[data-schedule-week]').hidden = event.target.value !== 'monthly';
  });
}
