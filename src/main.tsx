import { mountCards } from './compat/mount-cards';

// A temporary comparison/rollback path; this never changes saved preferences.
const legacyOnly = new URLSearchParams(window.location.search).get('hq-legacy') === '1';
if (!legacyOnly) {
  const dispose = mountCards(window.hqBridge);
  import.meta.hot?.dispose(dispose);
}
