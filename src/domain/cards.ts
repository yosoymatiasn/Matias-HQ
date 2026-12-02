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
  | PinnedCardV1
  | (CardMetadataV1 & {
      type:
        | 'tasks'
        | 'routine'
        | 'photos'
        | 'reading'
        | 'upcoming'
        | 'music-favorites'
        | 'facts'
        | 'moments';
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
