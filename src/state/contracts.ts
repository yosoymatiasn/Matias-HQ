import type {
  CardSource,
  LinksSnapshot,
  NoteSnapshot,
  ReadingSnapshot,
  ReadingAction,
} from '../domain/cards';
export type {
  CardSource,
  LinksSnapshot,
  NoteSnapshot,
  ReadingSnapshot,
  ReadingAction,
} from '../domain/cards';

export interface LegacyRenderer {
  mount(): void;
  unmount(): void;
}

/** One workspace, immutable projections, explicit feature commands. */
export interface HqBridge {
  subscribe(listener: () => void): () => void;
  getNote(ownerId: string, cardId: string): NoteSnapshot | null;
  updateNote(ownerId: string, cardId: string, text: string): void;
  getLinks(source: CardSource): LinksSnapshot | null;
  openLinkEditor(source: CardSource, linkId?: string): void;
  getReading(source: CardSource): ReadingSnapshot | null;
  readingAction(source: CardSource, action: ReadingAction, itemId?: string, pinId?: string): void;
  attachRenderer(renderer: LegacyRenderer): () => void;
  /** Called by the retained runtime, not by React components. */
  notify(): void;
  beforeRender(): void;
  afterRender(): void;
}

export interface CardFeatureProps {
  bridge: HqBridge;
  source: CardSource;
}

declare global {
  interface Window {
    hqBridge: HqBridge;
  }
}
