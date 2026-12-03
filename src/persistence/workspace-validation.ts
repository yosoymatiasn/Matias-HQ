import type { FocusV1, WorkspaceV1 } from './workspace-v1';
import { validTodaySource } from '../runtime/today-plan.js';
import { validHqPreferences } from './workspace-preferences';
import { validAreaGroups } from '../domain/area-groups';
import { validHqMedia, validHqMediaReferences } from '../runtime/media.js';
import { validDevNotes } from '../runtime/dev-notes.js';
import { validCardGridSlots } from '../runtime/card-layout.js';
import { validPinboard } from '../runtime/pinboard.js';
import { validDailyRoutines } from '../runtime/daily-routines.js';
import { validDashboardPortal, validPortalCards } from '../runtime/portal-cards.js';
import { validLegacyShortcuts } from '../runtime/task-links.js';
import { validDailyData } from '../runtime/daily-history.js';
import { validNyc } from '../runtime/nyc.js';
import { validProfileAvatar } from '../runtime/profile.js';
import { validPortalTabs } from '../runtime/portal-tabs.js';
import { validPeople } from '../runtime/people.js';
import { validDashboardRoutine } from '../runtime/dashboard.js';
import { validTaskItem } from '../runtime/task-dates.js';
import { safePortalLink } from '../runtime/obsidian-references.js';
import { validLinkVisual } from '../runtime/link-visuals.js';

export function validFocus(value: unknown) {
  const focus = value as FocusV1 | null | undefined;
  return (
    focus == null ||
    (typeof focus.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(focus.date) &&
      ['text', 'cue', 'short'].every((key) => typeof focus[key] === 'string') &&
      ['pending', 'done', 'short'].includes(focus.status) &&
      (focus.source == null || validTodaySource(focus.source)))
  );
}
export function valid(value: unknown) {
  // This cast supports field inspection, not a type guard: existing validators decide
  // acceptance, including legacy permissiveness. Never infer normalized state from true.
  const data = value as WorkspaceV1 | null | undefined;
  if (
    !data ||
    data.version !== 1 ||
    (data.restoreId !== undefined && typeof data.restoreId !== 'string') ||
    (data.preferences !== undefined && !validHqPreferences(data.preferences)) ||
    !validHqMedia(data.media) ||
    !validDevNotes(data.dev) ||
    (data.nycLayout !== undefined &&
      (!data.nycLayout || !validCardGridSlots(data.nycLayout.slots))) ||
    !validPinboard(data.pinboard) ||
    !validDailyRoutines(data.daily)
  )
    return false;
  const { spanishReadingOffset, profile, areas, priorities, tasks, completions } = data;
  return (
    (spanishReadingOffset === undefined ||
      (Number.isSafeInteger(spanishReadingOffset) && spanishReadingOffset >= 0)) &&
    validDashboardPortal(data.dashboard) &&
    validLegacyShortcuts(data.shortcuts) &&
    validDailyData(data.dayHistory, data.dailyInputs) &&
    validFocus(data.focus) &&
    validNyc(data.nyc, data.nycCategories) &&
    validNyc(data.nycArchive, data.nycCategories) &&
    !(data.nycArchive ?? []).some((entry) => data.nyc?.some((active) => active.id === entry.id)) &&
    (profile === undefined ||
      (profile &&
        validProfileAvatar(profile.avatar) &&
        validPortalCards(profile.cards, true) &&
        (profile.areaId === undefined || typeof profile.areaId === 'string') &&
        (profile.dashboardGallery === undefined ||
          (typeof profile.dashboardGallery?.areaId === 'string' &&
            typeof profile.dashboardGallery.cardId === 'string')))) &&
    validAreaGroups(data.areaGroups) &&
    Array.isArray(areas) &&
    areas.every(
      (area) =>
        area &&
        ['id', 'name', 'icon', 'description', 'notes'].every(
          (key) => typeof area[key] === 'string',
        ) &&
        (area.groupId === undefined || typeof area.groupId === 'string') &&
        validPortalCards(area.cards) &&
        validCardGridSlots(area.slots) &&
        validPortalTabs(area.tabs) &&
        validPeople(area.people) &&
        validDashboardRoutine(area.dashboardRoutine) &&
        Array.isArray(area.routine) &&
        area.routine.every(validTaskItem) &&
        Array.isArray(area.tasks) &&
        area.tasks.every(validTaskItem) &&
        Array.isArray(area.links) &&
        area.links.every(
          (link) =>
            link &&
            typeof link.id === 'string' &&
            typeof link.name === 'string' &&
            safePortalLink(link.url) &&
            validLinkVisual(link.visual),
        ),
    ) &&
    validHqMediaReferences(data) &&
    Array.isArray(priorities) &&
    priorities.every(validTaskItem) &&
    Array.isArray(tasks) &&
    tasks.every(validTaskItem) &&
    completions &&
    typeof completions === 'object' &&
    !Array.isArray(completions) &&
    Object.values(completions).every(
      (ids) => Array.isArray(ids) && ids.every((id) => typeof id === 'string'),
    )
  );
}
