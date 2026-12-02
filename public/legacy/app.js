const KEY = 'personal-hq-v1';
const uid = () => crypto.randomUUID();
const day = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const makeArea = (id, name, icon, description, routine = [], links = []) => ({
  id,
  name,
  icon,
  description,
  routine: routine.map((text) => ({ id: uid(), text })),
  tasks: [],
  links: links.map(([name, url]) => ({ id: uid(), name, url })),
  notes: '',
});
const portalStarters = {
  morning: {
    routine: ['Open the daily note and look at today’s calendar'],
    tasks: ['Pick a short reading or one puzzle for tomorrow morning'],
    links: [
      ['Google Calendar', 'https://calendar.google.com/'],
      ['Obsidian Daily Notes', 'https://help.obsidian.md/plugins/daily-notes'],
    ],
    notes:
      'On an early call or catering day: mate, check the calendar, pick one priority. Keep games for when there’s time.',
  },
  acting: {
    routine: ['Read one page aloud with a clear intention'],
    tasks: [
      'Record a short baseline for “To be, or not to be”',
      'Choose one headshot per casting profile and check that the résumé matches',
      'Pick one scene to bring to the next coaching session',
    ],
    links: [
      ['SAG-AFTRA Production Center', 'https://www.sagaftra.org/production-center'],
      ['SAG-AFTRA Foundation', 'https://sagaftra.foundation/'],
      [
        'Hamlet · Folger Shakespeare',
        'https://www.folger.edu/explore/shakespeares-works/hamlet/read/3/1/',
      ],
    ],
    notes:
      'Scene work: “guy on a bench enjoying the evening.” Give yourself something physical to do, let your attention go outward, and keep the voice alive.',
  },
  spanish: {
    routine: ['Contá en voz alta algo que te pasó hoy, usando el voseo'],
    tasks: [
      'Grabá un audio de un minuto sin guion',
      'Practicá “sonrisa” y “en realidad” en frases completas',
      'Leé una página de Borges y contala con tus palabras',
    ],
    links: [
      ['Cenital', 'https://cenital.com/'],
      ['Radio Nacional Argentina', 'https://www.radionacional.com.ar/'],
      ['Radio Ambulante', 'https://radioambulante.org/'],
    ],
    notes:
      'Escuchá un minuto, cerrá el audio y contá qué entendiste. Si te trabás, buscá otra manera de decirlo y seguí.',
  },
  health: {
    routine: ['Make time for a walk or a few minutes of mobility'],
    tasks: [
      'Pick the next Gowanus climbing session and one technique focus',
      'Choose two easy meals to cook on work days',
    ],
    links: [
      ['Movement Gowanus', 'https://movementgyms.com/gowanus/'],
      ['Prospect Park', 'https://www.prospectpark.org/'],
    ],
    notes:
      'For a climbing session, choose one focus: quiet feet, body position, or committing to the move. Write one useful cue in Obsidian afterward.',
  },
  finances: {
    routine: ['Capture any catering shift or payment that needs a follow-up'],
    tasks: [
      'Review the next two weeks of bills alongside expected shift income',
      'Reconcile the last week of spending in the budget sheet',
      'Check for any outstanding catering or production payments',
    ],
    links: [
      ['Google Sheets', 'https://sheets.google.com/'],
      ['Google Calendar', 'https://calendar.google.com/'],
      ['IRS Online Account', 'https://www.irs.gov/payments/online-account-for-individuals'],
      ['NY Tax Online Services', 'https://www.tax.ny.gov/online/'],
    ],
    notes:
      'Weekly review: confirmed shifts, money expected in, payments due, then what’s available to spend. Keep amounts in the budget sheet.',
  },
  learning: {
    routine: ['Read a few pages and jot down one question if it sticks'],
    tasks: [
      'Put one book on hold through Brooklyn Public Library',
      'Pick a history question and give it one focused reading session',
    ],
    links: [
      ['Libby', 'https://libbyapp.com/'],
      ['Brooklyn Public Library', 'https://www.bklynlibrary.org/'],
      ['NYT Sudoku', 'https://www.nytimes.com/puzzles/sudoku'],
    ],
    notes:
      'Possible threads: Borges, Shakespeare, or a stretch of history. Keep one book in progress and save the rest for later.',
  },
  relationships: {
    routine: ['Make space for a quick check-in with someone on your mind'],
    tasks: [
      'Send a voice note to family in Argentina',
      'Invite a friend to climb or take a Prospect Park walk',
    ],
    links: [
      ['WhatsApp Web', 'https://web.whatsapp.com/'],
      ['Brooklyn Botanic Garden', 'https://www.bbg.org/'],
      ['Prospect Park events', 'https://www.prospectpark.org/events/'],
    ],
    notes:
      'An easy invite: name the activity and offer a day. A climb, coffee, or a park loop is plenty.',
  },
  evening: {
    routine: ['Write one win in Obsidian'],
    tasks: ['Pick a wind-down cue that works after late catering shifts'],
    links: [
      ['Google Calendar', 'https://calendar.google.com/'],
      ['Obsidian Daily Notes', 'https://help.obsidian.md/plugins/daily-notes'],
    ],
    notes:
      'Late shift version: check tomorrow’s first commitment, write one win, and get ready for bed.',
  },
};

function linkKey(url) {
  const normalized = new URL(url);
  return (
    normalized.hostname.replace(/^www\./, '') +
    normalized.pathname.replace(/\/$/, '') +
    normalized.search
  );
}

function addPortalStarters(data) {
  for (const area of data.areas) {
    const starter = Object.hasOwn(portalStarters, area.id) ? portalStarters[area.id] : null;
    if (!starter) continue;
    for (const text of starter.routine) {
      if (!area.routine.some((item) => item.text.trim() === text))
        area.routine.push({ id: uid(), text });
    }
    for (const text of starter.tasks) {
      if (!area.tasks.some((item) => item.text.trim() === text))
        area.tasks.push({ id: uid(), text, done: false });
    }
    for (const [name, url] of starter.links) {
      if (!area.links.some((link) => linkKey(link.url) === linkKey(url)))
        area.links.push({ id: uid(), name, url });
    }
    if (!area.notes.trim()) area.notes = starter.notes;
  }
  data.portalStartersAdded = true;
  return data;
}

function emptyHqState(preferences) {
  return {
    version: 1,
    areas: [],
    areaGroups: defaultAreaGroups(),
    priorities: [],
    tasks: [],
    completions: {},
    dashboard: { cards: [] },
    profile: { cards: [], cardsArranged: true },
    pinboard: { cards: [] },
    nyc: [],
    nycCategories: [],
    dailyInputs: [],
    preferences: { ...preferences, obsidian: null },
    // An empty workspace uses the current schema without running legacy content migrations.
    portalStartersAdded: true,
    nycBookmarksAdded: true,
    nycSchedulesAdded: true,
    photoGalleriesSeparated: true,
    obsidianReferencesAdded: true,
    morningPagesAdded: true,
    routineCardSchedulesMigrated: true,
    routineAreasMigrated: true,
  };
}

