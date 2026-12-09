import { defaultAreaGroups, migrateAreaGroups, validAreaGroups } from '../domain/area-groups';
import {
  validSidebarPreferences,
  validHqPreferences,
  materializeHqDefaults,
} from '../persistence/workspace-preferences';
import { prepareHqBackup } from '../persistence/workspace-backup';
export {
  defaultAreaGroups,
  migrateAreaGroups,
  validAreaGroups,
  validSidebarPreferences,
  validHqPreferences,
  materializeHqDefaults,
  prepareHqBackup,
};
import {
  hqBackupFormat,
  hqBackupVersion,
  serializeHqBackup,
} from '../persistence/workspace-storage';
export { hqBackupFormat, hqBackupVersion, serializeHqBackup };
import { appearance } from './account.js';
import {
  applyHqPreferences,
  cancelInlineEditSave,
  day,
  emptyHqState,
  initializeHqState,
  replaceWorkspace,
  renderWorkspaceReplacement,
  setStorageAvailable,
  state,
  startupPreferences,
  workspaceUsesSync,
  writeHqState,
} from './app.js';
import { uid } from '../domain/id';
import {
  clearWorkspaceSaveWarning,
  confirmHqAction,
  showWorkspaceSaveWarning,
  toast,
} from './browser-feedback.js';

import { defaultBackgroundMusic } from './music.js';
import { defaultObsidianSettings } from '../domain/obsidian-references';

export const legacySidebarKey = 'personal-hq-sidebar-v1';
export const defaultSidebar = {
  pinned: true,
  open: true,
};
export function readLegacyHqPreferences() {
  let sidebar = {
    ...defaultSidebar,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(legacySidebarKey));
    if (validSidebarPreferences(saved)) sidebar = saved;
  } catch {}
  return {
    appearance: {
      ...appearance,
    },
    sidebar,
    obsidian: {
      ...defaultObsidianSettings,
    },
    music: {
      background: defaultBackgroundMusic,
    },
  };
}
function downloadWorkspace(text, filename) {
  const blob = new Blob([text], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** @type {typeof import('../compat/runtime-contracts').exportHqBackup} */
export function exportHqBackup() {
  downloadWorkspace(serializeHqBackup(state), `personal-hq-${day()}.json`);
  toast('Backup exported.');
}
/** @param {string} snapshot */
export function exportWorkspaceCopy(snapshot) {
  const copy = JSON.parse(snapshot);
  downloadWorkspace(serializeHqBackup(copy), `personal-hq-recovered-${day()}.json`);
  toast('Backup exported.');
}
async function waitForWorkspaceWrite(write) {
  const inert = document.body.inert;
  document.body.inert = true;
  try {
    await write;
  } finally {
    document.body.inert = inert;
  }
}
export async function importHqBackup(event, report = toast) {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  let restored;
  try {
    restored = prepareHqBackup(JSON.parse(await file.text()), state.preferences);
  } catch {}
  if (!restored) {
    report('Could not import this Personal HQ backup.');
    return;
  }
  if (
    !(await confirmHqAction(
      workspaceUsesSync()
        ? 'Replace your synced Personal HQ workspace with this backup? The restored data will sync to your other devices. Export your current workspace first if you want to keep it.'
        : 'Replace your current Personal HQ data with this backup? Export first if you want to keep it.',
      'Restore backup',
    ))
  )
    return;

  // Commit content and preferences together before touching the current session.
  restored.restoreId = uid();
  try {
    const write = writeHqState(restored, { recover: true });
    if (write) await waitForWorkspaceWrite(write);
  } catch {
    const message = 'Could not save the backup in this browser. Your saved data was kept.';
    if (report === toast) showWorkspaceSaveWarning(message);
    else report(message);
    return;
  }
  activateWorkspace(restored);
  clearWorkspaceSaveWarning();
  toast(
    workspaceUsesSync() ? 'Backup restored on this device. Sync will follow.' : 'Backup restored.',
  );
}

function activateWorkspace(next) {
  cancelInlineEditSave();
  replaceWorkspace(next);
  setStorageAvailable(true);
  applyHqPreferences();
  renderWorkspaceReplacement();
}

export function openWorkspaceRecovery(raw) {
  const modal = document.querySelector('#workspace-recovery');
  const status = modal.querySelector('[role=status]');
  const download = modal.querySelector('[data-recovery-download]');
  const restore = modal.querySelector('[data-recovery-restore]');
  const reset = modal.querySelector('[data-recovery-reset]');
  const file = modal.querySelector('input[type=file]');
  const report = (message) => {
    status.textContent = message;
  };
  modal.addEventListener('cancel', (event) => event.preventDefault());
  download.hidden = typeof raw !== 'string';
  download.onclick = () => {
    downloadWorkspace(raw, `personal-hq-recovery-${day()}.json`);
    report('Saved data downloaded.');
  };
  restore.onclick = () => file.click();
  file.onchange = (event) => void importHqBackup(event, report);
  reset.onclick = async () => {
    if (
      !(await confirmHqAction(
        'Replace the saved workspace in this browser with an empty one? Download the saved data first if you want to keep it.',
        'Start fresh',
      ))
    )
      return;
    const fresh = emptyHqState(startupPreferences);
    fresh.restoreId = uid();
    try {
      initializeHqState(fresh, startupPreferences);
      const write = writeHqState(fresh, { recover: true });
      if (write) await waitForWorkspaceWrite(write);
    } catch {
      report('Could not start fresh. Reload HQ to check the saved data and try again.');
      return;
    }
    activateWorkspace(fresh);
    clearWorkspaceSaveWarning();
    toast('New workspace ready.');
  };
  if (raw === undefined) {
    restore.disabled = true;
    reset.disabled = true;
    report('Browser storage could not be read. Check that it is available, then reload HQ.');
  }
  modal.showModal();
}

export function closeWorkspaceRecovery() {
  document.querySelector('#workspace-recovery').close();
}
