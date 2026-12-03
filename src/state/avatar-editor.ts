export interface AvatarCrop {
  x: number;
  y: number;
  zoom: number;
}
export interface AvatarDraft {
  mediaId?: string;
  crop: AvatarCrop;
}
export interface AvatarEditorSession {
  readonly opening: Readonly<{
    photos: readonly Readonly<{ id: string; image: string; label: string }>[];
    current: number;
    crop: Readonly<AvatarCrop>;
    defaultCrop: Readonly<AvatarCrop>;
  }>;
  commit(draft: AvatarDraft): boolean;
  close(): void;
  invalidate(): void;
}
export interface AvatarEditorRenderer {
  mount(host: HTMLElement, session: AvatarEditorSession): () => boolean;
  unmount(): void;
}
