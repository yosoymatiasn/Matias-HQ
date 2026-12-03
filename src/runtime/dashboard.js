import { comparisonRenderers } from '../compat/rendering-mode';
import { dashboardGreetingView } from '../domain/dashboard-greeting';
import { day, dialog, esc, state } from './app.js';
import { uid } from '../domain/id';
import { toast } from './browser-feedback.js';
import {
  cardGridAttributes,
  cardGridGripMarkup,
  cardGridItemAttributes,
  refreshPortalLayout,
  removeCardGridSlot,
} from './card-layout.js';
import { taskLogId } from './daily-history.js';
import {
  DASHBOARD_PORTAL_ID,
  finishLiveCardSettings,
  halfCardAttributes,
  liveCardEditor,
  movePortalCard,
  portalById,
  portalCardLabel,
  portalCardMarkup,
  portalCardTint,
  portalCardTitle,
  renderAddCardTile,
  sameCardSetting,
} from './portal-cards.js';
import { portalTabURL, tabForCard } from './portal-tabs.js';
import { routineBodyMarkup } from './routine-card.js';
import { localDateOffset } from './task-dates.js';
import { focusPanel } from './today-plan.js';
export function dashboardUpcomingHead() {
  return `<div class="panel-head portal-card-head"><h2>Coming up</h2>
    <button type="button" class="portal-icon-button card-options" id="dashboard-upcoming-settings"
      data-edit="dashboard-upcoming" aria-label="Coming up filters" aria-haspopup="dialog" title="Coming up filters">⋯</button>
  </div>`;
}
export function renderDashboardRoundup(now, hideFocused = false) {
  const card = {
    id: 'dashboard:upcoming',
    title: 'Coming up',
    type: 'upcoming',
    items: [],
    upcoming: state.dashboard.upcoming,
  };
  return portalCardMarkup(
    state.dashboard,
    DASHBOARD_PORTAL_ID,
    card,
    undefined,
    undefined,
    {
      id: card.id,
      column: 'left',
    },
    {
      now,
      hideFocused,
      fixedUpcoming: true,
      currentDailyOnly: true,
    },
  );
}
export function validRoutineTime(time) {
  return typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
}
export function validDashboardRoutine(settings) {
  if (settings === undefined) return true;
  return Boolean(
    settings &&
    (['always', 'off'].includes(settings.mode) ||
      (settings.mode === 'window' &&
        validRoutineTime(settings.start) &&
        validRoutineTime(settings.end) &&
        settings.start !== settings.end)),
  );
}
export function migrateDashboardRoutineSchedules(data) {
  const migrating = data.routineCardSchedulesMigrated !== true;
  let changed = migrating;
  for (const area of data.areas) {
    const settings =
      area.dashboardRoutine ??
      (migrating && area.id === 'morning'
        ? {
            mode: 'always',
          }
        : undefined);
    if (!settings) continue;
    const routines = area.cards.filter((card) => card.type === 'routine');
    const first = routines[0];
    const wasInRoutines =
      typeof area.routinePortal === 'boolean'
        ? area.routinePortal
        : ['morning', 'evening'].includes(area.id);
    if (
      first &&
      wasInRoutines &&
      settings.mode !== 'off' &&
      !dashboardCardPin(area.id, first.id, data)
    )
      first.dashboardRoutine ??= settings;
    if (settings.mode === 'window')
      for (const card of routines) {
        // The old area schedule also set the reset time for its other routines.
        if (card.dashboardRoutine?.mode !== 'window') card.routineResetAt ??= settings.start;
      }
    delete area.dashboardRoutine;
    changed = true;
  }
  data.routineCardSchedulesMigrated = true;
  return changed;
}
export function dashboardRoutineSettings(areaId, card) {
  return (
    card.dashboardRoutine ?? {
      mode: dashboardCardPin(areaId, card.id) ? 'always' : 'off',
    }
  );
}
export function dashboardRoutineLabel(settings) {
  if (settings.mode === 'window') return `${settings.start}–${settings.end}`;
  return settings.mode === 'always' ? 'Always' : 'Hidden';
}
export function dashboardRoutineVisible(settings, time) {
  if (settings.mode !== 'window') return settings.mode === 'always';
  const { start, end } = settings;
  return start < end ? time >= start && time < end : time >= start || time < end;
}
export function dashboardRoutineTime(now) {
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
export function routineResetTime(card) {
  return card?.dashboardRoutine?.mode === 'window'
    ? card.dashboardRoutine.start
    : card?.routineResetAt;
}
export function routineDate(portalId, cardId, now = new Date()) {
  const card = portalById(portalId)?.cards.find((item) => item.id === cardId);
  const start = routineResetTime(card);
  const today = day(now);
  return start && dashboardRoutineTime(now) < start ? localDateOffset(today, -1) : today;
}
export function routineDaySignature(now) {
  return JSON.stringify(
    state.areas.flatMap(({ id, cards }) =>
      cards
        .filter((card) => card.type === 'routine' && routineResetTime(card))
        .map((card) => [id, card.id, routineDate(id, card.id, now)]),
    ),
  );
}
export function dashboardRoutineButton(areaId, card) {
  return `<button type="button" class="portal-icon-button" data-edit="dashboard-routine" data-id="${esc(areaId)}"
    data-card="${esc(card.id)}" aria-label="Dashboard schedule for ${esc(portalCardLabel(card))}"
    title="Dashboard schedule"><span aria-hidden="true">◷</span></button>`;
}
export function dashboardRoutineFields(areaId, card) {
  const { mode, start, end } = dashboardRoutineSettings(areaId, card);
  return `
    <label>Show on Dashboard<select name="routineMode">
      ${[
        ['always', 'Always'],
        ['window', 'During a time window'],
        ['off', 'Hidden'],
      ]
        .map(
          ([value, label]) =>
            `<option value="${value}"${mode === value ? ' selected' : ''}>${label}</option>`,
        )
        .join('')}
    </select></label>
    <fieldset class="routine-window"${mode === 'window' ? '' : ' hidden disabled'}>
      <legend>Daily window · local time</legend>
      <label>From<input name="routineStart" type="time" value="${esc(start)}" required></label>
      <label>Until<input name="routineEnd" type="time" value="${esc(end)}" required></label>
      <p class="quiet-message routine-window-error" data-routine-window-error role="status"></p>
    </fieldset>`;
}

// Shared by the native schedule editor and React card settings.
export function applyDashboardRoutineSettings(source, next, apply) {
  if (!validDashboardRoutine(next)) return false;
  const current = dashboardPinSource(source)?.card;
  if (current?.type !== 'routine') return;
  if (sameCardSetting(dashboardRoutineSettings(source.areaId, current), next)) return;
  const needsPin =
    next.mode !== 'off' &&
    !current.dashboardRoutine &&
    !dashboardCardPin(source.areaId, source.cardId);
  apply(
    {
      dashboardRoutine: next,
      routineResetAt: undefined,
    },
    needsPin
      ? {
          id: uid(),
          type: 'pinned',
          ...source,
        }
      : undefined,
  );
  return true;
}
export function bindDashboardRoutineFields(editor, source, apply) {
  const windowFields = editor.querySelector('.routine-window');
  const status = editor.querySelector('[data-routine-window-error]');
  const update = () => {
    const fields = editor.closest('form').elements;
    const mode = fields.routineMode.value;
    windowFields.hidden = windowFields.disabled = mode !== 'window';
    const next =
      mode === 'window'
        ? {
            mode,
            start: fields.routineStart.value,
            end: fields.routineEnd.value,
          }
        : {
            mode,
          };
    if (!validDashboardRoutine(next)) {
      status.textContent = 'Choose two different times to apply this window.';
      return;
    }
    status.textContent = '';
    applyDashboardRoutineSettings(source, next, apply);
    const summary = editor.querySelector(
      '[data-routine-schedule] summary > .editor-disclosure-value',
    );
    if (summary) summary.textContent = dashboardRoutineLabel(next);
  };
  for (const name of ['routineMode', 'routineStart', 'routineEnd']) {
    editor.querySelector(`[name="${name}"]`).addEventListener('change', update);
  }
}
/** @type {typeof import('../compat/runtime-contracts').createRoutineScheduleSession} */
export function createRoutineScheduleSession(source, opener, renderer) {
  source = {
    areaId: source.areaId,
    cardId: source.cardId,
  };
  const restoreId = state.restoreId;
  let active = true;
  const current = () =>
    state.restoreId === restoreId ? dashboardPinSource(source)?.card : undefined;
  const card = current();
  if (card?.type !== 'routine') return null;
  const initial = Object.freeze({
    ...dashboardRoutineSettings(source.areaId, card),
  });
  const { editor, apply, isCurrent } = liveCardEditor(
    `${portalCardLabel(card)} on Dashboard`,
    '',
    current,
    {
      opener,
      pinSource: source,
    },
  );
  const session = {
    initial,
    change(next) {
      if (!active || !dialog.open || !isCurrent() || current()?.type !== 'routine') return '';
      if (!validDashboardRoutine(next)) return 'Choose two different times to apply this window.';
      applyDashboardRoutineSettings(source, structuredClone(next), apply);
      return '';
    },
    close() {
      if (!active || !isCurrent()) return;
      dialog.close();
      finishLiveCardSettings?.();
    },
    invalidate() {
      active = false;
    },
  };
  renderer.mount(editor, session);
  return session;
}
export function editDashboardRoutine(areaId, cardId, opener) {
  if (
    window.hqBridge?.tryRoutineSchedule(
      {
        areaId,
        cardId,
      },
      opener,
    )
  )
    return;
  if (!comparisonRenderers) return;
  const source = {
    areaId,
    cardId,
  };
  const current = () => dashboardPinSource(source)?.card;
  const card = current();
  if (card?.type !== 'routine') return;
  const { editor, apply } = liveCardEditor(
    `${portalCardLabel(card)} on Dashboard`,
    dashboardRoutineFields(areaId, card),
    current,
    {
      opener,
      pinSource: source,
    },
  );
  bindDashboardRoutineFields(editor, source, apply);
}
export function dashboardRoutineAttributes(areaId, card, time) {
  const visible = dashboardRoutineVisible(dashboardRoutineSettings(areaId, card), time);
  return ` data-dashboard-routine="${esc(areaId)}" data-routine-card="${esc(card.id)}"${visible ? '' : ' hidden'}`;
}
export function renderDashboardRoutines(time) {
  const routines = state.areas.flatMap((portal) =>
    portal.cards
      .filter(
        (card) =>
          card.type === 'routine' &&
          card.dashboardRoutine &&
          card.dashboardRoutine.mode !== 'off' &&
          !dashboardCardPin(portal.id, card.id),
      )
      .map((card) => ({
        portal,
        card,
      })),
  );
  return routines
    .map(({ portal, card }) => {
      const { id } = portal;
      const href = portalTabURL(id, tabForCard(portal, card)?.id);
      return `<section class="panel"${portalCardTint(card)}${halfCardAttributes(card)}
      ${cardGridItemAttributes(dashboardRoutineGridId(id, card.id), 'right')}${dashboardRoutineAttributes(id, card, time)}>
      ${cardGridGripMarkup()}
      <div class="panel-head portal-card-head" data-react-header data-owner="${esc(id)}" data-card="${esc(card.id)}" data-header-variant="scheduled-routine">
        <div class="portal-card-heading">${portalCardTitle(card, id)}
          <a class="dashboard-card-origin" href="${href}" data-no-reorder>${esc(portal.name)} <span aria-hidden="true">›</span></a>
        </div>
        ${dashboardRoutineButton(id, card)}
      </div>
      ${routineBodyMarkup(id, card, true)}
    </section>`;
    })
    .join('');
}
export function refreshDashboardRoutineVisibility(now = new Date()) {
  const time = dashboardRoutineTime(now);
  let changed = false;
  for (const panel of document.querySelectorAll('[data-dashboard-routine]')) {
    const { dashboardRoutine: areaId, routineCard: cardId } = panel.dataset;
    const card = dashboardPinSource({
      areaId,
      cardId,
    })?.card;
    const hidden = !card || !dashboardRoutineVisible(dashboardRoutineSettings(areaId, card), time);
    if (panel.hidden === hidden) continue;
    panel.hidden = hidden;
    changed = true;
  }
  if (changed) refreshPortalLayout();
}
export function dashboardRoutineGridId(areaId, cardId) {
  return 'dashboard:routine:' + JSON.stringify([areaId, cardId]);
}
export function dashboardGridCardId(id) {
  return 'dashboard:card:' + id;
}
export function dashboardPinSource(pin, data = state) {
  const area = data.areas.find((item) => item.id === pin.areaId);
  const card = area?.cards?.find((item) => item.id === pin.cardId);
  if (card)
    return {
      area,
      card,
      areaId: pin.areaId,
    };
}
export function dashboardCardPin(areaId, cardId, data = state) {
  return data.dashboard.cards.find(
    (pin) => pin.type === 'pinned' && pin.areaId === areaId && pin.cardId === cardId,
  );
}
export function pruneDashboardPins(data) {
  const cards = data.dashboard.cards;
  const remaining = cards.filter(
    (entry) => entry.type !== 'pinned' || dashboardPinSource(entry, data),
  );
  if (remaining.length === cards.length) return false;
  for (const pin of cards.filter((entry) => !remaining.includes(entry))) {
    removeCardGridSlot(data.dashboard, dashboardGridCardId(pin.id));
    removeCardGridSlot(data.dashboard, dashboardRoutineGridId(pin.areaId, pin.cardId));
  }
  data.dashboard.cards = remaining;
  return true;
}
export function renderDashboardBoard(now) {
  const cards = state.dashboard.cards;
  const focus = focusPanel();
  const upcomingContext = {
    now,
    hideFocused: Boolean(focus),
  };
  const roundup = renderDashboardRoundup(now, upcomingContext.hideFocused);
  const time = dashboardRoutineTime(now);
  const routines = renderDashboardRoutines(time);
  const cardMarkup = (entry, index) => {
    const source = entry.type === 'pinned' ? dashboardPinSource(entry) : undefined;
    if (entry.type === 'pinned' && !source) return '';
    const card = source?.card ?? entry;
    const scheduled = Boolean(source && card.type === 'routine');
    const id = scheduled
      ? dashboardRoutineGridId(source.areaId, card.id)
      : dashboardGridCardId(entry.id);
    const column = entry.dashboardColumn ?? (scheduled || index % 2 === 0 ? 'right' : 'left');
    return portalCardMarkup(
      source?.area ?? state.dashboard,
      source?.areaId ?? DASHBOARD_PORTAL_ID,
      card,
      source ? entry : undefined,
      time,
      {
        id,
        column,
      },
      upcomingContext,
    );
  };
  const markup = cards.map(cardMarkup);
  // Scheduled pins share the same initial row priority as routines added directly.
  const scheduledPins = cards.flatMap((entry, index) =>
    entry.type === 'pinned' && dashboardPinSource(entry)?.card.type === 'routine' ? [index] : [],
  );
  return `<div class="portal-grid dashboard-board" ${cardGridAttributes(DASHBOARD_PORTAL_ID)}>
    ${focus}${routines}${scheduledPins.map((index) => markup[index]).join('')}${roundup}
    ${markup.filter((_, index) => !scheduledPins.includes(index)).join('')}
  </div>`;
}
export function dashboardGreeting(now) {
  const greeting = dashboardGreetingView(now);
  return greeting.lead + (greeting.emphasizeName ? '<strong>Matías.</strong>' : 'Matías.');
}
export function refreshDashboardGreeting(now) {
  const heading = document.querySelector('[data-dashboard-greeting]');
  if (!heading) return;
  if (window.hqBridge?.updateDashboardHero(heading, { greeting: dashboardGreetingView(now) }))
    return;
  const greeting = dashboardGreeting(now);
  if (heading.innerHTML !== greeting) heading.innerHTML = greeting;
}
export function renderDashboard() {
  const now = new Date();
  const starting = !state.areas.length && !state.dashboard.cards.length;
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
export function moveDashboardCard(card, target) {
  const oldId = card.id;
  movePortalCard(card, state.dashboard, target);
  if (card.type === 'tasks') {
    const entry = state.dayHistory?.[day()];
    const logIds = new Map(
      card.items.map(({ id }) => [
        taskLogId('area-task', DASHBOARD_PORTAL_ID, oldId, id),
        taskLogId('area-task', target.id, card.id, id),
      ]),
    );
    for (const item of entry?.tasks ?? []) {
      if (!logIds.has(item.id)) continue;
      item.id = logIds.get(item.id);
      item.area = target.name;
    }
  }
  toast(`Moved to ${target.name}.`);
}
