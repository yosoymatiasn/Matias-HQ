import type { ActionSource } from '../domain/actions';

/** Focus may retain an occurrence different from the source's current routine day. */
export type CompletionTarget =
  | Readonly<{ kind: 'task'; source: ActionSource; occurrence?: string; inputId?: string }>
  | Readonly<{
      kind: 'focus';
      priorityId: string;
      day: string;
      restoreId?: string;
      sourceKey: string;
    }>;
export interface CompletionSnapshot {
  readonly text: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly title?: string;
}
