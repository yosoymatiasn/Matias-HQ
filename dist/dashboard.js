const dashboardColumns = window.matchMedia('(min-width: 1001px)');

function renderDashboardRoundup(now) {
  const saved = state.dashboard.upcoming;
  const config = saved ?? defaultUpcomingSettings(DASHBOARD_PORTAL_ID);
  const sections = renderUpcomingSections(config, {now, builtin: true, compact: !saved});
  if (!sections && !saved) return '';
  return `<section class="panel dashboard-roundup" ${cardGridItemAttributes('dashboard:upcoming', 'left')} aria-labelledby="dashboard-roundup-title">
    <div class="panel-head portal-card-head" data-reorder-handle><h2 id="dashboard-roundup-title">Coming up</h2>
      <button type="button" class="portal-icon-button card-options" id="dashboard-upcoming-settings"
        data-edit="dashboard-upcoming" aria-label="Coming up filters" aria-haspopup="dialog" title="Coming up filters">⋯</button>
    </div>
    ${sections || '<p class="empty">Nothing scheduled in this view.</p>'}
  </section>`;
}

function validRoutineTime(time) {
  return typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}

function validDashboardRoutine(settings) {
  if (settings === undefined) return true;
  return Boolean(settings && (['always', 'off'].includes(settings.mode) ||
    (settings.mode === 'window' && validRoutineTime(settings.start) && validRoutineTime(settings.end) &&
      settings.start !== settings.end)));
}

function migrateDashboardRoutineSchedules(data) {
  const migrating = data.routineCardSchedulesMigrated !== true;
  let changed = migrating;
  for (const area of data.areas) {
    const settings = area.dashboardRoutine ?? (migrating && area.id === 'morning' ? {mode: 'always'} : undefined);
    if (!settings) continue;
    const routines = area.cards.filter(card => card.type === 'routine');
    const first = routines[0];
    const wasInRoutines = typeof area.routinePortal === 'boolean' ? area.routinePortal : ['morning', 'evening'].includes(area.id);
    if (first && wasInRoutines && settings.mode !== 'off' &&
        !dashboardCardPin(area.id, first.id, data)) first.dashboardRoutine ??= settings;
    if (settings.mode === 'window') for (const card of routines) {
      // The old area schedule also set the reset time for its other routines.
      if (card.dashboardRoutine?.mode !== 'window') card.routineResetAt ??= settings.start;
    }
    delete area.dashboardRoutine;
    changed = true;
  }
  data.routineCardSchedulesMigrated = true;
  return changed;
}

function dashboardRoutineSettings(areaId, card) {
  return card.dashboardRoutine ?? {mode: dashboardCardPin(areaId, card.id) ? 'always' : 'off'};
}

function dashboardRoutineLabel(settings) {
  if (settings.mode === 'window') return `${settings.start}–${settings.end}`;
  return settings.mode === 'always' ? 'Always' : 'Hidden';
}

function dashboardRoutineVisible(settings, time) {
  if (settings.mode !== 'window') return settings.mode === 'always';
  const {start, end} = settings;
  return start < end ? time >= start && time < end : time >= start || time < end;
}

