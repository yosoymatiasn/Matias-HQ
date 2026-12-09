import type { LinkV1, LinkVisualV1, ReadingItemV1 } from '../domain/cards';
import type { ActionScheduleV1 } from '../domain/recurrence';

/** Persisted v1 shapes, including accepted legacy records. These are not validation results.
 * Unknown extension fields survive encoding. Unchecked historical fields stay unknown rather
 * than pretending that importing an old backup validates them. UI projections remain narrower.
 */
export interface ExtensionsV1 {
  [field: string]: unknown;
}
export interface TaskV1 extends ExtensionsV1 {
  id: string;
  text: string;
  done?: unknown;
  notes?: string;
  links?: { name: string; url: string }[];
  dueDate?: string;
  schedule?: ActionScheduleV1;
  taskKey?: string;
  spotify?: string;
  spotifyProgress?: MusicBookmarkV1 | { finished: true };
  readingRotation?: { areaId: string; cardId: string };
  routineReadingPick?: { date: string; itemId: string };
}
export interface MusicBookmarkV1 extends ExtensionsV1 {
  track: string;
  title: string;
  position: number;
  duration: number;
  albumTrack?: number;
  albumTotal?: number;
  finished?: true;
}
export interface SlotV1 {
  id: string;
  row: number;
  start: number;
}
export type SlotsV1 = Partial<Record<'2' | '4', SlotV1[]>>;
export interface RoutineWindowV1 {
  mode: 'always' | 'off' | 'window';
  start?: string;
  end?: string;
}
export interface UpcomingV1 {
  days: number;
  kinds: ('tasks' | 'nyc')[];
  taskScopes?: string[][];
  taskScope?: string[];
  nycCategories?: string[];
  nycCategory?: string;
}
export interface CropV1 {
  x: number;
  y: number;
}
export interface PhotoV1 extends ExtensionsV1 {
  id: string;
  title: string;
  detail: string;
  url: string;
  image?: string;
  mediaId?: string;
  galleryCrop?: CropV1;
  singleCrop?: CropV1;
  photoFrame?: CropV1 & { shape: string };
}
export interface CardFieldsV1 extends ExtensionsV1 {
  id: string;
  title: string;
  tabId?: string;
  width?: 'half' | 'full' | 'wide';
  tint?: string;
  appearance?: 'compact' | 'fill';
  note?: string;
  offset?: number;
  dashboardColumn?: 'left' | 'right';
}
/** Reserved legacy card IDs can read owner-level lists; items therefore remains optional. */
export type WorkspaceCardV1 =
  | (CardFieldsV1 & {
      type: 'tasks' | 'routine';
      items?: TaskV1[];
      showCompletionsInHistory?: boolean;
      dashboardRoutine?: RoutineWindowV1;
      routineResetAt?: string;
      legacyRoutineId?: string;
      routineSourceAreaId?: string;
      routineIcon?: string;
      legacyReminderId?: string;
    })
  | (CardFieldsV1 & {
      type: 'links';
      items?: LinkV1[];
      visual?: LinkVisualV1;
      linkLayout?: 'list' | 'grid';
    })
  | (CardFieldsV1 & {
      type: 'notes';
      items?: ExtensionsV1[];
      checkInIds?: string[];
      /** @deprecated Older backups may contain this field. Cards always show seven days. */
      checkInView?: 'day' | 'week';
    })
  | (CardFieldsV1 & { type: 'reading'; items?: ReadingItemV1[]; readingPickId?: string })
  | (CardFieldsV1 & {
      type: 'photos';
      items?: PhotoV1[];
      sharedPhotoId?: string;
      sharedPhotoOwnerId?: string;
      photoUse?: 'headshots';
      photoLayout?: 'single';
      photoWidth?: 'half' | 'full' | 'wide';
      galleryShape?: string;
      galleryFrame?: string;
      galleryThumbnailSize?: string;
      galleryStrip?: boolean;
    })
  | (CardFieldsV1 & { type: 'upcoming'; items?: ExtensionsV1[]; upcoming?: UpcomingV1 })
  | (CardFieldsV1 & {
      type: 'music-favorites';
      items?: { id: string; title: string; artist: string }[];
    })
  | (CardFieldsV1 & {
      type: 'facts' | 'moments';
      items?: { id: string; title: string; detail: string; date?: string }[];
    });
