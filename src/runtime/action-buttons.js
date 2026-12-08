import { comparisonRenderers } from '../compat/rendering-mode';
import { completionPriority, completionTarget } from './action-completion.js';
import { actionDate, actionDone, actionOccurs } from './action-schedule.js';
import { actionTextItem, actionTextSource } from './action-text.js';
import { dialog } from './app.js';
import { esc } from './html.js';
import { editTaskDate, taskDetailsLabel, taskRowDetailsButton } from './task-dates.js';
import {
  removeTodayPriority,
  resolveTodayTask,
  todayPriorityFor,
  todayTaskAction,
  toggleTodayTask,
} from './today-plan.js';
/** @type {typeof import('../compat/runtime-contracts').actionButtonsSnapshots} */
export let actionButtonsSnapshots;
/** @type {typeof import('../compat/runtime-contracts').readActionButtonsTarget} */
export function readActionButtonsTarget(host) {
  const row = host.closest('[data-task-row]');
  if (!row) return null;
  const source = actionTextSource(row);
  if (host.classList.contains('focus-task-actions')) {
    const checkbox = row.querySelector('[data-today-priority]');
    const priority = checkbox && completionTarget(checkbox);
    if (priority?.kind !== 'focus') return null;
    return Object.freeze({
      kind: 'focus',
      priority,
      details: host.querySelector('[data-inline-task-details]') ? (source ?? undefined) : undefined,
    });
  }
  return source
    ? Object.freeze({
        kind: 'source',
        source,
        allowFocus: Boolean(host.querySelector('[data-focus-task]')),
      })
    : null;
}
/** @type {typeof import('../compat/runtime-contracts').readActionButtons} */
export function readActionButtons(target) {
  let next;
  if (target.kind === 'source') {
    const item = actionTextItem(target.source);
    if (!item) return null;
    const { type, areaId: area, cardId: card, itemId: id } = target.source;
    const selected = Boolean(
      todayPriorityFor({
        type,
        area,
        card,
        id,
      }),
    );
    next = {
      text: item.text,
      selected,
      showFocus:
        target.allowFocus &&
        actionOccurs(item, type, actionDate(type, area, card)) &&
        (!actionDone(item, type, area, card) || selected),
      detailsLabel: taskDetailsLabel(type),
    };
  } else {
    const priority = completionPriority(target.priority);
    if (!priority) return null;
    const linked = resolveTodayTask(priority.source);
    next = {
      text: linked?.task.text ?? priority.text,
      showFocus: false,
      selected: false,
      detailsLabel:
        target.details && actionTextItem(target.details)
          ? taskDetailsLabel(target.details.type)
          : undefined,
    };
  }
  const key = JSON.stringify(target);
  const previous = actionButtonsSnapshots.get(key);
  if (
    previous?.text === next.text &&
    previous.selected === next.selected &&
    previous.showFocus === next.showFocus &&
    previous.detailsLabel === next.detailsLabel
  )
    return previous;
  const frozen = Object.freeze(next);
  actionButtonsSnapshots.set(key, frozen);
  return frozen;
}
/** @type {typeof import('../compat/runtime-contracts').runActionButton} */
export function runActionButton(target, command, keyboard = false) {
  const data = readActionButtons(target);
  if (!data) return false;
  const source = target.kind === 'source' ? target.source : target.details;
  if (command === 'focus' && target.kind === 'source' && data.showFocus) {
    const { type, areaId: area, cardId: card, itemId: id } = target.source;
    toggleTodayTask({
      type,
      area,
      card,
      id,
    });
    return true;
  }
  if (command === 'remove' && target.kind === 'focus') {
    removeTodayPriority(target.priority.priorityId, keyboard, target.priority.day);
    return true;
  }
  if (command === 'details' && source && data.detailsLabel && !dialog.open) {
    editTaskDate(source.type, source.areaId, source.cardId, source.itemId);
    return true;
  }
  return false;
}
/** @type {typeof import('../compat/runtime-contracts').restoreActionButtons} */
export function restoreActionButtons(host, target) {
  if (!comparisonRenderers) return;
  const data = readActionButtons(target);
  if (!data) {
    host.replaceChildren();
    return;
  }
  if (target.kind === 'source') {
    const { source } = target;
    const item = actionTextItem(source);
    host.innerHTML =
      (data.showFocus ? todayTaskAction(item, source.type, source.areaId, source.cardId) : '') +
      taskRowDetailsButton(item.text, source.type);
  } else {
    host.innerHTML =
      (data.detailsLabel ? taskRowDetailsButton(data.text, target.details.type) : '') +
      `<button type="button" class="portal-icon-button row-remove" data-remove-today="${esc(target.priority.priorityId)}" aria-label="Remove from Today’s Focus: ${esc(data.text)}"></button>`;
  }
}
let initialized = false;
export function initializeActionButtonsModule() {
  if (initialized) return;
  initialized = true;
  actionButtonsSnapshots = new Map();
}
