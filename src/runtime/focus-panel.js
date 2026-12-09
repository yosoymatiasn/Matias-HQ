import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { day, queueInlineEdit, state } from './app.js';
import { focusTarget } from './focus-controls.js';
import { focusPanel, getTodayPlan, todayPlan } from './today-plan.js';
/** @type {typeof import('../compat/runtime-contracts').focusPanelSnapshots} */
export let focusPanelSnapshots;
/** @type {typeof import('../compat/runtime-contracts').focusPanelTarget} */
export function focusPanelTarget() {
  return Object.freeze({
    day: day(),
    restoreId: state.restoreId,
  });
}
export function currentFocusPanel(target) {
  return target.day === day() && target.restoreId === state.restoreId;
}
/** @type {typeof import('../compat/runtime-contracts').readFocusPanel} */
export function readFocusPanel(target) {
  if (!currentFocusPanel(target)) return null;
  const plan = todayPlan(target.day);
  return cacheActionRowProjection(focusPanelSnapshots, JSON.stringify(target), {
    intention: plan?.intention ?? '',
    showFirstActionHint: state.firstActionPending === true,
    priorities: (plan?.priorities ?? []).map((priority) => focusTarget(priority.id)),
  });
}
/** @type {typeof import('../compat/runtime-contracts').updateFocusIntention} */
export function updateFocusIntention(target, value) {
  if (!currentFocusPanel(target)) return;
  queueInlineEdit(`intention:${target.day}`, () => {
    if (target.restoreId !== state.restoreId) return false;
    getTodayPlan(target.day).intention = value;
    return true;
  });
}
/** @type {typeof import('../compat/runtime-contracts').restoreFocusPanel} */
export function restoreFocusPanel(host) {
  if (!comparisonRenderers) return;
  const template = document.createElement('template');
  template.innerHTML = focusPanel();
  host.replaceChildren(...template.content.firstElementChild.childNodes);
}
let initialized = false;
export function initializeFocusPanelModule() {
  if (initialized) return;
  initialized = true;
  focusPanelSnapshots = new Map();
}
