export type { ActionSource } from '../domain/actions';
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
