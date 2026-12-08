export interface TopBarSnapshot {
  readonly title: string;
  readonly date: string;
  readonly dashboard: boolean;
  readonly areaPage: boolean;
  readonly ownerId: string;
  readonly personId: string;
  readonly personLabel: string;
  readonly parentHref: string;
  readonly parentLabel: string;
  readonly storageOK: boolean;
  readonly avatar: Readonly<{ image: string; x: number; y: number; zoom: number }> | null;
}
export interface PortalTabsSnapshot {
  readonly ownerId: string;
  readonly restoreId?: string;
  readonly label: string;
  readonly people: boolean;
  readonly canRename: boolean;
  readonly canRemove: boolean;
  readonly activeId: string;
  readonly activeTitle: string;
  readonly links: readonly Readonly<{
    id: string;
    href: string;
    title: string;
    current: boolean;
    reorderId?: string;
  }>[];
}
export type TopBarAction =
  | 'history'
  | 'search'
  | 'area'
  | 'person'
  | 'display-name'
  | 'profile-avatar'
  | 'media-library'
  | 'theme'
  | 'appearance';
export type PortalTabAction = 'add' | 'remove';
