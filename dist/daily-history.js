const defaultDailyInputs = [
  {id: 'spanish-speaking', name: 'Spanish speaking', unit: 'minutes', type: 'number'},
  {id: 'voice-work', name: 'Voice work', unit: '', type: 'check'},
];
const dailyHistoryDialog = document.querySelector('#daily-history-dialog');
let historyDate;

function validDailyData(history, inputs) {
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const action = item => item && ['id', 'text', 'area'].every(key => typeof item[key] === 'string');
  if (inputs !== undefined && (!Array.isArray(inputs) ||
      !inputs.every(item => item && ['id', 'name', 'unit'].every(key => typeof item[key] === 'string') &&
        ['number', 'check'].includes(item.type) && (item.hidden === undefined || typeof item.hidden === 'boolean')) ||
      new Set(inputs.map(item => item.id)).size !== inputs.length)) return false;
  return history === undefined || (record(history) && Object.entries(history).every(([date, entry]) =>
    nycValidDate(date) && record(entry) && Array.isArray(entry.routines) && entry.routines.every(action) &&
    Array.isArray(entry.tasks) && entry.tasks.every(action) && record(entry.inputs) &&
    Object.values(entry.inputs).every(value => typeof value === 'boolean' || Number.isFinite(value)) &&
    (entry.note === undefined || typeof entry.note === 'string') &&
    (entry.plan === undefined || validTodayPlan(entry.plan)) &&
    (entry.focus === undefined || (typeof entry.focus?.text === 'string' &&
      ['pending', 'done', 'short'].includes(entry.focus.status)))));
}

function dailyEntry(date, data = state) {
  data.dayHistory ??= {};
  return data.dayHistory[date] ??= {routines: [], tasks: [], inputs: {}};
}

function taskLogId(type, areaId, cardId, itemId) {
  return JSON.stringify([type, areaId, cardId, itemId]);
}

function rememberCompletion(type, areaId, cardId, item, done, date = day()) {
  const entry = dailyEntry(date);
  const list = type === 'routine' ? entry.routines : entry.tasks;
  const id = actionHistoryId(item, type, areaId, cardId);
  const index = list.findIndex(logged => logged.id === id);
  if (!done) {
    if (index >= 0) list.splice(index, 1);
    return;
  }
  if (index >= 0) return;
  const personName = type === PERSON_TASK_TYPE ? personReminderList(cardId)?.name : undefined;
  const standaloneName = areaId === DAILY_ROUTINES_ID ? state.daily.cards.find(card => card.id === cardId)?.title : undefined;
  const area = personName ?? standaloneName ?? (areaId === PINBOARD_ROUTE ? 'Pinboard' : areaId === PROFILE_ROUTE ? 'Profile' : areaId === DASHBOARD_PORTAL_ID ? 'Dashboard' :
    portalById(areaId)?.name ?? (type === 'priorities' ? 'Other priorities' : 'Next actions'));
  list.push({id, text: item.text, area});
}

function setTaskDone(type, areaId, cardId, item, done, date = actionDate(type, areaId, cardId)) {
  if (!actionOccurs(item, type, date)) return false;
  if (type === 'routine' && item.readingRotation && done && !actionDone(item, type, areaId, cardId, date)) {
    completeRoutineReading(item, date);
  }
  const once = actionRepeat(item, type) === 'once';
  if (once) item.done = done;
  else if (type !== 'routine') item.taskKey ??= uid();
  if (type === 'routine') {
    const ids = state.completions[date] ?? [];
    if (done && !once) state.completions[date] = [...new Set([...ids, item.id])];
    if (!done && ids.includes(item.id)) state.completions[date] = ids.filter(id => id !== item.id);
  }
  rememberCompletion(type, areaId, cardId, item, done, date);
  snapshotTodayTask(item, type, areaId, cardId, date);
  return true;
}

function routineHistory(date, saved) {
  const ids = new Set(state.completions[date] ?? []);
  const entries = new Map(saved.map(item => [item.id, item]));
  for (const portal of [state.profile, state.daily, ...state.areas]) {
    for (const card of portal.cards.filter(item => item.type === 'routine')) {
      for (const item of portalCardItems(portal, card)) {
        if (ids.has(item.id) && !entries.has(item.id)) {
          entries.set(item.id, {...item, area: portal === state.daily ? portalCardLabel(card) : portal.name ?? 'Profile'});
        }
      }
    }
  }
  return [...entries.values()];
}

