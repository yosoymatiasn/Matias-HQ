// @ts-check
import { accountMenuName } from './account.js';
import { createCardHeaderBridge } from './bridges/card-header.js';
import { createReadingBridge } from './bridges/reading.js';
import { createLinksBridge } from './bridges/links.js';
import { createNotesBridge } from './bridges/notes.js';
import { createSidebarBridge } from './bridges/sidebar.js';
import { createNycPageBridge } from './bridges/nyc-page.js';
import { createDashboardBridge } from './bridges/dashboard.js';
import { createCardSettingsBridge } from './bridges/card-settings.js';
import { createQuickDateBridge } from './bridges/quick-date.js';
import { createActionDetailsBridge } from './bridges/action-details.js';
import { createFocusEditorsBridge } from './bridges/focus-editors.js';
import { createCardCreationBridge } from './bridges/card-creation.js';
import { createLinkEditorBridge } from './bridges/link-editor.js';
import { createNycEditorBridge } from './bridges/nyc-editor.js';
import { createSearchBridge } from './bridges/search.js';
import { createWeatherBridge } from './bridges/weather.js';
import { createMusicControlsBridge } from './bridges/music-controls.js';
import { createGalleryEditorBridge } from './bridges/gallery-editor.js';
import { createMediaLibraryBridge } from './bridges/media-library.js';
import { createAvatarBridge } from './bridges/avatar.js';
import { createAppearanceBridge } from './bridges/appearance.js';
import { createTaskNotesBridge } from './bridges/task-notes.js';
import { createFavoritePlacementBridge } from './bridges/favorite-placement.js';
import { createPersonEditorBridge } from './bridges/person-editor.js';
import { createAreaEditorBridge } from './bridges/area-editor.js';
import { createAreaOrganizerBridge } from './bridges/area-organizer.js';
import { createConfirmationBridge } from './bridges/confirmation.js';
import { createNycCategoryBridge } from './bridges/nyc-category.js';
import { createReadingEditorBridge } from './bridges/reading-editor.js';
import { createRoutineEditorBridge } from './bridges/routine-editor.js';
import { createUpcomingEditorBridge } from './bridges/upcoming-editor.js';
import { createHistoryBridge } from './bridges/history.js';
import { createDevBridge } from './bridges/dev.js';

import { createPageController } from '../app/page-controller';
import { render } from './page-render.js';
import { refreshPortalLayout } from './card-layout.js';
import {
  readCardBoard,
  readCheckInCard,
  readMissingYesterdayCheckIns,
  restoreCardBoard,
} from './card-board.js';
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
import { finishRoutineNoteEdit, saveInlineEdits } from './app.js';

import {
  focusRowSnapshots,
  focusTarget,
  readFocusRow,
  restoreFocusRow,
  runFocusRow,
} from './focus-controls.js';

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

import { checkInCardAction, historyLogAction } from './history-log.js';
import { historyViewAction } from './history-view.js';

import {
  musicFavoriteAction,
  musicFavoritesSnapshots,
  musicFavoritesTarget,
  readMusicFavorites,
  restoreMusicFavorites,
} from './music-favorites.js';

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
  removePersonFromDirectory,
  restorePeopleView,
} from './people-view.js';

import { finishCardTitleEdit } from './portal-cards.js';

import {
  addRoutineStep,
  readRoutineCard,
  restoreRoutineCard,
  routineCardSnapshots,
  routineCardTarget,
  updateRoutineNote,
} from './routine-card.js';

import {
  addCardTask,
  readTaskCard,
  restoreTaskCard,
  setTaskCardExpanded,
  taskCardSnapshots,
  taskCardTarget,
} from './task-card.js';
import { closeQuickTaskDate, finishTaskTextEdit, openQuickTaskDate } from './task-dates.js';

import { chooseTodayTask } from './today-plan.js';
import {
  readUpcomingView,
  restoreUpcomingView,
  upcomingViewSnapshots,
  upcomingViewTarget,
} from './upcoming-view.js';

