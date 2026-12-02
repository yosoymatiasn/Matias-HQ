/** Identity belongs to the source list; Focus and Upcoming only display it. */
export interface ActionSource {
  readonly type: 'priorities' | 'tasks' | 'area-task' | 'routine' | 'person-task';
  readonly areaId: string;
  readonly cardId: string;
  readonly itemId: string;
  readonly taskKey?: string;
  readonly restoreId?: string;
}
export type ActionTextField = 'text' | 'notes';
export interface ActionTextSnapshot {
  readonly text: string;
  readonly notes: string;
}
export interface FinishActionTextOptions {
  cancel?: boolean;
  restoreFocus?: boolean;
  rendering?: boolean;
}
