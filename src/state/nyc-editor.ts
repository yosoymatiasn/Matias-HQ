import type { ActionSchedule } from './action-details';
export interface NycScheduleDraft extends ActionSchedule {
  readonly date?: string;
  readonly label?: string;
  readonly time?: string;
  readonly endTime?: string;
  readonly timeZone?: string;
  readonly url?: string;
}
export interface NycEditorDraft {
  url: string;
  name: string;
  section: string;
  note: string;
  neighborhood: string;
  tags: string;
  flags: readonly string[];
  schedules: readonly NycScheduleDraft[];
  icon: string;
  mediaId: string;
  hideFavicon?: boolean;
}
export type NycEditorResult =
  { ok: true } | { ok: false; field: 'source' | 'url' | 'schedule'; error?: string };
export interface NycEditorSession {
  readonly opening: Readonly<{
    editing: boolean;
    customVisual: boolean;
    initial: Readonly<NycEditorDraft>;
    categories: readonly Readonly<{ value: string; label: string }>[];
    flags: readonly Readonly<{ value: string; label: string }>[];
    media: readonly Readonly<{ value: string; label: string }>[];
  }>;
  commit(draft: NycEditorDraft): NycEditorResult;
  archive(keyboard: boolean): boolean;
  close(): void;
  invalidate(): void;
}
export interface NycEditorHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface NycEditorRenderer {
  mount(hosts: NycEditorHosts, session: NycEditorSession): () => boolean;
  unmount(): void;
}
