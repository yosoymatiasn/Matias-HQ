import type { CardSettingsSession, SettingsHosts } from '../state/card-settings';
// Explicit contracts for retained JavaScript runtime exports used by the checked adapter.
// Other legacy files are still covered by runtime validators and regression tests.
import type {
  CardOwnerV1,
  CardMetadataV1,
  LinksCardV1,
  LinkV1,
  ReadingCardV1,
  ReadingItemV1,
  ReadingAction,
  ReadingCopy,
  CardSource,
  CardHeaderSnapshot,
  CardHeaderVariant,
  FinishTitleOptions,
} from '../domain/cards';

export const devPanel: HTMLDialogElement;
export function readDevPanel(
  previous?: import('../state/dev-panel').DevPanelView,
): import('../state/dev-panel').DevPanelView;
export function commitDevBoard(value: string): boolean;
export function addDevNote(value: string): string | undefined;
export function queueDevNote(id: string, value: string): void;
export function devNoteText(id: string): string;
export function changeDevNote(id: string, remove: boolean): { reopen: boolean } | null;
export function restoreDevNote(): { id: string; doneDate?: string } | null;
export function devStatus(message: string): void;
export function renderDevNotes(): void;

export function readDashboardHeader(
  host: HTMLElement,
): import('../state/dashboard-header').DashboardHeaderView;
export function restoreDashboardHeader(
  host: HTMLElement,
  view: import('../state/dashboard-header').DashboardHeaderView,
): void;
export function readAreaOrganizer(): import('../state/area-organizer').AreaOrganizerView | null;
export function adoptAreaOrganizerList(host: HTMLElement): void;
export function invalidateAreaOrganizerView(): void;
export function runAreaOrganizerAction(
  token: string,
  action: import('../state/area-organizer').AreaOrganizerAction,
  id?: string,
  value?: string,
): void;
export function createAreaEditorSession(
  request: import('../state/area-editor').AreaEditorRequest,
  renderer: import('../state/area-editor').AreaEditorRenderer,
): import('../state/area-editor').AreaEditorSession | undefined;
export function createAppearanceSession(
  renderer: import('../state/appearance').AppearanceRenderer,
  opener?: HTMLElement,
): import('../state/appearance').AppearanceSession;
export const taskNotesDialog: HTMLDialogElement;
export function createTaskNotesSession(
  renderer: import('../state/task-notes').TaskNotesRenderer,
  findTask: () => import('../state/task-notes').TaskNoteSource | undefined,
): import('../state/task-notes').TaskNotesSession;
export function createFavoritePlacementSession(
  renderer: import('../state/favorite-placement').FavoritePlacementRenderer,
  track: import('../state/favorite-placement').FavoriteTrack,
): import('../state/favorite-placement').FavoritePlacementSession;
export function musicFavoritesTarget(
  host: HTMLElement,
): import('../state/music-favorites').MusicFavoritesTarget;
export function readMusicFavorites(
  target: import('../state/music-favorites').MusicFavoritesTarget,
): import('../state/music-favorites').MusicFavoritesSnapshot | null;
export function musicFavoriteAction(
  target: import('../state/music-favorites').MusicFavoritesTarget,
  id: string,
  action: 'play' | 'remove',
  keyboard?: boolean,
): void;
export function restoreMusicFavorites(
  host: HTMLElement,
  target: import('../state/music-favorites').MusicFavoritesTarget,
): void;
export const musicFavoritesSnapshots: Map<string, unknown>;
export const musicDock: HTMLElement;
let musicDockExpanded: boolean;
export function musicDockView(): import('../state/music-dock').MusicDockView;
export function runMusicDockAction(action: import('../state/music-dock').MusicDockAction): boolean;
export function changeMusicAutoplay(checked: boolean): void;
export function previewMusicSeek(seconds: number): void;
export function cancelMusicSeek(): void;
export function commitMusicSeek(): Promise<void>;
export function showMusicDock(open: boolean): void;
export function syncMusicDock(): void;
export const musicSettings: HTMLDialogElement;
export function createMusicSettingsSession(
  renderer: import('../state/music-settings').MusicSettingsRenderer,
): import('../state/music-settings').MusicSettingsSession;
export const weatherLocationDialog: HTMLDialogElement;
export function createWeatherLocationsSession(
  renderer: import('../state/weather-locations').WeatherLocationsRenderer,
): import('../state/weather-locations').WeatherLocationsSession;
export const weatherForecastDialog: HTMLDialogElement;
export function createSearchSession(
  current: { id: string; name: string } | undefined,
  renderer: import('../state/search').SearchRenderer,
): import('../state/search').SearchSession;
export function createNycEditorSession(
  id: string | undefined,
  categoryId: string | undefined,
  renderer: import('../state/nyc-editor').NycEditorRenderer,
): import('../state/nyc-editor').NycEditorSession | undefined;
export function createNycCategorySession(
  id: string | undefined,
  opener: HTMLElement | undefined,
  renderer: import('../state/nyc-category').NycCategoryRenderer,
): import('../state/nyc-category').NycCategorySession | undefined;
export function nycViewTarget(host: HTMLElement): import('../state/nyc-view').NycViewTarget;
export function readNycView(
  target: import('../state/nyc-view').NycViewTarget,
): import('../state/nyc-view').NycViewSnapshot | null;
export function nycViewAction(
  target: import('../state/nyc-view').NycViewTarget,
  action: import('../state/nyc-view').NycViewAction,
  id?: string,
  opener?: HTMLElement,
): void;
export function restoreNycView(
  host: HTMLElement,
  target: import('../state/nyc-view').NycViewTarget,
): void;
export const nycViewSnapshots: Map<string, unknown>;
export function createPersonEditorSession(
  id: string | undefined,
  renderer: import('../state/person-editor').PersonEditorRenderer,
  areaId?: string,
): import('../state/person-editor').PersonEditorSession | undefined;
export function peopleViewTarget(
  host: HTMLElement,
): import('../state/people-view').PeopleViewTarget;
export function readPeopleView(
  target: import('../state/people-view').PeopleViewTarget,
): import('../state/people-view').PeopleViewSnapshot | null;
export function addPersonFromDirectory(
  target: import('../state/people-view').PeopleViewTarget,
): void;
export function restorePeopleView(
  host: HTMLElement,
  target: import('../state/people-view').PeopleViewTarget,
): void;
export const peopleViewSnapshots: Map<string, import('../state/people-view').PeopleViewSnapshot>;
export function createReadingDialogSession(
  request: import('../state/reading-dialog').ReadingDialogRequest,
  renderer: import('../state/reading-dialog').ReadingDialogRenderer,
): import('../state/reading-dialog').ReadingDialogSession | undefined;
export function createAvatarEditorSession(
  renderer: import('../state/avatar-editor').AvatarEditorRenderer,
): import('../state/avatar-editor').AvatarEditorSession;
export function createMediaLibrarySession(
  renderer: import('../state/media-library').MediaLibraryRenderer,
): import('../state/media-library').MediaLibrarySession;
export function createGalleryDialogSession(
  request: import('../state/gallery-dialog').GalleryDialogRequest,
  renderer: import('../state/gallery-dialog').GalleryDialogRenderer,
): import('../state/gallery-dialog').GalleryDialogSession | undefined;
export function createLinkEditorSession(
  source: CardSource,
  id: string | undefined,
  renderer: import('../state/link-editor').LinkEditorRenderer,
): import('../state/link-editor').LinkEditorSession | undefined;
export function createCardCreationSession(
  ownerId: string,
  renderer: import('../state/card-creation').CardCreationRenderer,
): import('../state/card-creation').CardCreationSession | undefined;
export function createUpcomingFilterSession(
  portalId: string,
  opener: HTMLElement | undefined,
  renderer: import('../state/upcoming-filters').UpcomingFilterRenderer,
): import('../state/upcoming-filters').UpcomingFilterSession;
export function historyLogAction(
  target: import('../state/history-view').HistoryTarget,
  action: import('../state/history-log').HistoryLogAction,
): boolean;
export function removeHistoryLogInput(
  target: import('../state/history-view').HistoryTarget,
  id: string,
): Promise<boolean>;
export function restoreHistoryLog(
  host: HTMLElement,
  data: import('../state/history-view').HistoryViewSnapshot,
): void;
export const dailyHistoryDialog: HTMLDialogElement;
let historyViewSnapshot: import('../state/history-view').HistoryViewSnapshot | undefined;
export function historyViewAction(
  target: import('../state/history-view').HistoryTarget,
  action: import('../state/history-view').HistoryViewAction,
): void;
export function restoreHistoryViewMarkers(
  data: import('../state/history-view').HistoryViewSnapshot,
): void;
export function taskCardTarget(host: HTMLElement): import('../state/task-card').TaskCardTarget;
export function readTaskCard(
  target: import('../state/task-card').TaskCardTarget,
): import('../state/task-card').TaskCardSnapshot | null;
export function setTaskCardExpanded(
  target: import('../state/task-card').TaskCardTarget,
  open: boolean,
): void;
export function addCardTask(
  target: import('../state/task-card').TaskCardTarget,
  text: string,
): boolean;
export function restoreTaskCard(
  host: HTMLElement,
  target: import('../state/task-card').TaskCardTarget,
): void;
export const taskCardSnapshots: Map<string, unknown>;
export const DASHBOARD_PORTAL_ID: '#home';
export function upcomingViewTarget(
  host: HTMLElement,
): import('../state/upcoming-view').UpcomingViewTarget;
export function readUpcomingView(
  target: import('../state/upcoming-view').UpcomingViewTarget,
): import('../state/upcoming-view').UpcomingViewSnapshot | null;
export function restoreUpcomingView(
  host: HTMLElement,
  target: import('../state/upcoming-view').UpcomingViewTarget,
  open: import('../state/upcoming-view').UpcomingDisclosureState,
): void;
export function editUpcomingSettings(portalId: string, opener: HTMLElement): void;
export const upcomingViewSnapshots: Map<string, unknown>;
export function galleryCardTarget(
  host: HTMLElement,
): import('../state/gallery-card').GalleryCardTarget;
export function readGalleryCard(
  target: import('../state/gallery-card').GalleryCardTarget,
): import('../state/gallery-card').GalleryCardSnapshot | null;
export function openGalleryItem(
  target: import('../state/gallery-card').GalleryCardTarget,
  itemId: string | undefined,
  action: 'view' | 'edit',
): void;
export function restoreGalleryCard(
  host: HTMLElement,
  target: import('../state/gallery-card').GalleryCardTarget,
): void;
export const galleryCardSnapshots: Map<string, unknown>;
export function routineCardTarget(
  host: HTMLElement,
): import('../state/routine-card').RoutineCardTarget;
export function readRoutineCard(
  target: import('../state/routine-card').RoutineCardTarget,
): import('../state/routine-card').RoutineCardSnapshot | null;
export function updateRoutineNote(
  target: import('../state/routine-card').RoutineCardTarget,
  value: string,
): void;
export function addRoutineStep(
  target: import('../state/routine-card').RoutineCardTarget,
  text: string,
): boolean;
export function finishRoutineNoteEdit(field: HTMLTextAreaElement, collapse: () => void): void;
export function restoreRoutineCard(
  host: HTMLElement,
  target: import('../state/routine-card').RoutineCardTarget,
  keepEmptyNote: boolean,
): void;
export const routineCardSnapshots: Map<string, unknown>;
export function focusPanelTarget(): import('../state/focus-panel').FocusPanelTarget;
export function readFocusPanel(
  target: import('../state/focus-panel').FocusPanelTarget,
): import('../state/focus-panel').FocusPanelSnapshot | null;
export function updateFocusIntention(
  target: import('../state/focus-panel').FocusPanelTarget,
  value: string,
): void;
export function restoreFocusPanel(host: HTMLElement): void;
export function saveInlineEdits(): void;
export function chooseTodayTask(query?: string): void;
export function createRoutineScheduleSession(
  source: { areaId: string; cardId: string },
  opener: HTMLElement | undefined,
  renderer: import('../state/routine-schedule').RoutineScheduleRenderer,
): import('../state/routine-schedule').RoutineScheduleSession | null;
export function createFocusDialogSession(
  mode: 'pick' | 'create',
  draft: string,
  renderer: import('../state/focus-dialog').FocusDialogRenderer,
): import('../state/focus-dialog').FocusDialogSession | null;
export const focusPanelSnapshots: Map<string, unknown>;
export function focusTarget(id: string): import('../state/focus').FocusTarget | null;
export function readFocusRow(
  target: import('../state/focus').FocusTarget,
): import('../state/focus').FocusRowSnapshot | null;
export function runFocusRow(
  target: import('../state/focus').FocusTarget,
  command: 'short' | 'edit',
): boolean;
export function restoreFocusRow(
  host: HTMLElement,
  target: import('../state/focus').FocusTarget,
): void;
export function createFocusEditorSession(
  id: string,
  renderer: import('../state/focus').FocusEditorRenderer,
): import('../state/focus').FocusEditorSession | null;
export const focusRowSnapshots: Map<string, unknown>;
export function actionRowTarget(
  host: HTMLElement,
): import('../state/action-row').ActionRowTarget | null;
export function readActionRow(
  target: import('../state/action-row').ActionRowTarget,
): import('../state/action-row').ActionRowSnapshot | null;
export function restoreActionRow(
  host: HTMLElement,
  target: import('../state/action-row').ActionRowTarget,
): void;
export function readActionMusic(
  source: import('../domain/actions').ActionSource | import('../state/focus').FocusTarget,
): import('../state/action-row').ActionMusicSnapshot | null;
export function openQuickTaskDate(
  button: HTMLButtonElement,
  onOpenChange?: (open: boolean) => void,
): void;
export const actionRowSnapshots: Map<string, unknown>;
export function invalidateActionMusic(): void;
export const actionMusicSnapshots: Map<string, unknown>;
export function createActionDetailsSession(
  type: import('../domain/actions').ActionSource['type'],
  areaId: string,
  cardId: string,
  id: string,
  renderer: import('../state/action-details').ActionDetailsRenderer,
): import('../state/action-details').ActionDetailsSession | null;
export const dialog: HTMLDialogElement;
export function readActionButtonsTarget(
  host: HTMLElement,
): import('../state/action-buttons').ActionButtonsTarget | null;
export function readActionButtons(
  target: import('../state/action-buttons').ActionButtonsTarget,
): import('../state/action-buttons').ActionButtonsSnapshot | null;
export function runActionButton(
  target: import('../state/action-buttons').ActionButtonsTarget,
  command: import('../state/action-buttons').ActionButtonCommand,
  keyboard?: boolean,
): boolean;
export function restoreActionButtons(
  host: HTMLElement,
  target: import('../state/action-buttons').ActionButtonsTarget,
): void;
export function closeQuickTaskDate(): void;
export const actionButtonsSnapshots: Map<
  string,
  import('../state/action-buttons').ActionButtonsSnapshot