function initializeHqState(data, preferences) {
  let changed = materializeHqDefaults(data, preferences);
  if (data.portalStartersAdded !== true) {
    addPortalStarters(data);
    changed = true;
  }
  if (data.nycBookmarksAdded !== true) {
    addNycBookmarks(data);
    changed = true;
  }
  if (data.nycSchedulesAdded !== true) {
    addNycSchedules(data);
    changed = true;
  }
  if (data.nycCategories === undefined) {
    addNycCategories(data);
    changed = true;
  }
  if (
    data.dashboard === undefined ||
    data.photoGalleriesSeparated !== true ||
    data.profile?.cardsArranged !== true ||
    data.obsidianReferencesAdded !== true ||
    data.areas.some(
      (area) => area.cards === undefined || (area.id === 'acting' && area.tabs === undefined),
    )
  ) {
    initializePortalCards(data);
    changed = true;
  }
  if (initializePeopleCards(data)) changed = true;
  if (initializePinboardCards(data)) changed = true;
  if (initializeMorningPages(data)) changed = true;
  if (migrateDashboardRoutineSchedules(data)) changed = true;
  if (migrateRoutineArea(data)) changed = true;
  if (migrateTaskShortcuts(data)) changed = true;
  if (migrateLegacyFocus(data)) changed = true;
  if (migrateFocusTaskKeys(data)) changed = true;
  if (migrateHqMedia(data)) changed = true;
  if (migrateProfileCards(data)) changed = true;
  if (migratePhotoCards(data)) changed = true;
  if (migrateLegacyNoteCards(data)) changed = true;
  if (initializeReadingRotations(data)) changed = true;
  if (migrateAreaGroups(data)) changed = true;
  if (pruneDashboardPins(data)) changed = true;
  if (data.profile.avatar && !profileAvatarPhoto(data.profile, data.profile.avatar, data)) {
    delete data.profile.avatar;
    changed = true;
  }
  return changed;
}

let state;
let storageOK = true;
let saveStartupUpdates = false;
const startupPreferences = readLegacyHqPreferences();
try {
  const saved = sandboxPreview ? null : localStorage.getItem(KEY);
  state = sandboxPreview
    ? sandboxFixture(startupPreferences)
    : saved
      ? JSON.parse(saved)
      : emptyHqState(startupPreferences);
  if (!valid(state)) throw Error('Invalid saved data');
  saveStartupUpdates = initializeHqState(state, startupPreferences);
} catch {
  state = emptyHqState(startupPreferences);
  storageOK = false;
  setTimeout(() => toast('Saved data could not be loaded. Import a backup if available.'), 200);
}
appearance = state.preferences.appearance;
applyAppearance(appearance);
function validFocus(focus) {
  return (
    focus == null ||
    (typeof focus.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(focus.date) &&
      ['text', 'cue', 'short'].every((key) => typeof focus[key] === 'string') &&
      ['pending', 'done', 'short'].includes(focus.status) &&
      (focus.source == null || validTodaySource(focus.source)))
  );
}
function valid(data) {
  if (
    !data ||
    data.version !== 1 ||
    (data.restoreId !== undefined && typeof data.restoreId !== 'string') ||
    (data.preferences !== undefined && !validHqPreferences(data.preferences)) ||
    !validHqMedia(data.media) ||
    !validDevNotes(data.dev) ||
    (data.nycLayout !== undefined &&
      (!data.nycLayout || !validCardGridSlots(data.nycLayout.slots))) ||
    !validPinboard(data.pinboard) ||
    !validDailyRoutines(data.daily)
  )
    return false;
  const { spanishReadingOffset, profile, areas, priorities, tasks, completions } = data;
  return (
    (spanishReadingOffset === undefined ||
      (Number.isSafeInteger(spanishReadingOffset) && spanishReadingOffset >= 0)) &&
    validDashboardPortal(data.dashboard) &&
    validLegacyShortcuts(data.shortcuts) &&
    validDailyData(data.dayHistory, data.dailyInputs) &&
    validFocus(data.focus) &&
    validNyc(data.nyc, data.nycCategories) &&
    validNyc(data.nycArchive, data.nycCategories) &&
    !(data.nycArchive ?? []).some((entry) => data.nyc?.some((active) => active.id === entry.id)) &&
    (profile === undefined ||
      (profile &&
        validProfileAvatar(profile.avatar) &&
        validPortalCards(profile.cards, true) &&
        (profile.areaId === undefined || typeof profile.areaId === 'string') &&
        (profile.dashboardGallery === undefined ||
          (typeof profile.dashboardGallery?.areaId === 'string' &&
            typeof profile.dashboardGallery.cardId === 'string')))) &&
    validAreaGroups(data.areaGroups) &&
    Array.isArray(areas) &&
    areas.every(
      (area) =>
        area &&
        ['id', 'name', 'icon', 'description', 'notes'].every(
          (key) => typeof area[key] === 'string',
        ) &&
        (area.groupId === undefined || typeof area.groupId === 'string') &&
        validPortalCards(area.cards) &&
        validCardGridSlots(area.slots) &&
        validPortalTabs(area.tabs) &&
        validPeople(area.people) &&
        validDashboardRoutine(area.dashboardRoutine) &&
        Array.isArray(area.routine) &&
        area.routine.every(validTaskItem) &&
        Array.isArray(area.tasks) &&
        area.tasks.every(validTaskItem) &&
        Array.isArray(area.links) &&
        area.links.every(
          (link) =>
            link &&
            typeof link.id === 'string' &&
            typeof link.name === 'string' &&
            safePortalLink(link.url) &&
            validLinkVisual(link.visual),
        ),
    ) &&
    validHqMediaReferences(data) &&
    Array.isArray(priorities) &&
    priorities.every(validTaskItem) &&
    Array.isArray(tasks) &&
    tasks.every(validTaskItem) &&
    completions &&
    typeof completions === 'object' &&
    !Array.isArray(completions) &&
    Object.values(completions).every(
      (ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string'),
    )
  );
}
function writeHqState(data) {
  if (sandboxPreview) return;
  localStorage.setItem(KEY, JSON.stringify(data));
}

function save() {
  pruneDashboardPins(state);
  if (state.profile.avatar && !profileAvatarPhoto(state.profile)) delete state.profile.avatar;
  try {
    writeHqState(state);
    cancelInlineEditSave();
    storageOK = true;
  } catch {
    storageOK = false;
    toast('Browser storage is unavailable. Export a backup to keep your changes.');
  }
  window.hqBridge?.notify();
}
const pendingInlineEdits = new Map();
let inlineEditTimer;

function cancelInlineEditSave() {
  clearTimeout(inlineEditTimer);
  pendingInlineEdits.clear();
}

function saveInlineEdits() {
  if (pendingInlineEdits.size) save();
}

function queueInlineEdit(key, apply) {
  if (!apply()) return;
  pendingInlineEdits.set(key, apply);
  clearTimeout(inlineEditTimer);
  inlineEditTimer = setTimeout(saveInlineEdits, 300);
  window.hqBridge?.notify();
}

function restorePendingInlineEdits() {
  for (const [key, apply] of pendingInlineEdits) {
    if (!apply()) pendingInlineEdits.delete(key);
  }
}

let pointerDown = false;
let emptyRoutineNote;

document.addEventListener(
  'pointerdown',
  (event) => {
    if (event.isPrimary) pointerDown = true;
    document.documentElement.setAttribute('data-pointer-focus', '');
  },
  { capture: true, passive: true },
);

function finishRoutineNotePointerInteraction(event) {
  if (event.isPrimary === false) return;
  pointerDown = false;
  if (!emptyRoutineNote) return;
  const field = emptyRoutineNote;
  emptyRoutineNote = undefined;
  // Let the click land before collapsing the field moves the controls below it.
  setTimeout(() => {
    if (document.activeElement !== field && !field.value.trim()) field.remove();
  }, 0);
}

document.addEventListener('pointerup', finishRoutineNotePointerInteraction, { capture: true });
document.addEventListener('pointercancel', finishRoutineNotePointerInteraction, { capture: true });
window.addEventListener('blur', finishRoutineNotePointerInteraction);
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Tab') document.documentElement.removeAttribute('data-pointer-focus');
  },
  { capture: true },
);