let initialized = false;
export function initializeReactBridgeModule() {
  if (initialized) return;
  initialized = true;
  // Compose feature adapters around one workspace subscription and render transaction.
  /** @type {Set<() => void>} */
  const listeners = new Set();

  /** @type {import('../state/contracts').LegacyRenderer | undefined} */
  let renderer;
  /** @type {import('../state/contracts').LegacyRenderer | undefined} */
  let nycRenderer;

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

  function notify() {
    invalidateActionMusic();
    for (const listener of [...listeners]) listener();
  }

  /** @type {Set<() => void>} */
  const musicListeners = new Set();

  const page = createPageController(render, () => {
    finishTitleEdit({ rendering: true });
    finishTaskTextEdit({ rendering: true });
  });

  const notes = createNotesBridge();
  const links = createLinksBridge();
  const reading = createReadingBridge();
  const cardHeader = createCardHeaderBridge();
  window.hqBridge = {
    ...createDevBridge(),

    ...createUpcomingEditorBridge(),

    historyLogAction,
    ...createHistoryBridge(),

    historyViewAction,

    getUpcomingViewTarget: upcomingViewTarget,
    getUpcomingView: readUpcomingView,
    restoreUpcomingView,

    ...page.commands,
    ...createNycPageBridge(),

    ...createDashboardBridge(),

    refreshCardLayout: refreshPortalLayout,
    getCardBoard: readCardBoard,
    getCheckInCard: readCheckInCard,
    checkInCardAction,
    getMissingYesterdayCheckIns: readMissingYesterdayCheckIns,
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
    removePersonFromDirectory,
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
    ...createRoutineEditorBridge(),

    getFocusPanelTarget: focusPanelTarget,
    getFocusPanel: readFocusPanel,
    updateFocusIntention,
    flushFocusIntention: () => saveInlineEdits(),
    restoreFocusPanel,
    openFocusPicker: () => chooseTodayTask(),
    ...createReadingEditorBridge(),

    ...createNycCategoryBridge(),

    ...createConfirmationBridge(),

    ...createAreaOrganizerBridge(),

    ...createAreaEditorBridge(),

    ...createPersonEditorBridge(),

    ...createFavoritePlacementBridge(),

    ...createTaskNotesBridge(),

    ...createAppearanceBridge(),

    ...createAvatarBridge(),

    ...createMediaLibraryBridge(),

    ...createGalleryEditorBridge(),

    ...createMusicControlsBridge(),

    ...createWeatherBridge(),

    ...createSearchBridge(),

    ...createNycEditorBridge(),

    ...createLinkEditorBridge(),

    ...createCardCreationBridge(),

    ...createFocusEditorsBridge(),

    getFocusTarget: focusTarget,
    getFocusRow: readFocusRow,
    focusRowAction: runFocusRow,
    restoreFocusRow,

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
    ...createActionDetailsBridge(),

    getActionButtonsTarget: readActionButtonsTarget,
    getActionButtons: readActionButtons,
    actionButton: runActionButton,
    restoreActionButtons,
    ...createQuickDateBridge(),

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
    getAccountMenuName: accountMenuName,
    getThemeLabel: () =>
      document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode',
    topBarAction: runTopBarAction,
    getPortalTabs: readPortalTabsSnapshot,
    portalTabAction: runPortalTabAction,
    renamePortalTab: renameSourcePortalTab,
    ...createSidebarBridge(),

    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    ...notes.commands,

    ...links.commands,

    ...reading.commands,

    ...cardHeader.commands,

    ...createCardSettingsBridge(),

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
      page.prepareUpdate();
      renderer?.unmount();
      notes.invalidate();
      links.invalidate();
      reading.invalidate();
      cardHeader.invalidate();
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
        notes.invalidate();
        links.invalidate();
        reading.invalidate();
        cardHeader.invalidate();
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
}
