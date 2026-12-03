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

// A temporary comparison/rollback path; this never changes saved preferences.
const legacyOnly = new URLSearchParams(window.location.search).get('hq-legacy') === '1';
if (!legacyOnly) {
  const disposePersonEditor = mountPersonEditor(window.hqBridge);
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
  import.meta.hot?.dispose(() => {
    disposePersonEditor();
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
  });
}