document.addEventListener('input', (event) => {
  const field = event.target;
  if (field.matches?.('.add[data-add] > input[name="text"]')) {
    field.form.querySelector('button[type="submit"]').hidden = !field.value.trim();
    return;
  }
  if (field.closest?.('[data-react-owned]')) return;
  const { inlineNote, card: cardId } = event.target.dataset;
  if (!inlineNote) return;
  const { value } = event.target;
  queueInlineEdit(JSON.stringify(['note', inlineNote, cardId]), () => {
    const owner = portalById(inlineNote);
    const card = owner?.cards.find((item) => item.id === cardId);
    if (!card || !['notes', 'routine'].includes(card.type)) return false;
    if (card.type === 'notes' && cardId === 'notes') owner.notes = value;
    else card.note = value;
    return true;
  });
});
document.addEventListener('focusout', (event) => {
  const field = event.target;
  if (field.matches?.('.routine-note[data-inline-note]') && !field.value.trim()) {
    saveInlineEdits();
    if (pointerDown) emptyRoutineNote = field;
    else field.remove();
  }
});
window.addEventListener('pagehide', () => {
  finishCardTitleEdit();
  finishTaskTextEdit();
  saveInlineEdits();
});

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function safeURL(s) {
  try {
    return ['http:', 'https:'].includes(new URL(s).protocol);
  } catch {
    return false;
  }
}
function confirmHqAction(message, action = 'Remove') {
  const modal = document.querySelector('#hq-confirm');
  if (modal.open) return Promise.resolve(false);
  const previousState = state;
  modal.querySelector('#hq-confirm-title').textContent = message;
  modal.querySelector('[data-confirm-action]').textContent = action;
  modal.returnValue = '';
  return new Promise((resolve) => {
    modal.addEventListener(
      'close',
      () => {
        const accepted = modal.returnValue === 'confirm';
        if (accepted && state !== previousState)
          toast('HQ changed in another tab. Please try again.');
        resolve(accepted && state === previousState);
      },
      { once: true },
    );
    modal.showModal();
  });
}
let toastTimer;
const pendingUndo = [];

function releaseDialogToast(closedDialog) {
  const container = document.querySelector('#toast');
  if (!closedDialog.open && container.parentElement === closedDialog)
    document.body.append(container);
}

function toast(message, undo) {
  const now = Date.now();
  while (pendingUndo.length && pendingUndo[0].expires <= now) pendingUndo.shift();
  if (undo) pendingUndo.push({ message, undo, expires: now + 10_000 });
  const notice = pendingUndo.at(-1);
  const container = document.querySelector('#toast');
  const action = document.querySelector('#toast-undo');
  const toastParent =
    document.querySelector('#editor[open]') ??
    (dailyHistoryDialog.open ? dailyHistoryDialog : document.body);
  if (container.parentElement && container.parentElement !== toastParent)
    toastParent.append(container);
  document.querySelector('#toast-message').textContent = notice?.message ?? message ?? '';
  action.hidden = !notice;
  action.onclick = notice
    ? () => {
        pendingUndo.pop();
        if (Date.now() < notice.expires) notice.undo();
        else toast();
      }
    : null;
  const show = Boolean(notice || message);
  container.classList.toggle('show', show);
  clearTimeout(toastTimer);
  if (show) toastTimer = setTimeout(() => toast(), notice ? notice.expires - now : 4500);
}

function restoreListPosition(items, item, index, previousId, nextId) {
  const before = items.findIndex((entry) => entry.id === nextId);
  const after = items.findIndex((entry) => entry.id === previousId);
  const position = before >= 0 ? before : after >= 0 ? after + 1 : Math.min(index, items.length);
  items.splice(position, 0, item);
}

function removeListItem(
  findItems,
  id,
  label,
  {
    onRemove,
    onRestore,
    refresh = render,
    removed = `${label} deleted.`,
    restored = `${label} restored.`,
  } = {},
) {
  const items = findItems();
  const index = items?.findIndex((item) => item.id === id) ?? -1;
  if (index < 0) return false;
  const restoreId = state.restoreId;
  const previousId = items[index - 1]?.id;
  const nextId = items[index + 1]?.id;
  const [item] = items.splice(index, 1);
  onRemove?.(item);
  save();
  refresh();
  toast(storageOK ? removed : 'Item removed here. Browser storage is unavailable.', () => {
    const destination = state.restoreId === restoreId && findItems();
    if (!destination) return toast('The original list is unavailable.');
    if (destination.some((entry) => entry.id === id))
      return toast('This item is already in the list.');
    restoreListPosition(destination, item, index, previousId, nextId);
    onRestore?.(item);
    save();
    refresh();
    if (storageOK) toast(restored);
  });
  return true;
}
function currentPortalId() {
  if (location.hash === PROFILE_ROUTE) return personalPhotoPortal()?.id ?? '';
  if (location.hash === PINBOARD_ROUTE) return location.hash;
  try {
    return decodeURIComponent(location.hash.slice(1).split('/')[0]);
  } catch {
    return '';
  }
}
function current() {
  return currentPerson() ?? portalById(currentPortalId());
}
function checked(id, date) {
  return (state.completions[date] ?? []).includes(id);
}
function draggableTaskRows(items, type, area, isDone, card = '', completed, transferable = false) {
  return `<div class="action-rows" data-reorder-group data-reorder-list="${type}" data-reorder-area="${esc(area)}" data-reorder-card="${esc(card)}"${completed === undefined ? '' : ` data-task-done-group="${completed}"`}${transferable ? ' data-reorder-task-transfer' : ''}>
    ${items.map((item) => row(item, isDone(item), type, area, card)).join('')}
  </div>`;
}

