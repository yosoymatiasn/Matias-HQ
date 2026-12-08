/** Navigation projects labels and placement only; workspace content stays in the legacy store. */
export interface SidebarLink {
  readonly id: string;
  readonly href: string;
  readonly icon: string;
  readonly label: string;
}
export interface SidebarSection {
  readonly id: string;
  readonly label: string;
  readonly collapsed: boolean;
  readonly links: readonly SidebarLink[];
}
export interface SidebarSnapshot {
  readonly activeHref: string;
  readonly homeLabel: string;
  readonly pinned: boolean;
  readonly canAddPeople: boolean;
  readonly sections: readonly SidebarSection[];
}
