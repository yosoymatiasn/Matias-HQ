// @ts-check
import { saveInlineEdits } from '../app.js';
import { taskNotesDialog } from '../task-dates.js';
import { createTaskNotesSession } from '../task-notes.js';

export function createTaskNotesBridge() {
  /** @type {import('../../state/task-notes').TaskNotesRenderer | undefined} */
  let taskNotesRenderer;
  /** @type {import('../../state/task-notes').TaskNotesSession | undefined} */
  let taskNotesSession;
  function closeTaskNotesView() {
    taskNotesSession?.invalidate();
    taskNotesSession = undefined;
    taskNotesRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryTaskNotes" | "closeTaskNotesView" | "attachTaskNotesRenderer">} */
  const commands = {
    tryTaskNotes(findTask) {
      if (!taskNotesRenderer) return false;
      taskNotesSession = createTaskNotesSession(taskNotesRenderer, findTask);
      return true;
    },
    closeTaskNotesView,
    attachTaskNotesRenderer(next) {
      saveInlineEdits();
      taskNotesDialog.close();
      closeTaskNotesView();
      taskNotesRenderer = next;
      return () => {
        if (taskNotesRenderer !== next) return;
        saveInlineEdits();
        taskNotesDialog.close();
        closeTaskNotesView();
        taskNotesRenderer = undefined;
      };
    },
  };
  return commands;
}