function taskCardRows(items, type, area, card, transferable = false) {
  const active = items.filter((item) => !actionDone(item, type, area, card));
  const completed = items.filter((item) => actionDone(item, type, area, card));
  const key = JSON.stringify(['completed', type, area, card]);
  return `${active.length ? draggableTaskRows(active, type, area, () => false, card, false, transferable) : ''}
    ${
      completed.length
        ? `<details class="completed-tasks" ${taskDetailsAttributes(key)}>
      <summary>Completed (${completed.length})</summary>
      ${draggableTaskRows(completed, type, area, () => true, card, true, transferable)}
    </details>`
        : ''
    }`;
}

function routineRows(portalId, cardId, steps, emptyMessage = '') {
  if (!steps.length) return emptyMessage ? `<p class="empty">${esc(emptyMessage)}</p>` : '';
  const date = routineDate(portalId, cardId);
  return draggableTaskRows(
    steps,
    'routine',
    portalId,
    (item) => actionDone(item, 'routine', portalId, cardId, date),
    cardId,
  );
}

function row(item, done, type, area = '', card = '', upcoming) {
  const attributes = `data-area="${esc(area)}" data-card="${esc(card)}" data-id="${esc(item.id)}"`;
  const actionToday = actionDate(type, area, card, upcoming?.now);
  const occurrence = upcoming?.date ?? actionToday;
  const repeats = actionRepeat(item, type) !== 'once';
  const available =
    upcoming && repeats ? occurrence === actionToday : actionOccurs(item, type, occurrence);
  const inline = upcoming || usesInlineTaskEdit(type);
  const displayToday =
    type === 'routine' && repeats && occurrence === actionToday ? actionToday : upcoming?.today;
  const timing = upcoming
    ? taskDueDate({ dueDate: occurrence }, displayToday)
    : actionTiming(item, type);
  const dateButton = !upcoming && inline && item.dueDate && !repeats;
  const music = musicTaskButton(item);
  const source = upcoming
    ? upcoming.href
      ? `<a href="${esc(upcoming.href)}">${esc(upcoming.name)}</a>`
      : `<span>${esc(upcoming.name)}</span>`
    : '';
  const tag = upcoming ? 'li' : 'div';
  return `<${tag} class="row ${done ? 'done' : ''}"${upcoming ? '' : ` data-reorder-item="${esc(item.id)}"`} ${taskRowAttributes(type, area, card, item.id)}${inline ? ' data-inline-task-row' : ''}>
    ${
      upcoming && !available
        ? ''
        : `<input aria-label="Complete ${esc(item.text)}"${upcoming ? '' : ` id="c-${esc(item.id)}"`} type="checkbox"
      data-toggle="${type}" ${attributes}${repeats ? ` data-action-date="${occurrence}"` : ''}${done ? ' checked' : ''}${available ? '' : ' disabled title="Scheduled for another day"'}>`
    }
    <div class="task-row-copy">${taskRowText(item, inline, type, Boolean(upcoming))}
      ${type === 'routine' && (!upcoming || available) ? routineReadingMarkup(item, area, card, occurrence) : ''}
      ${
        source || timing || music
          ? `<div class="task-row-meta">${source}${
              dateButton
                ? `<button type="button" class="task-date-trigger"
        data-task-date-trigger aria-haspopup="dialog" aria-expanded="false" title="Change due date">${timing}</button>`
                : timing
            }${music}</div>`
          : ''
      }</div>
    <div class="task-row-actions">
      ${available || !upcoming ? todayTaskAction(item, type, area, card) : ''}
      ${taskRowDetailsButton(item.text, type)}
    </div>
  </${tag}>`;
}
function addForm(type, placeholder, area = '', card = '') {
  return `<form class="add" autocomplete="off" data-add="${type}" data-area="${esc(area)}" data-card="${esc(card)}">
    <input class="inline-text-edit" name="text" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" maxlength="250" required>
    <button type="submit" aria-label="Add item" hidden>+</button>
  </form>`;
}
let sidebarMarkup = '';

function renderSidebar(area, nyc, sandbox = false) {
  const pinboard = location.hash === PINBOARD_ROUTE;
  const areaHref = (id) => `#${encodeURIComponent(id)}`;
  const link = (href, icon, label) => `<a href="${href}">
    <span class="nav-icon" aria-hidden="true">${esc(icon)}</span><span>${esc(label)}</span>
  </a>`;
  const areaLink = (item) => link(areaHref(item.id), item.icon, item.name);
  const sections = sidebarAreaSections();
  const grouped = sections.slice(0, -1).filter((group) => group.areas.length);
  const ungrouped = sections.at(-1).areas;
  const groupMarkup = grouped
    .map(
      (group) => `<div class="nav-area-group">
    <button class="nav-area-group-toggle" type="button" data-toggle-area-group="${esc(group.id)}"
      aria-controls="sidebar-group-${esc(group.id)}"><span aria-hidden="true">▸</span><span>${esc(group.name)}</span></button>
    <div id="sidebar-group-${esc(group.id)}">${group.areas.map(areaLink).join('')}</div>
  </div>`,
    )
    .join('');
  const markup = `<div class="nav-primary">
    ${link('#home', '⌂', 'Dashboard')}
    ${link(PINBOARD_ROUTE, '✧', 'Pinboard')}
    ${link(NYC_ROUTE, '◇', 'Around NYC')}
  </div><div class="nav-group" role="group" aria-label="Areas">
    <div class="nav-group-heading"><div class="nav-label" aria-hidden="true">Areas</div>
      <div class="nav-group-actions">
        <button class="sidebar-add" id="sidebar-area-groups" type="button"
          data-edit="area-groups" aria-label="Manage Areas" title="Manage Areas" aria-haspopup="dialog">⋯</button>
        <button class="sidebar-add" type="button" data-edit="new-area" aria-label="Add area" title="Add area">+</button>
      </div>
    </div>
    ${groupMarkup}
    ${ungrouped.length ? `<div class="nav-loose-areas">${ungrouped.map(areaLink).join('')}</div>` : ''}
  </div>`;
  const nav = document.querySelector('#nav');
  if (sidebarMarkup !== markup) {
    nav.innerHTML = markup;
    sidebarMarkup = markup;
  }
  syncSidebarAreaGroups(nav);
  const activeHref = sandbox
    ? ''
    : nyc
      ? NYC_ROUTE
      : pinboard
        ? PINBOARD_ROUTE
        : area
          ? areaHref(area.id)
          : '#home';
  const currentLink = nav.querySelector('[aria-current="page"]');
  const activeLink = activeHref ? nav.querySelector(`a[href="${activeHref}"]`) : null;
  if (currentLink === activeLink) return;
  currentLink?.removeAttribute('aria-current');
  activeLink?.setAttribute('aria-current', 'page');
}

