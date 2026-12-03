import type { RoutineSchedule } from './routine-schedule';

/** A dialog session projects settings; the retained transaction owns writes and undo. */
export interface SettingsOption {
  readonly value: string;
  readonly label: string;
}
export type CardSetting =
  | 'cardView'
  | 'compactCardTitle'
  | 'cardTint'
  | 'cardWidth'
  | 'linkLayout'
  | 'cardTab'
  | 'galleryFrame'
  | 'galleryThumbnailSize'
  | 'routineNote';
export interface CardSettingsSession {
  readonly initial: Readonly<{
    kind:
      | 'notes'
      | 'links'
      | 'reading'
      | 'tasks'
      | 'music-favorites'
      | 'routine'
      | 'photos'
      | 'upcoming'
      | 'check-ins';
    compactAvailable: boolean;
    compactMenu: boolean;
    addPhotoLabel: string;
    routine: Readonly<{ note: string; schedule: RoutineSchedule | null }> | null;
    gallery: GallerySettings | null;
    upcoming: UpcomingSettings | null;
    checkIns: Readonly<{ options: readonly SettingsOption[]; selected: readonly string[] }> | null;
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
  changeRoutine(schedule: RoutineSchedule): string;
  changeUpcoming(sources: UpcomingSources, days: number): boolean;
  changeCheckIns(ids: readonly string[]): boolean;
  describeUpcoming(sources: UpcomingSources, days: number): UpcomingDescription;
  getGallery(): GallerySettings | null;
  addPhoto(): void;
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

export interface GallerySettings {
  readonly frame: string;
  readonly size: string;
  readonly shape: string;
  readonly strip: boolean;
  readonly single: boolean;
  readonly multi: boolean;
  readonly frames: readonly SettingsOption[];
  readonly sizes: readonly SettingsOption[];
  readonly photos: readonly Readonly<{ image: string; x: number; y: number }>[];
}
export type UpcomingKind = 'tasks' | 'nyc';
export interface UpcomingSources {
  tasks: string[][] | null;
  nyc: string[] | null;
}
export interface UpcomingDescription {
  readonly summary: readonly string[];
  readonly groups: readonly Readonly<{
    kind: UpcomingKind;
    label: string;
    all: string;
    selection: string;
    options: readonly SettingsOption[];
  }>[];
}
export interface UpcomingSettings {
  readonly sources: UpcomingSources;
  readonly days: number;
  readonly windows: readonly number[];
}