function historyActionList(title, items) {
  if (!items.length) return '';
  const bySource = new Map();
  for (const item of items) {
    if (!bySource.has(item.area)) bySource.set(item.area, []);
    bySource.get(item.area).push(item);
  }
  return `<section class="history-section history-completions">
    <h4>${title} <span class="history-count">${items.length}</span></h4>
    ${Array.from(bySource, ([source, entries]) => `<div class="history-source">
      ${source ? `<h5>${esc(source)}</h5>` : ''}
      <ul class="history-completed-list">
        ${entries.map(item => `<li><span aria-hidden="true">✓</span><span>${esc(item.text)}</span></li>`).join('')}
      </ul>
    </div>`).join('')}
  </section>`;
}

const historyCalendarDate = date => new Date(date + 'T12:00:00Z');
function formatHistoryDate(date, options) {
  return historyCalendarDate(date).toLocaleDateString('en-US', {...options, timeZone: 'UTC'});
}

function renderHistoryStatus(status) {
  return `<small class="history-status" data-status="${status}">${{pending: 'Open', done: 'Done', short: 'Short version done'}[status]}</small>`;
}

function historyHasEntry(date) {
  const entry = state.dayHistory?.[date];
  const plan = entry?.plan;
  return Boolean(state.completions[date]?.length || entry?.routines.length || entry?.tasks.length ||
    Object.keys(entry?.inputs ?? {}).length || entry?.note?.trim() || entry?.focus?.text ||
    plan?.intention.trim() || plan?.priorities.length);
}

function renderHistoryCalendar(today) {
  const weekday = historyCalendarDate(historyDate).getUTCDay();
  const weekStart = localDateOffset(historyDate, -((weekday + 6) % 7));
  const weekEnd = localDateOffset(weekStart, 6);
  const weekRange = new Intl.DateTimeFormat('en-US', {month: 'short', day: 'numeric', timeZone: 'UTC'})
    .formatRange(historyCalendarDate(weekStart), historyCalendarDate(weekEnd));
  return `<div class="history-calendar">
    <div class="history-calendar-links">
      <span class="history-week-range">${esc(weekRange)}</span>
      ${historyDate !== today ? '<button type="button" class="text-button" data-history-today>Back to today</button>' : ''}
      <details class="history-jump"><summary>Jump to date</summary>
        <input type="date" aria-label="Jump to date" data-history-date value="${historyDate}" max="${today}">
      </details>
    </div>
    <div class="history-week-nav">
      <button type="button" class="portal-icon-button" data-history-week="-1" aria-label="Previous week">‹</button>
      <div class="history-week" aria-label="Days of the week">${Array.from({length: 7}, (_, index) => {
        const date = localDateOffset(weekStart, index);
        const logged = historyHasEntry(date);
        const label = formatHistoryDate(date, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'});
        return `<button type="button" class="history-day" data-history-day="${date}"
          aria-label="${esc(label)}${logged ? ', has activity' : ''}" aria-pressed="${date === historyDate}"${date === today ? ' aria-current="date"' : ''}${date > today ? ' disabled' : ''}>
          <small>${formatHistoryDate(date, {weekday: 'short'})}</small><strong>${Number(date.slice(-2))}</strong>
          <span class="history-day-dot" aria-hidden="true"${logged ? '' : ' hidden'}></span>
        </button>`;
      }).join('')}</div>
      <button type="button" class="portal-icon-button" data-history-week="1" aria-label="Next week"${localDateOffset(weekStart, 7) > today ? ' disabled' : ''}>›</button>
    </div>
  </div>`;
}