function syncSidebarAreaGroups(nav) {
  for (const button of nav.querySelectorAll('[data-toggle-area-group]')) {
    const group = state.areaGroups.find((item) => item.id === button.dataset.toggleAreaGroup);
    if (!group) continue;
    button.setAttribute('aria-expanded', String(!group.collapsed));
    button.nextElementSibling.hidden = group.collapsed;
  }
}

function quickLaunchRows(area, items, card, layout) {
  if (!items.length) return '';
  const links = items
    .map((link) => {
      const url = new URL(link.url);
      const obsidian = url.protocol === 'obsidian:';
      return `<div class="resource link-row" data-reorder-item="${esc(link.id)}">
      <a class="link-row-target" draggable="false" href="${esc(link.url)}"${obsidian ? '' : ' target="_blank" rel="noopener noreferrer"'}>
        ${linkVisualMarkup(link.visual, link.url, link.name)}
        <span class="link-visual-text">${esc(link.name)}<small>${obsidian ? 'Obsidian' : esc(url.hostname)}</small></span>
      </a>
      <button type="button" class="portal-icon-button item-edit-button" aria-label="Edit ${esc(link.name)}" data-edit="link"
        data-card="${esc(card)}" data-id="${esc(link.id)}" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>
    </div>`;
    })
    .join('');
  return `<div class="links link-visual-list${layout === 'grid' ? ' link-visual-grid' : ''}" data-reorder-group${layout === 'grid' ? ' data-reorder-layout="grid"' : ''} data-reorder-list="link" data-reorder-area="${esc(area)}" data-reorder-card="${esc(card)}">
    ${links}
  </div>`;
}

function render() {
  window.hqBridge?.beforeRender();
  finishCardTitleEdit({ rendering: true });
  finishTaskTextEdit({ rendering: true });
  closeQuickTaskDate();
  const main = document.querySelector('#main');
  if (sandboxPreview && sandboxPreview.group !== 'Pages') {
    document.title = sandboxPreview.label + ' · Sandbox';
    main.innerHTML =
      sandboxPreview.render?.() ??
      (sandboxPreview.group === 'Dialogs'
        ? '<div class="sandbox-dialog-launch"><button type="button" class="text-button" data-sandbox-reopen>Open dialog</button></div>'
        : '');
    window.hqBridge?.afterRender();
    refreshPortalLayout();
    return;
  }
  if (!sandboxPreview && location.hash === SANDBOX_ROUTE) {
    document.title = 'Sandbox · Matias HQ';
    renderSidebar(undefined, false, true);
    main.innerHTML = renderTopBar({ title: 'Sandbox' }) + renderSandbox();
    bindSandboxColumns();
    window.hqBridge?.afterRender();
    return;
  }
  const legacyRoutine = legacyRoutineDestination(location.hash);
  if (legacyRoutine) window.history.replaceState(null, '', legacyRoutine.href);
  const nyc = location.hash === NYC_ROUTE;
  const id = currentPortalId();
  const portal = nyc ? undefined : portalById(id);
  const person = id === RELATIONSHIPS_ID ? currentPerson() : undefined;
  const home = !portal && !nyc;
  const pinboard = id === PINBOARD_ROUTE;
  const areaPage = !home && !nyc && !person && !pinboard;
  const title = person?.name ?? (nyc ? 'Around NYC' : pinboard ? 'Pinboard' : portal?.name);
  document.title = title ? title + ' · Matias HQ' : 'Matias HQ';
  renderSidebar(portal, nyc);
  syncMusicTaskContext();
  syncMusicFavoriteButton();

  const beforeTitle = person
    ? `<a class="portal-icon-button app-parent-link" href="${peopleDirectoryURL}" aria-label="Back to People" title="Back to People">←</a>`
    : '';
  const pageActions = person ? personEditButton(person) : areaPage ? areaPageActions() : '';
  const content = home
    ? renderDashboard()
    : nyc
      ? renderNyc()
      : person
        ? renderPersonProfile(person)
        : renderPortal(portal, id);
  main.innerHTML =
    renderTopBar({ dashboard: home, areaPage, title, beforeTitle, pageActions }) + content;
  window.hqBridge?.afterRender();
  loadVisibleMusicAlbumOrders();
  refreshPortalLayout();
  if (home && !sandboxPreview) refreshDashboardWeather();
  if (legacyRoutine) return revealHqTarget({ cardId: legacyRoutine.card.id });
}

function collection(type, area, cardId) {
  if (type === PERSON_TASK_TYPE)
    return area === RELATIONSHIPS_ID ? personReminderList(cardId)?.items : undefined;
  if (!['routine', 'area-task', 'link', 'card-item'].includes(type)) return state[type];
  const portal = portalById(area);
  if (!portal) return undefined;
  if (cardId)
    return portalCardItems(
      portal,
      portal.cards.find((card) => card.id === cardId),
    );
  const key = { routine: 'routine', 'area-task': 'tasks', link: 'links' }[type];
  return portal[key];
}

document.addEventListener('submit', (event) => {
  const form = event.target;
  const { add, area, card } = form.dataset;
  if (!add) return;
  event.preventDefault();
  const text = form.elements.text.value.trim();
  if (!text) return;
  const list = collection(add, area, card);
  if (!list) return;
  appendTask(list, text);
  save();
  render();
  const next = [...document.querySelectorAll('[data-add]')].find(
    (form) => form.dataset.add === add && form.dataset.area === area && form.dataset.card === card,
  );
  next?.elements.text.focus();
});

document.addEventListener('change', (event) => {
  const input = event.target;
  if (input.dataset.todayPriority) {
    const id = input.dataset.todayPriority;
    if (!setTodayPriority(id, input.checked)) return;
    save();
    render();
    [...document.querySelectorAll('[data-today-priority]')]
      .find((checkbox) => checkbox.dataset.todayPriority === id)
      ?.focus({ preventScroll: true });
    return;
  }
  const { toggle, area, card, id } = input.dataset;
  if (!toggle) return;
  const task = collection(toggle, area, card)?.find((item) => item.id === id);
  if (!task) return;
  if (input.dataset.actionDate && input.dataset.actionDate !== actionDate(toggle, area, card))
    return render();
  if (!setTaskDone(toggle, area, card, task, input.checked)) return render();
  save();
  render();
  const next = [...document.querySelectorAll('[data-toggle]')].find(
    (checkbox) =>
      checkbox.dataset.id === id &&
      checkbox.dataset.toggle === toggle &&
      checkbox.dataset.area === area &&
      checkbox.dataset.card === card,
  );
  const completed = next?.closest('.completed-tasks:not([open])');
  (completed?.querySelector('summary') ?? next)?.focus({ preventScroll: true });
});