export interface PinV1 extends ExtensionsV1 {
  id: string;
  type: 'pinned';
  areaId: string;
  cardId: string;
  dashboardColumn?: 'left' | 'right';
}
export interface BoardV1 extends ExtensionsV1 {
  cards: WorkspaceCardV1[];
  slots?: SlotsV1;
}
export interface PersonV1 extends ExtensionsV1 {
  id: string;
  name: string;
  obsidian: string;
  referenceLink?: string;
  birthday?: { month: number; day: number; year?: number };
  basedIn?: string;
  connection?: string;
  areaIds?: string[];
  cards?: WorkspaceCardV1[];
  slots?: SlotsV1;
  notes?: string;
  reminders?: TaskV1[];
}
export interface AreaV1 extends ExtensionsV1 {
  id: string;
  name: string;
  icon: string;
  description: string;
  notes: string;
  routine: TaskV1[];
  tasks: TaskV1[];
  links: LinkV1[];
  groupId?: string;
  cards?: WorkspaceCardV1[];
  slots?: SlotsV1;
  tabs?: { id: string; title: string }[];
  people?: PersonV1[];
  peopleTab?: boolean;
  peopleHome?: boolean;
  routeSlug?: string;
  dashboardRoutine?: RoutineWindowV1;
  routinePortal?: unknown;
}
export interface SourceV1 extends ExtensionsV1 {
  type: 'priorities' | 'tasks' | 'area-task' | 'routine' | 'person-task' | 'pinboard-task';
  id: string;
  area: string;
  card?: string;
  occurrence?: string;
  taskKey?: string;
}
export interface FocusV1 extends ExtensionsV1 {
  date: string;
  text: string;
  cue: string;
  short: string;
  status: 'pending' | 'done' | 'short';
  source?: SourceV1 | null;
}
export interface PriorityV1 extends ExtensionsV1 {
  id: string;
  text: string;
  area: string;
  status: 'pending' | 'done' | 'short';
  source?: SourceV1;
  cue?: string;
  short?: string;
  shortDone?: boolean;
  notes?: string;
  links?: { name: string; url: string }[];
  carriedFrom?: { date: string; id: string };
}
export interface CompletionV1 {
  id: string;
  legacyRoutineStepId?: string;
  text: string;
  area: string;
  hiddenFromHistory?: boolean;
  completionSource?: {
    boardId: string;
    boardName: string;
    cardId?: string;
    cardName?: string;
  };
}
export interface HistoryHighlightV1 extends ExtensionsV1 {
  id: string;
  text: string;
  source?: { id: string; kind: 'task' | 'routine'; label: string };
}
export interface DayEntryV1 extends ExtensionsV1 {
  routines: CompletionV1[];
  tasks: CompletionV1[];
  inputs: Record<string, boolean | number>;
  checkInNotes?: Record<string, string>;
  highlights?: HistoryHighlightV1[];
  note?: string;
  plan?: { intention: string; priorities: PriorityV1[] };
  focus?: { text: string; status: 'pending' | 'done' | 'short' };
}
export interface NycEntryV1 extends ExtensionsV1 {
  id: string;
  name: string;
  url: string;
  note: string;
  neighborhood: string;
  tags: string;
  section: string;
  flags: string[];
  starred?: boolean;
  visual?: LinkVisualV1;
  schedules?: (ActionScheduleV1 & {
    time?: string;
    endTime?: string;
    timeZone?: string;
    label?: string;
    url?: string;
  })[];
}
export interface WeatherLocationV1 extends ExtensionsV1 {
  name: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  region?: string;
}
export interface PreferencesV1 extends ExtensionsV1 {
  displayName?: string;
  appearance: { palette: string; mode: 'light' | 'dark' };
  sidebar: { pinned: boolean; open: boolean };
  obsidian: { vault: string; dailyFolder: string } | null;
  music?: { background: string };
  weatherLocation?: WeatherLocationV1;
  savedWeatherLocations?: WeatherLocationV1[];
  gridSpacing?: string;
  gridSpacingOverrides?: Record<string, string>;
}
export interface LegacyPinboardPieceV1 extends ExtensionsV1 {
  id: string;
  text: string;
  kind: 'note' | 'reminder' | 'photo';
  x: number;
  y: number;
  tint?: string;
  done?: boolean;
  image?: string;
}
export interface ProfileV1 extends BoardV1 {
  cardsArranged?: unknown;
  areaId?: string;
  dashboardGallery?: { areaId: string; cardId: string };
  avatar?: CropV1 & { zoom: number } & ({ mediaId: string } | { cardId: string; photoId: string });
}
export interface WorkspaceV1 extends ExtensionsV1 {
  version: 1;
  restoreId?: string;
  firstActionPending?: true;
  areas: AreaV1[];
  retiredAreaRouteSlugs?: string[];
  priorities: TaskV1[];
  tasks: TaskV1[];
  completions: Record<string, string[]>;
  areaGroups?: { id: string; name: string; collapsed: boolean }[];
  starterAreaGroupsPruned?: boolean;
  preferences?: PreferencesV1;
  dashboard?: { cards: (WorkspaceCardV1 | PinV1)[]; slots?: SlotsV1; upcoming?: UpcomingV1 };
  profile?: ProfileV1;
  pinboard?: BoardV1 | LegacyPinboardPieceV1[];
  daily?: BoardV1;
  media?: { id: string; title: string; image: string }[];
  nyc?: NycEntryV1[];
  nycArchive?: NycEntryV1[];
  nycCategories?: {
    id: string;
    name: string;
    visual?: LinkVisualV1;
    linkLayout?: 'list' | 'grid';
    collapsed?: boolean;
  }[];
  nycLayout?: { slots?: SlotsV1 };
  dailyInputs?: {
    id: string;
    name: string;
    unit: string;
    type: 'number' | 'check';
    hidden?: boolean;
    startedOn?: string;
  }[];
  dayHistory?: Record<string, DayEntryV1>;
  focus?: FocusV1 | null;
  dev?: {
    board: string;
    notes: { id: string; text: string; date: string; doneDate?: string; page?: string }[];
  };
  shortcuts?: {
    id: string;
    name: string;
    key: string;
    url: string;
    companionName: string;
    companionUrl: string;
  }[];
  spanishReadingOffset?: number;
  portalStartersAdded?: unknown;
  nycBookmarksAdded?: unknown;
  nycSchedulesAdded?: unknown;
  photoGalleriesSeparated?: unknown;
  obsidianReferencesAdded?: unknown;
  morningPagesAdded?: unknown;
  routineCardSchedulesMigrated?: unknown;
  routineAreasMigrated?: unknown;
}
