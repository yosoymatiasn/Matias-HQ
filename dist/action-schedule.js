const actionWeekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const actionRepeatModes = {once: 'One time', daily: 'Every day', weekly: 'Selected days'};

function validActionSchedule(schedule) {
  return schedule === undefined || (schedule && typeof schedule.repeat === 'string' &&
    Object.hasOwn(actionRepeatModes, schedule.repeat) &&
    (schedule.repeat === 'weekly'
      ? Array.isArray(schedule.days) && schedule.days.length > 0 && schedule.days.length <= 7 &&
        schedule.days.every(day => Number.isInteger(day) && day >= 0 && day <= 6) &&
        new Set(schedule.days).size === schedule.days.length
      : schedule.days === undefined));
}

function actionRepeat(item, type) {
  return item.schedule?.repeat ?? (type === 'routine' ? 'daily' : 'once');
}

function actionDate(type, area, card, now = new Date()) {
  return type === 'routine' ? routineDate(area, card, now) : day(now);
}

function actionOccurs(item, type, date) {
  return actionRepeat(item, type) !== 'weekly' ||
    item.schedule.days.includes(new Date(date + 'T12:00:00Z').getUTCDay());
}

function actionHistoryId(item, type, area, card) {
  if (type === 'routine') return item.id;
  return item.taskKey && actionRepeat(item, type) !== 'once'
    ? 'repeat:' + item.taskKey : taskLogId(type, area, card, item.id);
}

function actionDone(item, type, area, card, date = actionDate(type, area, card)) {
  if (actionRepeat(item, type) === 'once') return Boolean(item.done);
  if (!actionOccurs(item, type, date)) return false;
  if (type === 'routine') return checked(item.id, date);
  return Boolean(state.dayHistory?.[date]?.tasks.some(entry => entry.id === actionHistoryId(item, type, area, card)));
}

function nextActionDate(item, type, area, card, from) {
  if (actionRepeat(item, type) === 'once') return actionDone(item, type, area, card) ? undefined : item.dueDate;
  for (let offset = 0; offset <= 7; offset++) {
    const date = localDateOffset(from, offset);
    if (actionOccurs(item, type, date) && !actionDone(item, type, area, card, date)) return date;
  }
}

function actionScheduleField(item, type) {
  const repeat = actionRepeat(item, type);
  const summary = repeat === 'weekly' ? [1, 2, 3, 4, 5, 6, 0]
    .filter(day => item.schedule.days.includes(day)).map(day => actionWeekdays[day]).join(', ')
    : repeat === 'daily' ? 'Every day'
      : item.dueDate ? 'Due ' + shortTaskDate(item.dueDate) : type === 'routine' ? 'One time' : '';
  return editorDisclosure('Schedule', `<fieldset class="action-schedule">
    <legend class="visually-hidden">Schedule</legend>
    <label>Repeat<select name="actionRepeat">
      ${Object.entries(actionRepeatModes).map(([mode, label]) => `<option value="${mode}"${mode === repeat ? ' selected' : ''}>${label}</option>`).join('')}
    </select></label>
    <label class="action-due-field">Due date<input type="date" name="dueDate" value="${esc(item.dueDate)}"></label>
    <fieldset class="action-weekdays"><legend>Days of the week</legend>
      ${[1, 2, 3, 4, 5, 6, 0].map(day => `<label><input type="checkbox" name="actionDay${day}"${item.schedule?.days?.includes(day) ? ' checked' : ''}>
        ${actionWeekdays[day]}</label>`).join('')}
    </fieldset>
    <p class="action-schedule-error" data-action-schedule-error role="alert"></p>
  </fieldset>`, summary);
}

function readActionSchedule(fields) {
  const repeat = fields.actionRepeat.value;
  const schedule = repeat === 'weekly'
    ? {repeat, days: actionWeekdays.flatMap((_, day) => fields[`actionDay${day}`].checked ? [day] : [])}
    : {repeat};
  const dueDate = fields.dueDate.value;
  if (!validActionSchedule(schedule) || (dueDate && !nycValidDate(dueDate))) return;
  return {schedule, dueDate};
}

function updateActionSchedule(item, type, area, card, {schedule, dueDate}) {
  const date = actionDate(type, area, card);
  const oldMode = actionRepeat(item, type);
  const oldId = actionHistoryId(item, type, area, card);
  const done = actionDone(item, type, area, card, date);
  const entry = state.dayHistory?.[date];
  const logged = (type === 'routine' ? entry?.routines : entry?.tasks)?.find(record => record.id === oldId);
  if (type !== 'routine' && schedule.repeat !== 'once') item.taskKey ??= uid();
  if (schedule.repeat === (type === 'routine' ? 'daily' : 'once')) delete item.schedule;
  else item.schedule = schedule;
  if (dueDate) item.dueDate = dueDate;
  else delete item.dueDate;
  if (oldMode !== 'once' && schedule.repeat === 'once') item.done = done || Boolean(logged);
  if (type === 'routine' && oldMode === 'once' && schedule.repeat !== 'once' && done && logged) {
    state.completions[date] = [...new Set([...(state.completions[date] ?? []), item.id])];
  }
  if (type !== 'routine' && logged) logged.id = actionHistoryId(item, type, area, card);
}

function actionTiming(item, type, today = day()) {
  const repeat = actionRepeat(item, type);
  if (repeat === 'once') return taskDueDate(item, today);
  if (type === 'routine' && !item.schedule) return '';
  const label = repeat === 'daily' ? 'Every day' : [1, 2, 3, 4, 5, 6, 0]
    .filter(day => item.schedule.days.includes(day)).map(day => actionWeekdays[day]).join(', ');
  return `<small class="action-repeat-label">${label}</small>`;
}
