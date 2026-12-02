/** A dialog session projects settings; the retained transaction owns writes and undo. */
export interface SettingsOption {
  readonly value: string;
  readonly label: string;
}
export type CardSetting =
  'cardView' | 'compactCardTitle' | 'cardTint' | 'cardWidth' | 'linkLayout' | 'cardTab';
export interface CardSettingsSession {
  readonly initial: Readonly<{
    kind: 'notes' | 'links' | 'reading' | 'tasks' | 'music-favorites';
    compactAvailable: boolean;
    widthOptions: readonly SettingsOption[];
    title: string;
    compact: boolean;
    addLink: boolean;
    width: string;
    tint: string;
    layout: string;
    tab: string;
    icon: string;
    mediaId: string;
    customVisual: boolean;
    canPin: boolean;
    pinned: boolean;
    canRemove: boolean;
    readingLabel: string;
    colors: readonly SettingsOption[];
    tabs: readonly SettingsOption[];
    destinations: readonly SettingsOption[];
    media: readonly SettingsOption[];
  }>;
  change(name: CardSetting, value: string): void;
  changeVisual(icon: string, mediaId: string): void;
  setPinned(pinned: boolean): void;
  move(destination: string): void;
  remove(): Promise<void>;
  addLink(): void;
  manageReadings(): void;
  close(): void;
  subscribeWidth(listener: () => void): () => void;
  getWidthNote(): string;
}
export interface SettingsHosts {
  fields: HTMLElement;
  heading: HTMLElement;
  secondary: HTMLElement;
}
export interface SettingsRenderer {
  mount(hosts: SettingsHosts, session: CardSettingsSession): void;
  unmount(): void;
}