function renderHistoryMetrics(entry, inputs, isToday, manageOpen) {
  const logged = entry?.inputs ?? {};
  const visible = inputs.filter(metric => !metric.hidden || Object.hasOwn(logged, metric.id));
  const rows = visible.map(metric => {
    const id = esc(metric.id);
    const name = `<span>${esc(metric.name)}${metric.unit ? ` <small>${esc(metric.unit)}</small>` : ''}</span>`;
    const value = Object.hasOwn(logged, metric.id) ? logged[metric.id] : undefined;
    if (metric.hidden) {
      return `<div class="history-input">${name}<span>${typeof value === 'boolean' ? (value ? 'Yes' : 'No') : esc(value)}</span></div>`;
    }
    if (metric.type === 'number') {
      return `<label class="history-input">${name}<input type="number" step="any" data-history-input="${id}"
        value="${esc(value)}" placeholder="—"></label>`;
    }
    return `<div class="history-input">${name}<div class="history-options" role="group" aria-label="${esc(metric.name)}">
      ${[['', '—', 'Clear'], ['yes', 'Yes', 'Yes'], ['no', 'No', 'No']].map(([key, label, accessibleLabel]) => {
        const selected = key === '' ? typeof value !== 'boolean' : value === (key === 'yes');
        return `<button type="button" data-history-choice="${id}" data-history-value="${key}"
          aria-label="${accessibleLabel} · ${esc(metric.name)}" aria-pressed="${selected}">${label}</button>`;
      }).join('')}
    </div></div>`;
  }).join('');
  return `<section class="history-log" aria-labelledby="history-log-title">
    <h3 id="history-log-title">Daily log</h3>
    <textarea class="history-note portal-note" rows="2" aria-label="Note for this day"
      data-history-note="${historyDate}" placeholder="Anything you want to remember?">
${esc(entry?.note)}</textarea>
    ${rows}
    ${isToday ? `<div class="history-log-actions">
      <details class="history-add-input"><summary><span aria-hidden="true">+</span> Add input</summary>
        <form data-add-history-input>
          ${field('Name', 'metricName')}
          <label>Type<select name="metricType"><option value="number">Number</option><option value="check">Yes or no</option></select></label>
          ${optionalField('Unit', 'metricUnit')}
          <button type="submit" class="primary">Add input</button>
        </form>
      </details>
      ${inputs.length ? `<details class="history-manage"${manageOpen ? ' open' : ''}><summary>Manage inputs</summary>
        ${inputs.map(metric => `<label><input type="checkbox" data-history-visibility="${esc(metric.id)}"
          ${metric.hidden ? '' : 'checked'}> ${esc(metric.name)}</label>`).join('')}
      </details>` : ''}
    </div>` : ''}
  </section>`;
}

function weeklyFocusEntries(today) {
  const lists = taskLists(state);
  const current = todayPlan(today);
  const seen = new Set();
  const entries = [];
  for (let ago = 1; ago <= 7; ago++) {
    const date = localDateOffset(today, -ago);
    for (const priority of todayPlan(date)?.priorities ?? []) {
      const {source} = priority;
      const linked = resolveTodayTask(source, lists);
      const origin = priority.carriedFrom ?? {date, id: priority.id};
      const key = linked?.task ?? (source
        ? JSON.stringify([source.taskKey, source.type, source.area, source.card, source.id])
        : JSON.stringify([origin.date, origin.id]));
      if (seen.has(key)) continue;
      seen.add(key);
      if (priority.status !== 'pending') continue;
      if (linked) {
        const {task, list} = linked;
        const recordedDate = source.occurrence ?? date;
        if (actionDone(task, list.type, list.areaId, list.cardId, recordedDate)) continue;
      }
      const active = source ? Boolean(todayPriorityFor(source, current)) :
        Boolean(current?.priorities.some(item => item.carriedFrom?.date === origin.date && item.carriedFrom?.id === origin.id));
      entries.push({date, priority, origin, linked, active, available: !source || canAddTodayTask(linked)});
    }
  }
  return entries;
}

function renderWeeklyFocusReview(today, open) {
  const entries = weeklyFocusEntries(today);
  return `<details class="history-week-review"${open ? ' open' : ''}>
    <summary>Weekly Focus Review${entries.length ? ` <small>${entries.length}</small>` : ''}</summary>
    ${entries.length ? `<ul class="history-actions">
      ${entries.map(({date, priority, linked, active, available}) => {
        const text = linked?.task.text ?? priority.text;
        const source = linked?.list.name ?? priority.area;
        const record = `data-history-plan-date="${date}"`;
        return `<li>
          <div class="history-review-item">
            ${linked ? `<button type="button" class="history-task-link" data-history-task="${esc(priority.id)}" ${record}
              aria-label="Open task: ${esc(text)}">${esc(text)}</button>` : `<span>${esc(text)}</span>`}
            <small>${esc([formatHistoryDate(date, {weekday: 'short', month: 'short', day: 'numeric'}), source].filter(Boolean).join(' · '))}</small>
          </div>
          ${active ? '<small class="history-review-status">In Focus</small>' : available
            ? `<button type="button" class="text-button history-review-add" data-history-carry="${esc(priority.id)}" ${record}
              aria-label="Add to Today’s Focus: ${esc(text)}">+ Focus</button>`
            : `<small class="history-review-status">${linked ? 'Another day' : 'History only'}</small>`}
        </li>`;
      }).join('')}
    </ul>` : '<p class="empty">No unfinished Focus priorities from the past seven days.</p>'}
  </details>`;
}

