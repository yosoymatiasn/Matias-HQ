import { currentRoute, listenToNavigation } from '../app/navigation';
import { hqBeta } from '../domain/release-mode';
import { ensureAreaSlugs, readAreaRoute } from '../domain/area-routes';
import { edit } from './editor-routing.js';
import { setSidebarMarkup, render } from './page-render.js';
import { pageScrollContainer, phoneLayoutQuery } from './page-scroll.js';

import { releaseDialogToast, showWorkspaceSaveWarning, toast } from './browser-feedback.js';

import { portalStarters, linkKey, addPortalStarters } from '../persistence/legacy-starters';
import { emptyHqState, hasWorkspaceActivity } from '../persistence/workspace-defaults';
import { initializeHqState } from '../persistence/workspace-migrations';
import { validFocus, valid } from '../persistence/workspace-validation';
export {
  portalStarters,
  linkKey,
  addPortalStarters,
  emptyHqState,
  initializeHqState,
  validFocus,
  valid,
};
import {
  createWorkspaceStorage,
  workspaceStorageKey as KEY,
  parseStoredWorkspace,
  writeStoredWorkspace,
} from '../persistence/workspace-storage';
import { createInlineEditQueue } from '../state/inline-edit-queue';
export { KEY };
import { day } from '../domain/calendar';
export { day };
import {
  appearance,
  applyAppearance,
  refreshDashboardClock,
  refreshDashboardGreeting,
  setAppearance,
} from './account.js';
import { applyFocusCompletion, applyTaskCompletion } from './action-completion.js';
import { actionDone } from './action-schedule.js';

import { setAreaOrganizer } from './area-organizer.js';
import {
  closeWorkspaceRecovery,
  exportHqBackup,
  importHqBackup,
  openWorkspaceRecovery,
  readLegacyHqPreferences,
} from './backup.js';
import { beginCardGridDrag, moveCardGridByOffset, moveCardGridItem } from './card-layout.js';
import {
  closeHistoryAfterWorkspaceReplacement,
  openDailyHistory,
  refreshOpenHistoryFromStorage,
  updateOpenHistoryPlanning,
} from './daily-history.js';

import {
  pruneDashboardPins,
  refreshDashboardRoutineVisibility,
  routineDaySignature,
} from './dashboard.js';
import { devPanel, initializeDevNotes, renderDevNotes } from './dev-notes.js';

import { initializeMusic, syncMusicDock } from './music.js';
import { nycDateSignature } from './nyc-schedules.js';
import {
  clearNycFilters,
  setNycRange,
  toggleNycCategory,
  toggleNycFilter,
  toggleNycStar,
} from './nyc-view.js';
import { NYC_ROUTE, moveNycLink, restoreNycLink } from './nyc.js';

import {
  PERSON_TASK_TYPE,
  RELATIONSHIPS_ID,
  currentPerson,
  personReminderList,
  rememberPersonRoster,
} from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  PROFILE_ROUTE,
  findCardSettingsOpener,
  finishCardTitleEdit,
  finishLiveCardSettings,
  portalById,
  portalCardItems,
} from './portal-cards.js';
import { movePortalTab, requestedPortalTabId } from './portal-tabs.js';
import { personalPhotoPortal, profileAvatarPhoto } from './profile.js';
import { bindReordering, reorderEntries } from './reorder.js';
import { initializeSandbox, sandboxFixture, sandboxPreview } from './sandbox.js';
import { hqSearchDialog, pendingSearchResult, revealHqSearchResult } from './search.js';
import { toggleSidebarGroup, toggleSidebarPin } from './sidebar-controls.js';

import {
  appendTask,
  findInlineTaskRow,
  finishTaskTextEdit,
  inlineTaskSurface,
  moveAreaTask,
} from './task-dates.js';

import {
  moveTodayPriority,
  removeTodayPriority,
  setTodayPriority,
  toggleTodayTask,
} from './today-plan.js';

