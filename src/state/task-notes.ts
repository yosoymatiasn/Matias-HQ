export interface TaskNoteSource {
  id: string;
  text: string;
  notes?: string;
}
export interface TaskNotesSession {
  readonly opening: Readonly<{ name: string; notes: string }>;
  update(value: string): void;
  invalidate(): void;
}
export interface TaskNotesRenderer {
  mount(host: HTMLDialogElement, session: TaskNotesSession): void;
  unmount(): void;
}
