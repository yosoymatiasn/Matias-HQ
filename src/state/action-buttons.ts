import type { ActionSource } from '../domain/actions';
import type { CompletionTarget } from './action-completion';

export type ActionButtonsTarget =
  | Readonly<{ kind: 'source'; source: ActionSource; allowFocus: boolean }>
  | Readonly<{
      kind: 'focus';
      priority: Extract<CompletionTarget, { kind: 'focus' }>;
      details?: ActionSource;
    }>;
export interface ActionButtonsSnapshot {
  readonly text: string;
  readonly showFocus: boolean;
  readonly selected: boolean;
  readonly detailsLabel?: string;
}
export type ActionButtonCommand = 'focus' | 'details' | 'remove';
