import type {
  ActionButtonsTarget,
  ActionButtonsSnapshot,
  ActionButtonCommand,
} from './action-buttons';
import type { QuickDateRenderer, QuickDateSession } from './quick-date';
import type { CompletionTarget, CompletionSnapshot } from './action-completion';
import type {
  ActionSource,
  ActionTextField,
  ActionTextSnapshot,
  FinishActionTextOptions,
} from './action-text';
import type {
  TopBarSnapshot,
  PortalTabsSnapshot,
  TopBarAction,
  PortalTabAction,
} from './page-chrome';
import type { SidebarSnapshot } from './sidebar';
import type { SettingsRenderer } from './card-settings';
import type {
  CardSource,
  LinksSnapshot,
  NoteSnapshot,
  ReadingSnapshot,
  ReadingAction,
  CardHeaderSnapshot,
  CardHeaderVariant,
  FinishTitleOptions,
} from '../domain/cards';
export type {
  CardSource,
  LinksSnapshot,
  NoteSnapshot,
  ReadingSnapshot,
  ReadingAction,
  CardHeaderSnapshot,
  CardHeaderVariant,
  FinishTitleOptions,
} from '../domain/cards';

export interface LegacyRenderer {
  mount(): void;
  unmount(): void;
}

/** One workspace, immutable projections, explicit feature commands. */
export interface HqBridge {
  refreshMusicDock(): boolean;
  attachMusicDockRenderer(renderer: import('./music-dock').MusicDockRenderer): () => void;
  runMusicDockAction(action: import('./music-dock').MusicDockAction): boolean;
  changeMusicAutoplay(checked: boolean): void;
  previewMusicSeek(seconds: number): void;
  cancelMusicSeek(): void;
  commitMusicSeek(): Promise<void>;
  tryMusicSettings(): boolean;
  closeMusicSettingsView(): void;
  attachMusicSettingsRenderer(
    renderer: import('./music-settings').MusicSettingsRenderer,
  ): () => void;
  tryWeatherLocations(): boolean;
  refreshWeatherLocations(): boolean;
  tryMoveWeatherLocation(source: string, target: string): boolean;
  closeWeatherLocationsView(): void;
  attachWeatherLocationsRenderer(
    renderer: import('./weather-locations').WeatherLocationsRenderer,
  ): () => void;
  tryWeatherForecast(view: import('./weather-forecast').WeatherForecastView): boolean;
  closeWeatherForecastView(): void;
  attachWeatherForecastRenderer(
    renderer: import('./weather-forecast').WeatherForecastRenderer,
  ): () => void;
  trySearch(current?: { id: string; name: string }): boolean;
  closeSearchView(): void;
  attachSearchRenderer(renderer: import('./search').SearchRenderer): () => void;
  tryNycEditor(id?: string, categoryId?: string): boolean;
  closeNycEditorView(): void;
  attachNycEditorRenderer(renderer: import('./nyc-editor').NycEditorRenderer): () => void;
  tryNycCategory(id?: string, opener?: HTMLElement): boolean;
  closeNycCategoryView(): void;
  attachNycCategoryRenderer(renderer: import('./nyc-category').NycCategoryRenderer): () => void;
  tryPageView(context: import('./page-view').PageContext): boolean;
  attachPageRenderer(renderer: import('./page-view').PageRenderer): () => void;
  openPageEditor(
    target: import('./page-view').PageTarget,
    action: import('./page-view').PageEditorAction,
    opener: HTMLElement,
  ): void;
  attachNycPage(update: (view: import('./nyc-view').NycPageView) => void): () => void;
  refreshNycPage(): boolean;
  attachDashboardHero(
    host: HTMLElement,
    update: (patch: import('./page-view').DashboardHeroPatch) => void,
  ): () => void;
  updateDashboardHero(element: Element, patch: import('./page-view').DashboardHeroPatch): boolean;
  refreshCardLayout(): void;
  getCardBoard(host: HTMLElement): import('./card-board').CardBoardView | null;
  getCheckInCard(source: CardSource): import('./card-board').CheckInCardSnapshot | null;
  checkInCardAction(
    source: CardSource,
    target: import('./history-view').HistoryTarget,
    action: import('./history-log').CheckInCardAction,
  ): boolean;
  getMissingYesterdayCheckIns(): number;
  restoreCardBoard(host: HTMLElement, view: import('./card-board').CardBoardView): void;
  getTaskCardTarget(host: HTMLElement): import('./task-card').TaskCardTarget;
  getTaskCard(
    target: import('./task-card').TaskCardTarget,
  ): import('./task-card').TaskCardSnapshot | null;
  setTaskCardExpanded(target: import('./task-card').TaskCardTarget, open: boolean): void;
  addCardTask(target: import('./task-card').TaskCardTarget, text: string): boolean;
  restoreTaskCard(host: HTMLElement, target: import('./task-card').TaskCardTarget): void;
  getUpcomingViewTarget(host: HTMLElement): import('./upcoming-view').UpcomingViewTarget;
  getUpcomingView(
    target: import('./upcoming-view').UpcomingViewTarget,
  ): import('./upcoming-view').UpcomingViewSnapshot | null;
  restoreUpcomingView(
    host: HTMLElement,
    target: import('./upcoming-view').UpcomingViewTarget,
    open: import('./upcoming-view').UpcomingDisclosureState,
  ): void;
  openUpcomingFilters(opener: HTMLElement): void;
  tryUpcomingFilters(portalId: string, opener?: HTMLElement): boolean;
  closeUpcomingFilterView(): void;
  attachUpcomingFilterRenderer(
    renderer: import('./upcoming-filters').UpcomingFilterRenderer,
  ): () => void;
  getNycViewTarget(host: HTMLElement): import('./nyc-view').NycViewTarget;
  getNycView(
    target: import('./nyc-view').NycViewTarget,
  ): import('./nyc-view').NycViewSnapshot | null;
  nycViewAction(
    target: import('./nyc-view').NycViewTarget,
    action: import('./nyc-view').NycViewAction,
    id?: string,
    opener?: HTMLElement,
  ): void;
  restoreNycView(host: HTMLElement, target: import('./nyc-view').NycViewTarget): void;
  attachNycRenderer(renderer: LegacyRenderer): () => void;
  beforeNycRender(): void;
  afterNycRender(): void;
  getPeopleViewTarget(host: HTMLElement): import('./people-view').PeopleViewTarget;
  getPeopleView(
    target: import('./people-view').PeopleViewTarget,
  ): import('./people-view').PeopleViewSnapshot | null;
  addPersonFromDirectory(target: import('./people-view').PeopleViewTarget): void;
  removePersonFromDirectory(
    target: import('./people-view').PeopleViewTarget,
    personId: string,
  ): boolean;
  restorePeopleView(host: HTMLElement, target: import('./people-view').PeopleViewTarget): void;
  getMusicFavoritesTarget(host: HTMLElement): import('./music-favorites').MusicFavoritesTarget;
  getMusicFavorites(
    target: import('./music-favorites').MusicFavoritesTarget,
  ): import('./music-favorites').MusicFavoritesSnapshot | null;
  musicFavoriteAction(
    target: import('./music-favorites').MusicFavoritesTarget,
    id: string,
    action: 'play' | 'remove',
    keyboard?: boolean,
  ): void;
  restoreMusicFavorites(
    host: HTMLElement,
    target: import('./music-favorites').MusicFavoritesTarget,
  ): void;
  getGalleryCardTarget(host: HTMLElement): import('./gallery-card').GalleryCardTarget;
  getGalleryCard(
    target: import('./gallery-card').GalleryCardTarget,
  ): import('./gallery-card').GalleryCardSnapshot | null;
  openGalleryItem(
    target: import('./gallery-card').GalleryCardTarget,
    itemId: string | undefined,
    action: 'view' | 'edit',
  ): void;
  restoreGalleryCard(host: HTMLElement, target: import('./gallery-card').GalleryCardTarget): void;
  getRoutineCardTarget(host: HTMLElement): import('./routine-card').RoutineCardTarget;
  getRoutineCard(
    target: import('./routine-card').RoutineCardTarget,
  ): import('./routine-card').RoutineCardSnapshot | null;
  updateRoutineNote(target: import('./routine-card').RoutineCardTarget, value: string): void;
  addRoutineStep(target: import('./routine-card').RoutineCardTarget, text: string): boolean;
  flushRoutineNotes(): void;
  finishRoutineNoteEdit(field: HTMLTextAreaElement, collapse: () => void): void;
  restoreRoutineCard(
    host: HTMLElement,
    target: import('./routine-card').RoutineCardTarget,
    keepEmptyNote: boolean,
  ): void;
  getFocusPanelTarget(): import('./focus-panel').FocusPanelTarget;
  getFocusPanel(
    target: import('./focus-panel').FocusPanelTarget,
  ): import('./focus-panel').FocusPanelSnapshot | null;
  updateFocusIntention(target: import('./focus-panel').FocusPanelTarget, value: string): void;
  flushFocusIntention(): void;
  restoreFocusPanel(host: HTMLElement): void;
  openFocusPicker(): void;
  historyLogAction(
    target: import('./history-view').HistoryTarget,
    action: import('./history-log').HistoryLogAction,
  ): boolean;
  removeHistoryLogInput(
    target: import('./history-view').HistoryTarget,
    id: string,
  ): Promise<boolean>;
  restoreHistoryLog(host: HTMLElement, data: import('./history-view').HistoryViewSnapshot): void;
  mountHistoryView(
    data: import('./history-view').HistoryViewSnapshot,
    reviewOpen?: boolean,
  ): boolean;
  updateHistoryView(data: import('./history-view').HistoryViewSnapshot): void;
  unmountHistoryView(): void;
  attachHistoryViewRenderer(renderer: import('./history-view').HistoryViewRenderer): () => void;
  historyViewAction(
    target: import('./history-view').HistoryTarget,
    action: import('./history-view').HistoryViewAction,
  ): void;
  restoreHistoryViewMarkers(data: import('./history-view').HistoryViewSnapshot): void;
  tryRoutineSchedule(source: { areaId: string; cardId: string }, opener?: HTMLElement): boolean;
  closeRoutineScheduleView(): void;
  attachRoutineScheduleRenderer(
    renderer: import('./routine-schedule').RoutineScheduleRenderer,
  ): () => void;
  tryReadingDialog(request: import('./reading-dialog').ReadingDialogRequest): boolean;
  closeReadingDialogView(): void;
  attachReadingDialogRenderer(
    renderer: import('./reading-dialog').ReadingDialogRenderer,
  ): () => void;
  readDashboardHeader(host: HTMLElement): import('./dashboard-header').DashboardHeaderView;
  restoreDashboardHeader(
    host: HTMLElement,
    view: import('./dashboard-header').DashboardHeaderView,
  ): void;
  attachDashboardHeader(
    host: HTMLElement,
    update: (patch: import('./dashboard-header').DashboardHeaderPatch) => void,
  ): () => void;
  updateDashboardHeader(
    element: HTMLElement,
    patch: import('./dashboard-header').DashboardHeaderPatch,
  ): boolean;
  devPanelCommands: import('./dev-panel').DevPanelCommands;
  refreshDevPanel(): boolean;
  editDevBoard(open: boolean): boolean;
  attachDevPanelRenderer(renderer: import('./dev-panel').DevPanelRenderer): () => void;
  tryConfirmation(
    host: HTMLDialogElement,
    view: import('./confirmation').ConfirmationView,
  ): boolean;
  closeConfirmationView(): void;
  attachConfirmationRenderer(renderer: import('./confirmation').ConfirmationRenderer): () => void;
  tryAreaOrganizer(host: HTMLElement): boolean;
  refreshAreaOrganizer(): boolean;
  closeAreaOrganizerView(): void;
  areaOrganizerAction(
    token: string,
    action: import('./area-organizer').AreaOrganizerAction,
    id?: string,
    value?: string,
  ): void;
  attachAreaOrganizerRenderer(
    renderer: import('./area-organizer').AreaOrganizerRenderer,
  ): () => void;
  tryAreaEditor(request: import('./area-editor').AreaEditorRequest): boolean;
  closeAreaEditorView(): void;
  attachAreaEditorRenderer(renderer: import('./area-editor').AreaEditorRenderer): () => void;
  tryPersonEditor(id?: string, areaId?: string): boolean;
  closePersonEditorView(): void;
  attachPersonEditorRenderer(renderer: import('./person-editor').PersonEditorRenderer): () => void;
  tryFavoritePlacement(track: import('./favorite-placement').FavoriteTrack): boolean;
  closeFavoritePlacementView(): void;
  attachFavoritePlacementRenderer(
    renderer: import('./favorite-placement').FavoritePlacementRenderer,
  ): () => void;
  tryTaskNotes(findTask: () => import('./task-notes').TaskNoteSource | undefined): boolean;
  closeTaskNotesView(): void;
  attachTaskNotesRenderer(renderer: import('./task-notes').TaskNotesRenderer): () => void;
  tryAppearance(opener?: HTMLElement): boolean;
  closeAppearanceView(): void;
  attachAppearanceRenderer(renderer: import('./appearance').AppearanceRenderer): () => void;
  tryAvatarEditor(): boolean;
  closeAvatarEditorView(): void;
  attachAvatarEditorRenderer(renderer: import('./avatar-editor').AvatarEditorRenderer): () => void;
  tryMediaLibrary(): boolean;
  closeMediaLibraryView(): void;
  attachMediaLibraryRenderer(renderer: import('./media-library').MediaLibraryRenderer): () => void;
  tryGalleryDialog(request: import('./gallery-dialog').GalleryDialogRequest): boolean;
  closeGalleryDialogView(): void;
  attachGalleryDialogRenderer(
    renderer: import('./gallery-dialog').GalleryDialogRenderer,
  ): () => void;
  tryLinkEditor(source: CardSource, id?: string): boolean;
  closeLinkEditorView(): void;
  attachLinkEditorRenderer(renderer: import('./link-editor').LinkEditorRenderer): () => void;
  tryCardCreation(ownerId: string): boolean;
  closeCardCreationView(): void;
  attachCardCreationRenderer(renderer: import('./card-creation').CardCreationRenderer): () => void;
  tryFocusDialog(mode: 'pick' | 'create', draft: string): boolean;
  closeFocusDialogView(): void;
  attachFocusDialogRenderer(renderer: import('./focus-dialog').FocusDialogRenderer): () => void;
  getFocusTarget(id: string): import('./focus').FocusTarget | null;
  getFocusRow(target: import('./focus').FocusTarget): import('./focus').FocusRowSnapshot | null;
  focusRowAction(target: import('./focus').FocusTarget, command: 'short' | 'edit'): boolean;
  restoreFocusRow(host: HTMLElement, target: import('./focus').FocusTarget): void;
  tryFocusEditor(id: string): boolean;
  closeFocusEditorView(): void;
  attachFocusEditorRenderer(renderer: import('./focus').FocusEditorRenderer): () => void;
  getActionRowTarget(host: HTMLElement): import('./action-row').ActionRowTarget | null;
  getActionRow(
    target: import('./action-row').ActionRowTarget,
  ): import('./action-row').ActionRowSnapshot | null;
  restoreActionRow(host: HTMLElement, target: import('./action-row').ActionRowTarget): void;
  getActionMusic(
    source: ActionSource | import('./focus').FocusTarget,
  ): import('./action-row').ActionMusicSnapshot | null;
  subscribeActionMusic(listener: () => void): () => void;
  notifyActionMusic(): void;
  openActionDate(button: HTMLButtonElement, onOpenChange: (open: boolean) => void): void;
  closeActionDate(): void;
  tryActionDetails(type: ActionSource['type'], areaId: string, cardId: string, id: string): boolean;
  closeActionDetailsView(): void;
  attachActionDetailsRenderer(
    renderer: import('./action-details').ActionDetailsRenderer,
  ): () => void;
  subscribe(listener: () => void): () => void;
  getActionButtonsTarget(host: HTMLElement): ActionButtonsTarget | null;
  getActionButtons(target: ActionButtonsTarget): ActionButtonsSnapshot | null;
  actionButton(
    target: ActionButtonsTarget,
    command: ActionButtonCommand,
    keyboard?: boolean,
  ): boolean;
  restoreActionButtons(host: HTMLElement, target: ActionButtonsTarget): void;
  attachQuickDateRenderer(renderer: QuickDateRenderer): () => void;
  mountQuickDate(form: HTMLFormElement, session: QuickDateSession): boolean;
  unmountQuickDate(form: HTMLFormElement): void;
  getCompletionTarget(input: HTMLInputElement): CompletionTarget | null;
  getCompletion(target: CompletionTarget): CompletionSnapshot | null;
  completeAction(target: CompletionTarget, checked: boolean): boolean;
  getActionSource(row: HTMLElement): ActionSource | null;
  getActionText(source: ActionSource): ActionTextSnapshot | null;
  commitActionText(
    source: ActionSource,
    field: ActionTextField,
    raw: string,
    original: string,
    rendering?: boolean,
  ): boolean;
  restoreActionText(host: HTMLElement, source: ActionSource): void;
  attachActionTextEdit(finish: (options: FinishActionTextOptions) => void): () => void;
  finishActionTextEdit(options?: FinishActionTextOptions): void;
  getTopBar(host: HTMLElement): TopBarSnapshot;
  getAccountMenuName(): string;
  getThemeLabel(): string;
  topBarAction(action: TopBarAction, source: TopBarSnapshot, opener?: HTMLElement): void;
  getPortalTabs(ownerId: string): PortalTabsSnapshot | null;
  portalTabAction(action: PortalTabAction, source: PortalTabsSnapshot): void | Promise<void>;
  renamePortalTab(source: PortalTabsSnapshot, title: string): boolean;
  getSidebar(): SidebarSnapshot;
  toggleSidebarGroup(id: string): void;
  toggleSidebarPin(): void;
  openSidebarEditor(kind: 'groups' | 'area'): void;
  exportBackup(): void;
  importBackup(input: HTMLInputElement): Promise<void>;
  attachSidebarRenderer(render: () => void): () => void;
  renderSidebar(activeHref: string): boolean;
  restoreLegacySidebar(): void;
  getNote(ownerId: string, cardId: string): NoteSnapshot | null;
  updateNote(ownerId: string, cardId: string, text: string): void;
  getLinks(source: CardSource): LinksSnapshot | null;
  openLinkEditor(source: CardSource, linkId?: string): void;
  getReading(source: CardSource): ReadingSnapshot | null;
  readingAction(source: CardSource, action: ReadingAction, itemId?: string, pinId?: string): void;
  getCardHeader(
    source: CardSource,
    pinId?: string,
    variant?: CardHeaderVariant,
  ): CardHeaderSnapshot | null;
  addCardPhoto(source: CardSource, pinId?: string): void;
  openRoutineSchedule(source: CardSource, opener: HTMLElement): void;
  renameCard(source: CardSource, text: string, restoreId?: string): void;
  openCardSettings(source: CardSource, pinId: string | undefined, opener: HTMLElement): void;
  tryCardSettings(source: CardSource, pinId?: string, opener?: HTMLElement): boolean;
  attachSettingsRenderer(renderer: SettingsRenderer): () => void;
  closeCardSettingsView(): void;
  attachTitleEdit(finish: (options: FinishTitleOptions) => void): () => void;
  finishTitleEdit(options?: FinishTitleOptions): void;
  attachRenderer(renderer: LegacyRenderer): () => void;
  /** Called by the retained runtime, not by React components. */
  notify(): void;
  beforeRender(): void;
  releasePage(): void;
  afterRender(): void;
}

export interface CardFeatureProps<Services> {
  bridge: Services;
  source: CardSource;
}

declare global {
  interface Window {
    hqBridge: HqBridge;
  }
}