function carryWeeklyFocus(date, id) {
  const entry = weeklyFocusEntries(day()).find(item => item.date === date && item.priority.id === id);
  if (!entry || entry.active || !entry.available) return false;
  if (entry.priority.source) return addTodayTask(entry.priority.source);
  getTodayPlan().priorities.push({...entry.priority, id: uid(), carriedFrom: entry.origin, shortDone: false});
  return true;
}

function renderDailyHistory(manageOpen = false) {
  const today = day();
  const entry = state.dayHistory?.[historyDate];
  const plan = renderTodayPlanHistory(entry?.plan, historyDate);
  const focus = entry?.plan ? null : entry?.focus;
  const activities = historyActionList('Routine steps', routineHistory(historyDate, entry?.routines ?? [])) +
    historyActionList('Completed tasks', entry?.tasks ?? []);
  const date = formatHistoryDate(historyDate, {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric'});
  const relative = historyDate === today ? 'Today' : historyDate === localDateOffset(today, -1) ? 'Yesterday' : '';
  const obsidian = state.preferences.obsidian;
  const noteURL = obsidian && obsidianNoteURL([obsidian.dailyFolder, historyDate + '.md'].filter(Boolean).join('/'), obsidian.vault);
  const review = historyDate === today
    ? renderWeeklyFocusReview(today, dailyHistoryDialog.querySelector('.history-week-review')?.open)
    : '';
  dailyHistoryDialog.querySelector('[data-history-content]').innerHTML = `
    ${renderHistoryCalendar(today)}
    <div class="history-day-heading">
      <div aria-live="polite">
        <h3>${relative || esc(date)}</h3>${relative ? `<p>${esc(date)}</p>` : ''}
      </div>
      ${noteURL ? `<a class="history-obsidian-link" href="${esc(noteURL)}">Obsidian note <span aria-hidden="true">↗</span></a>` : ''}
    </div>
    <div class="history-body">
      <section class="history-activity" aria-labelledby="history-activity-title">
        <h3 id="history-activity-title">Activity</h3>
        ${plan}
        ${focus ? `<section class="history-section history-plan"><h4>Focus</h4>
          <p class="history-legacy-focus"><span class="history-intention">${esc(focus.text)}</span>${renderHistoryStatus(focus.status)}</p>
        </section>` : ''}
        ${activities || (focus || plan ? '' : '<p class="history-empty">No completed steps or tasks for this day.</p>')}
      </section>
      ${renderHistoryMetrics(entry, state.dailyInputs, historyDate === today, manageOpen)}
    </div>
    ${review}`;
}

function updateHistoryDayMarker() {
  const button = dailyHistoryDialog.querySelector(`[data-history-day="${historyDate}"]`);
  if (!button) return;
  const logged = historyHasEntry(historyDate);
  button.querySelector('.history-day-dot').hidden = !logged;
  const label = button.getAttribute('aria-label').replace(/, has activity$/, '');
  button.setAttribute('aria-label', label + (logged ? ', has activity' : ''));
}

function selectHistoryDate(date, focusSelector) {
  if (!nycValidDate(date) || date > day()) return;
  historyDate = date;
  renderDailyHistory();
  const next = focusSelector && dailyHistoryDialog.querySelector(focusSelector);
  (next ?? dailyHistoryDialog.querySelector('[data-history-day][aria-pressed="true"]'))?.focus({preventScroll: true});
}

function openDailyHistory() {
  historyDate = day();
  renderDailyHistory();
  if (!dailyHistoryDialog.open) dailyHistoryDialog.showModal();
  dailyHistoryDialog.scrollTop = 0;
  dailyHistoryDialog.querySelector('[data-history-day][aria-pressed="true"]')?.focus({preventScroll: true});
}

function writeHistoryInput(date, id, value) {
  if (value === undefined) delete state.dayHistory?.[date]?.inputs[id];
  else Object.defineProperty(dailyEntry(date).inputs, id, {
    value, writable: true, configurable: true, enumerable: true,
  });
}

dailyHistoryDialog.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {historyDay, historyWeek, historyToday, historyChoice, historyValue, historyTask, historyPlanDate, historyCarry} = button.dataset;
  if (historyCarry !== undefined) {
    if (carryWeeklyFocus(historyPlanDate, historyCarry)) {
      save();
      render();
    }
    renderDailyHistory();
    dailyHistoryDialog.querySelector('.history-week-review > summary')?.focus({preventScroll: true});
    return;
  }
  if (historyTask !== undefined) {
    const priority = todayPlan(historyPlanDate ?? historyDate)?.priorities.find(item => item.id === historyTask);
    const linked = resolveTodayTask(priority?.source);
    if (linked) {
      dailyHistoryDialog.close();
      editTaskDate(linked.list.type, linked.list.areaId, linked.list.cardId, linked.task.id);
    } else renderDailyHistory();
    return;
  }
  if (historyDay) selectHistoryDate(historyDay);
  if (historyToday !== undefined) selectHistoryDate(day());
  if (historyWeek) {
    const next = localDateOffset(historyDate, Number(historyWeek) * 7);
    selectHistoryDate(next > day() ? day() : next, `[data-history-week="${historyWeek}"]:not(:disabled)`);
  }
  if (historyChoice !== undefined) {
    writeHistoryInput(historyDate, historyChoice, historyValue ? historyValue === 'yes' : undefined);
    save();
    updateHistoryDayMarker();
    for (const option of button.parentElement.querySelectorAll('button')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
  }
});

dailyHistoryDialog.addEventListener('input', event => {
  const input = event.target;
  const {historyInput, historyNote} = input.dataset;
  if (historyInput) {
    if (!input.validity.valid) return;
    const value = input.value ? input.valueAsNumber : undefined;
    if (value !== undefined && !Number.isFinite(value)) return;
    const date = historyDate;
    queueInlineEdit(JSON.stringify(['history-input', date, historyInput]), () => {
      writeHistoryInput(date, historyInput, value);
      return true;
    });
    updateHistoryDayMarker();
    return;
  }
  if (!historyNote) return;
  const {value} = input;
  queueInlineEdit(`history-note:${historyNote}`, () => {
    if (value.trim()) dailyEntry(historyNote).note = value;
    else if (state.dayHistory?.[historyNote]) delete state.dayHistory[historyNote].note;
    return true;
  });
  updateHistoryDayMarker();
});

dailyHistoryDialog.addEventListener('change', event => {
  const input = event.target;
  if (Object.hasOwn(input.dataset, 'historyDate')) {
    if (!nycValidDate(input.value) || input.value > day()) { input.value = historyDate; return; }
    selectHistoryDate(input.value);
  } else if (input.dataset.historyVisibility) {
    state.dailyInputs = state.dailyInputs.map(metric => metric.id === input.dataset.historyVisibility
      ? {...metric, hidden: !input.checked} : metric);
    save();
    const index = [...dailyHistoryDialog.querySelectorAll('[data-history-visibility]')].indexOf(input);
    renderDailyHistory(true);
    dailyHistoryDialog.querySelectorAll('[data-history-visibility]')[index]?.focus();
  }
});

dailyHistoryDialog.addEventListener('keydown', event => {
  if (event.key === 'Enter' && event.target.dataset.historyInput) event.target.blur();
});

dailyHistoryDialog.addEventListener('submit', event => {
  if (!event.target.matches('[data-add-history-input]')) return;
  event.preventDefault();
  const fields = event.target.elements;
  const name = fields.metricName.value.trim();
  if (!name) return;
  const type = fields.metricType.value;
  const id = uid();
  state.dailyInputs.push({
    id, name, type, unit: type === 'number' ? fields.metricUnit.value.trim() : '',
  });
  save();
  renderDailyHistory();
  dailyHistoryDialog.querySelector(`[data-history-input="${id}"], [data-history-choice="${id}"][data-history-value="yes"]`)?.focus();
});
