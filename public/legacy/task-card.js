// Resolve the UI owner separately from the stored list identity (notably People reminders).
const taskCardSnapshots = new Map();
function taskCardTarget(host) {
  return Object.freeze({
    ownerId: host.dataset.owner,
    cardId: host.dataset.card,
    transferable: host.dataset.transferable === 'true',
    restoreId: state.restoreId,
  });
}
function currentTaskCard(target) {
  if (target.restoreId !== state.restoreId) return;
  const owner = portalById(target.ownerId);
  const card = owner?.cards.find((card) => card.id === target.cardId);
  return card?.type === 'tasks' ? { owner, card } : undefined;
}
function taskCardIdentity(ownerId, card) {
  const person = isPersonPortal(portalById(ownerId));
  const type = person ? PERSON_TASK_TYPE : 'area-task';
  const areaId = person ? RELATIONSHIPS_ID : ownerId;
  const cardId = person ? personReminderId(card) : card.id;
  return {
    type,
    areaId,
    cardId,
    disclosureKey: JSON.stringify(['completed', type, areaId, cardId]),
    prompt:
      person || ownerId === PINBOARD_ROUTE
        ? 'Add a reminder…'
        : ownerId === DASHBOARD_PORTAL_ID
          ? 'Add a task…'
          : 'Add a next action…',
  };
}
function readTaskCard(target) {
  const current = currentTaskCard(target);
  if (!current) return null;
  const identity = taskCardIdentity(target.ownerId, current.card);
  const { type, areaId, cardId } = identity;
  const groups = taskCardGroups(portalCardItems(current.owner, current.card), type, areaId, cardId);
  const project = (item) => ({
    source: {
      type,
      areaId,
      cardId,
      itemId: item.id,
      taskKey: item.taskKey,
      restoreId: state.restoreId,
    },
  });
  return cacheActionRowProjection(taskCardSnapshots, JSON.stringify(target), {
    ...identity,
    active: groups.active.map(project),
    completed: groups.completed.map(project),
  });
}
function setTaskCardExpanded(target, open) {
  const current = currentTaskCard(target);
  if (current)
    setTaskDetailsExpanded(taskCardIdentity(target.ownerId, current.card).disclosureKey, open);
}
function addCardTask(target, text) {
  const current = currentTaskCard(target);
  if (!current || text.length > 250) return false;
  const { type, areaId, cardId } = taskCardIdentity(target.ownerId, current.card);
  return addTaskFromInlineForm(type, areaId, cardId, text);
}
function taskBodyContents(ownerId, card, transferable) {
  const { type, areaId, cardId, prompt } = taskCardIdentity(ownerId, card);
  const items = portalCardItems(portalById(ownerId), card);
  return (
    (items.length ? taskCardRows(items, type, areaId, cardId, transferable) : '') +
    addForm(type, prompt, areaId, cardId)
  );
}
function taskBodyMarkup(ownerId, card, transferable) {
  return `<div data-task-body data-owner="${esc(ownerId)}" data-card="${esc(card.id)}" data-transferable="${transferable}" style="display: contents">${taskBodyContents(ownerId, card, transferable)}</div>`;
}
function restoreTaskCard(host, target) {
  const current = currentTaskCard(target);
  host.innerHTML = current
    ? taskBodyContents(target.ownerId, current.card, target.transferable)
    : '';
}
