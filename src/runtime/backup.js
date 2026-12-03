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
  replaceWorkspace,
  setStorageAvailable,
  state,
  writeHqState,
} from './app.js';
import { uid } from '../domain/id';
import { confirmHqAction, toast } from './browser-feedback.js';
import { render } from './page-render.js';

import { defaultBackgroundMusic } from './music.js';
import { defaultObsidianSettings } from './obsidian-references.js';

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
/** @type {typeof import('../compat/runtime-contracts').exportHqBackup} */
export function exportHqBackup() {
  const blob = new Blob([serializeHqBackup(state)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `personal-hq-${day()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup exported.');
}
export async function importHqBackup(event) {
  const input = event.currentTarget;
  const file = input.files[0];
  input.value = '';
  if (!file) return;
  let restored;
  try {
    restored = prepareHqBackup(JSON.parse(await file.text()), state.preferences);
  } catch {}
  if (!restored) {
    toast('Could not import this Matias HQ backup.');
    return;
  }
  if (
    !(await confirmHqAction(
      'Replace your current Matias HQ data with this backup? Export first if you want to keep it.',
      'Restore backup',
    ))
  )
    return;

  // Commit content and preferences together before touching the current session.
  restored.restoreId = uid();
  try {
    writeHqState(restored);
  } catch {
    toast('Could not save the backup in this browser. Your current data is still open.');
    return;
  }
  cancelInlineEditSave();
  replaceWorkspace(restored);
  setStorageAvailable(true);
  applyHqPreferences();
  render();
  toast('Backup restored.');
}
