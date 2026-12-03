import { appearance, themePalettes } from './account.js';
import {
  applyHqPreferences,
  cancelInlineEditSave,
  confirmHqAction,
  day,
  initializeHqState,
  render,
  replaceWorkspace,
  setStorageAvailable,
  state,
  toast,
  uid,
  valid,
  writeHqState,
} from './app.js';
import { validGridSpacing } from './card-layout.js';
import { defaultDailyInputs } from './daily-history.js';
import { defaultBackgroundMusic, spotifyReferencePattern } from './music.js';
import { defaultObsidianSettings, obsidianNoteURL, safePortalLink } from './obsidian-references.js';
import { validWeatherLocation, weatherPlaceKey } from './weather.js';
export const hqBackupFormat = 'matias-hq-backup';
export const hqBackupVersion = 1;
export const legacySidebarKey = 'personal-hq-sidebar-v1';
export const defaultSidebar = {
  pinned: true,
  open: true,
};
export function defaultAreaGroups() {
  return [
    {
      id: 'practice',
      name: 'Practice',
      collapsed: false,
    },
    {
      id: 'personal',
      name: 'Personal',
      collapsed: false,
    },
  ];
}
export function migrateAreaGroups(data) {
  if (data.areaGroups !== undefined) return false;
  data.areaGroups = defaultAreaGroups();
  const assignments = new Map([
    ['acting', 'practice'],
    ['spanish', 'practice'],
    ['learning', 'practice'],
    ['music', 'practice'],
    ['health', 'personal'],
    ['finances', 'personal'],
    ['relationships', 'personal'],
    ['routines', 'personal'],
  ]);
  for (const area of data.areas) {
    if (area.groupId !== undefined) continue;
    const groupId = assignments.get(area.id) ?? assignments.get(area.name.trim().toLowerCase());
    if (groupId) area.groupId = groupId;
  }
  return true;
}
export function validAreaGroups(groups) {
  if (groups === undefined) return true;
  return (
    Array.isArray(groups) &&
    groups.every(
      (group) =>
        group &&
        typeof group.id === 'string' &&
        group.id &&
        typeof group.name === 'string' &&
        group.name.trim() &&
        typeof group.collapsed === 'boolean',
    ) &&
    new Set(groups.map((group) => group.id)).size === groups.length
  );
}
export function validSidebarPreferences(sidebar) {
  return sidebar && typeof sidebar.pinned === 'boolean' && typeof sidebar.open === 'boolean';
}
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
export function validHqPreferences(preferences) {
  if (!preferences) return false;
  const {
    appearance: theme,
    sidebar,
    obsidian,
    music,
    weatherLocation,
    savedWeatherLocations,
    gridSpacing,
    gridSpacingOverrides,
  } = preferences;
  return Boolean(
    theme &&
    Object.hasOwn(themePalettes, theme.palette) &&
    ['light', 'dark'].includes(theme.mode) &&
    validSidebarPreferences(sidebar) &&
    (gridSpacing === undefined || validGridSpacing(gridSpacing)) &&
    (gridSpacingOverrides === undefined ||
      (gridSpacingOverrides &&
        typeof gridSpacingOverrides === 'object' &&
        !Array.isArray(gridSpacingOverrides) &&
        Object.values(gridSpacingOverrides).every(validGridSpacing))) &&
    (weatherLocation === undefined || validWeatherLocation(weatherLocation)) &&
    (savedWeatherLocations === undefined ||
      (Array.isArray(savedWeatherLocations) &&
        savedWeatherLocations.every(validWeatherLocation))) &&
    (music === undefined ||
      (typeof music?.background === 'string' &&
        music.background.startsWith('spotify:playlist:') &&
        spotifyReferencePattern.test(music.background))) &&
    (obsidian === null ||
      (obsidian &&
        typeof obsidian.vault === 'string' &&
        typeof obsidian.dailyFolder === 'string' &&
        safePortalLink(
          obsidianNoteURL(
            [obsidian.dailyFolder, 'YYYY-MM-DD.md'].filter(Boolean).join('/'),
            obsidian.vault,
          ),
        ))),
  );
}
export function materializeHqDefaults(data, preferences) {
  let changed = false;
  if (data.preferences === undefined) {
    data.preferences = structuredClone(preferences);
    changed = true;
  }
  if (data.preferences.music === undefined) {
    data.preferences.music = {
      background: defaultBackgroundMusic,
    };
    changed = true;
  }
  if (data.preferences.weatherLocation) {
    const place = data.preferences.weatherLocation;
    const saved = (data.preferences.savedWeatherLocations ??= []);
    if (!saved.some((item) => weatherPlaceKey(item) === weatherPlaceKey(place))) saved.push(place);
    delete data.preferences.weatherLocation;
    changed = true;
  }
  if (data.dailyInputs === undefined) {
    data.dailyInputs = structuredClone(defaultDailyInputs);
    changed = true;
  }
  return changed;
}
export function serializeHqBackup(data) {
  const { restoreId, ...content } = data;
  return JSON.stringify({
    format: hqBackupFormat,
    version: hqBackupVersion,
    data: content,
  });
}
export function prepareHqBackup(backup, preferences) {
  const versioned = backup?.format === hqBackupFormat;
  if (versioned && backup.version !== hqBackupVersion) return;
  const data = versioned ? backup.data : backup;
  if (!valid(data)) return;

  // Older exports carried existing area content but may predate NYC, cards or preferences.
  data.portalStartersAdded = true;
  if (data.nyc === undefined) data.nycBookmarksAdded = false;
  else data.nycBookmarksAdded = true;
  const legacyPreferences = {
    ...preferences,
    obsidian: preferences.obsidian ?? defaultObsidianSettings,
  };
  initializeHqState(data, legacyPreferences);
  if (valid(data)) return data;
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
let initialized = false;
export function initializeBackupModule() {
  if (initialized) return;
  initialized = true;
}
