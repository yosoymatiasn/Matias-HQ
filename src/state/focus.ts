import type { CompletionTarget } from './action-completion';
import type { ActionSource } from '../domain/actions';
import type { ActionButtonsTarget } from './action-buttons';
import type { ActionTiming, RoutineReadingView } from './action-row';
import type { ActionDetailsDraft, ActionDetailsResult } from './action-details';
export type FocusTarget = Extract<CompletionTarget, { kind: 'focus' }>;
export interface FocusRowSnapshot {
  readonly source?: ActionSource;
  readonly text: string;
  readonly notes: string;
  readonly inline: boolean;
  readonly links: ActionDetailsDraft['links'];
  readonly buttons: ActionButtonsTarget;
  readonly timing: ActionTiming | null;
  readonly reading: RoutineReadingView | null;
  readonly occurrence?: string;
  readonly hasMusic: boolean;
  readonly href?: string;
  readonly name?: string;
  readonly linked: boolean;
  readonly missing: boolean;
  readonly unavailable: boolean;
  readonly cue?: string;
  readonly short?: string;
  readonly shortDone: boolean;
  readonly status: 'pending' | 'short' | 'done';
}
export type FocusEditorDraft = Pick<ActionDetailsDraft, 'text' | 'notes' | 'links'>;
export interface FocusEditorOpening {
  readonly target: FocusTarget;
  readonly initial: FocusEditorDraft;
}
export interface FocusEditorSession {
  readonly opening: FocusEditorOpening;
  commit(draft: FocusEditorDraft): ActionDetailsResult;
  close(): void;
  invalidate(): void;
}
export interface FocusEditorRenderer {
  mount(fields: HTMLElement, session: FocusEditorSession): () => boolean;
  unmount(): void;
}
