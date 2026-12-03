import type { CardSource } from '../domain/cards';
import type { SettingsOption } from './card-settings';
export interface PhotoCrop {
  x: number;
  y: number;
}
export interface PhotoFrame extends PhotoCrop {
  shape: string;
}
export interface GalleryDraft {
  title: string;
  detail: string;
  url: string;
  preview: string;
  mediaId?: string;
  moveToPhotoId?: string;
  crop: PhotoCrop;
}
export interface GalleryDialogRequest {
  readonly source: CardSource;
  readonly kind: 'view' | 'edit';
  readonly itemId?: string;
  readonly frame?: Readonly<PhotoFrame>;
}
export interface GalleryCommitResult {
  readonly ok: boolean;
  readonly error?: string;
}
export type GalleryDialogOpening =
  | Readonly<{ kind: 'view'; name: string; preview: string; detail: string; url: string }>
  | Readonly<{
      kind: 'edit';
      editing: boolean;
      label: string;
      frame: Readonly<PhotoFrame>;
      initial: Readonly<GalleryDraft>;
      media: readonly SettingsOption[];
      positions: readonly SettingsOption[];
      currentPhotoId?: string;
      originalURL: string;
    }>;
export interface GalleryDialogSession {
  readonly opening: GalleryDialogOpening;
  commit(draft: GalleryDraft): GalleryCommitResult;
  prepare(file: File): Promise<string | undefined>;
  media(id: string): Readonly<{ id: string; image: string }> | undefined;
  remove(keyboard: boolean): boolean;
  close(): void;
  invalidate(): void;
}
export interface GalleryDialogHosts {
  fields: HTMLElement;
  secondary: HTMLElement;
}
export interface GalleryDialogRenderer {
  mount(hosts: GalleryDialogHosts, session: GalleryDialogSession): () => boolean;
  unmount(): void;
}
