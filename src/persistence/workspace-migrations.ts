import type { PreferencesV1, WorkspaceV1 } from './workspace-v1';
import { addPortalStarters } from './legacy-starters';
import { ensureAreaSlugs } from '../domain/area-routes';
import { materializeHqDefaults } from './workspace-preferences';
import { migrateAreaGroups, pruneUnusedStarterAreaGroups } from '../domain/area-groups';
import { addNycBookmarks, addNycCategories } from '../runtime/nyc.js';
import { addNycSchedules } from '../runtime/nyc-schedules.js';
import { initializePortalCards, migrateLegacyNoteCards } from '../runtime/portal-cards.js';
import { initializePeopleCards } from '../runtime/people.js';
import { initializePinboardCards } from '../runtime/pinboard.js';
import { initializeMorningPages, migrateTaskShortcuts } from '../runtime/task-links.js';
import { migrateDashboardRoutineSchedules, pruneDashboardPins } from '../runtime/dashboard.js';
import { migrateDuplicateRoutineSteps, migrateRoutineArea } from '../runtime/daily-routines.js';
import { migrateLegacyFocus, migrateFocusTaskKeys } from '../runtime/today-plan.js';
import { migrateHqMedia } from '../runtime/media.js';
import { migrateProfileCards, migratePhotoCards, profileAvatarPhoto } from '../runtime/profile.js';
import { initializeReadingRotations } from '../runtime/spanish-reading.js';

// Order is part of the v1 compatibility contract. Feature migrations still share their
// existing algorithms; this pipeline owns sequencing and never copies or drops unknown fields.
export function initializeHqState(data: WorkspaceV1, preferences: PreferencesV1): boolean {
  let changed = materializeHqDefaults(data, preferences);
  if (data.portalStartersAdded !== true) {
    addPortalStarters(data);
    changed = true;
  }
  if (data.nycBookmarksAdded !== true) {
    addNycBookmarks(data);
    changed = true;
  }
  if (data.nycSchedulesAdded !== true) {
    addNycSchedules(data);
    changed = true;
  }
  if (data.nycCategories === undefined) {
    addNycCategories(data);
    changed = true;
  }
  if (
    data.dashboard === undefined ||
    data.photoGalleriesSeparated !== true ||
    data.profile?.cardsArranged !== true ||
    data.obsidianReferencesAdded !== true ||
    data.areas.some(
      (area) => area.cards === undefined || (area.id === 'acting' && area.tabs === undefined),
    )
  ) {
    initializePortalCards(data);
    changed = true;
  }
  if (initializePeopleCards(data)) changed = true;
  if (initializePinboardCards(data)) changed = true;
  if (initializeMorningPages(data)) changed = true;
  if (migrateDashboardRoutineSchedules(data)) changed = true;
  if (migrateDuplicateRoutineSteps(data)) changed = true;
  if (migrateRoutineArea(data)) changed = true;
  if (migrateTaskShortcuts(data)) changed = true;
  if (migrateLegacyFocus(data)) changed = true;
  if (migrateFocusTaskKeys(data)) changed = true;
  if (migrateHqMedia(data)) changed = true;
  if (migrateProfileCards(data)) changed = true;
  if (migratePhotoCards(data)) changed = true;
  if (migrateLegacyNoteCards(data)) changed = true;
  if (initializeReadingRotations(data)) changed = true;
  if (migrateAreaGroups(data)) changed = true;
  if (pruneUnusedStarterAreaGroups(data)) changed = true;
  if (pruneDashboardPins(data)) changed = true;
  if (data.profile!.avatar && !profileAvatarPhoto(data.profile, data.profile!.avatar, data)) {
    delete data.profile!.avatar;
    changed = true;
  }
  if (ensureAreaSlugs(data)) changed = true;
  return changed;
}
