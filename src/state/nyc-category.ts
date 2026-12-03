export interface NycCategoryDraft {
  name: string;
  layout: string;
  icon: string;
  mediaId: string;
}
export interface NycCategorySession {
  readonly opening: Readonly<{
    editing: boolean;
    customVisual: boolean;
    initial: Readonly<NycCategoryDraft>;
    media: readonly Readonly<{ value: string; label: string }>[];
  }>;
  changeName(raw: string): void;
  resetName(): string;
  changeLayout(layout: string): void;
  changeVisual(icon: string, mediaId: string): void;
  commit(draft: NycCategoryDraft): boolean;
  remove(): Promise<boolean>;
  close(): void;
  invalidate(): void;
}
export interface NycCategoryHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface NycCategoryRenderer {
  mount(hosts: NycCategoryHosts, session: NycCategorySession): () => boolean;
  unmount(): void;
}
