export interface RoutineSchedule {
  readonly mode: 'always' | 'window' | 'off';
  readonly start?: string;
  readonly end?: string;
}
/** The retained live-card transaction owns immediate writes and grouped undo. */
export interface RoutineScheduleSession {
  readonly initial: RoutineSchedule;
  change(next: RoutineSchedule): string;
  close(): void;
  invalidate(): void;
}
export interface RoutineScheduleRenderer {
  mount(host: HTMLElement, session: RoutineScheduleSession): void;
  unmount(): void;
}
