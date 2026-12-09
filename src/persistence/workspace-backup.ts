import type { PreferencesV1, WorkspaceV1 } from './workspace-v1';
import { backupPayload } from './workspace-storage';
import { valid } from './workspace-validation';
import { initializeHqState } from './workspace-migrations';
import { defaultObsidianSettings } from '../domain/obsidian-references';

// Preparation mutates only the parsed candidate; the browser controller still writes it
// successfully before replacing the active workspace. Never restore on a failed write.
export function prepareHqBackup(
  backup: unknown,
  preferences: PreferencesV1,
): WorkspaceV1 | undefined {
  const data = backupPayload(backup) as WorkspaceV1;
  if (!valid(data)) return;
  delete data.firstActionPending;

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
