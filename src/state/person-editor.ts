import type { PersonDetail } from '../domain/person-details';

export interface PersonDraft {
  name: string;
  basedIn: string;
  connection: string;
  month: string;
  day: string;
  year: string;
  areaIds?: readonly string[];
}
export interface PersonEditorArea {
  readonly id: string;
  readonly name: string;
}
export interface PersonEditorMatch {
  readonly id: string;
  readonly name: string;
  readonly areaNames: readonly string[];
  readonly inRoster: boolean;
}
export interface PersonEditorSession {
  readonly opening: Readonly<{
    editing: boolean;
    summary: string;
    enabledDetails: readonly PersonDetail[];
    months: readonly string[];
    areas: readonly PersonEditorArea[];
    roster: Readonly<PersonEditorArea> | null;
    people: readonly PersonEditorMatch[];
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
