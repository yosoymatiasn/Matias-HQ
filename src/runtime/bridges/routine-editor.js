// @ts-check
import { openSourceRoutineSchedule } from '../card-controls.js';
import { createRoutineScheduleSession } from '../dashboard.js';

export function createRoutineEditorBridge() {
  /** @type {import('../../state/routine-schedule').RoutineScheduleRenderer | undefined} */
  let routineScheduleRenderer;
  /** @type {import('../../state/routine-schedule').RoutineScheduleSession | undefined} */
  let routineScheduleSession;
  function closeRoutineScheduleView() {
    routineScheduleSession?.invalidate();
    routineScheduleSession = undefined;
    routineScheduleRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryRoutineSchedule" | "closeRoutineScheduleView" | "attachRoutineScheduleRenderer" | "openRoutineSchedule">} */
  const commands = {
    tryRoutineSchedule(source, opener) {
      if (!routineScheduleRenderer) return false;
      routineScheduleSession =
        createRoutineScheduleSession(source, opener, routineScheduleRenderer) ?? undefined;
      return Boolean(routineScheduleSession);
    },
    closeRoutineScheduleView,
    attachRoutineScheduleRenderer(next) {
      routineScheduleSession?.close();
      closeRoutineScheduleView();
      routineScheduleRenderer = next;
      return () => {
        if (routineScheduleRenderer !== next) return;
        routineScheduleSession?.close();
        closeRoutineScheduleView();
        routineScheduleRenderer = undefined;
      };
    },
    openRoutineSchedule: openSourceRoutineSchedule,
  };
  return commands;
}