import { refreshDashboardWeather } from './weather.js';
import { uid } from '../domain/id';
export { uid };
export const makeArea = (id, name, icon, description, routine = [], links = []) => ({
  id,
  name,
  icon,
  description,
  routine: routine.map((text) => ({
    id: uid(),
    text,
  })),
  tasks: [],
  links: links.map(([name, url]) => ({
    id: uid(),
    name,
    url,
  })),
  notes: '',
});
export let state;
export let storageOK;
export let saveStartupUpdates;
export let startupPreferences;
let workspaceRecovery;
const browserWorkspaceStorage = createWorkspaceStorage(() => localStorage);
/** @type {import('../persistence/workspace-storage').ActiveWorkspaceStorage} */
let workspaceStorage = browserWorkspaceStorage;
let savedLocalSnapshot;
let localSaveConflict = false;
/** @param {import('../persistence/workspace-storage').ActiveWorkspaceStorage} storage */
export function setWorkspaceStorage(storage) {
  workspaceStorage = storage;
}
export function writeHqState(data, { recover = false } = {}) {
  if (sandboxPreview) return;
  if (workspaceStorage === browserWorkspaceStorage) {
    const raw = workspaceStorage.read();
    if (workspaceRecovery) {
      if (!recover || raw !== workspaceRecovery.raw)
        throw new Error('The saved workspace is protected until recovery completes.');
    } else if (raw !== savedLocalSnapshot) {
      const saved = parseStoredWorkspace(raw);
      // An ordinary update must never discard a rejected draft while the user exports it.
      localSaveConflict ||= saved?.version === 1 && saved.restoreId === state.restoreId;
      throw new WorkspaceReplacedError();
    }
    savedLocalSnapshot = writeStoredWorkspace(localStorage, data);
    localSaveConflict = false;
    return;
  }
  if (workspaceRecovery && (!recover || workspaceStorage.read() !== workspaceRecovery.raw))
    throw new Error('The saved workspace is protected until recovery completes.');
  return workspaceStorage.write(data, recover ? { replace: true } : undefined);
}
class WorkspaceReplacedError extends Error {}
function reportWorkspaceSaveFailure(error) {
  storageOK = false;
  showWorkspaceSaveWarning(
    error instanceof WorkspaceReplacedError
      ? 'The saved workspace changed in another tab. Export a backup to keep the edits shown here.'
      : 'Browser storage is unavailable. Export a backup to keep your changes.',
  );
}
export function save() {
  if (workspaceRecovery) return;
  ensureAreaSlugs(state);
  pruneDashboardPins(state);
  if (state.profile.avatar && !profileAvatarPhoto(state.profile)) delete state.profile.avatar;
  if (state.firstActionPending === true && hasWorkspaceActivity(state))
    delete state.firstActionPending;
  try {
    const saved = writeHqState(state);
    cancelInlineEditSave();
    if (saved) {
      void saved.then(
        () => {
          if (!storageOK) {
            storageOK = true;
            window.hqBridge?.notify();
          }
        },
        (error) => {
          reportWorkspaceSaveFailure(error);
          window.hqBridge?.notify();
        },
      );
    } else storageOK = true;
  } catch (error) {
    reportWorkspaceSaveFailure(error);
  }
  window.hqBridge?.notify();
}
export let pendingInlineEdits;
export function cancelInlineEditSave() {
  pendingInlineEdits.clear();
}
/** @type {typeof import('../compat/runtime-contracts').saveInlineEdits} */
export function saveInlineEdits() {
  pendingInlineEdits.flush();
}
/** @type {typeof import('../compat/runtime-contracts').queueInlineEdit} */
export function queueInlineEdit(key, apply) {
  pendingInlineEdits.add(key, apply);
}
export function restorePendingInlineEdits() {
  pendingInlineEdits.reapply();
}
export let pointerDown;
export let emptyRoutineNote;
export function finishRoutineNotePointerInteraction(event) {
  if (event.isPrimary === false) return;
  pointerDown = false;
  if (!emptyRoutineNote) return;
  const { field, collapse } = emptyRoutineNote;
  emptyRoutineNote = undefined;
  // Let the click land before collapsing the field moves the controls below it.
  setTimeout(() => {
    if (field.isConnected && document.activeElement !== field && !field.value.trim()) collapse();
  }, 0);
}
/** @type {typeof import('../compat/runtime-contracts').finishRoutineNoteEdit} */
export function finishRoutineNoteEdit(field, collapse = () => field.remove()) {
  if (field.value.trim()) return;
  saveInlineEdits();
  if (pointerDown)
    emptyRoutineNote = {
      field,
      collapse,
    };
  else collapse();
}
export function restoreListPosition(items, item, index, previousId, nextId) {
  const before = items.findIndex((entry) => entry.id === nextId);
  const after = items.findIndex((entry) => entry.id === previousId);
  const position = before >= 0 ? before : after >= 0 ? after + 1 : Math.min(index, items.length);
  items.splice(position, 0, item);
}
export function removeListItem(
  findItems,
  id,
  label,
  {
    onRemove,
    onRestore,
    refresh = render,
    removed = `${label} deleted.`,
    restored = `${label} restored.`,
  } = {},
) {
  const items = findItems();
  const index = items?.findIndex((item) => item.id === id) ?? -1;
  if (index < 0) return false;
  const restoreId = state.restoreId;
  const previousId = items[index - 1]?.id;
  const nextId = items[index + 1]?.id;
  const [item] = items.splice(index, 1);
  onRemove?.(item);
  save();
  refresh();
  toast(storageOK ? removed : 'Item removed here. Browser storage is unavailable.', () => {
    const destination = state.restoreId === restoreId && findItems();
    if (!destination) return toast('The original list is unavailable.');
    if (destination.some((entry) => entry.id === id))
      return toast('This item is already in the list.');
    restoreListPosition(destination, item, index, previousId, nextId);
    onRestore?.(item);
    save();
    refresh();
    if (storageOK) toast(restored);
  });
  return true;
}
export function currentPortalId(hash = currentRoute()) {
  if (hash === PROFILE_ROUTE) return personalPhotoPortal()?.id ?? '';
  if (hash === PINBOARD_ROUTE) return hash;
  const areaRoute = readAreaRoute(hash, state.areas);
  if (areaRoute) return areaRoute.area.id;
  try {
    return decodeURIComponent(hash.slice(1).split('/')[0]);
  } catch {
    return '';
  }
}
export function current() {
  return currentPerson() ?? portalById(currentPortalId());
}

