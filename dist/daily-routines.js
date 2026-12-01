const DAILY_ROUTINES_ID = '#daily';
const dailyResourceTitles = {tasks: 'Next actions', links: 'Quick launch', notes: 'A note to yourself'};

function dailyRoutineURL(cardId) {
  return `${DAILY_ROUTINES_ID}/${encodeURIComponent(cardId)}`;
}

function dailyRoutineFromRoute() {
  const hash = location.hash;
  const prefix = DAILY_ROUTINES_ID + '/';
  if (hash.startsWith(prefix)) {
    try {
      const id = decodeURIComponent(hash.slice(prefix.length));
      return state.daily.cards.find(card => card.id === id);
    } catch { return; }
  }
  return state.daily.cards.find(card => card.routineSourceAreaId && portalTabURL(card.routineSourceAreaId) === hash &&
    !state.areas.some(area => area.id === card.routineSourceAreaId));
}

function validDailyRoutines(daily) {
  return daily === undefined || (Array.isArray(daily?.cards) && validPortalCards(daily.cards, true) &&
    daily.cards.every(card => card.type === 'routine' &&
      (card.routineSourceAreaId === undefined || (typeof card.routineSourceAreaId === 'string' && Boolean(card.routineSourceAreaId))) &&
      (card.routineIcon === undefined || typeof card.routineIcon === 'string')));
}

function areaHasRoutineResources(area) {
  if (area.description.trim() || area.tabs?.length || area.people?.length ||
      area.tasks.length || area.links.length || area.notes.trim()) return true;
  return area.cards.some(card => card.title !== dailyResourceTitles[card.id] || (card.tint && card.tint !== 'neutral'));
}

function migrateStandaloneRoutines(data) {
  if (data.daily !== undefined) return false;
  data.daily = {cards: []};
  const moves = new Map();
  data.areas = data.areas.filter(area => {
    const daily = ['morning', 'evening'].includes(area.id);
    const single = area.routinePortal === true && area.cards.length === 1 &&
      !areaHasRoutineResources({...area, cards: []}) && area.id !== RELATIONSHIPS_ID;
    delete area.routinePortal;
    if (!daily && !single) return true;
    const original = area.cards.find(card => card.type === 'routine');
    if (!original) return true;
    const card = {...original, id: uid(), items: portalCardItems(area, original),
      title: original.title === 'Daily routine' ? area.name : original.title,
      routineSourceAreaId: area.id, routineIcon: area.icon};
    delete card.tabId;
    area.cards = area.cards.filter(item => item !== original);
    if (original.id === 'routine') area.routine = [];
    const hasOtherPin = data.dashboard.cards.some(pin => pin.type === 'pinned' &&
      pin.areaId === area.id && area.cards.some(item => item.id === pin.cardId));
    const keepResources = area.routine.length > 0 || areaHasRoutineResources(area) || hasOtherPin;
    data.daily.cards.push(card);
    moves.set(area.id, {card, oldCardId: original.id, keepResources});
    return keepResources;
  });
  if (!moves.size) return true;

  for (const pin of data.dashboard.cards) {
    const move = pin.type === 'pinned' && moves.get(pin.areaId);
    if (move && pin.cardId === move.oldCardId) {
      pin.areaId = DAILY_ROUTINES_ID;
      pin.cardId = move.card.id;
    }
  }
  function moveFocusSource(source) {
    const move = source?.type === 'routine' && moves.get(source.area);
    if (!move || (source.card && source.card !== move.oldCardId) || !move.card.items.some(item => item.id === source.id)) return;
    source.area = DAILY_ROUTINES_ID;
    source.card = move.card.id;
  }
  moveFocusSource(data.focus?.source);
  for (const entry of Object.values(data.dayHistory ?? {})) {
    for (const priority of entry.plan?.priorities ?? []) moveFocusSource(priority.source);
  }
  const portals = [data.dashboard, data.profile, data.pinboard, ...data.areas,
    ...(data.areas.find(area => area.id === RELATIONSHIPS_ID)?.people ?? [])];
  function moveUpcomingScope(config) {
    for (const scope of config ? upcomingTaskScopes(config) : []) {
      const [areaId, cardId, type] = scope;
      const move = moves.get(areaId);
      if (move && ((cardId === move.oldCardId && type === 'routine') || (!cardId && !move.keepResources))) {
        scope.splice(0, scope.length, DAILY_ROUTINES_ID, move.card.id, 'routine');
      }
    }
  }
  moveUpcomingScope(data.dashboard.upcoming);
  for (const portal of portals) for (const card of portal.cards) moveUpcomingScope(card.upcoming);
  for (const note of data.dev?.notes ?? []) {
    for (const [areaId, move] of moves) {
      if (!move.keepResources && note.page === portalTabURL(areaId)) note.page = dailyRoutineURL(move.card.id);
    }
  }
  return true;
}

