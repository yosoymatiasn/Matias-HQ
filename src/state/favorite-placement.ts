export interface FavoriteTrack {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
}
export interface FavoritePlacementSession {
  readonly opening: Readonly<{
    choices: readonly Readonly<{ id: string; name: string }>[];
    selected: string;
  }>;
  commit(destination: string): boolean;
  close(): void;
  invalidate(): void;
}
export interface FavoritePlacementRenderer {
  mount(host: HTMLElement, session: FavoritePlacementSession): () => boolean;
  unmount(): void;
}