document.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.toggleAreaGroup) {
    const group = state.areaGroups.find((item) => item.id === button.dataset.toggleAreaGroup);
    if (!group) return;
    group.collapsed = !group.collapsed;
    syncSidebarAreaGroups(document.querySelector('#nav'));
    save();
    return;
  }
  const pinId = button.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
  const pin =
    pinId && state.dashboard.cards.find((entry) => entry.id === pinId && entry.type === 'pinned');
  if (Object.hasOwn(button.dataset, 'openDailyHistory')) {
    openDailyHistory();
    return;
  }
  const {
    focusTask: type,
    area,
    id,
    card,
    edit: editType,
    nycFilter,
    removeToday,
    todayShort,
  } = button.dataset;
  if (type) {
    toggleTodayTask({ type, area, card, id });
    return;
  }
  if (removeToday) {
    const date = day();
    if (
      removeListItem(() => todayPlan(date)?.priorities, removeToday, 'Focus item', {
        removed: 'Removed from Today’s Focus.',
        restored: 'Restored to Today’s Focus.',
      }) &&
      event.detail === 0
    )
      document.querySelector('#toast-undo').focus({ preventScroll: true });
    return;
  }
  if (todayShort) {
    if (setTodayPriority(todayShort, false, true)) {
      save();
      render();
    }
    return;
  }
  if (nycFilter) {
    if (nycFilters.has(nycFilter)) nycFilters.delete(nycFilter);
    else nycFilters.add(nycFilter);
    render();
    document.querySelector(`[data-nyc-filter="${nycFilter}"]`)?.focus();
    return;
  }
  if (button.dataset.nycRange) {
    const range = button.dataset.nycRange;
    nycEventRange = range;
    refreshNycResults();
    document.querySelector(`[data-nyc-range="${range}"]`)?.focus();
    return;
  }
  if (button.dataset.nycStar) {
    const entry = nycEntries().find((item) => item.id === button.dataset.nycStar);
    if (!entry) return;
    entry.starred = !entry.starred;
    save();
    refreshNycResults();
    const next = [...document.querySelectorAll('[data-nyc-star]')].find(
      (item) => item.dataset.nycStar === entry.id,
    );
    (next ?? document.querySelector('[data-nyc-filter="starred"]'))?.focus({ preventScroll: true });
    return;
  }
  if (button.dataset.nycCollapse) {
    const category = state.nycCategories.find((item) => item.id === button.dataset.nycCollapse);
    if (!category) return;
    category.collapsed = !category.collapsed;
    button.setAttribute('aria-expanded', String(!category.collapsed));
    button.textContent = category.collapsed ? '▸' : '▾';
    document.getElementById(`nyc-card-${category.id}`).hidden = category.collapsed;
    save();
    return;
  }
  if (button.dataset.restoreNyc) return restoreNycLink(button.dataset.restoreNyc);
  if (editType) edit(editType, id, card, pin, button);
});
let onEdit;
const dialog = document.querySelector('#editor');
function field(label, name, value = '', textarea = false) {
  return `<label>${label}${textarea ? `<textarea name="${name}">${esc(value)}</textarea>` : `<input name="${name}" value="${esc(value)}" required maxlength="250">`}</label>`;
}
dialog.addEventListener('close', () => {
  releaseDialogToast(dialog);
  if (!dialog.open) {
    finishLiveCardSettings?.();
    areaOrganizer = undefined;
  }
});
function edit(type, id, cardId, pin, opener) {
  if (type === 'area-groups') return editAreaOrganizer();
  if (type === 'dashboard-routine') return editDashboardRoutine(id, cardId, opener);
  if (type === 'dashboard-upcoming') return editUpcomingSettings(DASHBOARD_PORTAL_ID, opener);
  if (type === 'new-person' || type === 'person') return editPerson(id);
  if (type === 'nyc') return editNyc(id, cardId);
  if (type === 'nyc-category' || type === 'new-nyc-category') return editNycCategory(id, opener);
  if (type === 'today-task') return chooseTodayTask();
  const currentView = current();
  const source = pin && dashboardPinSource(pin);
  if (pin && !source) return;
  const portalId =
    source?.areaId ??
    (!currentView && location.hash !== NYC_ROUTE
      ? DASHBOARD_PORTAL_ID
      : currentPerson()
        ? personURL(currentView.id)
        : currentPortalId());
  const portal = source?.area ?? currentView ?? portalById(portalId);
  const card = portal?.cards.find((item) => item.id === cardId);
  if (type === 'profile-avatar') return editProfileAvatar(state.profile);
  if (type === 'media-library') return openMediaLibrary();
  if (type === 'new-card' && portal) return editPortalCard(portal, undefined, portalId);
  if (type === 'card-settings' && card) return editPortalCard(portal, card, portalId, pin, opener);
  if (type === 'new-tab' && state.areas.includes(portal)) return addPortalTab(portal);
  if (type === 'rename-tab' || type === 'remove-tab') {
    const tab = activePortalTab(portal);
    if (portal?.tabs?.includes(tab))
      return type === 'rename-tab' ? renamePortalTab(tab) : removePortalTab(portal, tab);
    return;
  }
  if ((type === 'profile-item' || type === 'view-gallery-photo') && card?.type === 'photos') {
    const owner = card.sharedPhotoId ? personalPhotoPortal() : portal;
    const source = card.sharedPhotoId
      ? owner?.cards.find((item) => item.id === card.sharedPhotoId && item.type === 'photos')
      : card;
    if (!source) return;
    const item = source.items.find((item) => item.id === id);
    if (id && !item) return;
    if (type === 'view-gallery-photo') return viewGalleryPhoto(source, item);
    return editProfileItem(card.sharedPhotoId ? owner.id : portalId, source, item, card);
  }

  if (type === 'area' || type === 'new-area') {
    if (type === 'new-area') dismissSidebarDrawer();
    const area = type === 'area' ? portal : null;
    const details =
      optionalField('Description', 'description', area?.description) +
      optionalField('Symbol', 'icon', area?.icon ?? '○');
    const groupPicker =
      !area && state.areaGroups.length
        ? `<label>Group<select class="area-group-picker" name="areaGroup">${areaGroupOptions(state.areaGroups)}</select></label>`
        : '';
    const fields =
      field('Name', 'name', area?.name) +
      (area
        ? details
        : groupPicker +
          `<details class="area-create-options"><summary>More options</summary>${details}</details>`);
    const options = area
      ? '<button type="button" class="text-button nyc-delete" data-delete-area>Delete this area</button>'
      : relationshipsArea()
        ? ''
        : `<div class="portal-detail-options"><label><input type="checkbox" name="includePeople">
          <span>Include a People directory</span></label></div>`;
    const editor = portalEditor(
      area ? 'Portal details' : 'New life area',
      fields + options,
      (form) => {
        const name = form.name.value.trim();
        if (!name) return false;
        const description = form.description.value.trim();
        const icon = form.icon.value.trim() || '○';
        if (area) {
          const currentArea = state.areas.find((item) => item.id === area.id);
          if (!currentArea) return false;
          Object.assign(currentArea, { name, description, icon });
        } else {
          const id = form.includePeople?.checked && !relationshipsArea() ? RELATIONSHIPS_ID : uid();
          const item = makeArea(id, name, icon, description);
          item.cards = basePortalCards(item);
          const group = state.areaGroups.find((group) => group.id === form.areaGroup?.value);
          if (group) {
            item.groupId = group.id;
            group.collapsed = false;
          }
          state.areas.push(item);
          location.hash = portalTabURL(item.id);
        }
      },
      area ? 'Save changes' : 'Create area',
      {
        secondaryAction:
          area && !portalCardTabs(area).length
            ? '<button type="button" class="text-button" data-edit="new-tab">Add tab…</button>'
            : '',
      },
    );
    if (!area) editor.querySelector('[name="name"]')?.focus();
    editor.querySelector('[data-delete-area]')?.addEventListener('click', async () => {
      if (!(await confirmHqAction('Delete this area and all of its content?', 'Delete'))) return;
      state.areas = state.areas.filter((item) => item.id !== area.id);
      save();
      dialog.close();
      location.hash = 'home';
      render();
    });
    return;
  }

  if (type === 'link' && card) {
    const links = portalCardItems(portal, card);
    const link = links.find((item) => item.id === id);
    const editor = portalEditor(
      link ? 'Edit link' : 'Add link',
      field('Name', 'name', link?.name) +
        field('Address', 'url', link?.url ?? 'https://') +
        linkVisualFields(link?.visual, true),
      (fields) => {
        const items = collection('link', portalId, card.id);
        const existing = id ? items?.find((item) => item.id === id) : undefined;
        if (!items || (id && !existing)) return false;
        const url = fields.url.value.trim();
        const name = fields.name.value.trim();
        if (!safePortalLink(url) || !name) {
          toast('Enter a name and a web or Obsidian note address.');
          return false;
        }
        const visual = readLinkVisual(fields, existing?.visual);
        if (existing) Object.assign(existing, { name, url, visual });
        else items.push({ id: uid(), name, url, visual });
      },
      link ? 'Save changes' : 'Add link',
      {
        secondaryAction: link
          ? '<button type="button" class="text-button item-remove-action" data-delete-link>Delete link</button>'
          : '',
      },
    );
    dialog.querySelector('[data-delete-link]')?.addEventListener('click', (event) => {
      dialog.close();
      if (
        removeListItem(() => collection('link', portalId, card.id), id, 'Link') &&
        event.detail === 0
      ) {
        document.querySelector('#toast-undo').focus({ preventScroll: true });
      }
    });
    return editor;
  }
}
document.querySelector('#edit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const previousHash = location.hash;
  if (!onEdit || onEdit(event.target.elements, event.submitter) === false) return;
  save();
  dialog.close();
  const opener = document.activeElement;
  const openerId = opener?.id;
  const cardOptions = opener?.matches('.card-options');
  const galleryControls = '[data-edit="profile-item"]';
  const galleryControl = opener?.matches(galleryControls) ? opener.dataset : undefined;
  const galleryPin = galleryControl && opener.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
  const addItem = !galleryControl && opener?.matches('.card-add-item') ? opener.dataset : undefined;
  const taskRow = opener?.hasAttribute('data-inline-task-details')
    ? opener.closest('[data-inline-task-row]')
    : undefined;
  render();
  if (cardOptions) findCardSettingsOpener(opener)?.focus({ preventScroll: true });
  if (location.hash !== previousHash && requestedPortalTabId())
    document.querySelector('.portal-tab-list [aria-current="page"]')?.focus();
  if (taskRow)
    findInlineTaskRow(taskRow.dataset, taskRow)
      ?.querySelector('[data-inline-task-details]')
      ?.focus({ preventScroll: true });
  if (
    [
      'profile-avatar',
      'today-add-task',
      'edit-person',
      'dashboard-add-card',
      'dashboard-upcoming-settings',
      'nyc-save-link',
      'sidebar-area-groups',
    ].includes(openerId)
  ) {
    document.getElementById(openerId)?.focus({ preventScroll: true });
  }
  if (addItem) {
    const pinId = opener.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
    const next = [...document.querySelectorAll('.card-add-item')].find(
      (button) =>
        button.dataset.card === addItem.card &&
        button.dataset.edit === addItem.edit &&
        button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === pinId,
    );
    const options = opener.closest('[data-card-compact]')?.querySelector('.card-options');
    (next ?? findCardSettingsOpener(options))?.focus({ preventScroll: true });
  }
  if (storageOK && (openerId === 'nyc-save-link' || addItem?.edit === 'nyc')) toast('Link saved.');
  if (galleryControl) {
    [...document.querySelectorAll(galleryControls)]
      .find(
        (button) =>
          button.dataset.card === galleryControl.card &&
          button.dataset.id === galleryControl.id &&
          button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === galleryPin,
      )
      ?.focus({ preventScroll: true });
  }
});
document.querySelector('#cancel').onclick = () => dialog.close();
const backupFile = document.querySelector('#file');
document.querySelector('#export').onclick = exportHqBackup;
document.querySelector('#import').onclick = () => backupFile.click();
backupFile.onchange = importHqBackup;
window.addEventListener('hashchange', (event) => {
  const previous = new URL(event.oldURL).hash;
  const current = location.hash;
  const isTab = (hash) => hash === peopleDirectoryURL || hash.includes('/tab/');
  const withinPortal =
    previous.split('/')[0] === current.split('/')[0] &&
    !previous.startsWith(`#${RELATIONSHIPS_ID}/person/`) &&
    !current.startsWith(`#${RELATIONSHIPS_ID}/person/`) &&
    (isTab(previous) || isTab(current));
  const focusedTab = document.activeElement?.closest('.portal-tab-list a');
  const revealedRoutine = render();
  if (revealHqSearchResult() || revealedRoutine) return;
  if (withinPortal) {
    if (focusedTab)
      document
        .querySelector('.portal-tab-list [aria-current="page"]')
        ?.focus({ preventScroll: true });
    return;
  }
  const main = document.querySelector('#main');
  main.classList.remove('page-enter');
  void main.offsetWidth;
  main.classList.add('page-enter');
  window.scrollTo({ top: 0, behavior: 'instant' });
});
let lastDay = day();
let lastNycDate = nycClock().date;
let lastRoutineDay = routineDaySignature(new Date());
function refreshTimeSensitiveContent() {
  const now = new Date();
  const today = day(now);
  const nycNow = nycClock(now);
  const routineDay = routineDaySignature(now);
  const ended = [...document.querySelectorAll('[data-nyc-ends]')].some(
    (row) => nycNow.time >= row.dataset.nycEnds,
  );
  if (today !== lastDay || nycNow.date !== lastNycDate || routineDay !== lastRoutineDay || ended) {
    lastDay = today;
    lastNycDate = nycNow.date;
    lastRoutineDay = routineDay;
    render();
  } else {
    refreshDashboardClock(now);
    refreshDashboardGreeting(now);
    refreshDashboardRoutineVisibility(now);
    refreshDashboardWeather(now);
  }
}
setInterval(() => {
  if (!document.hidden) refreshTimeSensitiveContent();
}, 30000);
window.addEventListener('storage', (event) => {
  if (sandboxPreview || event.key !== KEY || !event.newValue) return;
  try {
    const incoming = JSON.parse(event.newValue);
    if (!valid(incoming)) return;
    initializeHqState(incoming, state.preferences);
    const replaced = incoming.restoreId !== state.restoreId;
    state = incoming;
    if (dialog.open && dialog.dataset.liveCardSettings) dialog.close();
    if (replaced) cancelInlineEditSave();
    else restorePendingInlineEdits();
    storageOK = true;
    applyHqPreferences();
    render();
  } catch {}
});
render();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshTimeSensitiveContent();
});

