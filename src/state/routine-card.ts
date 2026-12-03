import type { CardSource } from '../domain/cards';
import type { ActionRowTarget } from './action-row';
export interface RoutineCardTarget extends CardSource {
  readonly scheduled: boolean;
  readonly restoreId?: string;
}
export interface RoutineCardSnapshot {
  readonly note: string;
  readonly rows: readonly ActionRowTarget[];
}