function migrateDailyRoutineResources(data) {
  const sources = data.daily.cards.map(routine => ({
    routine, area: data.areas.find(item => item.id === routine.routineSourceAreaId),
  })).filter(({area}) => area);
  if (!sources.length) return false;
  const moves = new Map();
  const destination = makeArea(uid(), 'Daily resources', '◇', '');
  destination.cards = [];
  destination.tabs = [];
  const pins = data.dashboard.cards.filter(card => card.type === 'pinned');
  for (const {routine, area} of sources) {
    if (moves.has(area.id)) continue;
    const cards = new Map();
    const tabs = new Map();
    const cue = [routine.note, area.description];
    const oldCards = [...area.cards];
    for (const id of ['routine', 'tasks', 'links', 'notes']) {
      if (area[id].length && !oldCards.some(card => card.id === id)) {
        oldCards.push({id, type: id, title: dailyResourceTitles[id] ?? 'Daily routine'});
      }
    }
    for (const old of oldCards) {
      const items = old.id === 'notes' ? [] : old.sharedPhotoId ? old.items : portalCardItems(area, old);
      const note = old.id === 'notes' ? area.notes : old.note;
      const pinned = pins.some(pin => pin.areaId === area.id && pin.cardId === old.id);
      const customized = old.title !== dailyResourceTitles[old.id] || (old.tint && old.tint !== 'neutral');
      if (old.type === 'notes' && old.id === 'notes' && !pinned && !customized) {
        cue.push(note);
        continue;
      }
      if (!items.length && !note?.trim() && !pinned && !customized) continue;
      const oldTab = tabForCard(area, old);
      const tabKey = oldTab?.id ?? '';
      if (!tabs.has(tabKey)) {
        const tab = {id: uid(), title: oldTab ? `${routine.title} · ${oldTab.title}` : routine.title};
        tabs.set(tabKey, tab);
        destination.tabs.push(tab);
      }
      const card = {...old, id: uid(), items, tabId: tabs.get(tabKey).id, routineSourceAreaId: area.id};
      if (old.type === 'notes') card.note = note ?? '';
      destination.cards.push(card);
      cards.set(old.id, card);
    }
    const note = [...new Set(cue.map(text => text?.trim()).filter(Boolean))].join('\n\n');
    if (note) routine.note = note;
    moves.set(area.id, {routine, cards, tabs});
  }
  data.areas = data.areas.filter(area => !moves.has(area.id));
  if (destination.cards.length) data.areas.push(destination);

  for (const pin of pins) {
    const card = moves.get(pin.areaId)?.cards.get(pin.cardId);
    if (card) Object.assign(pin, {areaId: destination.id, cardId: card.id});
  }
  function moveFocusSource(source) {
    const move = moves.get(source?.area);
    if (!move) return;
    const type = source.type === 'area-task' ? 'tasks' : source.type;
    const candidates = source.card ? [move.cards.get(source.card)] : [...move.cards.values()];
    const matches = candidates.filter(card => card?.type === type && card.items.some(item => item.id === source.id));
    if (matches.length === 1) Object.assign(source, {area: destination.id, card: matches[0].id});
  }
  const completionIds = new Map();
  for (const [areaId, {cards}] of moves) {
    for (const [oldId, card] of cards) {
      if (card.type !== 'tasks') continue;
      for (const item of card.items) {
        const newId = taskLogId('area-task', destination.id, card.id, item.id);
        completionIds.set(taskLogId('area-task', areaId, oldId, item.id), newId);
        if (oldId === 'tasks') completionIds.set(taskLogId('area-task', areaId, '', item.id), newId);
      }
    }
  }
  moveFocusSource(data.focus?.source);
  for (const entry of Object.values(data.dayHistory ?? {})) {
    for (const priority of entry.plan?.priorities ?? []) moveFocusSource(priority.source);
    for (const task of entry.tasks) task.id = completionIds.get(task.id) ?? task.id;
  }
  function moveScope(config) {
    for (const scope of config ? upcomingTaskScopes(config) : []) {
      const [areaId, cardId, type] = scope;
      const card = moves.get(areaId)?.cards.get(cardId);
      if (card) scope.splice(0, scope.length, destination.id, card.id, type);
    }
  }
  moveScope(data.dashboard.upcoming);
  const portals = [data.dashboard, data.profile, data.pinboard, ...data.areas,
    ...(data.areas.find(area => area.id === RELATIONSHIPS_ID)?.people ?? [])];
  for (const portal of portals) for (const card of portal.cards) moveScope(card.upcoming);
  for (const note of data.dev?.notes ?? []) {
    for (const [oldId, {routine, tabs}] of moves) {
      const tab = [...tabs.entries()].find(([id]) => id && note.page === portalTabURL(oldId, id))?.[1];
      if (tab) note.page = portalTabURL(destination.id, tab.id);
      else if (note.page === portalTabURL(oldId)) note.page = dailyRoutineURL(routine.id);
    }
  }
  return true;
}

function routineNoteMarkup(portalId, card) {
  return card.note?.trim() ? `<textarea class="portal-note routine-note inline-text-edit" rows="1"
    data-inline-note="${esc(portalId)}" data-card="${esc(card.id)}" aria-label="Routine note" placeholder="Add a routine note…">
${esc(card.note)}</textarea>` : '';
}

function renderDailyRoutine(card) {
  return card ? `<div class="daily-routine-page">${portalCardMarkup(state.daily, DAILY_ROUTINES_ID, card)}</div>` : '';
}

function createDailyRoutine() {
  dismissSidebarDrawer();
  return portalEditor('New routine', optionalField('Name', 'name'), fields => {
    const title = fields.name.value.trim().slice(0, 250);
    const card = makePortalCard('routine', title);
    state.daily.cards.push(card);
    location.hash = dailyRoutineURL(card.id);
  }, 'Create routine');
}

function moveDailyRoutine(sourceId, targetId) {
  const ordered = reorderEntries(state.daily.cards, sourceId, targetId);
  if (ordered === state.daily.cards) return;
  state.daily.cards = ordered;
  save();
  render();
  const index = ordered.findIndex(card => card.id === sourceId);
  document.querySelector('#list-order-status').textContent =
    `${portalCardLabel(ordered[index])} moved to position ${index + 1} of ${ordered.length}`;
}
