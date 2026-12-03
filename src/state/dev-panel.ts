export interface DevNoteView {
  readonly id: string;
  readonly text: string;
  readonly date: string;
  readonly done: boolean;
  readonly dateLabel: string;
  readonly page: string;
  readonly pageLabel: string;
}
export interface DevPanelView {
  readonly board: string;
  readonly open: readonly DevNoteView[];
  readonly done: readonly DevNoteView[];
  readonly undo: boolean;
  readonly feedback: boolean;
  readonly message: string;
}
export interface DevPanelCommands {
  saveBoard(value: string): boolean;
  add(value: string): string | undefined;
  edit(id: string, value: string): void;
  text(id: string): string;
  flush(): void;
  change(id: string, remove: boolean): { reopen: boolean } | null;
  undo(): { id: string; doneDate?: string } | null;
  status(message: string): void;
}
export interface DevPanelRenderer {
  render(host: HTMLDialogElement, view: DevPanelView): void;
  editBoard(open: boolean): void;
  unmount(): void;
}
