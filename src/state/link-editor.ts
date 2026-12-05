import type { CardSource } from '../domain/cards';
import type { SettingsOption } from './card-settings';

export interface LinkEditorDraft {
  name: string;
  url: string;
  icon: string;
  mediaId: string;
  hideFavicon?: boolean;
}
export interface LinkEditorSession {
  readonly opening: Readonly<{
    source: CardSource;
    editing: boolean;
    initial: Readonly<LinkEditorDraft>;
    customVisual: boolean;
    media: readonly SettingsOption[];
  }>;
  commit(draft: LinkEditorDraft): boolean;
  remove(keyboard: boolean): boolean;
  close(): void;
  invalidate(): void;
}
export interface LinkEditorHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface LinkEditorRenderer {
  mount(hosts: LinkEditorHosts, session: LinkEditorSession): () => boolean;
  unmount(): void;
}
