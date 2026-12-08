import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { addForm, routineRows } from './task-view.js';
import { addTaskFromInlineForm, queueInlineEdit, state } from './app.js';
import { esc } from './html.js';
import { routineNoteMarkup } from './daily-routines.js';
import { portalById, portalCardItems } from './portal-cards.js';
/** @type {typeof import('../compat/runtime-contracts').routineCardSnapshots} */
export let routineCardSnapshots;
/** @type {typeof import('../compat/runtime-contracts').routineCardTarget} */
export function routineCardTarget(host) {
  const { owner, card, scheduled } = host.dataset;
  return Object.freeze({
    ownerId: owner,
    cardId: card,
    scheduled: scheduled === 'true',
    restoreId: state.restoreId,
  });
}
export function currentRoutineCard(target) {
  if (target.restoreId !== state.restoreId) return;
  const owner = portalById(target.ownerId);
  const card = owner?.cards.find((card) => card.id === target.cardId);
  return card?.type === 'routine'
    ? {
        owner,
        card,
      }
    : undefined;
}
/** @type {typeof import('../compat/runtime-contracts').readRoutineCard} */
export function readRoutineCard(target) {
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
/** @type {typeof import('../compat/runtime-contracts').updateRoutineNote} */
export function updateRoutineNote(target, value) {
  if (!currentRoutineCard(target)) return;
  queueInlineEdit(JSON.stringify(['note', target.ownerId, target.cardId]), () => {
    const current = currentRoutineCard(target);
    if (!current) return false;
    current.card.note = value;
    return true;
  });
}
/** @type {typeof import('../compat/runtime-contracts').addRoutineStep} */
export function addRoutineStep(target, text) {
  if (target.scheduled || !currentRoutineCard(target) || text.length > 250) return false;
  return addTaskFromInlineForm('routine', target.ownerId, target.cardId, text);
}
export function routineBodyContents(ownerId, card, scheduled, keepEmptyNote = false) {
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
export function routineBodyMarkup(ownerId, card, scheduled = false) {
  return `<div data-routine-body data-owner="${esc(ownerId)}" data-card="${esc(card.id)}" data-scheduled="${scheduled}" style="display: contents">${routineBodyContents(ownerId, card, scheduled)}</div>`;
}
/** @type {typeof import('../compat/runtime-contracts').restoreRoutineCard} */
export function restoreRoutineCard(host, target, keepEmptyNote) {
  if (!comparisonRenderers) return;
  const current = currentRoutineCard(target);
  host.innerHTML = current
    ? routineBodyContents(target.ownerId, current.card, target.scheduled, keepEmptyNote)
    : '';
}
let initialized = false;
export function initializeRoutineCardModule() {
  if (initialized) return;
  initialized = true;
  routineCardSnapshots = new Map();
}
