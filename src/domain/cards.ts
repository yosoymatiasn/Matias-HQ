export const checklistTitle = 'Checklist';

/** Existing v1 fields used by migrated cards. These are not a new storage schema. */
export interface CardSource {
  readonly ownerId: string;
  readonly cardId: string;
}

export interface LinkVisualV1 {
  icon?: string;
  mediaId?: string;
  hideFavicon?: boolean;
}

export interface LinkV1 {
  id: string;
  name: string;
  url: string;
  visual?: LinkVisualV1;
}

export interface CardMetadataV1 {
  id: string;
  title: string;
  appearance?: 'compact' | 'fill';
  tabId?: string;
  width?: 'half' | 'full' | 'wide';
}

export interface NotesCardV1 extends CardMetadataV1 {
  type: 'notes';
  checkInIds?: string[];
  note?: string;
}

export interface LinksCardV1 extends CardMetadataV1 {
  type: 'links';
  items?: LinkV1[];
  linkLayout?: 'list' | 'grid';
  visual?: LinkVisualV1;
}

export interface PinnedCardV1 {
  id: string;
  type: 'pinned';
  areaId: string;
  cardId: string;
}

export type CardV1 =
  | NotesCardV1
  | LinksCardV1
  | ReadingCardV1
  | PinnedCardV1
  | (CardMetadataV1 & {
      type: 'tasks' | 'routine' | 'photos' | 'upcoming' | 'music-favorites' | 'facts' | 'moments';
    });

/** The card-facing part of an Area, person, Dashboard or Pinboard owner. */
export interface CardOwnerV1 {
  cards: CardV1[];
  notes?: string;
  links?: LinkV1[];
}

export interface CardSnapshot {
  readonly source: CardSource;
  readonly label: string;
}

export interface NoteSnapshot extends CardSnapshot {
  readonly text: string;
  readonly rows: number;
}

export interface LinkSnapshot {
  readonly id: string;
  readonly name: string;
  readonly url: string;
  readonly visual?: Readonly<LinkVisualV1>;
  readonly image?: string;
}

export interface LinksSnapshot extends CardSnapshot {
  readonly compact: boolean;
  readonly layout: 'list' | 'grid';
  readonly items: readonly LinkSnapshot[];
}

export interface ReadingItemV1 {
  id: string;
  title: string;
  source: string;
  kind: string;
  minutes: string;
  url: string;
  text?: string;
  read?: boolean;
}

export interface ReadingCardV1 extends CardMetadataV1 {
  type: 'reading';
  items: ReadingItemV1[];
  readingPickId?: string;
  offset?: number;
}

export type ReadingAction = 'open' | 'read' | 'another' | 'manage' | 'add';
export interface ReadingCopy {
  readonly read: string;
  readonly mark: string;
  readonly another: string;
  readonly empty: string;
  readonly caughtUp: string;
  readonly manage: string;
  readonly add: string;
}
export interface ReadingPickSnapshot {
  readonly id: string;
  readonly title: string;
  readonly meta: string;
  readonly url: string;
  readonly hasText: boolean;
}
export interface ReadingSnapshot extends CardSnapshot {
  readonly copy: ReadingCopy;
  readonly item: ReadingPickSnapshot | null;
  readonly total: number;
  readonly unread: number;
}

export type CardHeaderVariant = 'standard' | 'scheduled-routine';

/** Source content plus optional Dashboard placement; placement never owns the title. */
export interface CardHeaderSnapshot extends CardSnapshot {
  readonly title: string;
  readonly kind:
    | 'notes'
    | 'links'
    | 'reading'
    | 'tasks'
    | 'routine'
    | 'photos'
    | 'upcoming'
    | 'music-favorites'
    | 'check-ins';
  readonly variant: CardHeaderVariant;
  readonly progress: string;
  readonly addPhotoLabel?: string;
  readonly restoreId?: string;
  readonly icon?: string;
  readonly image?: string;
  readonly origin?: Readonly<{ label: string; href: string }>;
}
export interface FinishTitleOptions {
  cancel?: boolean;
  restoreFocus?: boolean;
  rendering?: boolean;
}