export function collection(type, area, cardId) {
  if (type === PERSON_TASK_TYPE)
    return area === RELATIONSHIPS_ID ? personReminderList(cardId)?.items : undefined;
  if (!['routine', 'area-task', 'link', 'card-item'].includes(type)) return state[type];
  const portal = portalById(area);
  if (!portal) return undefined;
  if (cardId)
    return portalCardItems(
      portal,
      portal.cards.find((card) => card.id === cardId),
    );
  const key = {
    routine: 'routine',
    'area-task': 'tasks',
    link: 'links',
  }[type];
  return portal[key];
}
export function addTaskFromInlineForm(add, area, card, raw) {
  const text = raw.trim();
  if (!text) return false;
  const list = collection(add, area, card);
  if (!list) return false;
  appendTask(list, text);
  save();
  render();
  const next = [...document.querySelectorAll('[data-add]')].find(
    (form) => form.dataset.add === add && form.dataset.area === area && form.dataset.card === card,
  );
  next?.elements.text.focus();
  return true;
}
export let onEdit;
/** @type {typeof import('../compat/runtime-contracts').dialog} */
export let dialog;

export let backupFile;
export let lastDay;
export let lastNycDates;
export let lastRoutineDay;
export function refreshTimeSensitiveContent() {
  const now = new Date();
  const today = day(now);
  const nycDates = nycDateSignature(state.nyc ?? [], now);
  const routineDay = routineDaySignature(now);
  const ended = [...document.querySelectorAll('[data-nyc-ends]')].some(
    (row) => now.getTime() >= Date.parse(row.dataset.nycEnds),
  );
  const dayChanged = today !== lastDay;
  if (dayChanged || nycDates !== lastNycDates || routineDay !== lastRoutineDay || ended) {
    lastDay = today;
    lastNycDates = nycDates;
    lastRoutineDay = routineDay;
    render();
    if (dayChanged) updateOpenHistoryPlanning(today);
  } else {
    refreshDashboardClock(now);
    refreshDashboardGreeting(now);
    refreshDashboardRoutineVisibility(now);
    refreshDashboardWeather(now);
  }
}
export let sidebarMobile;
export let sidebar;
export let sidebarToggle;
export let sidebarPin;
export let sidebarBackdrop;
export let mobileSidebarOpen;
export function updateSidebar() {
  const { pinned, open: desktopOpen } = state.preferences.sidebar;
  const mobile = sidebarMobile.matches;
  const open = mobile ? mobileSidebarOpen : desktopOpen;
  const docked = open && !mobile && pinned;
  const drawer = open && !docked;
  document.body.classList.toggle('sidebar-hidden', !open);
  document.body.classList.toggle('sidebar-unpinned', !docked);
  document.body.classList.toggle('sidebar-drawer-open', drawer);
  sidebar.inert = !open;
  document.querySelector('#main').inert = drawer;
  sidebarToggle.setAttribute('aria-expanded', String(open));
  const sidebarLabel =
    hqBeta && mobile ? (open ? 'Close menu' : 'Menu') : open ? 'Hide sidebar' : 'Show sidebar';
  sidebarToggle.setAttribute('aria-label', sidebarLabel);
  sidebarToggle.title = sidebarLabel;
  if (sidebar.dataset.reactSidebar === undefined) {
    sidebarPin.setAttribute('aria-pressed', String(pinned));
    sidebarPin.title = pinned ? 'Unpin sidebar' : 'Pin sidebar';
  }
  sidebarBackdrop.hidden = !drawer;
}
export function persistSidebar() {
  save();
  updateSidebar();
}
export function applyHqPreferences() {
  setAppearance(state.preferences.appearance);
  if (!document.querySelector('#appearance-dialog')?.open) applyAppearance(appearance);
  updateSidebar();
  syncMusicDock();
  if (devPanel.open) renderDevNotes();
}
function closeSidebarDrawer() {
  if (sidebarBackdrop.hidden) return false;
  if (sidebarMobile.matches) {
    mobileSidebarOpen = false;
    updateSidebar();
  } else {
    state.preferences.sidebar.open = false;
    persistSidebar();
  }
  return true;
}
export function dismissSidebarDrawer() {
  if (closeSidebarDrawer()) sidebarToggle.focus();
}
export function moveListRow(sourceId, targetId, type, area, card, taskDoneGroup) {
  const list = collection(type, area, card);
  if (!list) return;
  const includes =
    taskDoneGroup === undefined
      ? undefined
      : (item) => actionDone(item, type, area, card) === (taskDoneGroup === 'true');
  const ordered = reorderEntries(list, sourceId, targetId, includes);
  if (ordered === list) return;
  ordered.forEach((item, index) => {
    list[index] = item;
  });
  save();
  render();
  const visible = includes ? ordered.filter(includes) : ordered;
  const index = visible.findIndex((item) => item.id === sourceId);
  const item = visible[index];
  const label = (item.text ?? item.name ?? item.title) || 'Item';
  document.querySelector('#list-order-status').textContent =
    `${label} moved to position ${index + 1} of ${visible.length}`;
}
export function replaceWorkspace(next) {
  state = next;
  if (workspaceRecovery) {
    workspaceRecovery = undefined;
    closeWorkspaceRecovery();
  }
  return state;
}
export function renderWorkspaceReplacement() {
  render();
  closeHistoryAfterWorkspaceReplacement();
}
export function workspaceUsesSync() {
  return workspaceStorage !== browserWorkspaceStorage;
}
/** @param {string} snapshot */
export function validateSyncedWorkspace(snapshot) {
  const next = JSON.parse(snapshot);
  if (next?.version !== 1 || !valid(next))
    throw new Error('HQ could not open the synced workspace.');
  return next;
}
export function canApplySyncedWorkspace() {
  return (
    !workspaceRecovery &&
    !pointerDown &&
    !pendingInlineEdits.size &&
    !document.body.inert &&
    !document.querySelector('dialog[open]:not([data-workspace-sync])') &&
    !document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')
  );
}
export function workspaceSnapshot() {
  if (workspaceRecovery) throw new Error('Recover this workspace before setting up sync.');
  finishCardTitleEdit();
  finishTaskTextEdit();
  saveInlineEdits();
  return JSON.stringify(state);
}
/** @param {string} snapshot */
export function prepareSyncedWorkspace(snapshot) {
  const next = validateSyncedWorkspace(snapshot);
  delete next.firstActionPending;
  initializeHqState(next, state.preferences);
  next.restoreId = uid();
  return () => {
    const scroller = pageScrollContainer() ?? document.scrollingElement;
    const scrollTop = scroller?.scrollTop ?? 0;
    const route = currentRoute();
    cancelInlineEditSave();
    replaceWorkspace(next);
    storageOK = true;
    applyHqPreferences();
    renderWorkspaceReplacement();
    // Hydrating a synced snapshot remounts the page to clear stale editor state.
    if (scroller && currentRoute() === route && scroller.scrollTop !== scrollTop) {
      scroller.scrollTo({ top: scrollTop, behavior: 'instant' });
    }
  };
}
export function setStorageAvailable(next) {
  return (storageOK = next);
}
export function setEditorSubmit(next) {
  return (onEdit = next);
}

