export interface PersonDraft {
  name: string;
  referenceLink: string;
  month: string;
  day: string;
  year: string;
}
export interface PersonEditorSession {
  readonly opening: Readonly<{
    editing: boolean;
    summary: string;
    months: readonly string[];
    initial: Readonly<PersonDraft>;
  }>;
  commit(draft: PersonDraft): { ok: boolean; error?: string };
  remove(): Promise<boolean>;
  close(): void;
  invalidate(): void;
}
export interface PersonEditorHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface PersonEditorRenderer {
  mount(hosts: PersonEditorHosts, session: PersonEditorSession): () => boolean;
  unmount(): void;
}
