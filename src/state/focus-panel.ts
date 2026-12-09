import type { FocusTarget } from './focus';
export interface FocusPanelTarget {
  readonly day: string;
  readonly restoreId?: string;
}
export interface FocusPanelSnapshot {
  readonly intention: string;
  readonly showFirstActionHint: boolean;
  readonly priorities: readonly FocusTarget[];
}
