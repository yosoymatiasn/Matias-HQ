import type { CardSettingsSession, SettingsHosts } from '../state/card-settings';
// Only the classic runtime entry points used by the checked compatibility adapter.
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

declare global {
  const devPanel: HTMLDialogElement;
  function readDevPanel(
    previous?: import('../state/dev-panel').DevPanelView,
  ): import('../state/dev-panel').DevPanelView;
  function commitDevBoard(value: string): boolean;
  function addDevNote(value: string): string | undefined;
  function queueDevNote(id: string, value: string): void;
  function devNoteText(id: string): string;
  function changeDevNote(id: string, remove: boolean): { reopen: boolean } | null;
  function restoreDevNote(): { id: string; doneDate?: string } | null;
  function devStatus(message: string): void;
  function renderDevNotes(): void;

  function readDashboardHeader(
    host: HTMLElement,
  ): import('../state/dashboard-header').DashboardHeaderView;
  function restoreDashboardHeader(
    host: HTMLElement,
    view: import('../state/dashboard-header').DashboardHeaderView,
  ): void;
  function readAreaOrganizer(): import('../state/area-organizer').AreaOrganizerView | null;
  function adoptAreaOrganizerList(host: HTMLElement): void;
  function invalidateAreaOrganizerView(): void;
  function runAreaOrganizerAction(
    token: string,
    action: import('../state/area-organizer').AreaOrganizerAction,
    id?: string,
    value?: string,
  ): void;
  function createAreaEditorSession(
    request: import('../state/area-editor').AreaEditorRequest,
    renderer: import('../state/area-editor').AreaEditorRenderer,
  ): import('../state/area-editor').AreaEditorSession | undefined;
  function createAppearanceSession(
    renderer: import('../state/appearance').AppearanceRenderer,
    opener?: HTMLElement,
  ): import('../state/appearance').AppearanceSession;
  const taskNotesDialog: HTMLDialogElement;
  function createTaskNotesSession(
    renderer: import('../state/task-notes').TaskNotesRenderer,
    findTask: () => import('../state/task-notes').TaskNoteSource | undefined,
  ): import('../state/task-notes').TaskNotesSession;
  function createFavoritePlacementSession(
    renderer: import('../state/favorite-placement').FavoritePlacementRenderer,
    track: import('../state/favorite-placement').FavoriteTrack,
  ): import('../state/favorite-placement').FavoritePlacementSession;
  function musicFavoritesTarget(
    host: HTMLElement,
  ): import('../state/music-favorites').MusicFavoritesTarget;
  function readMusicFavorites(
    target: import('../state/music-favorites').MusicFavoritesTarget,
  ): import('../state/music-favorites').MusicFavoritesSnapshot | null;
  function musicFavoriteAction(
    target: import('../state/music-favorites').MusicFavoritesTarget,
    id: string,
    action: 'play' | 'remove',
    keyboard?: boolean,
  ): void;
  function restoreMusicFavorites(
    host: HTMLElement,
    target: import('../state/music-favorites').MusicFavoritesTarget,
  ): void;
  const musicFavoritesSnapshots: Map<string, unknown>;
  const musicDock: HTMLElement;
  let musicDockExpanded: boolean;
  function musicDockView(): import('../state/music-dock').MusicDockView;
  function runMusicDockAction(action: import('../state/music-dock').MusicDockAction): boolean;
  function changeMusicAutoplay(checked: boolean): void;
  function previewMusicSeek(seconds: number): void;
  function cancelMusicSeek(): void;
  function commitMusicSeek(): Promise<void>;
  function showMusicDock(open: boolean): void;
  function syncMusicDock(): void;
  const musicSettings: HTMLDialogElement;
  function createMusicSettingsSession(
    renderer: import('../state/music-settings').MusicSettingsRenderer,
  ): import('../state/music-settings').MusicSettingsSession;
  const weatherLocationDialog: HTMLDialogElement;
  function createWeatherLocationsSession(
    renderer: import('../state/weather-locations').WeatherLocationsRenderer,
  ): import('../state/weather-locations').WeatherLocationsSession;
  const weatherForecastDialog: HTMLDialogElement;
  function createSearchSession(
    current: { id: string; name: string } | undefined,
    renderer: import('../state/search').SearchRenderer,
  ): import('../state/search').SearchSession;
  function createNycEditorSession(
    id: string | undefined,
    categoryId: string | undefined,
    renderer: import('../state/nyc-editor').NycEditorRenderer,
  ): import('../state/nyc-editor').NycEditorSession | undefined;
  function createNycCategorySession(
    id: string | undefined,
    opener: HTMLElement | undefined,
    renderer: import('../state/nyc-category').NycCategoryRenderer,
  ): import('../state/nyc-category').NycCategorySession | undefined;
  function nycViewTarget(host: HTMLElement): import('../state/nyc-view').NycViewTarget;
  function readNycView(
    target: import('../state/nyc-view').NycViewTarget,
  ): import('../state/nyc-view').NycViewSnapshot | null;
  function nycViewAction(
    target: import('../state/nyc-view').NycViewTarget,
    action: import('../state/nyc-view').NycViewAction,
    id?: string,
    opener?: HTMLElement,
  ): void;
  function restoreNycView(
    host: HTMLElement,
    target: import('../state/nyc-view').NycViewTarget,
  ): void;
  const nycViewSnapshots: Map<string, unknown>;
  function createPersonEditorSession(
    id: string | undefined,
    renderer: import('../state/person-editor').PersonEditorRenderer,
  ): import('../state/person-editor').PersonEditorSession | undefined;
  function peopleViewTarget(host: HTMLElement): import('../state/people-view').PeopleViewTarget;
  function readPeopleView(
    target: import('../state/people-view').PeopleViewTarget,
  ): import('../state/people-view').PeopleViewSnapshot | null;
  function addPersonFromDirectory(target: import('../state/people-view').PeopleViewTarget): void;
  function restorePeopleView(
    host: HTMLElement,
    target: import('../state/people-view').PeopleViewTarget,
  ): void;
  const peopleViewSnapshots: Map<string, import('../state/people-view').PeopleViewSnapshot>;
  function createReadingDialogSession(
    request: import('../state/reading-dialog').ReadingDialogRequest,
    renderer: import('../state/reading-dialog').ReadingDialogRenderer,
  ): import('../state/reading-dialog').ReadingDialogSession | undefined;
  function createAvatarEditorSession(
    renderer: import('../state/avatar-editor').AvatarEditorRenderer,
  ): import('../state/avatar-editor').AvatarEditorSession;
  function createMediaLibrarySession(
    renderer: import('../state/media-library').MediaLibraryRenderer,
  ): import('../state/media-library').MediaLibrarySession;
  function createGalleryDialogSession(
    request: import('../state/gallery-dialog').GalleryDialogRequest,
    renderer: import('../state/gallery-dialog').GalleryDialogRenderer,
  ): import('../state/gallery-dialog').GalleryDialogSession | undefined;
  function createLinkEditorSession(
    source: CardSource,
    id: string | undefined,
    renderer: import('../state/link-editor').LinkEditorRenderer,
  ): import('../state/link-editor').LinkEditorSession | undefined;
  function createCardCreationSession(
    ownerId: string,
    renderer: import('../state/card-creation').CardCreationRenderer,
  ): import('../state/card-creation').CardCreationSession | undefined;
  function createUpcomingFilterSession(
    portalId: string,
    opener: HTMLElement | undefined,
    renderer: import('../state/upcoming-filters').UpcomingFilterRenderer,
  ): import('../state/upcoming-filters').UpcomingFilterSession;
  function historyLogAction(
    target: import('../state/history-view').HistoryTarget,
    action: import('../state/history-log').HistoryLogAction,
  ): boolean;
  function removeHistoryLogInput(
    target: import('../state/history-view').HistoryTarget,
    id: string,
  ): Promise<boolean>;
  function restoreHistoryLog(
    host: HTMLElement,
    data: import('../state/history-view').HistoryViewSnapshot,
  ): void;
  const dailyHistoryDialog: HTMLDialogElement;
  let historyViewSnapshot: import('../state/history-view').HistoryViewSnapshot | undefined;
  function historyViewAction(
    target: import('../state/history-view').HistoryTarget,
    action: import('../state/history-view').HistoryViewAction,
  ): void;
  function restoreHistoryViewMarkers(
    data: import('../state/history-view').HistoryViewSnapshot,
  ): void;
  function taskCardTarget(host: HTMLElement): import('../state/task-card').TaskCardTarget;
  function readTaskCard(
    target: import('../state/task-card').TaskCardTarget,
  ): import('../state/task-card').TaskCardSnapshot | null;
  function setTaskCardExpanded(
    target: import('../state/task-card').TaskCardTarget,
    open: boolean,
  ): void;
  function addCardTask(target: import('../state/task-card').TaskCardTarget, text: string): boolean;
  function restoreTaskCard(
    host: HTMLElement,
    target: import('../state/task-card').TaskCardTarget,
  ): void;
  const taskCardSnapshots: Map<string, unknown>;
  const DASHBOARD_PORTAL_ID: '#home';
  function upcomingViewTarget(
    host: HTMLElement,
  ): import('../state/upcoming-view').UpcomingViewTarget;
  function readUpcomingView(
    target: import('../state/upcoming-view').UpcomingViewTarget,
  ): import('../state/upcoming-view').UpcomingViewSnapshot | null;
  function restoreUpcomingView(
    host: HTMLElement,
    target: import('../state/upcoming-view').UpcomingViewTarget,
    open: import('../state/upcoming-view').UpcomingDisclosureState,
  ): void;
  function editUpcomingSettings(portalId: string, opener: HTMLElement): void;
  const upcomingViewSnapshots: Map<string, unknown>;
  function galleryCardTarget(host: HTMLElement): import('../state/gallery-card').GalleryCardTarget;
  function readGalleryCard(
    target: import('../state/gallery-card').GalleryCardTarget,
  ): import('../state/gallery-card').GalleryCardSnapshot | null;
  function openGalleryItem(
    target: import('../state/gallery-card').GalleryCardTarget,
    itemId: string | undefined,
    action: 'view' | 'edit',
  ): void;
  function restoreGalleryCard(
    host: HTMLElement,
    target: import('../state/gallery-card').GalleryCardTarget,
  ): void;
  const galleryCardSnapshots: Map<string, unknown>;
  function routineCardTarget(host: HTMLElement): import('../state/routine-card').RoutineCardTarget;
  function readRoutineCard(
    target: import('../state/routine-card').RoutineCardTarget,
  ): import('../state/routine-card').RoutineCardSnapshot | null;
  function updateRoutineNote(
    target: import('../state/routine-card').RoutineCardTarget,
    value: string,
  ): void;
  function addRoutineStep(
    target: import('../state/routine-card').RoutineCardTarget,
    text: string,
  ): boolean;
  function finishRoutineNoteEdit(field: HTMLTextAreaElement, collapse: () => void): void;
  function restoreRoutineCard(
    host: HTMLElement,
    target: import('../state/routine-card').RoutineCardTarget,
    keepEmptyNote: boolean,
  ): void;
  const routineCardSnapshots: Map<string, unknown>;
  function focusPanelTarget(): import('../state/focus-panel').FocusPanelTarget;
  function readFocusPanel(
    target: import('../state/focus-panel').FocusPanelTarget,
  ): import('../state/focus-panel').FocusPanelSnapshot | null;
  function updateFocusIntention(
    target: import('../state/focus-panel').FocusPanelTarget,
    value: string,
  ): void;
  function restoreFocusPanel(host: HTMLElement): void;
  function saveInlineEdits(): void;
  function chooseTodayTask(query?: string): void;
  function createRoutineScheduleSession(
    source: { areaId: string; cardId: string },
    opener: HTMLElement | undefined,
    renderer: import('../state/routine-schedule').RoutineScheduleRenderer,
  ): import('../state/routine-schedule').RoutineScheduleSession | null;
  function createFocusDialogSession(
    mode: 'pick' | 'create',
    draft: string,
    renderer: import('../state/focus-dialog').FocusDialogRenderer,
  ): import('../state/focus-dialog').FocusDialogSession | null;
  const focusPanelSnapshots: Map<string, unknown>;
  function focusTarget(id: string): import('../state/focus').FocusTarget | null;
  function readFocusRow(
    target: import('../state/focus').FocusTarget,
  ): import('../state/focus').FocusRowSnapshot | null;
  function runFocusRow(
    target: import('../state/focus').FocusTarget,
    command: 'short' | 'edit',
  ): boolean;
  function restoreFocusRow(host: HTMLElement, target: import('../state/focus').FocusTarget): void;
  function createFocusEditorSession(
    id: string,
    renderer: import('../state/focus').FocusEditorRenderer,
  ): import('../state/focus').FocusEditorSession | null;
  const focusRowSnapshots: Map<string, unknown>;
  function actionRowTarget(host: HTMLElement): import('../state/action-row').ActionRowTarget | null;
  function readActionRow(
    target: import('../state/action-row').ActionRowTarget,
  ): import('../state/action-row').ActionRowSnapshot | null;
  function restoreActionRow(
    host: HTMLElement,
    target: import('../state/action-row').ActionRowTarget,
  ): void;
  function readActionMusic(
    source: import('../domain/actions').ActionSource | import('../state/focus').FocusTarget,
  ): import('../state/action-row').ActionMusicSnapshot | null;
  function openQuickTaskDate(
    button: HTMLButtonElement,
    onOpenChange?: (open: boolean) => void,
  ): void;
  const actionRowSnapshots: Map<string, unknown>;
  function invalidateActionMusic(): void;
  const actionMusicSnapshots: Map<string, unknown>;
  function createActionDetailsSession(
    type: import('../domain/actions').ActionSource['type'],
    areaId: string,
    cardId: string,
    id: string,
    renderer: import('../state/action-details').ActionDetailsRenderer,
  ): import('../state/action-details').ActionDetailsSession | null;
  const dialog: HTMLDialogElement;
  function readActionButtonsTarget(
    host: HTMLElement,
  ): import('../state/action-buttons').ActionButtonsTarget | null;
  function readActionButtons(
    target: import('../state/action-buttons').ActionButtonsTarget,
  ): import('../state/action-buttons').ActionButtonsSnapshot | null;
  function runActionButton(
    target: import('../state/action-buttons').ActionButtonsTarget,
    command: import('../state/action-buttons').ActionButtonCommand,
    keyboard?: boolean,
  ): boolean;
  function restoreActionButtons(
    host: HTMLElement,
    target: import('../state/action-buttons').ActionButtonsTarget,
  ): void;
  function closeQuickTaskDate(): void;
  const actionButtonsSnapshots: Map<
    string,
    import('../state/action-buttons').ActionButtonsSnapshot
  >;

  function completionTarget(
    input: HTMLInputElement,
  ): import('../state/action-completion').CompletionTarget | null;
  function readCompletion(
    target: import('../state/action-completion').CompletionTarget,
  ): import('../state/action-completion').CompletionSnapshot | null;
  function completeAction(
    target: import('../state/action-completion').CompletionTarget,
    checked: boolean,
  ): boolean;
  const completionSnapshots: Map<string, import('../state/action-completion').CompletionSnapshot>;

  function actionTextSource(row: HTMLElement): import('../state/action-text').ActionSource | null;
  function readActionText(
    source: import('../state/action-text').ActionSource,
  ): import('../state/action-text').ActionTextSnapshot | null;
  function commitActionText(
    source: import('../state/action-text').ActionSource,
    field: import('../state/action-text').ActionTextField,
    raw: string,
    original: string,
    rendering?: boolean,
  ): boolean;
  function restoreActionText(
    host: HTMLElement,
    source: import('../state/action-text').ActionSource,
  ): void;
  function finishTaskTextEdit(
    options?: import('../state/action-text').FinishActionTextOptions,
  ): void;
  const actionTextSnapshots: Map<string, import('../state/action-text').ActionTextSnapshot>;

  function readTopBarSnapshot(host: HTMLElement): import('../state/page-chrome').TopBarSnapshot;
  function runTopBarAction(
    action: import('../state/page-chrome').TopBarAction,
    source: import('../state/page-chrome').TopBarSnapshot,
    opener?: HTMLElement,
  ): void;
  function readPortalTabsSnapshot(
    ownerId: string,
  ): import('../state/page-chrome').PortalTabsSnapshot | null;
  function runPortalTabAction(
    action: import('../state/page-chrome').PortalTabAction,
    source: import('../state/page-chrome').PortalTabsSnapshot,
  ): void | Promise<void>;
  function renameSourcePortalTab(
    source: import('../state/page-chrome').PortalTabsSnapshot,
    title: string,
  ): boolean;
  function readSidebarSnapshot(activeHref: string): import('../state/sidebar').SidebarSnapshot;
  function toggleSidebarGroup(id: string): void;
  function toggleSidebarPin(): void;
  function openSidebarEditor(kind: 'groups' | 'area'): void;
  function exportHqBackup(): void;
  function importSidebarBackup(input: HTMLInputElement): Promise<void>;
  function restoreLegacySidebar(): void;
  function createCardSettingsSession(
    source: CardSource,
    pinId?: string,
    opener?: HTMLElement,
  ): { session: CardSettingsSession; hosts: SettingsHosts } | null;
  function cardHeaderData(
    source: CardSource,
    pinId?: string,
    variant?: CardHeaderVariant,
  ): CardHeaderSnapshot | null;
  function openSourceCardPhoto(source: CardSource, pinId?: string): void;
  function openSourceRoutineSchedule(source: CardSource, opener: HTMLElement): void;
  function renameSourceCard(source: CardSource, text: string, restoreId?: string): void;
  function openSourceCardSettings(
    source: CardSource,
    pinId: string | undefined,
    opener: HTMLElement,
  ): void;
  function finishCardTitleEdit(options?: FinishTitleOptions): void;
  function readingCardAt(ownerId: string, cardId: string): ReadingCardV1 | undefined;
  function currentReading(card: ReadingCardV1): ReadingItemV1 | undefined;
  function readingLocale(ownerId: string): 'en' | 'es';
  function readingMeta(item: ReadingItemV1, locale: 'en' | 'es'): string;
  const readingCopy: Record<'en' | 'es', ReadingCopy>;
  function readingCardAction(
    ownerId: string,
    cardId: string,
    action: ReadingAction,
    itemId?: string,
    pinId?: string,
  ): void;
  function portalById(ownerId: string): CardOwnerV1 | undefined;
  function portalCardLabel(card: CardMetadataV1): string;
  function portalCardItems(owner: CardOwnerV1, card: LinksCardV1): LinkV1[];
  function hqMediaAsset(mediaId?: string): { image: string } | undefined;
  function queueInlineEdit(key: string, apply: () => boolean): void;
  function editPortalLink(ownerId: string, cardId: string, id?: string): HTMLElement | undefined;
}
