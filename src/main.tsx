import { mountNotes } from './compat/mount-notes';

// A temporary comparison/rollback path; this never changes saved preferences.
const legacyOnly = new URLSearchParams(window.location.search).get('hq-legacy') === '1';
if (!legacyOnly) {
  const dispose = mountNotes(window.hqBridge);
  import.meta.hot?.dispose(dispose);
}
