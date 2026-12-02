// Panel projections and intention edits use the existing dated plan and inline-save queue.
const focusPanelSnapshots = new Map();
function focusPanelTarget() {
  return Object.freeze({ day: day(), restoreId: state.restoreId });
}
function currentFocusPanel(target) {
  return target.day === day() && target.restoreId === state.restoreId;
}
function readFocusPanel(target) {
  if (!currentFocusPanel(target)) return null;
  const plan = todayPlan(target.day);
  return cacheActionRowProjection(focusPanelSnapshots, JSON.stringify(target), {
    intention: plan?.intention ?? '',
    priorities: (plan?.priorities ?? []).map((priority) => focusTarget(priority.id)),
  });
}
function updateFocusIntention(target, value) {
  if (!currentFocusPanel(target)) return;
  queueInlineEdit(`intention:${target.day}`, () => {
    if (target.restoreId !== state.restoreId) return false;
    getTodayPlan(target.day).intention = value;
    return true;
  });
}
function restoreFocusPanel(host) {
  const template = document.createElement('template');
  template.innerHTML = focusPanel();
  host.replaceChildren(...template.content.firstElementChild.childNodes);
}
