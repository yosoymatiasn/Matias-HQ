import type { PersonDetail } from '../domain/person-details';

export interface PeopleViewTarget {
  readonly kind: 'directory' | 'profile';
  readonly personId?: string;
  readonly restoreId?: string;
}
export type PeopleViewSnapshot =
  | Readonly<{
      kind: 'directory';
      upcoming: readonly Readonly<{
        id: string;
        title: string;
        href: string;
        date: string;
        dateLabel: string;
      }>[];
      people: readonly Readonly<{ id: string; name: string; href: string; open: number }>[];
    }>
  | Readonly<{
      kind: 'profile';
      details: readonly Readonly<{ key: PersonDetail; label: string; value: string }>[];
    }>;