let initialized = false;
export function initializeAppModule({ deferRender = false } = {}) {
  if (initialized) return;
  initialized = true;
  storageOK = true;
  saveStartupUpdates = false;
  startupPreferences = readLegacyHqPreferences();
  let raw;
  try {
    if (!sandboxPreview) raw = workspaceStorage.read();
    if (workspaceStorage === browserWorkspaceStorage) savedLocalSnapshot = raw;
    const saved = raw === undefined ? undefined : parseStoredWorkspace(raw);
    state = sandboxPreview
      ? sandboxFixture(startupPreferences)
      : saved === undefined
        ? emptyHqState(startupPreferences)
        : saved;
    if (!valid(state)) throw Error('Invalid saved data');
    if (!sandboxPreview && saved === undefined) state.firstActionPending = true;
    saveStartupUpdates = initializeHqState(state, startupPreferences);
  } catch {
    state = emptyHqState(startupPreferences);
    storageOK = false;
    workspaceRecovery = { raw };
  }
  setAppearance(state.preferences.appearance);
  applyAppearance(appearance);
  pendingInlineEdits = createInlineEditQueue({ save, changed: () => window.hqBridge?.notify() });
  pointerDown = false;
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (event.isPrimary) pointerDown = true;
    },
    {
      capture: true,
      passive: true,
    },
  );
  document.addEventListener('pointerup', finishRoutineNotePointerInteraction, {
    capture: true,
  });
  document.addEventListener('pointercancel', finishRoutineNotePointerInteraction, {
    capture: true,
  });
  window.addEventListener('blur', finishRoutineNotePointerInteraction);
  document.addEventListener('input', (event) => {
    const field = event.target;
    if (field.closest?.('[data-react-owned]')) return;
    if (field.matches?.('.add[data-add] > input[name="text"]')) {
      field.form.querySelector('button[type="submit"]').hidden = !field.value.trim();
      return;
    }
    const { inlineNote, card: cardId } = event.target.dataset;
    if (!inlineNote) return;
    const { value } = event.target;
    queueInlineEdit(JSON.stringify(['note', inlineNote, cardId]), () => {
      const owner = portalById(inlineNote);
      const card = owner?.cards.find((item) => item.id === cardId);
      if (!card || !['notes', 'routine'].includes(card.type)) return false;
      if (card.type === 'notes' && cardId === 'notes') owner.notes = value;
      else card.note = value;
      return true;
    });
  });
  document.addEventListener('focusout', (event) => {
    const field = event.target;
    if (field.dataset?.reactRoutineNote !== undefined) return;
    if (field.matches?.('.routine-note[data-inline-note]')) finishRoutineNoteEdit(field);
  });
  window.addEventListener('pagehide', () => {
    finishCardTitleEdit();
    finishTaskTextEdit();
    saveInlineEdits();
  });
  setSidebarMarkup('');
  document.addEventListener('submit', (event) => {
    const form = event.target;
    const { add, area, card } = form.dataset;
    if (!add || form.dataset.reactAdd !== undefined) return;
    event.preventDefault();
    addTaskFromInlineForm(add, area, card, form.elements.text.value);
  });
  document.addEventListener('change', (event) => {
    const input = event.target;
    // Ownership survives synchronous row replacement and a detached event target.
    if (input.dataset.reactCompletionInput !== undefined) return;
    if (input.dataset.todayPriority) {
      applyFocusCompletion(input.dataset.todayPriority, input.checked);
      return;
    }
    const { toggle, area, card, id, actionDate: occurrence } = input.dataset;
    if (toggle) applyTaskCompletion(toggle, area, card, id, input.checked, occurrence);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (
      !button ||
      button.dataset.reactActionButton !== undefined ||
      button.dataset.reactGalleryButton !== undefined ||
      button.dataset.reactPeopleButton !== undefined ||
      button.dataset.reactAreaButton !== undefined ||
      button.dataset.reactNycButton !== undefined ||
      button.closest('[data-react-sidebar], [data-react-tabs]') ||
      button.closest('[data-react-top-bar]')
    )
      return;
    if (button.dataset.toggleAreaGroup) {
      toggleSidebarGroup(button.dataset.toggleAreaGroup);
      return;
    }
    const pinId = button.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
    const pin =
      pinId && state.dashboard.cards.find((entry) => entry.id === pinId && entry.type === 'pinned');
    if (Object.hasOwn(button.dataset, 'openDailyHistory')) {
      const destination = button.dataset.openDailyHistory;
      openDailyHistory({
        yesterday: destination === 'yesterday',
        date: destination === 'check-in' ? button.dataset.checkInDate : undefined,
        checkInId: destination === 'check-in' ? button.dataset.checkInId : undefined,
        opener: button,
      });
      return;
    }
    const {
      focusTask: type,
      area,
      id,
      card,
      edit: editType,
      nycFilter,
      removeToday,
      todayShort,
    } = button.dataset;
    if (type) {
      toggleTodayTask({
        type,
        area,
        card,
        id,
      });
      return;
    }
    if (removeToday) {
      removeTodayPriority(removeToday, event.detail === 0);
      return;
    }
    if (todayShort) {
      if (setTodayPriority(todayShort, false, true)) {
        save();
        render();
      }
      return;
    }
    if (nycFilter) return toggleNycFilter(nycFilter);
    if (button.dataset.nycClearFilters !== undefined) return clearNycFilters();
    if (button.dataset.nycRange) return setNycRange(button.dataset.nycRange);
    if (button.dataset.nycStar) return toggleNycStar(button.dataset.nycStar);
    if (button.dataset.nycCollapse) return toggleNycCategory(button.dataset.nycCollapse);
    if (button.dataset.restoreNyc) return restoreNycLink(button.dataset.restoreNyc);
    if (editType) edit(editType, id, card, pin, button);
  });
  dialog = document.querySelector('#editor');
  dialog.addEventListener('close', () => {
    releaseDialogToast(dialog);
    if (!dialog.open) {
      window.hqBridge?.closeActionDetailsView();
      window.hqBridge?.closeFocusEditorView();
      window.hqBridge?.closeFocusDialogView();
      window.hqBridge?.closeCardCreationView();
      window.hqBridge?.closeLinkEditorView();
      window.hqBridge?.closeNycEditorView();
      window.hqBridge?.closeReadingDialogView();
      window.hqBridge?.closeGalleryDialogView();
      window.hqBridge?.closeMediaLibraryView();
      window.hqBridge?.closeAvatarEditorView();
      window.hqBridge?.closeFavoritePlacementView();
      window.hqBridge?.closePersonEditorView();
      window.hqBridge?.closeAreaEditorView();
      window.hqBridge?.closeAreaOrganizerView();
      window.hqBridge?.closeNycCategoryView();
      window.hqBridge?.closeRoutineScheduleView();
      window.hqBridge?.closeUpcomingFilterView();
      finishLiveCardSettings?.();
      setAreaOrganizer(undefined);
    }
  });
  document.querySelector('#edit-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const previousHash = currentRoute();
    if (!onEdit || onEdit(event.target.elements, event.submitter) === false) return;
    save();
    dialog.close();
    const opener = document.activeElement;
    const openerId = opener?.id;
    const cardOptions = opener?.matches('.card-options');
    const galleryControls = '[data-edit="profile-item"]';
    const galleryControl = opener?.matches(galleryControls) ? opener.dataset : undefined;
    const galleryPin =
      galleryControl && opener.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
    const addItem =
      !galleryControl && opener?.matches('.card-add-item') ? opener.dataset : undefined;
    const addPin = addItem && opener.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
    const taskRow = opener?.hasAttribute('data-inline-task-details')
      ? opener.closest('[data-inline-task-row]')
      : undefined;
    const taskSurface = inlineTaskSurface(taskRow);
    render();
    if (cardOptions)
      findCardSettingsOpener(opener)?.focus({
        preventScroll: true,
      });
    if (currentRoute() !== previousHash && requestedPortalTabId())
      document.querySelector('.portal-tab-list [aria-current="page"]')?.focus();
    if (taskRow)
      findInlineTaskRow(taskRow.dataset, taskSurface)
        ?.querySelector('[data-inline-task-details]')
        ?.focus({
          preventScroll: true,
        });
    if (
      [
        'profile-avatar',
        'today-add-task',
        'edit-person',
        'dashboard-add-card',
        'dashboard-upcoming-settings',
        'nyc-save-link',
        'sidebar-area-groups',
      ].includes(openerId)
    ) {
      document.getElementById(openerId)?.focus({
        preventScroll: true,
      });
    }
    if (addItem) {
      const next = [...document.querySelectorAll('.card-add-item')].find(
        (button) =>
          button.dataset.card === addItem.card &&
          button.dataset.edit === addItem.edit &&
          button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === addPin,
      );
      const options = opener.closest('[data-card-compact]')?.querySelector('.card-options');
      (next ?? findCardSettingsOpener(options))?.focus({
        preventScroll: true,
      });
    }
    if (storageOK && (openerId === 'nyc-save-link' || addItem?.edit === 'nyc'))
      toast('Link saved.');
    if (galleryControl) {
      [...document.querySelectorAll(galleryControls)]
        .find(
          (button) =>
            button.dataset.card === galleryControl.card &&
            button.dataset.id === galleryControl.id &&
            button.closest('[data-dashboard-pin]')?.dataset.dashboardPin === galleryPin,
        )
        ?.focus({
          preventScroll: true,
        });
    }
  });
  document.querySelector('#cancel').onclick = () => dialog.close();
  backupFile = document.querySelector('#file');
  document.querySelector('#export').onclick = exportHqBackup;
  document.querySelector('#import').onclick = () => backupFile.click();
  backupFile.onchange = importHqBackup;
  listenToNavigation((previous, current) => {
    if (hqSearchDialog?.open) hqSearchDialog.close();
    if (pendingSearchResult?.href !== current) rememberPersonRoster(previous, current);
    const isTab = (hash) => hash.endsWith('/people') || hash.includes('/tab/');
    const withinPortal =
      currentPortalId(previous) === currentPortalId(current) &&
      !previous.startsWith(`#${RELATIONSHIPS_ID}/person/`) &&
      !current.startsWith(`#${RELATIONSHIPS_ID}/person/`) &&
      (isTab(previous) || isTab(current));
    const focusedTab = document.activeElement?.closest('.portal-tab-list a');
    const revealedRoutine = render();
    if (revealHqSearchResult() || revealedRoutine) return;
    if (withinPortal) {
      if (focusedTab)
        document.querySelector('.portal-tab-list [aria-current="page"]')?.focus({
          preventScroll: true,
        });
      return;
    }
    const main = document.querySelector('#main');
    main.classList.remove('page-enter');
    void main.offsetWidth;
    main.classList.add('page-enter');
    const scroller = pageScrollContainer() ?? window;
    scroller.scrollTo({ top: 0, behavior: 'instant' });
  });
  lastDay = day();
  lastNycDates = nycDateSignature(state.nyc ?? []);
  lastRoutineDay = routineDaySignature(new Date());
  setInterval(() => {
    if (!document.hidden) refreshTimeSensitiveContent();
  }, 30000);
  window.addEventListener('storage', (event) => {
    if (
      sandboxPreview ||
      workspaceStorage !== browserWorkspaceStorage ||
      event.key !== KEY ||
      !event.newValue
    )
      return;
    try {
      const raw = workspaceStorage.read();
      if ((event.isTrusted || workspaceRecovery) && raw !== event.newValue) return;
      const incoming = JSON.parse(event.newValue);
      if (!valid(incoming)) return;
      initializeHqState(incoming, state.preferences);
      const replaced = Boolean(workspaceRecovery) || incoming.restoreId !== state.restoreId;
      if (localSaveConflict) return;
      if (replaced) cancelInlineEditSave();
      savedLocalSnapshot = raw;
      localSaveConflict = false;
      replaceWorkspace(incoming);
      if (dialog.open && dialog.dataset.liveCardSettings) dialog.close();
      if (!replaced) restorePendingInlineEdits();
      storageOK = true;
      applyHqPreferences();
      if (replaced) renderWorkspaceReplacement();
      else {
        render();
        refreshOpenHistoryFromStorage();
      }
    } catch {}
  });
  if (!deferRender) render();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshTimeSensitiveContent();
  });
  sidebarMobile = window.matchMedia(phoneLayoutQuery);
  document.querySelector('.skip-to-content')?.addEventListener('click', (event) => {
    event.preventDefault();
    closeSidebarDrawer();
    document.querySelector('#main').focus();
  });
  sidebar = document.querySelector('#sidebar');
  sidebarToggle = document.querySelector('#sidebar-toggle');
  sidebarPin = document.querySelector('#sidebar-pin');
  sidebarBackdrop = document.querySelector('#sidebar-backdrop');
  mobileSidebarOpen = false;
  sidebarToggle.addEventListener('click', () => {
    if (sidebarMobile.matches) {
      mobileSidebarOpen = !mobileSidebarOpen;
      updateSidebar();
    } else {
      const preferences = state.preferences.sidebar;
      preferences.open = !preferences.open;
      persistSidebar();
    }
  });
  sidebarPin.addEventListener('click', toggleSidebarPin);
  sidebarBackdrop.addEventListener('click', dismissSidebarDrawer);
  sidebar.addEventListener('click', (event) => {
    if (
      event.target.closest('a') &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      dismissSidebarDrawer();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) dismissSidebarDrawer();
  });
  for (const modal of document.querySelectorAll('dialog')) {
    if ('closedBy' in modal) {
      modal.closedBy = 'any';
      continue;
    }
    // On older browsers, the backdrop sends pointer events to the dialog itself.
    const onBackdrop = (event) => {
      if (event.target !== modal) return false;
      const { left, right, top, bottom } = modal.getBoundingClientRect();
      return (
        event.clientX < left ||
        event.clientX >= right ||
        event.clientY < top ||
        event.clientY >= bottom
      );
    };
    let startedOutside = false;
    modal.addEventListener('pointerdown', (event) => {
      startedOutside = event.isPrimary && event.button === 0 && onBackdrop(event);
    });
    modal.addEventListener('pointercancel', () => {
      startedOutside = false;
    });
    modal.addEventListener('close', () => {
      startedOutside = false;
    });
    modal.addEventListener('click', (event) => {
      const dismiss = modal.open && startedOutside && event.detail > 0 && onBackdrop(event);
      startedOutside = false;
      if (!dismiss) return;
      if (typeof modal.requestClose === 'function') modal.requestClose();
      else modal.close();
    });
  }
  sidebarMobile.addEventListener('change', () => {
    mobileSidebarOpen = false;
    if (sidebar.contains(document.activeElement)) sidebarToggle.focus();
    updateSidebar();
  });
  updateSidebar();
  bindReordering(
    document.querySelector('#main'),
    (sourceId, targetId, group, drop) => {
      const { reorderList, reorderArea, reorderCard, reorderPortal, reorderTabs } = group.dataset;
      if (reorderTabs) movePortalTab(reorderTabs, sourceId, targetId);
      else if (reorderPortal) moveCardGridItem(sourceId, group, drop.placements);
      else if (drop.taskCard !== undefined) {
        if (!moveAreaTask(reorderArea, reorderCard, drop.taskCard, sourceId, targetId, drop.edge))
          return;
        save();
        render();
      } else if (reorderList)
        moveListRow(
          sourceId,
          targetId,
          reorderList,
          reorderArea,
          reorderCard,
          group.dataset.taskDoneGroup,
        );
      else if (Object.hasOwn(group.dataset, 'reorderToday')) moveTodayPriority(sourceId, targetId);
      else if (currentRoute() === NYC_ROUTE) moveNycLink(sourceId, targetId);
    },
    beginCardGridDrag,
    { keyboardGridMove: moveCardGridByOffset },
  );
  if (saveStartupUpdates) save();
  if (workspaceRecovery) openWorkspaceRecovery(workspaceRecovery.raw);
  initializeMusic();
  initializeDevNotes();
  if (!deferRender) initializeSandbox();
}
