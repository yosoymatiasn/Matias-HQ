import type { CardSource } from '../domain/cards';
export interface GalleryCardTarget extends CardSource {
  readonly restoreId?: string;
  readonly sharedPhotoId?: string;
  readonly pinId?: string;
}
export interface GalleryPhoto {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
  readonly preview: string;
  readonly url: string;
  readonly frame: { readonly shape: string; readonly x: number; readonly y: number };
}
export interface GalleryCardSnapshot {
  readonly label: string;
  readonly title: string;
  readonly cardLabel: string;
  readonly featured: boolean;
  readonly strip: boolean;
  readonly shape: string;
  readonly size: string;
  readonly items: readonly GalleryPhoto[] | null;
}