>;

export function completionTarget(
  input: HTMLInputElement,
): import('../state/action-completion').CompletionTarget | null;
export function readCompletion(
  target: import('../state/action-completion').CompletionTarget,
): import('../state/action-completion').CompletionSnapshot | null;
export function completeAction(
  target: import('../state/action-completion').CompletionTarget,
  checked: boolean,
): boolean;
export const completionSnapshots: Map<
  string,
  import('../state/action-completion').CompletionSnapshot
>;

export function actionTextSource(
  row: HTMLElement,
): import('../state/action-text').ActionSource | null;
export function readActionText(
  source: import('../state/action-text').ActionSource,
): import('../state/action-text').ActionTextSnapshot | null;
export function commitActionText(
  source: import('../state/action-text').ActionSource,
  field: import('../state/action-text').ActionTextField,
  raw: string,
  original: string,
  rendering?: boolean,
): boolean;
export function restoreActionText(
  host: HTMLElement,
  source: import('../state/action-text').ActionSource,
): void;
export function finishTaskTextEdit(
  options?: import('../state/action-text').FinishActionTextOptions,
): void;
export const actionTextSnapshots: Map<string, import('../state/action-text').ActionTextSnapshot>;

export function readTopBarSnapshot(
  host: HTMLElement,
): import('../state/page-chrome').TopBarSnapshot;
export function runTopBarAction(
  action: import('../state/page-chrome').TopBarAction,
  source: import('../state/page-chrome').TopBarSnapshot,
  opener?: HTMLElement,
): void;
export function readPortalTabsSnapshot(
  ownerId: string,
): import('../state/page-chrome').PortalTabsSnapshot | null;
export function runPortalTabAction(
  action: import('../state/page-chrome').PortalTabAction,
  source: import('../state/page-chrome').PortalTabsSnapshot,
): void | Promise<void>;
export function renameSourcePortalTab(
  source: import('../state/page-chrome').PortalTabsSnapshot,
  title: string,
): boolean;
export function readSidebarSnapshot(activeHref: string): import('../state/sidebar').SidebarSnapshot;
export function toggleSidebarGroup(id: string): void;
export function toggleSidebarPin(): void;
export function openSidebarEditor(kind: 'groups' | 'area'): void;
export function exportHqBackup(): void;
export function importSidebarBackup(input: HTMLInputElement): Promise<void>;
export function restoreLegacySidebar(): void;
export function createCardSettingsSession(
  source: CardSource,
  pinId?: string,
  opener?: HTMLElement,
): { session: CardSettingsSession; hosts: SettingsHosts } | null;
export function cardHeaderData(
  source: CardSource,
  pinId?: string,
  variant?: CardHeaderVariant,
): CardHeaderSnapshot | null;
export function openSourceCardPhoto(source: CardSource, pinId?: string): void;
export function openSourceRoutineSchedule(source: CardSource, opener: HTMLElement): void;
export function renameSourceCard(source: CardSource, text: string, restoreId?: string): void;
export function openSourceCardSettings(
  source: CardSource,
  pinId: string | undefined,
  opener: HTMLElement,
): void;
export function finishCardTitleEdit(options?: FinishTitleOptions): void;
export function readingCardAt(ownerId: string, cardId: string): ReadingCardV1 | undefined;
export function currentReading(card: ReadingCardV1): ReadingItemV1 | undefined;
export function readingLocale(ownerId: string): 'en' | 'es';
export function readingMeta(item: ReadingItemV1, locale: 'en' | 'es'): string;
export const readingCopy: Record<'en' | 'es', ReadingCopy>;
export function readingCardAction(
  ownerId: string,
  cardId: string,
  action: ReadingAction,
  itemId?: string,
  pinId?: string,
): void;
export function portalById(ownerId: string): CardOwnerV1 | undefined;
export function portalCardLabel(card: CardMetadataV1): string;
export function portalCardItems(owner: CardOwnerV1, card: LinksCardV1): LinkV1[];
export function hqMediaAsset(mediaId?: string): { image: string } | undefined;
export function queueInlineEdit(key: string, apply: () => boolean): void;
export function editPortalLink(
  ownerId: string,
  cardId: string,
  id?: string,
): HTMLElement | undefined;
