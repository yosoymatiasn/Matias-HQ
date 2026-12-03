export interface SearchResults {
  readonly rows: readonly Readonly<{
    index: number;
    title: string;
    context: string;
    type: string;
  }>[];
  readonly status: string;
  readonly hidden: boolean;
}
export interface SearchSession {
  readonly current: Readonly<{ value: string; label: string }> | null;
  read(query: string, scope: string): SearchResults;
  open(index: number): void;
  close(): void;
  invalidate(): void;
}
export interface SearchRenderer {
  mount(host: HTMLDialogElement, session: SearchSession): void;
  unmount(): void;
}
