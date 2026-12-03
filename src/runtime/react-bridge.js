// @ts-check
import { projectNycPage } from './nyc-page.js';
import { projectPageView, openPageEditor } from './page-view.js';
import { render } from './app.js';
import { refreshPortalLayout } from './card-layout.js';
import { readCardBoard, restoreCardBoard } from './card-board.js';
import {
  actionButtonsSnapshots,
  readActionButtons,
  readActionButtonsTarget,
  restoreActionButtons,
  runActionButton,
} from './action-buttons.js';
import {
  completeAction,
  completionSnapshots,
  completionTarget,
  readCompletion,
} from './action-completion.js';
import { createActionDetailsSession } from './action-details.js';
import {
  actionMusicSnapshots,
  actionRowSnapshots,
  actionRowTarget,
  invalidateActionMusic,
  readActionMusic,
  readActionRow,
  restoreActionRow,
} from './action-row.js';
import {
  actionTextSnapshots,
  actionTextSource,
  commitActionText,
  readActionText,
  restoreActionText,
} from './action-text.js';
import { dialog, finishRoutineNoteEdit, queueInlineEdit, saveInlineEdits } from './app.js';
import { createAppearanceSession } from './appearance-view.js';
import { createAreaEditorSession } from './area-editor.js';
import {
  adoptAreaOrganizerList,
  invalidateAreaOrganizerView,
  readAreaOrganizer,
  runAreaOrganizerAction,
} from './area-organizer-view.js';
import { createAvatarEditorSession } from './avatar-editor.js';
import { exportHqBackup } from './backup.js';
import {
  cardHeaderData,
  openSourceCardPhoto,
  openSourceCardSettings,
  openSourceRoutineSchedule,
  renameSourceCard,
} from './card-controls.js';
import { createCardCreationSession } from './card-creation.js';
import { createCardSettingsSession } from './card-settings.js';
import { renderDailyHistory, dailyHistoryDialog } from './daily-history.js';
import { readDashboardHeader, restoreDashboardHeader } from './dashboard-header.js';
import { createRoutineScheduleSession } from './dashboard.js';
import {
  addDevNote,
  changeDevNote,
  commitDevBoard,
  devNoteText,
  devPanel,
  devStatus,
  queueDevNote,
  readDevPanel,
  renderDevNotes,
  restoreDevNote,
} from './dev-notes.js';
import {
  createFocusEditorSession,
  focusRowSnapshots,
  focusTarget,
  readFocusRow,
  restoreFocusRow,
  runFocusRow,
} from './focus-controls.js';
import { createFocusDialogSession } from './focus-dialog.js';
import {
  focusPanelSnapshots,
  focusPanelTarget,
  readFocusPanel,
  restoreFocusPanel,
  updateFocusIntention,
} from './focus-panel.js';
import {
  galleryCardSnapshots,
  galleryCardTarget,
  openGalleryItem,
  readGalleryCard,
  restoreGalleryCard,
} from './gallery-card.js';
import { createGalleryDialogSession } from './gallery-dialog.js';
import { historyLogAction, removeHistoryLogInput, restoreHistoryLog } from './history-log.js';
import {
  historyViewAction,
  historyViewSnapshot,
  restoreHistoryViewMarkers,
} from './history-view.js';
import { createLinkEditorSession, editPortalLink } from './link-editor.js';
import { createMediaLibrarySession } from './media-library.js';
import { hqMediaAsset } from './media.js';
import {
  cancelMusicSeek,
  changeMusicAutoplay,
  commitMusicSeek,
  musicDockView,
  previewMusicSeek,
  runMusicDockAction,
} from './music-dock.js';
import {
  createFavoritePlacementSession,
  musicFavoriteAction,
  musicFavoritesSnapshots,
  musicFavoritesTarget,
  readMusicFavorites,
  restoreMusicFavorites,
} from './music-favorites.js';
import { createMusicSettingsSession } from './music-settings.js';
import {
  musicDock,
  musicDockExpanded,
  musicSettings,
  showMusicDock,
  syncMusicDock,
} from './music.js';
import { createNycCategorySession } from './nyc-category.js';
import { createNycEditorSession } from './nyc-editor.js';
import {
  nycViewAction,
  nycViewSnapshots,
  nycViewTarget,
  readNycView,
  restoreNycView,
} from './nyc-view.js';
import {
  readPortalTabsSnapshot,
  readTopBarSnapshot,
  renameSourcePortalTab,
  runPortalTabAction,
  runTopBarAction,
} from './page-chrome.js';
import {
  addPersonFromDirectory,
  peopleViewSnapshots,
  peopleViewTarget,
  readPeopleView,
  restorePeopleView,
} from './people-view.js';
import { createPersonEditorSession } from './person-editor.js';
import {
  DASHBOARD_PORTAL_ID,
  finishCardTitleEdit,
  portalById,
  portalCardItems,
  portalCardLabel,
} from './portal-cards.js';
import { createReadingDialogSession } from './reading-dialog.js';
import {
  addRoutineStep,
  readRoutineCard,
  restoreRoutineCard,
  routineCardSnapshots,
  routineCardTarget,
  updateRoutineNote,
} from './routine-card.js';
import { createSearchSession } from './search-view.js';
import {
  importSidebarBackup,
  openSidebarEditor,
  readSidebarSnapshot,
  restoreLegacySidebar,
  toggleSidebarGroup,
  toggleSidebarPin,
} from './sidebar-controls.js';
import {
  currentReading,
  readingCardAction,
  readingCardAt,
  readingCopy,
  readingLocale,
  readingMeta,
} from './spanish-reading.js';
import {
  addCardTask,
  readTaskCard,
  restoreTaskCard,
  setTaskCardExpanded,
  taskCardSnapshots,
  taskCardTarget,
} from './task-card.js';
import {
  closeQuickTaskDate,
  finishTaskTextEdit,
  openQuickTaskDate,
  taskNotesDialog,
} from './task-dates.js';
import { createTaskNotesSession } from './task-notes.js';
import { chooseTodayTask } from './today-plan.js';
import {
  readUpcomingView,
  restoreUpcomingView,
  upcomingViewSnapshots,
  upcomingViewTarget,
} from './upcoming-view.js';
import { createUpcomingFilterSession, editUpcomingSettings } from './upcoming.js';
import { createWeatherLocationsSession } from './weather-locations.js';
import { weatherForecastDialog, weatherLocationDialog } from './weather.js';
let initialized = false;
export function initializeReactBridgeModule() {
  if (initialized) return;
  initialized = true;
  // Temporary boundary between the classic runtime and typed React features.
  // This file shares the legacy script scope; React never reads global state directly.
  (() => {
    /** @type {Set<() => void>} */
    const listeners = new Set();
    /** @type {Map<string, import('../domain/cards').NoteSnapshot>} */
    const noteSnapshots = new Map();
    /** @type {Map<string, import('../domain/cards').LinksSnapshot>} */
    const linkSnapshots = new Map();
    /** @type {import('../state/contracts').LegacyRenderer | undefined} */
    let renderer;
    /** @type {import('../state/contracts').LegacyRenderer | undefined} */
    let nycRenderer;
    /** @type {import('../state/card-settings').SettingsRenderer | undefined} */
    let settingsRenderer;
    /** @type {import('../state/card-settings').CardSettingsSession | undefined} */
    let settingsSession;
    /** @type {Map<string, import('../domain/cards').ReadingSnapshot>} */
    const readingSnapshots = new Map();
    const readingLabels = Object.freeze({
      en: Object.freeze({
        ...readingCopy.en,
      }),
      es: Object.freeze({
        ...readingCopy.es,
      }),
    });

    /** @type {Map<string, import('../domain/cards').CardHeaderSnapshot>} */
    const headerSnapshots = new Map();
    /** @type {((options: import('../domain/cards').FinishTitleOptions) => void) | undefined} */
    let titleEdit;
    /** @param {import('../domain/cards').FinishTitleOptions} options */
    function finishTitleEdit(options = {}) {
      const finish = titleEdit;
      titleEdit = undefined;
      finish?.(options);
    }

    /** @type {((options: import('../state/action-text').FinishActionTextOptions) => void) | undefined} */
    let actionTextEdit;
    /** @param {import('../state/action-text').FinishActionTextOptions} options */
    function finishActionTextEdit(options = {}) {
      const finish = actionTextEdit;
      actionTextEdit = undefined;
      finish?.(options);
    }
    let sidebarActiveHref = '#home';
    /** @type {(() => void) | undefined} */
    let sidebarRenderer;
    function notify() {
      invalidateActionMusic();
      for (const listener of [...listeners]) listener();
    }

    /** @type {import('../state/quick-date').QuickDateRenderer | undefined} */
    let quickDateRenderer;
    /** @type {import('../state/action-details').ActionDetailsRenderer | undefined} */
    let actionDetailsRenderer;
    /** @type {import('../state/action-details').ActionDetailsSession | undefined} */
    let actionDetailsSession;
    function closeActionDetailsView() {
      actionDetailsSession?.invalidate();
      actionDetailsSession = undefined;
      actionDetailsRenderer?.unmount();
    }
    /** @type {Set<() => void>} */
    const musicListeners = new Set();
    /** @type {import('../state/focus').FocusEditorRenderer | undefined} */
    let focusEditorRenderer;
    /** @type {import('../state/focus').FocusEditorSession | undefined} */
    let focusEditorSession;
    function closeFocusEditorView() {
      focusEditorSession?.invalidate();
      focusEditorSession = undefined;
      focusEditorRenderer?.unmount();
    }
    /** @type {import('../state/reading-dialog').ReadingDialogRenderer | undefined} */
    let readingDialogRenderer;
    /** @type {import('../state/reading-dialog').ReadingDialogSession | undefined} */
    let readingDialogSession;
    function closeReadingDialogView() {
      readingDialogSession?.invalidate();
      readingDialogSession = undefined;
      readingDialogRenderer?.unmount();
    }
    /** @type {import('../state/page-view').PageRenderer | undefined} */
    let pageRenderer;
    /** @type {((view: import('../state/nyc-view').NycPageView) => void) | undefined} */
    let nycPageUpdate;

    /** @type {WeakMap<Element, (patch: import('../state/page-view').DashboardHeroPatch) => void>} */
    const dashboardHeroListeners = new WeakMap();
    /** @type {WeakMap<HTMLElement,(patch:import('../state/dashboard-header').DashboardHeaderPatch)=>void>} */
    const dashboardHeaderListeners = new WeakMap();
    /** @type {import('../state/confirmation').ConfirmationRenderer | undefined} */
    let confirmationRenderer;
    function closeConfirmationView() {
      confirmationRenderer?.unmount();
    }
    function cancelConfirmationView() {
      const modal = /** @type {HTMLDialogElement} */ (document.querySelector('#hq-confirm'));
      modal.returnValue = '';
      modal.close();
      closeConfirmationView();
    }
    /** @type {import('../state/area-organizer').AreaOrganizerRenderer | undefined} */
    let areaOrganizerRenderer;
    /** @type {HTMLElement | undefined} */
    let areaOrganizerHost;
    function closeAreaOrganizerView() {
      if (areaOrganizerHost) invalidateAreaOrganizerView();
      areaOrganizerRenderer?.unmount();
      areaOrganizerHost = undefined;
    }
    function refreshAreaOrganizer() {
      if (!areaOrganizerHost || !areaOrganizerRenderer) return false;
      const view = readAreaOrganizer();
      if (!view) return false;
      areaOrganizerRenderer.render(areaOrganizerHost, view);
      adoptAreaOrganizerList(areaOrganizerHost);
      return true;
    }
    /** @type {import('../state/appearance').AppearanceRenderer | undefined} */
    let appearanceRenderer;
    /** @type {import('../state/appearance').AppearanceSession | undefined} */
    let appearanceSession;
    function closeAppearanceView() {
      appearanceSession?.invalidate();
      appearanceSession = undefined;
      appearanceRenderer?.unmount();
    }
    /** @type {import('../state/task-notes').TaskNotesRenderer | undefined} */
    let taskNotesRenderer;
    /** @type {import('../state/task-notes').TaskNotesSession | undefined} */
    let taskNotesSession;
    function closeTaskNotesView() {
      taskNotesSession?.invalidate();
      taskNotesSession = undefined;
      taskNotesRenderer?.unmount();
    }
    /** @type {import('../state/favorite-placement').FavoritePlacementRenderer | undefined} */
    let favoritePlacementRenderer;
    /** @type {import('../state/favorite-placement').FavoritePlacementSession | undefined} */
    let favoritePlacementSession;
    function closeFavoritePlacementView() {
      favoritePlacementSession?.invalidate();
      favoritePlacementSession = undefined;
      favoritePlacementRenderer?.unmount();
    }
    /** @type {import('../state/avatar-editor').AvatarEditorRenderer | undefined} */
    let avatarEditorRenderer;
    /** @type {import('../state/avatar-editor').AvatarEditorSession | undefined} */
    let avatarEditorSession;
    function closeAvatarEditorView() {
      avatarEditorSession?.invalidate();
      avatarEditorSession = undefined;
      avatarEditorRenderer?.unmount();
    }
    /** @type {import('../state/nyc-category').NycCategoryRenderer | undefined} */
    let nycCategoryRenderer;
    /** @type {import('../state/nyc-category').NycCategorySession | undefined} */
    let nycCategorySession;
    function closeNycCategoryView() {
      nycCategorySession?.invalidate();
      nycCategorySession = undefined;
      nycCategoryRenderer?.unmount();
    }
    /** @type {import('../state/area-editor').AreaEditorRenderer | undefined} */
    let areaEditorRenderer;
    /** @type {import('../state/area-editor').AreaEditorSession | undefined} */
    let areaEditorSession;
    function closeAreaEditorView() {
      areaEditorSession?.invalidate();
      areaEditorSession = undefined;
      areaEditorRenderer?.unmount();
    }
    /** @type {import('../state/person-editor').PersonEditorRenderer | undefined} */
    let personEditorRenderer;
    /** @type {import('../state/person-editor').PersonEditorSession | undefined} */
    let personEditorSession;
    function closePersonEditorView() {
      personEditorSession?.invalidate();
      personEditorSession = undefined;
      personEditorRenderer?.unmount();
    }
    /** @type {import('../state/media-library').MediaLibraryRenderer | undefined} */
    let mediaLibraryRenderer;
    /** @type {import('../state/media-library').MediaLibrarySession | undefined} */
    let mediaLibrarySession;
    function closeMediaLibraryView() {
      mediaLibrarySession?.invalidate();
      mediaLibrarySession = undefined;
      mediaLibraryRenderer?.unmount();
    }
    /** @type {import('../state/gallery-dialog').GalleryDialogRenderer | undefined} */
    let galleryDialogRenderer;
    /** @type {import('../state/gallery-dialog').GalleryDialogSession | undefined} */
    let galleryDialogSession;
    function closeGalleryDialogView() {
      galleryDialogSession?.invalidate();
      galleryDialogSession = undefined;
      galleryDialogRenderer?.unmount();
    }
    /** @type {import('../state/music-dock').MusicDockRenderer | undefined} */
    let musicDockRenderer;
    function refreshMusicDock() {
      if (!musicDockRenderer) return false;
      musicDockRenderer.render(musicDock, musicDockView());
      return true;
    }
    /** @type {import('../state/music-settings').MusicSettingsRenderer | undefined} */
    let musicSettingsRenderer;
    /** @type {import('../state/music-settings').MusicSettingsSession | undefined} */
    let musicSettingsSession;
    function closeMusicSettingsView() {
      musicSettingsSession?.invalidate();
      musicSettingsSession = undefined;
      musicSettingsRenderer?.unmount();
    }
    /** @type {import('../state/weather-locations').WeatherLocationsRenderer | undefined} */
    let weatherLocationsRenderer;
    /** @type {import('../state/weather-locations').WeatherLocationsSession | undefined} */
    let weatherLocationsSession;
    function closeWeatherLocationsView() {
      weatherLocationsSession?.invalidate();
      weatherLocationsSession = undefined;
      weatherLocationsRenderer?.unmount();
    }
    /** @type {import('../state/weather-forecast').WeatherForecastRenderer | undefined} */
    let weatherForecastRenderer;
    function closeWeatherForecastView() {
      weatherForecastRenderer?.unmount();
    }
    /** @type {import('../state/search').SearchRenderer | undefined} */
    let searchRenderer;
    /** @type {import('../state/search').SearchSession | undefined} */
    let searchSession;
    function closeSearchView() {
      searchSession?.invalidate();
      searchSession = undefined;
      searchRenderer?.unmount();
    }
    /** @type {import('../state/nyc-editor').NycEditorRenderer | undefined} */
    let nycEditorRenderer;
    /** @type {import('../state/nyc-editor').NycEditorSession | undefined} */
    let nycEditorSession;
    function closeNycEditorView() {
      nycEditorSession?.invalidate();
      nycEditorSession = undefined;
      nycEditorRenderer?.unmount();
    }
    /** @type {import('../state/link-editor').LinkEditorRenderer | undefined} */
    let linkEditorRenderer;
    /** @type {import('../state/link-editor').LinkEditorSession | undefined} */
    let linkEditorSession;
    function closeLinkEditorView() {
      linkEditorSession?.invalidate();
      linkEditorSession = undefined;
      linkEditorRenderer?.unmount();
    }
    /** @type {import('../state/card-creation').CardCreationRenderer | undefined} */
    let cardCreationRenderer;
    /** @type {import('../state/card-creation').CardCreationSession | undefined} */
    let cardCreationSession;
    function closeCardCreationView() {
      cardCreationSession?.invalidate();
      cardCreationSession = undefined;
      cardCreationRenderer?.unmount();
    }
    /** @type {import('../state/focus-dialog').FocusDialogRenderer | undefined} */
    let focusDialogRenderer;
    /** @type {import('../state/focus-dialog').FocusDialogSession | undefined} */
    let focusDialogSession;
    function closeFocusDialogView() {
      focusDialogSession?.invalidate();
      focusDialogSession = undefined;
      focusDialogRenderer?.unmount();
    }
    /** @type {import('../state/routine-schedule').RoutineScheduleRenderer | undefined} */
    let routineScheduleRenderer;
    /** @type {import('../state/routine-schedule').RoutineScheduleSession | undefined} */
    let routineScheduleSession;
    function closeRoutineScheduleView() {
      routineScheduleSession?.invalidate();
      routineScheduleSession = undefined;
      routineScheduleRenderer?.unmount();
    }
    /** @type {import('../state/history-view').HistoryViewRenderer | undefined} */
    let historyViewRenderer;
    /** @type {import('../state/upcoming-filters').UpcomingFilterRenderer | undefined} */
    let upcomingFilterRenderer;
    /** @type {import('../state/upcoming-filters').UpcomingFilterSession | undefined} */
    let upcomingFilterSession;
    function closeUpcomingFilterView() {
      upcomingFilterSession?.invalidate();
      upcomingFilterSession = undefined;
      upcomingFilterRenderer?.unmount();
    }
    /** @type {import('../state/dev-panel').DevPanelRenderer | undefined} */
    let devPanelRenderer;
    /** @type {import('../state/dev-panel').DevPanelView | undefined} */
    let devPanelView;
    function refreshDevPanel() {
      if (!devPanelRenderer) return false;
      devPanelView = readDevPanel(devPanelView);
      devPanelRenderer.render(devPanel, devPanelView);
      return true;
    }
    window.hqBridge = {
      devPanelCommands: {
        saveBoard: commitDevBoard,
        add: addDevNote,
        edit: queueDevNote,
        text: devNoteText,
        flush: () => saveInlineEdits(),
        change: changeDevNote,
        undo: restoreDevNote,
        status: devStatus,
      },
      refreshDevPanel,
      editDevBoard(open) {
        if (!devPanelRenderer) return false;
        devPanelRenderer.editBoard(open);
        return true;
      },
      attachDevPanelRenderer(next) {
        devPanelRenderer?.unmount();
        devPanelRenderer = next;
        refreshDevPanel();
        return () => {
          if (devPanelRenderer !== next) return;
          saveInlineEdits();
          devPanelRenderer = undefined;
          next.unmount();
          devPanelView = undefined;
          renderDevNotes();
          devStatus('');
        };
      },
      tryUpcomingFilters(portalId, opener) {
        if (!upcomingFilterRenderer) return false;
        upcomingFilterSession = createUpcomingFilterSession(
          portalId,
          opener,
          upcomingFilterRenderer,
        );
        return true;
      },
      closeUpcomingFilterView,
      attachUpcomingFilterRenderer(next) {
        upcomingFilterSession?.close();
        closeUpcomingFilterView();
        upcomingFilterRenderer = next;
        return () => {
          if (upcomingFilterRenderer !== next) return;
          upcomingFilterSession?.close();
          closeUpcomingFilterView();
          upcomingFilterRenderer = undefined;
        };
      },
      historyLogAction,
      removeHistoryLogInput,
      restoreHistoryLog,
      historyViewAction,
      restoreHistoryViewMarkers,
      mountHistoryView(data, reviewOpen) {
        if (!historyViewRenderer) return false;
        historyViewRenderer.mount(data, reviewOpen);
        return true;
      },
      updateHistoryView(data) {
        historyViewRenderer?.update(data);
      },
      unmountHistoryView() {
        historyViewRenderer?.unmount();
      },
      attachHistoryViewRenderer(next) {
        historyViewRenderer?.unmount();
        historyViewRenderer = next;
        if (dailyHistoryDialog.open && historyViewSnapshot) next.mount(historyViewSnapshot);
        return () => {
          if (historyViewRenderer !== next) return;
          next.unmount();
          historyViewRenderer = undefined;
          if (dailyHistoryDialog.open)
            renderDailyHistory({ editingNote: historyViewSnapshot?.log.editingNote });
        };
      },
      getUpcomingViewTarget: upcomingViewTarget,
      getUpcomingView: readUpcomingView,
      restoreUpcomingView,
      openUpcomingFilters: (opener) => editUpcomingSettings(DASHBOARD_PORTAL_ID, opener),
      tryPageView(context) {
        if (!pageRenderer) return false;
        const view = projectPageView(context);
        if (!view) return false;
        pageRenderer.render(view);
        return true;
      },
      attachPageRenderer(next) {
        pageRenderer?.unmount();
        pageRenderer = next;
        render();
        return () => {
          if (pageRenderer !== next) return;
          finishTitleEdit({ rendering: true });
          finishTaskTextEdit({ rendering: true });
          next.unmount();
          pageRenderer = undefined;
          render();
        };
      },
      openPageEditor,
      attachNycPage(update) {
        nycPageUpdate = update;
        return () => {
          if (nycPageUpdate === update) nycPageUpdate = undefined;
        };
      },
      refreshNycPage() {
        if (!nycPageUpdate) return false;
        nycViewSnapshots.clear();
        nycPageUpdate(projectNycPage());
        return true;
      },
      attachDashboardHero(host, update) {
        dashboardHeroListeners.set(host, update);
        return () => {
          if (dashboardHeroListeners.get(host) === update) dashboardHeroListeners.delete(host);
        };
      },
      updateDashboardHero(element, patch) {
        const host = element.closest('[data-react-dashboard-hero]');
        const update = host ? dashboardHeroListeners.get(host) : undefined;
        if (!update) return false;
        update(patch);
        return true;
      },
      refreshCardLayout: refreshPortalLayout,
      getCardBoard: readCardBoard,
      restoreCardBoard,
      getTaskCardTarget: taskCardTarget,
      getTaskCard: readTaskCard,
      setTaskCardExpanded,
      addCardTask,
      restoreTaskCard,
      getNycViewTarget: nycViewTarget,
      getNycView: readNycView,
      nycViewAction,
      restoreNycView,
      beforeNycRender() {
        nycRenderer?.unmount();
        nycViewSnapshots.clear();
      },
      afterNycRender() {
        nycRenderer?.mount();
      },
      attachNycRenderer(next) {
        nycRenderer?.unmount();
        nycRenderer = next;
        next.mount();
        return () => {
          if (nycRenderer !== next) return;
          next.unmount();
          nycRenderer = undefined;
          nycViewSnapshots.clear();
        };
      },
      getPeopleViewTarget: peopleViewTarget,
      getPeopleView: readPeopleView,
      addPersonFromDirectory,
      restorePeopleView,
      getMusicFavoritesTarget: musicFavoritesTarget,
      getMusicFavorites: readMusicFavorites,
      musicFavoriteAction,
      restoreMusicFavorites,
      getGalleryCardTarget: galleryCardTarget,
      getGalleryCard: readGalleryCard,
      openGalleryItem,
      restoreGalleryCard,
      getRoutineCardTarget: routineCardTarget,
      getRoutineCard: readRoutineCard,
      updateRoutineNote,
      addRoutineStep,
      flushRoutineNotes: () => saveInlineEdits(),
      finishRoutineNoteEdit: (field, collapse) => finishRoutineNoteEdit(field, collapse),
      restoreRoutineCard,
      tryRoutineSchedule(source, opener) {
        if (!routineScheduleRenderer) return false;
        routineScheduleSession =
          createRoutineScheduleSession(source, opener, routineScheduleRenderer) ?? undefined;
        return Boolean(routineScheduleSession);
      },
      closeRoutineScheduleView,
      attachRoutineScheduleRenderer(next) {
        routineScheduleSession?.close();
        closeRoutineScheduleView();
        routineScheduleRenderer = next;
        return () => {
          if (routineScheduleRenderer !== next) return;
          routineScheduleSession?.close();
          closeRoutineScheduleView();
          routineScheduleRenderer = undefined;
        };
      },
      getFocusPanelTarget: focusPanelTarget,
      getFocusPanel: readFocusPanel,
      updateFocusIntention,
      flushFocusIntention: () => saveInlineEdits(),
      restoreFocusPanel,
      openFocusPicker: () => chooseTodayTask(),
      tryReadingDialog(request) {
        if (!readingDialogRenderer) return false;
        readingDialogSession = createReadingDialogSession(request, readingDialogRenderer);
        return Boolean(readingDialogSession);
      },
      closeReadingDialogView,
      attachReadingDialogRenderer(next) {
        readingDialogSession?.close();
        closeReadingDialogView();
        readingDialogRenderer = next;
        return () => {
          if (readingDialogRenderer !== next) return;
          readingDialogSession?.close();
          closeReadingDialogView();
          readingDialogRenderer = undefined;
        };
      },
      tryNycCategory(id, opener) {
        if (!nycCategoryRenderer) return false;
        const session = createNycCategorySession(id, opener, nycCategoryRenderer);
        if (!session) return false;
        nycCategorySession = session;
        return true;
      },
      closeNycCategoryView,
      attachNycCategoryRenderer(next) {
        nycCategorySession?.close();
        closeNycCategoryView();
        nycCategoryRenderer = next;
        return () => {
          if (nycCategoryRenderer !== next) return;
          nycCategorySession?.close();
          closeNycCategoryView();
          nycCategoryRenderer = undefined;
        };
      },
      readDashboardHeader,
      restoreDashboardHeader,
      attachDashboardHeader(host, update) {
        dashboardHeaderListeners.set(host, update);
        return () => {
          if (dashboardHeaderListeners.get(host) === update) dashboardHeaderListeners.delete(host);
        };
      },
      updateDashboardHeader(element, patch) {
        const host = /** @type {HTMLElement|null} */ (
          element.closest('[data-react-dashboard-header]')
        );
        const update = host ? dashboardHeaderListeners.get(host) : undefined;
        if (!update) return false;
        update(patch);
        return true;
      },
      tryConfirmation(host, view) {
        if (!confirmationRenderer) return false;
        closeConfirmationView();
        confirmationRenderer.render(host, view);
        return true;
      },
      closeConfirmationView,
      attachConfirmationRenderer(next) {
        cancelConfirmationView();
        confirmationRenderer = next;
        return () => {
          if (confirmationRenderer !== next) return;
          cancelConfirmationView();
          confirmationRenderer = undefined;
        };
      },
      tryAreaOrganizer(host) {
        if (!areaOrganizerRenderer) return false;
        areaOrganizerHost = host;
        return refreshAreaOrganizer();
      },
      refreshAreaOrganizer,
      closeAreaOrganizerView,
      areaOrganizerAction: runAreaOrganizerAction,
      attachAreaOrganizerRenderer(next) {
        if (areaOrganizerHost) dialog.close();
        closeAreaOrganizerView();
        areaOrganizerRenderer = next;
        return () => {
          if (areaOrganizerRenderer !== next) return;
          if (areaOrganizerHost) dialog.close();
          closeAreaOrganizerView();
          areaOrganizerRenderer = undefined;
        };
      },
      tryAreaEditor(request) {
        if (!areaEditorRenderer) return false;
        const session = createAreaEditorSession(request, areaEditorRenderer);
        if (!session) return false;
        areaEditorSession = session;
        return true;
      },
      closeAreaEditorView,
      attachAreaEditorRenderer(next) {
        areaEditorSession?.close();
        closeAreaEditorView();
        areaEditorRenderer = next;
        return () => {
          if (areaEditorRenderer !== next) return;
          areaEditorSession?.close();
          closeAreaEditorView();
          areaEditorRenderer = undefined;
        };
      },
      tryPersonEditor(id) {
        if (!personEditorRenderer) return false;
        const session = createPersonEditorSession(id, personEditorRenderer);
        if (!session) return false;
        personEditorSession = session;
        return true;
      },
      closePersonEditorView,
      attachPersonEditorRenderer(next) {
        personEditorSession?.close();
        closePersonEditorView();
        personEditorRenderer = next;
        return () => {
          if (personEditorRenderer !== next) return;
          personEditorSession?.close();
          closePersonEditorView();
          personEditorRenderer = undefined;
        };
      },
      tryFavoritePlacement(track) {
        if (!favoritePlacementRenderer) return false;
        favoritePlacementSession = createFavoritePlacementSession(favoritePlacementRenderer, track);
        return true;
      },
      closeFavoritePlacementView,
      attachFavoritePlacementRenderer(next) {
        favoritePlacementSession?.close();
        closeFavoritePlacementView();
        favoritePlacementRenderer = next;
        return () => {
          if (favoritePlacementRenderer !== next) return;
          favoritePlacementSession?.close();
          closeFavoritePlacementView();
          favoritePlacementRenderer = undefined;
        };
      },
      tryTaskNotes(findTask) {
        if (!taskNotesRenderer) return false;
        taskNotesSession = createTaskNotesSession(taskNotesRenderer, findTask);
        return true;
      },
      closeTaskNotesView,
      attachTaskNotesRenderer(next) {
        saveInlineEdits();
        taskNotesDialog.close();
        closeTaskNotesView();
        taskNotesRenderer = next;
        return () => {
          if (taskNotesRenderer !== next) return;
          saveInlineEdits();
          taskNotesDialog.close();
          closeTaskNotesView();
          taskNotesRenderer = undefined;
        };
      },
      tryAppearance(opener) {
        if (!appearanceRenderer) return false;
        closeAppearanceView();
        appearanceSession = createAppearanceSession(appearanceRenderer, opener);
        return true;
      },
      closeAppearanceView,
      attachAppearanceRenderer(next) {
        appearanceSession?.close();
        closeAppearanceView();
        appearanceRenderer = next;
        return () => {
          if (appearanceRenderer !== next) return;
          appearanceSession?.close();
          closeAppearanceView();
          appearanceRenderer = undefined;
        };
      },
      tryAvatarEditor() {
        if (!avatarEditorRenderer) return false;
        avatarEditorSession = createAvatarEditorSession(avatarEditorRenderer);
        return true;
      },
      closeAvatarEditorView,
      attachAvatarEditorRenderer(next) {
        avatarEditorSession?.close();
        closeAvatarEditorView();
        avatarEditorRenderer = next;
        return () => {
          if (avatarEditorRenderer !== next) return;
          avatarEditorSession?.close();
          closeAvatarEditorView();
          avatarEditorRenderer = undefined;
        };
      },
      tryMediaLibrary() {
        if (!mediaLibraryRenderer) return false;
        mediaLibrarySession = createMediaLibrarySession(mediaLibraryRenderer);
        return true;
      },
      closeMediaLibraryView,
      attachMediaLibraryRenderer(next) {
        mediaLibrarySession?.close();
        closeMediaLibraryView();
        mediaLibraryRenderer = next;
        return () => {
          if (mediaLibraryRenderer !== next) return;
          mediaLibrarySession?.close();
          closeMediaLibraryView();
          mediaLibraryRenderer = undefined;
        };
      },
      tryGalleryDialog(request) {
        if (!galleryDialogRenderer) return false;
        const session = createGalleryDialogSession(request, galleryDialogRenderer);
        if (session) galleryDialogSession = session;
        return Boolean(session);
      },
      closeGalleryDialogView,
      attachGalleryDialogRenderer(next) {
        galleryDialogSession?.close();
        closeGalleryDialogView();
        galleryDialogRenderer = next;
        return () => {
          if (galleryDialogRenderer !== next) return;
          galleryDialogSession?.close();
          closeGalleryDialogView();
          galleryDialogRenderer = undefined;
        };
      },
      refreshMusicDock,
      runMusicDockAction,
      changeMusicAutoplay,
      previewMusicSeek,
      cancelMusicSeek,
      commitMusicSeek,
      attachMusicDockRenderer(next) {
        const previous = musicDockRenderer;
        musicDockRenderer = undefined;
        previous?.unmount();
        musicDockRenderer = next;
        refreshMusicDock();
        return () => {
          if (musicDockRenderer !== next) return;
          musicDockRenderer = undefined;
          next.unmount();
          cancelMusicSeek();
          showMusicDock(musicDockExpanded);
          syncMusicDock();
        };
      },
      tryMusicSettings() {
        if (!musicSettingsRenderer) return false;
        closeMusicSettingsView();
        musicSettingsSession = createMusicSettingsSession(musicSettingsRenderer);
        return true;
      },
      closeMusicSettingsView,
      attachMusicSettingsRenderer(next) {
        musicSettings.close();
        closeMusicSettingsView();
        musicSettingsRenderer = next;
        return () => {
          if (musicSettingsRenderer !== next) return;
          musicSettings.close();
          closeMusicSettingsView();
          musicSettingsRenderer = undefined;
        };
      },
      tryWeatherLocations() {
        if (!weatherLocationsRenderer) return false;
        closeWeatherLocationsView();
        weatherLocationsSession = createWeatherLocationsSession(weatherLocationsRenderer);
        return true;
      },
      refreshWeatherLocations() {
        return weatherLocationsSession?.refresh() ?? false;
      },
      tryMoveWeatherLocation(source, target) {
        if (!weatherLocationsSession) return false;
        weatherLocationsSession.move(source, target);
        return true;
      },
      closeWeatherLocationsView,
      attachWeatherLocationsRenderer(next) {
        weatherLocationDialog.close();
        closeWeatherLocationsView();
        weatherLocationsRenderer = next;
        return () => {
          if (weatherLocationsRenderer !== next) return;
          weatherLocationDialog.close();
          closeWeatherLocationsView();
          weatherLocationsRenderer = undefined;
        };
      },
      tryWeatherForecast(view) {
        if (!weatherForecastRenderer) return false;
        weatherForecastRenderer.render(weatherForecastDialog, view);
        return true;
      },
      closeWeatherForecastView,
      attachWeatherForecastRenderer(next) {
        weatherForecastDialog.close();
        closeWeatherForecastView();
        weatherForecastRenderer = next;
        return () => {
          if (weatherForecastRenderer !== next) return;
          weatherForecastDialog.close();
          closeWeatherForecastView();
          weatherForecastRenderer = undefined;
        };
      },
      trySearch(current) {
        if (!searchRenderer) return false;
        closeSearchView();
        searchSession = createSearchSession(current, searchRenderer);
        return true;
      },
      closeSearchView,
      attachSearchRenderer(next) {
        searchSession?.close();
        closeSearchView();
        searchRenderer = next;
        return () => {
          if (searchRenderer !== next) return;
          searchSession?.close();
          closeSearchView();
          searchRenderer = undefined;
        };
      },
      tryNycEditor(id, categoryId) {
        if (!nycEditorRenderer) return false;
        nycEditorSession = createNycEditorSession(id, categoryId, nycEditorRenderer);
        return Boolean(nycEditorSession);
      },
      closeNycEditorView,
      attachNycEditorRenderer(next) {
        nycEditorSession?.close();
        closeNycEditorView();
        nycEditorRenderer = next;
        return () => {
          if (nycEditorRenderer !== next) return;
          nycEditorSession?.close();
          closeNycEditorView();
          nycEditorRenderer = undefined;
        };
      },
      tryLinkEditor(source, id) {
        if (!linkEditorRenderer) return false;
        linkEditorSession = createLinkEditorSession(source, id, linkEditorRenderer);
        return Boolean(linkEditorSession);
      },
      closeLinkEditorView,
      attachLinkEditorRenderer(next) {
        linkEditorSession?.close();
        closeLinkEditorView();
        linkEditorRenderer = next;
        return () => {
          if (linkEditorRenderer !== next) return;
          linkEditorSession?.close();
          closeLinkEditorView();
          linkEditorRenderer = undefined;
        };
      },
      tryCardCreation(ownerId) {
        if (!cardCreationRenderer) return false;
        cardCreationSession = createCardCreationSession(ownerId, cardCreationRenderer);
        return Boolean(cardCreationSession);
      },
      closeCardCreationView,
      attachCardCreationRenderer(next) {
        cardCreationSession?.close();
        closeCardCreationView();
        cardCreationRenderer = next;
        return () => {
          if (cardCreationRenderer !== next) return;
          cardCreationSession?.close();
          closeCardCreationView();
          cardCreationRenderer = undefined;
        };
      },
      tryFocusDialog(mode, draft) {
        if (!focusDialogRenderer) return false;
        focusDialogSession =
          createFocusDialogSession(mode, draft, focusDialogRenderer) ?? undefined;
        return Boolean(focusDialogSession);
      },
      closeFocusDialogView,
      attachFocusDialogRenderer(next) {
        focusDialogSession?.close();
        closeFocusDialogView();
        focusDialogRenderer = next;
        return () => {
          if (focusDialogRenderer !== next) return;
          focusDialogSession?.close();
          closeFocusDialogView();
          focusDialogRenderer = undefined;
        };
      },
      getFocusTarget: focusTarget,
      getFocusRow: readFocusRow,
      focusRowAction: runFocusRow,
      restoreFocusRow,
      tryFocusEditor(id) {
        if (!focusEditorRenderer) return false;
        focusEditorSession = createFocusEditorSession(id, focusEditorRenderer) ?? undefined;
        return Boolean(focusEditorSession);
      },
      closeFocusEditorView,
      attachFocusEditorRenderer(next) {
        focusEditorSession?.close();
        closeFocusEditorView();
        focusEditorRenderer = next;
        return () => {
          if (focusEditorRenderer !== next) return;
          focusEditorSession?.close();
          closeFocusEditorView();
          focusEditorRenderer = undefined;
        };
      },
      getActionRowTarget: actionRowTarget,
      getActionRow: readActionRow,
      restoreActionRow,
      getActionMusic: readActionMusic,
      subscribeActionMusic(listener) {
        musicListeners.add(listener);
        listeners.add(listener);
        return () => {
          musicListeners.delete(listener);
          listeners.delete(listener);
        };
      },
      notifyActionMusic() {
        invalidateActionMusic();
        for (const listener of [...musicListeners]) listener();
      },
      openActionDate: openQuickTaskDate,
      closeActionDate: closeQuickTaskDate,
      tryActionDetails(type, areaId, cardId, id) {
        if (!actionDetailsRenderer) return false;
        actionDetailsSession =
          createActionDetailsSession(type, areaId, cardId, id, actionDetailsRenderer) ?? undefined;
        return Boolean(actionDetailsSession);
      },
      closeActionDetailsView,
      attachActionDetailsRenderer(next) {
        actionDetailsSession?.close();
        closeActionDetailsView();
        actionDetailsRenderer = next;
        return () => {
          if (actionDetailsRenderer !== next) return;
          actionDetailsSession?.close();
          closeActionDetailsView();
          actionDetailsRenderer = undefined;
        };
      },
      getActionButtonsTarget: readActionButtonsTarget,
      getActionButtons: readActionButtons,
      actionButton: runActionButton,
      restoreActionButtons,
      attachQuickDateRenderer(renderer) {
        closeQuickTaskDate();
        quickDateRenderer = renderer;
        return () => {
          if (quickDateRenderer !== renderer) return;
          closeQuickTaskDate();
          quickDateRenderer = undefined;
        };
      },
      mountQuickDate(form, session) {
        if (!quickDateRenderer) return false;
        quickDateRenderer.mount(form, session);
        return true;
      },
      unmountQuickDate(form) {
        quickDateRenderer?.unmount(form);
      },
      getCompletionTarget: completionTarget,
      getCompletion: readCompletion,
      completeAction,
      getActionSource: actionTextSource,
      getActionText: readActionText,
      commitActionText,
      restoreActionText,
      attachActionTextEdit(finish) {
        finishTaskTextEdit();
        actionTextEdit = finish;
        return () => {
          if (actionTextEdit === finish) actionTextEdit = undefined;
        };
      },
      finishActionTextEdit,
      getTopBar: readTopBarSnapshot,
      getThemeLabel: () =>
        document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode',
      topBarAction: runTopBarAction,
      getPortalTabs: readPortalTabsSnapshot,
      portalTabAction: runPortalTabAction,
      renamePortalTab: renameSourcePortalTab,
      getSidebar: () => readSidebarSnapshot(sidebarActiveHref),
      toggleSidebarGroup,
      toggleSidebarPin,
      openSidebarEditor,
      exportBackup: exportHqBackup,
      importBackup: importSidebarBackup,
      restoreLegacySidebar,
      renderSidebar(activeHref) {
        sidebarActiveHref = activeHref;
        if (!sidebarRenderer) return false;
        sidebarRenderer();
        return true;
      },
      attachSidebarRenderer(next) {
        sidebarRenderer = next;
        next();
        return () => {
          if (sidebarRenderer === next) sidebarRenderer = undefined;
        };
      },
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getNote(ownerId, cardId) {
        const owner = portalById(ownerId);
        const card = owner?.cards.find((candidate) => candidate.id === cardId);
        if (!owner || card?.type !== 'notes') return null;
        const key = JSON.stringify([ownerId, cardId]);
        const text = (card.id === 'notes' ? owner.notes : card.note) ?? '';
        const label = portalCardLabel(card);
        const rows = card.appearance === 'compact' ? 1 : 3;
        const previous = noteSnapshots.get(key);
        if (previous?.text === text && previous.label === label && previous.rows === rows)
          return previous;
        const next = Object.freeze({
          text,
          label,
          rows,
          source: Object.freeze({
            ownerId,
            cardId,
          }),
        });
        noteSnapshots.set(key, next);
        return next;
      },
      updateNote(ownerId, cardId, text) {
        queueInlineEdit(JSON.stringify(['note', ownerId, cardId]), () => {
          const owner = portalById(ownerId);
          const card = owner?.cards.find((candidate) => candidate.id === cardId);
          if (!owner || card?.type !== 'notes') return false;
          if (card.id === 'notes') owner.notes = text;
          else card.note = text;
          return true;
        });
      },
      getLinks(source) {
        const owner = portalById(source.ownerId);
        const card = owner?.cards.find((candidate) => candidate.id === source.cardId);
        if (!owner || card?.type !== 'links') return null;
        const key = JSON.stringify([source.ownerId, source.cardId]);
        const previous = linkSnapshots.get(key);
        const items = portalCardItems(owner, card).map((link, index) => {
          const before = previous?.items[index];
          const image = hqMediaAsset(link.visual?.mediaId)?.image;
          if (
            before &&
            before.id === link.id &&
            before.name === link.name &&
            before.url === link.url &&
            before.image === image &&
            before.visual?.icon === link.visual?.icon &&
            before.visual?.mediaId === link.visual?.mediaId &&
            before.visual?.hideFavicon === link.visual?.hideFavicon
          )
            return before;
          return Object.freeze({
            id: link.id,
            name: link.name,
            url: link.url,
            image,
            visual: link.visual
              ? Object.freeze({
                  ...link.visual,
                })
              : undefined,
          });
        });
        const label = portalCardLabel(card);
        const layout = card.linkLayout === 'grid' ? 'grid' : 'list';
        const compact = card.appearance === 'compact';
        if (
          previous &&
          previous.label === label &&
          previous.layout === layout &&
          previous.compact === compact &&
          previous.items.length === items.length &&
          items.every((item, index) => item === previous.items[index])
        )
          return previous;
        const next = Object.freeze({
          source: Object.freeze({
            ...source,
          }),
          label,
          layout,
          compact,
          items: Object.freeze(items),
        });
        linkSnapshots.set(key, next);
        return next;
      },
      openLinkEditor(source, linkId) {
        const owner = portalById(source.ownerId);
        const card = owner?.cards.find((candidate) => candidate.id === source.cardId);
        if (!owner || card?.type !== 'links') return;
        if (
          linkId !== undefined &&
          !portalCardItems(owner, card).some((link) => link.id === linkId)
        )
          return;
        editPortalLink(source.ownerId, source.cardId, linkId);
      },
      getReading(source) {
        const card = readingCardAt(source.ownerId, source.cardId);
        if (!card) return null;
        const key = JSON.stringify([source.ownerId, source.cardId]);
        const previous = readingSnapshots.get(key);
        const selected = currentReading(card);
        const locale = readingLocale(source.ownerId);
        const item = selected
          ? {
              id: selected.id,
              title: selected.title,
              url: selected.url,
              meta: readingMeta(selected, locale),
              hasText: Boolean(selected.text),
            }
          : null;
        const total = card.items.length;
        const unread = card.items.filter((entry) => !entry.read).length;
        const label = portalCardLabel(card);
        if (
          previous &&
          previous.label === label &&
          previous.total === total &&
          previous.unread === unread &&
          previous.item?.id === item?.id &&
          previous.item?.title === item?.title &&
          previous.item?.url === item?.url &&
          previous.item?.meta === item?.meta &&
          previous.item?.hasText === item?.hasText
        )
          return previous;
        const next = Object.freeze({
          source: Object.freeze({
            ...source,
          }),
          label,
          total,
          unread,
          copy: readingLabels[locale],
          item: item ? Object.freeze(item) : null,
        });
        readingSnapshots.set(key, next);
        return next;
      },
      readingAction(source, action, itemId, pinId) {
        readingCardAction(source.ownerId, source.cardId, action, itemId, pinId);
      },
      getCardHeader(source, pinId, variant = 'standard') {
        const data = cardHeaderData(source, pinId, variant);
        if (!data) return null;
        const key = JSON.stringify([source.ownerId, source.cardId, pinId, variant]);
        const before = headerSnapshots.get(key);
        if (
          before &&
          before.title === data.title &&
          before.label === data.label &&
          before.kind === data.kind &&
          before.variant === data.variant &&
          before.progress === data.progress &&
          before.addPhotoLabel === data.addPhotoLabel &&
          before.restoreId === data.restoreId &&
          before.icon === data.icon &&
          before.image === data.image &&
          before.origin?.label === data.origin?.label &&
          before.origin?.href === data.origin?.href
        )
          return before;
        const next = Object.freeze({
          ...data,
          source: Object.freeze({
            ...source,
          }),
          origin: data.origin
            ? Object.freeze({
                ...data.origin,
              })
            : undefined,
        });
        headerSnapshots.set(key, next);
        return next;
      },
      addCardPhoto: openSourceCardPhoto,
      openRoutineSchedule: openSourceRoutineSchedule,
      renameCard: renameSourceCard,
      openCardSettings: openSourceCardSettings,
      tryCardSettings(source, pinId, opener) {
        if (!settingsRenderer) return false;
        const result = createCardSettingsSession(source, pinId, opener);
        if (!result) return false;
        settingsSession = result.session;
        settingsRenderer.mount(result.hosts, result.session);
        return true;
      },
      closeCardSettingsView() {
        settingsSession = undefined;
        settingsRenderer?.unmount();
      },
      attachSettingsRenderer(next) {
        settingsSession?.close();
        settingsRenderer?.unmount();
        settingsRenderer = next;
        return () => {
          if (settingsRenderer !== next) return;
          settingsSession?.close();
          next.unmount();
          settingsRenderer = undefined;
          settingsSession = undefined;
        };
      },
      attachTitleEdit(finish) {
        finishCardTitleEdit();
        titleEdit = finish;
        return () => {
          if (titleEdit === finish) titleEdit = undefined;
        };
      },
      finishTitleEdit,
      notify,
      beforeRender() {
        nycRenderer?.unmount();
        nycViewSnapshots.clear();
        finishTitleEdit({
          rendering: true,
        });
        finishTaskTextEdit({
          rendering: true,
        });
        pageRenderer?.unmount();
        renderer?.unmount();
        noteSnapshots.clear();
        linkSnapshots.clear();
        readingSnapshots.clear();
        headerSnapshots.clear();
        actionTextSnapshots.clear();
        completionSnapshots.clear();
        actionButtonsSnapshots.clear();
        focusPanelSnapshots.clear();
        routineCardSnapshots.clear();
        galleryCardSnapshots.clear();
        musicFavoritesSnapshots.clear();
        peopleViewSnapshots.clear();
        taskCardSnapshots.clear();
        upcomingViewSnapshots.clear();
        focusRowSnapshots.clear();
        actionRowSnapshots.clear();
        actionMusicSnapshots.clear();
      },
      afterRender() {
        nycRenderer?.mount();
        renderer?.mount();
        notify();
      },
      attachRenderer(next) {
        finishTitleEdit({
          rendering: true,
        });
        finishTaskTextEdit({
          rendering: true,
        });
        renderer?.unmount();
        renderer = next;
        next.mount();
        return () => {
          if (renderer !== next) return;
          finishTitleEdit({
            rendering: true,
          });
          finishTaskTextEdit({
            rendering: true,
          });
          next.unmount();
          renderer = undefined;
          noteSnapshots.clear();
          linkSnapshots.clear();
          readingSnapshots.clear();
          headerSnapshots.clear();
          actionTextSnapshots.clear();
          completionSnapshots.clear();
          actionButtonsSnapshots.clear();
          focusPanelSnapshots.clear();
          routineCardSnapshots.clear();
          galleryCardSnapshots.clear();
          musicFavoritesSnapshots.clear();
          peopleViewSnapshots.clear();
          taskCardSnapshots.clear();
          upcomingViewSnapshots.clear();
          focusRowSnapshots.clear();
          actionRowSnapshots.clear();
          actionMusicSnapshots.clear();
        };
      },
    };
  })();
}
