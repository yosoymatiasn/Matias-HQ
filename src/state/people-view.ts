import type { PersonDetail } from '../domain/person-details';

export interface PeopleViewTarget {
  readonly kind: 'directory' | 'profile';
  readonly areaId?: string;
  readonly personId?: string;
  readonly restoreId?: string;
}
export interface PeopleAreaLink {
  readonly id: string;
  readonly name: string;
  readonly href: string;
}
export interface PeopleEntry {
  readonly id: string;
  readonly name: string;
  readonly href: string;
  readonly open: number;
  readonly areas: readonly PeopleAreaLink[];
}
export interface PeopleDirectorySnapshot {
  readonly kind: 'directory';
  readonly area?: PeopleAreaLink;
  readonly directoryHref: string;
  readonly emptyMessage: string;
  readonly people: readonly PeopleEntry[];
  readonly groups: readonly Readonly<{ area?: PeopleAreaLink; people: readonly PeopleEntry[] }>[];
  readonly upcoming: readonly Readonly<{
    id: string;
    title: string;
    href: string;
    date: string;
    dateLabel: string;
  }>[];
}
export type PeopleViewSnapshot =
  | PeopleDirectorySnapshot
  | Readonly<{
      kind: 'profile';
      details: readonly Readonly<{ key: PersonDetail; label: string; value: string }>[];
      areas: readonly PeopleAreaLink[];
    }>;
