import { mountActionDetails } from './compat/mount-action-details';
import { mountQuickDate } from './compat/mount-quick-date';
import { mountSidebar } from './compat/mount-sidebar';
import { mountCards } from './compat/mount-cards';
import { mountSettings } from './compat/mount-settings';

// A temporary comparison/rollback path; this never changes saved preferences.
const legacyOnly = new URLSearchParams(window.location.search).get('hq-legacy') === '1';
if (!legacyOnly) {
  const disposeActionDetails = mountActionDetails(window.hqBridge);
  const disposeQuickDate = mountQuickDate(window.hqBridge);
  const disposeSidebar = mountSidebar(window.hqBridge);
  const disposeCards = mountCards(window.hqBridge);
  const disposeSettings = mountSettings(window.hqBridge);
  import.meta.hot?.dispose(() => {
    disposeActionDetails();
    disposeQuickDate();
    disposeSettings();
    disposeCards();
    disposeSidebar();
  });
}