const sidebarMobile = window.matchMedia('(max-width:700px)');
const sidebar = document.querySelector('#sidebar');
const sidebarToggle = document.querySelector('#sidebar-toggle');
const sidebarPin = document.querySelector('#sidebar-pin');
const sidebarBackdrop = document.querySelector('#sidebar-backdrop');
let mobileSidebarOpen = false;

function updateSidebar() {
  const { pinned, open: desktopOpen } = state.preferences.sidebar;
  const mobile = sidebarMobile.matches;
  const open = mobile ? mobileSidebarOpen : desktopOpen;
  const docked = open && !mobile && pinned;
  const drawer = open && !docked;
  document.body.classList.toggle('sidebar-hidden', !open);
  document.body.classList.toggle('sidebar-unpinned', !docked);
  document.body.classList.toggle('sidebar-drawer-open', drawer);
  sidebar.inert = !open;
  document.querySelector('#main').inert = drawer;
  sidebarToggle.setAttribute('aria-expanded', String(open));
  sidebarToggle.setAttribute('aria-label', open ? 'Hide sidebar' : 'Show sidebar');
  sidebarToggle.title = open ? 'Hide sidebar' : 'Show sidebar';
  sidebarPin.setAttribute('aria-pressed', String(pinned));
  sidebarPin.title = pinned ? 'Unpin sidebar' : 'Pin sidebar';
  sidebarBackdrop.hidden = !drawer;
}

