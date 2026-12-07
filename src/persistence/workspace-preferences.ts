import type { PreferencesV1, WorkspaceV1 } from './workspace-v1';
import { themePalettes } from '../runtime/account.js';
import { validGridSpacing } from '../runtime/card-layout.js';
import { validWeatherLocation, weatherPlaceKey } from '../runtime/weather.js';
import { spotifyReferencePattern, defaultBackgroundMusic } from '../runtime/music.js';
import { obsidianNoteURL, safePortalLink } from '../runtime/obsidian-references.js';
import { defaultDailyInputs } from '../runtime/daily-history.js';

export function validSidebarPreferences(value: unknown) {
  const sidebar = value as PreferencesV1['sidebar'] | null | undefined;
  return sidebar && typeof sidebar.pinned === 'boolean' && typeof sidebar.open === 'boolean';
}
export function validHqPreferences(value: unknown) {
  const preferences = value as PreferencesV1 | null | undefined;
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
export function materializeHqDefaults(data: WorkspaceV1, preferences: PreferencesV1) {
  let changed = false;
  if (data.preferences === undefined) {
    data.preferences = structuredClone(preferences);
    // A legacy workspace can inherit UI defaults, but its display name belongs to that workspace.
    delete data.preferences.displayName;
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
    data.dailyInputs = structuredClone(defaultDailyInputs) as WorkspaceV1['dailyInputs'];
    changed = true;
  }
  return changed;
}
