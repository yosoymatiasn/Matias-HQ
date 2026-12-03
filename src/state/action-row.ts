import type { ActionSource } from '../domain/actions';
import type { CompletionTarget } from './action-completion';
import type { ActionButtonsTarget } from './action-buttons';

export interface ActionRowTarget {
  readonly source: ActionSource;
  readonly upcoming?: Readonly<{
    date: string;
    today?: string;
    name: string;
    href?: string;
    now?: string;
  }>;
}
export type ActionTiming =
  | Readonly<{ kind: 'repeat'; label: string }>
  | Readonly<{ kind: 'deadline'; date: string; shortDate: string; label: string; urgency: string }>;
export type RoutineReadingView =
  | Readonly<{ status: string }>
  | Readonly<{ itemId: string; title: string; hasText: boolean; url?: string }>;
export interface ActionRowSnapshot {
  readonly done: boolean;
  readonly text: string;
  readonly notes: string;
  readonly inline: boolean;
  readonly occurrence: string;
  readonly completion: CompletionTarget | null;
  readonly buttons: ActionButtonsTarget;
  readonly links: readonly Readonly<{ name: string; url: string }>[];
  readonly timing: ActionTiming | null;
  readonly dateButton: boolean;
  readonly reading: RoutineReadingView | null;
  readonly hasMusic: boolean;
}
export interface ActionMusicSnapshot {
  readonly reference: string;
  readonly taskText: string;
  readonly text: string;
  readonly label: string;
  readonly playing: boolean;
  readonly progress: Readonly<{
    label: string;
    duration: number;
    position: number;
    finished: boolean;
    elapsed: string;
  }> | null;
}
