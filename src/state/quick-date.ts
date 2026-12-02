export interface QuickDateSession {
  readonly dueDate: string;
  save(value: string): boolean;
}
export interface QuickDateRenderer {
  mount(form: HTMLFormElement, session: QuickDateSession): void;
  unmount(form: HTMLFormElement): void;
}
