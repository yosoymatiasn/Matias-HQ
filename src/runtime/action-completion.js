import { actionDate, actionDone, actionOccurs } from './action-schedule.js';
import { actionTextItem, actionTextSource } from './action-text.js';
import { collection, day, save, state } from './app.js';
import { render } from './page-render.js';
import { setTaskDone } from './daily-history.js';
import { priorityStatus, resolveTodayTask, setTodayPriority, todayPlan } from './today-plan.js';
export // Shared completion transactions: both renderers keep the same save/render/focus behavior.
function applyTaskCompletion(type, area, card, id, checked, occurrence) {
  const task = collection(type, area, card)?.find((item) => item.id === id);
  if (!task) return;
  if (occurrence && occurrence !== actionDate(type, area, card)) return render();
  if (!setTaskDone(type, area, card, task, checked)) return render();
  save();
  render();
  const next = [...document.querySelectorAll('[data-toggle]')].find(
    (checkbox) =>
      checkbox.dataset.id === id &&
      checkbox.dataset.toggle === type &&
      checkbox.dataset.area === area &&
      checkbox.dataset.card === card,
  );
  const completed = next?.closest('.completed-tasks:not([open])');
  (completed?.querySelector('summary') ?? next)?.focus({
    preventScroll: true,
  });
}
export function applyFocusCompletion(id, checked) {
  if (!setTodayPriority(id, checked)) return;
  save();
  render();
  [...document.querySelectorAll('[data-today-priority]')]
    .find((checkbox) => checkbox.dataset.todayPriority === id)
    ?.focus({
      preventScroll: true,
    });
}
/** @type {typeof import('../compat/runtime-contracts').completionSnapshots} */
export let completionSnapshots;
/** @type {typeof import('../compat/runtime-contracts').completionTarget} */
export function completionTarget(input) {
  if (input.dataset.todayPriority) {
    const priorityId = input.dataset.todayPriority;
    const priority = todayPlan()?.priorities.find((item) => item.id === priorityId);
    return priority
      ? Object.freeze({
          kind: 'focus',
          priorityId,
          day: day(),
          restoreId: state.restoreId,
          sourceKey: JSON.stringify(priority.source ?? null),
        })
      : null;
  }
  const row = input.closest('[data-task-row]');
  const source = row && actionTextSource(row);
  return source
    ? Object.freeze({
        kind: 'task',
        source,
        occurrence: input.dataset.actionDate,
        inputId: input.id || undefined,
      })
    : null;
}
export function completionPriority(target) {
  if (target.restoreId !== state.restoreId || target.day !== day()) return;
  const priority = todayPlan()?.priorities.find((item) => item.id === target.priorityId);
  return priority && JSON.stringify(priority.source ?? null) === target.sourceKey
    ? priority
    : undefined;
}
/** @type {typeof import('../compat/runtime-contracts').readCompletion} */
export function readCompletion(target) {
  let next;
  if (target.kind === 'task') {
    const task = actionTextItem(target.source);
    if (!task) return null;
    const { type, areaId, cardId } = target.source;
    const date = target.occurrence ?? actionDate(type, areaId, cardId);
    const disabled =
      !actionOccurs(task, type, date) ||
      Boolean(target.occurrence && target.occurrence !== actionDate(type, areaId, cardId));
    next = {
      text: task.text,
      checked: actionDone(task, type, areaId, cardId, date),
      disabled,
      title: disabled ? 'Scheduled for another day' : undefined,
    };
  } else {
    const priority = completionPriority(target);
    if (!priority) return null;
    const linked = resolveTodayTask(priority.source);
    const unavailable =
      linked &&
      !actionOccurs(
        linked.task,
        linked.list.type,
        priority.source?.occurrence ??
          actionDate(linked.list.type, linked.list.areaId, linked.list.cardId),
      );
    next = {
      text: linked?.task.text ?? priority.text,
      checked: priorityStatus(priority, linked) === 'done',
      disabled: Boolean((priority.source && !linked) || unavailable),
    };
  }
  const key = JSON.stringify(target);
  const previous = completionSnapshots.get(key);
  if (
    previous?.text === next.text &&
    previous.checked === next.checked &&
    previous.disabled === next.disabled &&
    previous.title === next.title
  )
    return previous;
  const frozen = Object.freeze(next);
  completionSnapshots.set(key, frozen);
  return frozen;
}
/** @type {typeof import('../compat/runtime-contracts').completeAction} */
export function completeAction(target, checked) {
  const current = readCompletion(target);
  if (!current || current.disabled) return false;
  if (target.kind === 'focus') applyFocusCompletion(target.priorityId, checked);
  else {
    const { type, areaId, cardId, itemId } = target.source;
    applyTaskCompletion(type, areaId, cardId, itemId, checked, target.occurrence);
  }
  return true;
}
let initialized = false;
export function initializeActionCompletionModule() {
  if (initialized) return;
  initialized = true;
  completionSnapshots = new Map();
}
