/** A read-only projection of the existing v1 workspace, not a second store. */
export interface NoteSnapshot {
  readonly text: string;
  readonly label: string;
  readonly rows: number;
}

export interface LegacyRenderer {
  mount(): void;
  unmount(): void;
}

/** Add a feature command here only when a React feature actually needs it. */
export interface HqBridge {
  subscribe(listener: () => void): () => void;
  getNote(ownerId: string, cardId: string): NoteSnapshot | null;
  updateNote(ownerId: string, cardId: string, text: string): void;
  attachRenderer(renderer: LegacyRenderer): () => void;
}

declare global {
  interface Window {
    hqBridge: HqBridge;
  }
}
