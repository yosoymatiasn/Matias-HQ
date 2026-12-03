// Routine body projections and commands retain the existing source lists and v1 writes.
const routineCardSnapshots = new Map();
function routineCardTarget(host) {
  const { owner, card, scheduled } = host.dataset;
  return Object.freeze({
    ownerId: owner,
    cardId: card,
    scheduled: scheduled === 'true',
    restoreId: state.restoreId,
  });
}
function currentRoutineCard(target) {
  if (target.restoreId !== state.restoreId) return;
  const owner = portalById(target.ownerId);
  const card = owner?.cards.find((card) => card.id === target.cardId);
  return card?.type === 'routine' ? { owner, card } : undefined;
}
function readRoutineCard(target) {
  const current = currentRoutineCard(target);
  if (!current) return null;
  const { owner, card } = current;
  return cacheActionRowProjection(routineCardSnapshots, JSON.stringify(target), {
    note: card.note ?? '',
    rows: portalCardItems(owner, card).map((item) => ({
      source: {
        type: 'routine',
        areaId: target.ownerId,
        cardId: card.id,
        itemId: item.id,
        taskKey: item.taskKey,
        restoreId: state.restoreId,
      },
    })),
  });
}
function updateRoutineNote(target, value) {
  if (!currentRoutineCard(target)) return;
  queueInlineEdit(JSON.stringify(['note', target.ownerId, target.cardId]), () => {
    const current = currentRoutineCard(target);
    if (!current) return false;
    current.card.note = value;
    return true;
  });
}
function addRoutineStep(target, text) {
  if (target.scheduled || !currentRoutineCard(target) || text.length > 250) return false;
  return addTaskFromInlineForm('routine', target.ownerId, target.cardId, text);
}
function routineBodyContents(ownerId, card, scheduled, keepEmptyNote = false) {
  const items = portalCardItems(portalById(ownerId), card);
  return (
    routineNoteMarkup(ownerId, card, keepEmptyNote) +
    routineRows(
      ownerId,
      card.id,
      items,
      scheduled ? 'Add a small step to make starting easier.' : '',
    ) +
    (scheduled ? '' : addForm('routine', 'Add a routine step…', ownerId, card.id))
  );
}
function routineBodyMarkup(ownerId, card, scheduled = false) {
  return `<div data-routine-body data-owner="${esc(ownerId)}" data-card="${esc(card.id)}" data-scheduled="${scheduled}" style="display: contents">${routineBodyContents(ownerId, card, scheduled)}</div>`;
}
function restoreRoutineCard(host, target, keepEmptyNote) {
  const current = currentRoutineCard(target);
  host.innerHTML = current
    ? routineBodyContents(target.ownerId, current.card, target.scheduled, keepEmptyNote)
    : '';
}
