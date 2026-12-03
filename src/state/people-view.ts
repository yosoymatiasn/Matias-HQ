export interface PeopleViewTarget {
  readonly kind: 'directory' | 'profile';
  readonly personId?: string;
  readonly restoreId?: string;
}
export type PeopleViewSnapshot =
  | Readonly<{
      kind: 'directory';
      people: readonly Readonly<{ id: string; name: string; href: string; open: number }>[];
    }>
  | Readonly<{ kind: 'profile'; birthday: string; obsidian: string }>;
