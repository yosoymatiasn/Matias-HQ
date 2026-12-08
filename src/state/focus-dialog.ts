/** Immutable options captured when the existing picker/creation dialog opens. */
export type FocusDialogOpening =
  | Readonly<{
      mode: 'pick';
      draft: string;
      choices: readonly Readonly<{ text: string; area: string }>[];
    }>
  | Readonly<{
      mode: 'create';
      draft: string;
      canReturnToPicker: boolean;
      destinations: readonly Readonly<{ value: string; label: string }>[];
    }>;
export interface FocusDialogSession {
  readonly opening: FocusDialogOpening;
  pick(index: number): boolean;
  create(text: string, destination: string): boolean;
  switchMode(draft: string): void;
  close(): void;
  invalidate(): void;
}
export interface FocusDialogHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface FocusDialogRenderer {
  mount(hosts: FocusDialogHosts, session: FocusDialogSession): (submitter?: HTMLElement) => boolean;
  unmount(): void;
}