function persistSidebar() {
  save();
  updateSidebar();
}

function applyHqPreferences() {
  appearance = state.preferences.appearance;
  if (!document.querySelector('#appearance-dialog')?.open) applyAppearance(appearance);
  updateSidebar();
  syncMusicDock();
  if (devPanel.open) renderDevNotes();
}

function dismissSidebarDrawer() {
  if (sidebarBackdrop.hidden) return;
  if (sidebarMobile.matches) {
    mobileSidebarOpen = false;
    updateSidebar();
  } else {
    state.preferences.sidebar.open = false;
    persistSidebar();
  }
  sidebarToggle.focus();
}

sidebarToggle.addEventListener('click', () => {
  if (sidebarMobile.matches) {
    mobileSidebarOpen = !mobileSidebarOpen;
    updateSidebar();
  } else {
    const preferences = state.preferences.sidebar;
    preferences.open = !preferences.open;
    persistSidebar();
  }
});
sidebarPin.addEventListener('click', () => {
  const preferences = state.preferences.sidebar;
  preferences.pinned = !preferences.pinned;
  persistSidebar();
});
sidebarBackdrop.addEventListener('click', dismissSidebarDrawer);
sidebar.addEventListener('click', (event) => {
  if (
    event.target.closest('a') &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  ) {
    dismissSidebarDrawer();
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) dismissSidebarDrawer();
});

for (const modal of document.querySelectorAll('dialog')) {
  if ('closedBy' in modal) {
    modal.closedBy = 'any';
    continue;
  }
  // On older browsers, the backdrop sends pointer events to the dialog itself.
  const onBackdrop = (event) => {
    if (event.target !== modal) return false;
    const { left, right, top, bottom } = modal.getBoundingClientRect();
    return (
      event.clientX < left ||
      event.clientX >= right ||
      event.clientY < top ||
      event.clientY >= bottom
    );
  };
  let startedOutside = false;
  modal.addEventListener('pointerdown', (event) => {
    startedOutside = event.isPrimary && event.button === 0 && onBackdrop(event);
  });
  modal.addEventListener('pointercancel', () => {
    startedOutside = false;
  });
  modal.addEventListener('close', () => {
    startedOutside = false;
  });
  modal.addEventListener('click', (event) => {
    const dismiss = modal.open && startedOutside && event.detail > 0 && onBackdrop(event);
    startedOutside = false;
    if (!dismiss) return;
    if (typeof modal.requestClose === 'function') modal.requestClose();
    else modal.close();
  });
}

sidebarMobile.addEventListener('change', () => {
  mobileSidebarOpen = false;
  if (sidebar.contains(document.activeElement)) sidebarToggle.focus();
  updateSidebar();
});
updateSidebar();

function moveListRow(sourceId, targetId, type, area, card, taskDoneGroup) {
  const list = collection(type, area, card);
  if (!list) return;
  const includes =
    taskDoneGroup === undefined
      ? undefined
      : (item) => actionDone(item, type, area, card) === (taskDoneGroup === 'true');
  const ordered = reorderEntries(list, sourceId, targetId, includes);
  if (ordered === list) return;

  ordered.forEach((item, index) => {
    list[index] = item;
  });
  save();
  render();

  const visible = includes ? ordered.filter(includes) : ordered;
  const index = visible.findIndex((item) => item.id === sourceId);
  const item = visible[index];
  const label = (item.text ?? item.name ?? item.title) || 'Item';
  document.querySelector('#list-order-status').textContent =
    `${label} moved to position ${index + 1} of ${visible.length}`;
}

bindReordering(
  document.querySelector('#main'),
  (sourceId, targetId, group, drop) => {
    const { reorderList, reorderArea, reorderCard, reorderPortal, reorderTabs } = group.dataset;
    if (reorderTabs) movePortalTab(reorderTabs, sourceId, targetId);
    else if (reorderPortal) moveCardGridItem(sourceId, group, drop.placements);
    else if (drop.taskCard !== undefined) {
      if (!moveAreaTask(reorderArea, reorderCard, drop.taskCard, sourceId, targetId, drop.edge))
        return;
      save();
      render();
    } else if (reorderList)
      moveListRow(
        sourceId,
        targetId,
        reorderList,
        reorderArea,
        reorderCard,
        group.dataset.taskDoneGroup,
      );
    else if (Object.hasOwn(group.dataset, 'reorderToday')) moveTodayPriority(sourceId, targetId);
    else if (location.hash === NYC_ROUTE) moveNycLink(sourceId, targetId);
  },
  beginCardGridDrag,
);

if (saveStartupUpdates) save();
initializeMusic();
initializeDevNotes();
initializeSandbox();
