export interface OrganizerItem {
  readonly id: string;
  readonly name: string;
  readonly icon?: string;
}
export interface OrganizerSection extends OrganizerItem {
  readonly areas: readonly OrganizerItem[];
}
export interface AreaOrganizerView {
  readonly token: string;
  readonly error: string;
  readonly openMove: Readonly<{ kind: 'area' | 'group'; id: string }> | null;
  readonly sections: readonly OrganizerSection[];
}
export type AreaOrganizerAction =
  'rename' | 'toggle-area' | 'toggle-group' | 'destination' | 'add' | 'remove' | 'up' | 'down';
export interface AreaOrganizerRenderer {
  render(host: HTMLElement, view: AreaOrganizerView): void;
  unmount(): void;
}
