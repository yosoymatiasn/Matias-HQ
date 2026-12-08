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
      birthday: string;
      referenceLink: string;
      externalReference: boolean;
    }>;
