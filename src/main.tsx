import { appEntryPath, currentRoute } from './app/navigation';
import './styles/index.css';
import { mountBetaWelcome, shouldShowBetaWelcome } from './app/beta-welcome';
import { hqBeta } from './domain/release-mode';
import { workspaceAccountEnabled, workspaceSyncConfig } from './persistence/workspace-sync-config';
import { comparisonRenderers, nativePreviewMarkup } from './compat/rendering-mode';
import { initializeSandbox } from './runtime/sandbox.js';
import { mountPage } from './compat/mount-page';
import { initializeRuntime } from './app/start-runtime';
import { mountDevPanel } from './compat/mount-dev-panel';
import { mountConfirmation } from './compat/mount-confirmation';
import { mountAreaOrganizer } from './compat/mount-area-organizer';
import { mountAreaEditor } from './compat/mount-area-editor';
import { mountAppearance } from './compat/mount-appearance';
import { mountTaskNotes } from './compat/mount-task-notes';
import { mountFavoritePlacement } from './compat/mount-favorite-placement';
import { mountMusicDock } from './compat/mount-music-dock';
import { mountMusicSettings } from './compat/mount-music-settings';
import { mountWeatherLocations } from './compat/mount-weather-locations';
import { mountWeatherForecast } from './compat/mount-weather-forecast';
import { mountSearch } from './compat/mount-search';
import { mountNycEditor } from './compat/mount-nyc-editor';
import { mountNycCategory } from './compat/mount-nyc-category';
import { mountNycViews } from './compat/mount-nyc-views';
import { mountPersonEditor } from './compat/mount-person-editor';
import { mountAvatarEditor } from './compat/mount-avatar-editor';
import { mountMediaLibrary } from './compat/mount-media-library';
import { mountGalleryDialog } from './compat/mount-gallery-dialog';
import { mountReadingDialog } from './compat/mount-reading-dialog';
import { mountLinkEditor } from './compat/mount-link-editor';
import { mountCardCreation } from './compat/mount-card-creation';
import { mountUpcomingFilters } from './compat/mount-upcoming-filters';
import { mountHistoryView } from './compat/mount-history-view';
import { mountRoutineSchedule } from './compat/mount-routine-schedule';
import { mountFocusDialog } from './compat/mount-focus-dialog';
import { mountFocusEditor } from './compat/mount-focus-editor';
import { mountActionDetails } from './compat/mount-action-details';
import { mountQuickDate } from './compat/mount-quick-date';
import { mountSidebar } from './compat/mount-sidebar';
import { mountCards } from './compat/mount-cards';
import { mountSettings } from './compat/mount-settings';

