import type { PreferencesV1, WorkspaceV1 } from './workspace-v1';
import { defaultAreaGroups } from '../domain/area-groups';

export function emptyHqState(preferences: PreferencesV1): WorkspaceV1 {
  return {
    version: 1,
    areas: [],
    areaGroups: defaultAreaGroups(),
    priorities: [],
    tasks: [],
    completions: {},
    dashboard: {
      cards: [],
    },
    profile: {
      cards: [],
      cardsArranged: true,
    },
    pinboard: {
      cards: [],
    },
    nyc: [],
    nycCategories: [],
    dailyInputs: [],
    preferences: {
      ...preferences,
      obsidian: null,
    },
    // An empty workspace uses the current schema without running legacy content migrations.
    portalStartersAdded: true,
    nycBookmarksAdded: true,
    nycSchedulesAdded: true,
    photoGalleriesSeparated: true,
    obsidianReferencesAdded: true,
    morningPagesAdded: true,
    routineCardSchedulesMigrated: true,
    routineAreasMigrated: true,
  };
}