function dashboardRoutineTime(now) {
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function routineResetTime(card) {
  return card?.dashboardRoutine?.mode === 'window' ? card.dashboardRoutine.start : card?.routineResetAt;
}

function routineDate(portalId, cardId, now = new Date()) {
  const card = portalById(portalId)?.cards.find(item => item.id === cardId);
  const start = routineResetTime(card);
  const today = day(now);
  return start && dashboardRoutineTime(now) < start ? localDateOffset(today, -1) : today;
}

function routineDaySignature(now) {
  return JSON.stringify([[DAILY_ROUTINES_ID, state.daily], ...state.areas.map(area => [area.id, area])]
    .flatMap(([id, portal]) => portal.cards
    .filter(card => card.type === 'routine' && routineResetTime(card))
    .map(card => [id, card.id, routineDate(id, card.id, now)])));
}

function dashboardRoutineButton(areaId, card) {
  return `<button type="button" class="portal-icon-button" data-edit="dashboard-routine" data-id="${esc(areaId)}"
    data-card="${esc(card.id)}" aria-label="Dashboard schedule for ${esc(portalCardLabel(card))}"
    title="Dashboard schedule"><span aria-hidden="true">◷</span></button>`;
}

function editDashboardRoutine(areaId, cardId) {
  const source = {areaId, cardId};
  const card = dashboardPinSource(source)?.card;
  if (card?.type !== 'routine') return;
  const {mode, start, end} = dashboardRoutineSettings(areaId, card);
  const editor = portalEditor(`${portalCardLabel(card)} on Dashboard`, `
    <label>Show on Dashboard<select name="routineMode">
      ${[['always', 'Always'], ['window', 'During a time window'], ['off', 'Hidden']].map(([value, label]) =>
        `<option value="${value}"${mode === value ? ' selected' : ''}>${label}</option>`).join('')}
    </select></label>
    <fieldset class="routine-window"${mode === 'window' ? '' : ' hidden disabled'}>
      <legend>Daily window · local time</legend>
      <label>From<input name="routineStart" type="time" value="${esc(start)}" required></label>
      <label>Until<input name="routineEnd" type="time" value="${esc(end)}" required></label>
    </fieldset>`, fields => {
    const current = dashboardPinSource(source)?.card;
    if (current?.type !== 'routine') return false;
    const nextMode = fields.routineMode.value;
    const settings = nextMode === 'window'
      ? {mode: nextMode, start: fields.routineStart.value, end: fields.routineEnd.value}
      : {mode: nextMode};
    if (!validDashboardRoutine(settings)) {
      toast('Choose two different times for the routine window.');
      return false;
    }
    const previous = dashboardRoutineSettings(areaId, current);
    if (settings.mode === previous.mode && settings.start === previous.start && settings.end === previous.end) return;
    if (settings.mode !== 'off' && !current.dashboardRoutine && !dashboardCardPin(areaId, cardId)) {
      state.dashboard.cards.push({id: uid(), type: 'pinned', ...source});
    }
    current.dashboardRoutine = settings;
    delete current.routineResetAt;
  }, 'Save schedule');
  const windowFields = editor.querySelector('.routine-window');
  editor.querySelector('[name="routineMode"]').addEventListener('change', event => {
    windowFields.hidden = windowFields.disabled = event.target.value !== 'window';
  });
}

function dashboardRoutineAttributes(areaId, card, time) {
  const visible = dashboardRoutineVisible(dashboardRoutineSettings(areaId, card), time);
  return ` data-dashboard-routine="${esc(areaId)}" data-routine-card="${esc(card.id)}"${visible ? '' : ' hidden'}`;
}

function renderDashboardRoutines(time) {
  const routines = [[DAILY_ROUTINES_ID, state.daily], ...state.areas.map(area => [area.id, area])]
    .flatMap(([id, portal]) => portal.cards
    .filter(card => card.type === 'routine' && card.dashboardRoutine && card.dashboardRoutine.mode !== 'off' &&
      !dashboardCardPin(id, card.id))
    .map(card => ({id, portal, card})));
  return routines.map(({id, portal, card}) => {
    const daily = id === DAILY_ROUTINES_ID;
    const href = daily ? dailyRoutineURL(card.id) : portalTabURL(id, tabForCard(portal, card)?.id);
    return `<section class="panel"${portalCardTint(card)}${halfCardAttributes(card)}
      ${cardGridItemAttributes(dashboardRoutineGridId(id, card.id), 'right')}${dashboardRoutineAttributes(id, card, time)}>
      <div class="panel-head portal-card-head" data-reorder-handle>
        <div class="portal-card-heading">${portalCardTitle(card, id)}
          <a class="dashboard-card-origin" href="${href}" data-no-reorder>Open ${daily ? 'routine' : 'portal'} ↗</a>
        </div>
        ${dashboardRoutineButton(id, card)}
      </div>
      ${routineNoteMarkup(id, card)}${routineRows(id, card.id, portalCardItems(portal, card), 'Add a small step to make starting easier.')}
    </section>`;
  }).join('');
}

function refreshDashboardRoutineVisibility(now = new Date()) {
  const time = dashboardRoutineTime(now);
  let changed = false;
  for (const panel of document.querySelectorAll('[data-dashboard-routine]')) {
    const {dashboardRoutine: areaId, routineCard: cardId} = panel.dataset;
    const card = dashboardPinSource({areaId, cardId})?.card;
    const hidden = !card || !dashboardRoutineVisible(dashboardRoutineSettings(areaId, card), time);
    if (panel.hidden === hidden) continue;
    panel.hidden = hidden;
    changed = true;
  }
  if (changed) refreshPortalLayout();
}

function dashboardRoutineGridId(areaId, cardId) {
  return 'dashboard:routine:' + JSON.stringify([areaId, cardId]);
}

function dashboardGridCardId(id) {
  return 'dashboard:card:' + id;
}

function dashboardVisibilitySlots(previous, cards) {
  const visible = new Set(cards.map(card => card.id));
  const snapshot = gridSlotSnapshot(previous.cards, previous.placements, previous.slots);
  const known = new Set(snapshot.map(position => position.id));
  return [...snapshot.filter(position => visible.has(position.id)),
    ...snapshot.filter(position => !visible.has(position.id)),
    ...cards.filter(card => card.scheduled && !known.has(card.id)).map(card => ({
      id: card.id, row: 1, start: previous.columns === 4 && card.defaultColumn === 'right' ? 2 : 0,
    }))];
}

function dashboardPinSource(pin, data = state) {
  const area = pin.areaId === DAILY_ROUTINES_ID ? data.daily : data.areas.find(item => item.id === pin.areaId);
  const card = area?.cards?.find(item => item.id === pin.cardId);
  if (card) return {area, card, areaId: pin.areaId};
}

function dashboardCardPin(areaId, cardId, data = state) {
  return data.dashboard.cards.find(pin => pin.type === 'pinned' && pin.areaId === areaId && pin.cardId === cardId);
}

function pruneDashboardPins(data) {
  const cards = data.dashboard.cards;
  const remaining = cards.filter(entry => entry.type !== 'pinned' || dashboardPinSource(entry, data));
  if (remaining.length === cards.length) return false;
  for (const pin of cards.filter(entry => !remaining.includes(entry))) {
    removeCardGridSlot(data.dashboard, dashboardGridCardId(pin.id));
    removeCardGridSlot(data.dashboard, dashboardRoutineGridId(pin.areaId, pin.cardId));
  }
  data.dashboard.cards = remaining;
  return true;
}

function renderDashboardBoard(now) {
  const cards = state.dashboard.cards;
  const focus = focusPanel();
  const roundup = renderDashboardRoundup(now);
  const time = dashboardRoutineTime(now);
  const routines = renderDashboardRoutines(time);
  const cardMarkup = (entry, index) => {
    const source = entry.type === 'pinned' ? dashboardPinSource(entry) : undefined;
    if (entry.type === 'pinned' && !source) return '';
    const card = source?.card ?? entry;
    const scheduled = Boolean(source && card.type === 'routine');
    const id = scheduled ? dashboardRoutineGridId(source.areaId, card.id) : dashboardGridCardId(entry.id);
    const column = entry.dashboardColumn ?? (scheduled || index % 2 === 0 ? 'right' : 'left');
    return portalCardMarkup(source?.area ?? state.dashboard, source?.areaId ?? DASHBOARD_PORTAL_ID,
      card, source ? entry : undefined, time, {id, column});
  };
  const markup = cards.map(cardMarkup);
  // Scheduled pins share the same initial row priority as routines added directly.
  const scheduledPins = cards.flatMap((entry, index) =>
    entry.type === 'pinned' && dashboardPinSource(entry)?.card.type === 'routine' ? [index] : []);
  return `<div class="portal-grid dashboard-board" ${cardGridAttributes(DASHBOARD_PORTAL_ID)}>
    ${focus}${routines}${scheduledPins.map(index => markup[index]).join('')}${roundup}
    ${markup.filter((_, index) => !scheduledPins.includes(index)).join('')}
  </div>`;
}

function dashboardGreeting(now) {
  const hour = now.getHours();
  if (hour < 5) return 'Go to sleep, <strong>Matías.</strong>';
  const salutation = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return `${salutation}, Matías.`;
}

function refreshDashboardGreeting(now) {
  const heading = document.querySelector('[data-dashboard-greeting]');
  if (!heading) return;
  const greeting = dashboardGreeting(now);
  if (heading.innerHTML !== greeting) heading.innerHTML = greeting;
}

function renderDashboard() {
  const now = new Date();
  const starting = !state.areas.length && !state.dashboard.cards.length && !state.daily.cards.length;
  return `<section class="hero dashboard-hero">
    <div class="dashboard-greeting">
      <h1 data-dashboard-greeting>${dashboardGreeting(now)}</h1>
      <p class="dashboard-weather-note" data-weather-note hidden></p>
      ${starting ? '<button type="button" class="primary dashboard-start-area" data-edit="new-area" aria-haspopup="dialog">Create your first area</button>' : ''}
    </div>
  </section>
  ${renderDashboardBoard(now)}
  ${renderAddCardTile('new-card', 'Add card', 'dashboard-add-card')}`;
}

function moveDashboardCard(card, target) {
  const oldId = card.id;
  movePortalCard(card, state.dashboard, target);
  if (card.type === 'tasks') {
    const entry = state.dayHistory?.[day()];
    const logIds = new Map(card.items.map(({id}) => [
      taskLogId('area-task', DASHBOARD_PORTAL_ID, oldId, id), taskLogId('area-task', target.id, card.id, id),
    ]));
    for (const item of entry?.tasks ?? []) {
      if (!logIds.has(item.id)) continue;
      item.id = logIds.get(item.id);
      item.area = target.name;
    }
  }
  toast(`Moved to ${target.name}.`);
}
