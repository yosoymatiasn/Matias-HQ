export interface AppearanceDraft {
  palette: string;
  mode: 'light' | 'dark';
  gridSpacing: string;
  pageGridSpacing: string;
}
export interface AppearanceSession {
  readonly opening: Readonly<{
    initial: Readonly<AppearanceDraft>;
    portalId?: string;
    palettes: readonly Readonly<{ id: string; name: string; description: string }>[];
    spacing: readonly Readonly<{ id: string; label: string }>[];
  }>;
  preview(draft: AppearanceDraft): void;
  commit(draft: AppearanceDraft): boolean;
  close(): void;
  invalidate(): void;
}
export interface AppearanceRenderer {
  mount(host: HTMLDialogElement, session: AppearanceSession): void;
  unmount(): void;
}