// Mount the React renderers before the first page and Sandbox dialog render.
// The comparison path keeps its original native startup transaction.
const params = new URLSearchParams(window.location.search);
// Old direct-preview bookmarks use the isolated production artifact too.
if (!nativePreviewMarkup && params.has('sandbox-preview')) {
  const preview = new URL('sandbox.html', new URL(appEntryPath(), location.href));
  preview.search = location.search;
  preview.hash = currentRoute();
  location.replace(preview);
} else {
  const legacyOnly = comparisonRenderers && params.get('hq-legacy') === '1';
  const start = () => mountApplication(legacyOnly);
  if (workspaceAccountEnabled && !legacyOnly && !params.has('sandbox-preview')) {
    document.body.dataset.hqAccountGate = '';
    void import('./app/workspace-account')
      .then(({ startWorkspaceAccount }) => startWorkspaceAccount(start))
      .catch(showWorkspaceSyncStartupError);
  } else if (
    import.meta.env.VITE_HQ_BETA !== 'true' &&
    workspaceSyncConfig &&
    !legacyOnly &&
    !params.has('sandbox-preview')
  ) {
    const config = workspaceSyncConfig;
    void import('./app/workspace-sync')
      .then(({ startWorkspaceSync }) => startWorkspaceSync(config, start))
      .catch(showWorkspaceSyncStartupError);
  } else start();
}
function mountApplication(legacyOnly: boolean) {
  const showWelcome = hqBeta && !legacyOnly && shouldShowBetaWelcome(params);
  document.documentElement.toggleAttribute('data-hq-beta', hqBeta);
  initializeRuntime({ deferRender: !legacyOnly });
  if (!legacyOnly) {
    const disposeDevPanel = mountDevPanel(window.hqBridge);
    const disposeNycCategory = mountNycCategory(window.hqBridge);
    const disposeNycEditor = mountNycEditor(window.hqBridge);
    const disposeTaskNotes = mountTaskNotes(window.hqBridge);
    const disposeAppearance = mountAppearance(window.hqBridge);
    const disposeMusicDock = mountMusicDock(window.hqBridge);
    const disposeMusicSettings = mountMusicSettings(window.hqBridge);
    const disposeWeatherLocations = mountWeatherLocations(window.hqBridge);
    const disposeWeatherForecast = mountWeatherForecast(window.hqBridge);
    const disposeSearch = mountSearch(window.hqBridge);
    const disposeNycViews = mountNycViews(window.hqBridge);
    const disposeConfirmation = mountConfirmation(window.hqBridge);
    const disposeAreaOrganizer = mountAreaOrganizer(window.hqBridge);
    const disposeAreaEditor = mountAreaEditor(window.hqBridge);
    const disposePersonEditor = mountPersonEditor(window.hqBridge);
    const disposeFavoritePlacement = mountFavoritePlacement(window.hqBridge);
    const disposeAvatarEditor = mountAvatarEditor(window.hqBridge);
    const disposeMediaLibrary = mountMediaLibrary(window.hqBridge);
    const disposeGalleryDialog = mountGalleryDialog(window.hqBridge);
    const disposeReadingDialog = mountReadingDialog(window.hqBridge);
    const disposeLinkEditor = mountLinkEditor(window.hqBridge);
    const disposeCardCreation = mountCardCreation(window.hqBridge);
    const disposeUpcomingFilters = mountUpcomingFilters(window.hqBridge);
    const disposeHistoryView = mountHistoryView(window.hqBridge);
    const disposeRoutineSchedule = mountRoutineSchedule(window.hqBridge);
    const disposeFocusDialog = mountFocusDialog(window.hqBridge);
    const disposeFocusEditor = mountFocusEditor(window.hqBridge);
    const disposeActionDetails = mountActionDetails(window.hqBridge);
    const disposeQuickDate = mountQuickDate(window.hqBridge);
    const disposeSidebar = mountSidebar(window.hqBridge);
    const disposeCards = mountCards(window.hqBridge);
    const disposeSettings = mountSettings(window.hqBridge);
    const disposePage = mountPage(window.hqBridge);
    initializeSandbox();
    const disposeWelcome = showWelcome ? mountBetaWelcome() : undefined;
    import.meta.hot?.dispose(() => {
      disposeWelcome?.();
      disposeDevPanel();
      disposeNycCategory();
      disposeNycEditor();
      disposeSearch();
      disposeWeatherForecast();
      disposeWeatherLocations();
      disposeMusicSettings();
      disposeTaskNotes();
      disposeAppearance();
      disposeMusicDock();
      disposeNycViews();
      disposeConfirmation();
      disposeAreaOrganizer();
      disposeAreaEditor();
      disposePersonEditor();
      disposeFavoritePlacement();
      disposeAvatarEditor();
      disposeMediaLibrary();
      disposeGalleryDialog();
      disposeReadingDialog();
      disposeLinkEditor();
      disposeCardCreation();
      disposeUpcomingFilters();
      disposeHistoryView();
      disposeRoutineSchedule();
      disposeFocusDialog();
      disposeFocusEditor();
      disposeActionDetails();
      disposeQuickDate();
      disposeSettings();
      disposeCards();
      disposeSidebar();
      disposePage();
    });
  }
}

function showWorkspaceSyncStartupError() {
  const dialog = document.createElement('dialog');
  const heading = document.createElement('h2');
  heading.textContent = 'Workspace sync could not start';
  const detail = document.createElement('p');
  detail.textContent = 'Reload HQ to try opening this browser’s workspace again.';
  const retry = document.createElement('button');
  retry.textContent = 'Reload HQ';
  retry.onclick = () => location.reload();
  dialog.append(heading, detail, retry);
  document.body.append(dialog);
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  dialog.showModal();
}
