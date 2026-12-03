import type { CardSource } from '../domain/cards';
export interface MusicFavoritesTarget extends CardSource {
  readonly restoreId?: string;
  readonly pinId?: string;
}
export interface MusicFavoritesSnapshot {
  readonly items: readonly {
    readonly id: string;
    readonly title: string;
    readonly artist: string;
  }[];
}
