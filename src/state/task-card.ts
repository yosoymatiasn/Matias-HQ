import type { CardSource } from '../domain/cards';
import type { ActionRowTarget } from './action-row';
export interface TaskCardTarget extends CardSource {
  readonly transferable: boolean;
  readonly restoreId?: string;
}
export interface TaskCardSnapshot {
  readonly type: 'area-task' | 'person-task';
  readonly areaId: string;
  readonly cardId: string;
  readonly prompt: string;
  readonly disclosureKey: string;
  readonly active: readonly ActionRowTarget[];
  readonly completed: readonly ActionRowTarget[];
}
