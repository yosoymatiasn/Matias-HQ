export type AreaEditorRequest = { kind: 'area'; id?: string } | { kind: 'tab'; id: string };
export interface AreaDraft {
  name: string;
  description: string;
  icon: string;
  groupId: string;
  includePeople: boolean;
}
export interface AreaEditorSession {
  readonly opening: Readonly<{
    kind: 'area' | 'tab';
    editing: boolean;
    initial: Readonly<AreaDraft>;
    groups: readonly Readonly<{ id: string; name: string }>[];
    includePeople: boolean;
    addTab: boolean;
    addPeopleTab: boolean;
  }>;
  commit(draft: AreaDraft): boolean;
  remove(): Promise<boolean>;
  addTab(): void;
  addPeopleTab(): void;
  close(): void;
  invalidate(): void;
}
export interface AreaEditorHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface AreaEditorRenderer {
  mount(hosts: AreaEditorHosts, session: AreaEditorSession): () => boolean;
  unmount(): void;
}
