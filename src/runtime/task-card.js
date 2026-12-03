import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { addForm, taskCardGroups, taskCardRows } from './task-view.js';
import { addTaskFromInlineForm, esc, state } from './app.js';
import { PERSON_TASK_TYPE, RELATIONSHIPS_ID, isPersonPortal, personReminderId } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import { DASHBOARD_PORTAL_ID, portalById, portalCardItems } from './portal-cards.js';
import { setTaskDetailsExpanded } from './task-dates.js';
/** @type {typeof import('../compat/runtime-contracts').taskCardSnapshots} */
export let taskCardSnapshots;
/** @type {typeof import('../compat/runtime-contracts').taskCardTarget} */
export function taskCardTarget(host) {
  return Object.freeze({
    ownerId: host.dataset.owner,
    cardId: host.dataset.card,
    transferable: host.dataset.transferable === 'true',
    restoreId: state.restoreId,
  });
}
export function currentTaskCard(target) {
  if (target.restoreId !== state.restoreId) return;
  const owner = portalById(target.ownerId);
  const card = owner?.cards.find((card) => card.id === target.cardId);
  return card?.type === 'tasks'
    ? {
        owner,
        card,
      }
    : undefined;
}
export function taskCardIdentity(ownerId, card) {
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
/** @type {typeof import('../compat/runtime-contracts').readTaskCard} */
export function readTaskCard(target) {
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
/** @type {typeof import('../compat/runtime-contracts').setTaskCardExpanded} */
export function setTaskCardExpanded(target, open) {
  const current = currentTaskCard(target);
  if (current)
    setTaskDetailsExpanded(taskCardIdentity(target.ownerId, current.card).disclosureKey, open);
}
/** @type {typeof import('../compat/runtime-contracts').addCardTask} */
export function addCardTask(target, text) {
  const current = currentTaskCard(target);
  if (!current || text.length > 250) return false;
  const { type, areaId, cardId } = taskCardIdentity(target.ownerId, current.card);
  return addTaskFromInlineForm(type, areaId, cardId, text);
}
export function taskBodyContents(ownerId, card, transferable) {
  const { type, areaId, cardId, prompt } = taskCardIdentity(ownerId, card);
  const items = portalCardItems(portalById(ownerId), card);
  return (
    (items.length ? taskCardRows(items, type, areaId, cardId, transferable) : '') +
    addForm(type, prompt, areaId, cardId)
  );
}
export function taskBodyMarkup(ownerId, card, transferable) {
  return `<div data-task-body data-owner="${esc(ownerId)}" data-card="${esc(card.id)}" data-transferable="${transferable}" style="display: contents">${taskBodyContents(ownerId, card, transferable)}</div>`;
}
/** @type {typeof import('../compat/runtime-contracts').restoreTaskCard} */
export function restoreTaskCard(host, target) {
  if (!comparisonRenderers) return;
  const current = currentTaskCard(target);
  host.innerHTML = current
    ? taskBodyContents(target.ownerId, current.card, target.transferable)
    : '';
}
let initialized = false;
export function initializeTaskCardModule() {
  if (initialized) return;
  initialized = true;
  taskCardSnapshots = new Map();
}
