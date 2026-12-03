import { queueInlineEdit, state } from './app.js';
import { taskNotesDialog, updateTaskNotes } from './task-dates.js';
export // One shared immediate-edit/debounced-save transaction for both views.
function queueTaskNotes(findTask, value, restoreId = state.restoreId) {
  const task = findTask?.();
  if (!task || restoreId !== state.restoreId) return;
  queueInlineEdit(JSON.stringify(['task-notes', task.id]), () => {
    if (restoreId !== state.restoreId) return false;
    const current = findTask();
    if (!current) return false;
    updateTaskNotes(current, value);
    return true;
  });
}
/** @type {typeof import('../compat/runtime-contracts').createTaskNotesSession} */
export function createTaskNotesSession(renderer, findTask) {
  const task = findTask(),
    restoreId = state.restoreId;
  let active = true;
  const session = {
    opening: Object.freeze({
      name: task.text,
      notes: task.notes ?? '',
    }),
    update(value) {
      if (active && taskNotesDialog.open && restoreId === state.restoreId)
        queueTaskNotes(findTask, value, restoreId);
    },
    invalidate() {
      active = false;
    },
  };
  renderer.mount(taskNotesDialog, session);
  return session;
}
let initialized = false;
export function initializeTaskNotesModule() {
  if (initialized) return;
  initialized = true;
}
