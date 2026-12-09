import type { PreferencesV1, WorkspaceV1 } from './workspace-v1';

/** Only needed until the first workspace edit. Appearance, personal setup and navigation are separate. */
export function hasWorkspaceActivity(workspace: WorkspaceV1): boolean {
  const { pinboard } = workspace;
  return Boolean(
    workspace.areas.length ||
    workspace.areaGroups?.length ||
    workspace.tasks.length ||
    workspace.priorities.length ||
    workspace.dashboard?.cards.length ||
    workspace.profile?.cards?.length ||
    (!Array.isArray(pinboard) && pinboard?.cards?.length) ||
    workspace.media?.length ||
    workspace.nyc?.length ||
    workspace.nycCategories?.length ||
    workspace.dailyInputs?.length ||
    workspace.dev?.notes.length ||
    Object.values(workspace.dayHistory ?? {}).some(
      (entry) =>
        entry.plan?.intention.trim() ||
        entry.plan?.priorities.length ||
        entry.note?.trim() ||
        entry.highlights?.length ||
        entry.tasks.length ||
        entry.routines.length ||
        Object.keys(entry.inputs).length ||
        Object.values(entry.checkInNotes ?? {}).some((note) => note.trim()),
    ),
  );
}

export function emptyHqState(preferences: PreferencesV1): WorkspaceV1 {
  return {
    version: 1,
    areas: [],
    areaGroups: [],
    starterAreaGroupsPruned: true,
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
