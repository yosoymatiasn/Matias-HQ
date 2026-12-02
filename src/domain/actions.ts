/** A source identity, never a second editable copy of an action. */
export interface ActionSource {
  readonly type: 'priorities' | 'tasks' | 'area-task' | 'routine' | 'person-task';
  readonly areaId: string;
  readonly cardId: string;
  readonly itemId: string;
  readonly taskKey?: string;
  readonly restoreId?: string;
}
