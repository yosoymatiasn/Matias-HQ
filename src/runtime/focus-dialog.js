import { cacheActionRowProjection } from './action-row.js';
import { dialog, state, toast } from './app.js';
import { currentFocusPanel, focusPanelTarget } from './focus-panel.js';
import {
  DASHBOARD_PORTAL_ID,
  makePortalCard,
  portalCardLabel,
  portalEditor,
} from './portal-cards.js';
import { appendTask, taskLists } from './task-dates.js';
import {
  addTodayTask,
  canAddTodayTask,
  chooseTodayTask,
  createTodayTask,
  linkTodayTask,
  todayPriorityFor,
  todayTaskSource,
} from './today-plan.js';
export // Shared picker/creation data and source writes; the native dialog still saves and renders once.
function focusTaskChoices() {
  return taskLists(state)
    .flatMap((list) =>
      list.items
        .filter((task) =>
          canAddTodayTask({
            task,
            list,
          }),
        )
        .map((task) => ({
          source: todayTaskSource(list, task),
          text: task.text,
          area: list.name,
        })),
    )
    .filter((option) => !todayPriorityFor(option.source));
}
export function focusListKey(list) {
  return JSON.stringify([list.type, list.areaId, list.cardId]);
}
export function focusTaskDestinations() {
  const lists = taskLists(state).filter((list) => list.cardId);
  const dashboard = (list) => list.areaId === DASHBOARD_PORTAL_ID;
  return [
    ...(lists.some(dashboard)
      ? []
      : [
          {
            value: '',
            label: 'Dashboard · Tasks',
          },
        ]),
    ...[...lists.filter(dashboard), ...lists.filter((list) => !dashboard(list))].map((list) => ({
      value: focusListKey(list),
      label: `${dashboard(list) ? 'Dashboard' : list.name} · ${list.cardName}`,
    })),
  ];
}
export function commitFocusTaskCreation(raw, selection) {
  const text = raw.trim();
  if (!text || text.length > 250)
    return {
      ok: false,
    };
  const current = taskLists(state);
  let list = selection
    ? current.find((item) => focusListKey(item) === selection)
    : current.find((item) => item.areaId === DASHBOARD_PORTAL_ID);
  if (!list && selection)
    return {
      ok: false,
      unavailable: true,
      text,
    };
  if (!list) {
    const card = makePortalCard('tasks', 'Tasks');
    state.dashboard.cards.push(card);
    list = {
      type: 'area-task',
      areaId: DASHBOARD_PORTAL_ID,
      cardId: card.id,
      name: portalCardLabel(card),
      items: card.items,
    };
  }
  linkTodayTask(list, appendTask(list.items, text));
  return {
    ok: true,
  };
}
export function showUnavailableFocusDestination(text) {
  toast('That task list is unavailable. Choose another list.');
  createTodayTask(text);
}
/** @type {typeof import('../compat/runtime-contracts').createFocusDialogSession} */
export function createFocusDialogSession(mode, draft, renderer) {
  const target = focusPanelTarget();
  const choices = mode === 'pick' ? focusTaskChoices() : [];
  const opening = cacheActionRowProjection(
    new Map(),
    'opening',
    mode === 'pick'
      ? {
          mode,
          draft,
          choices: choices.map(({ text, area }) => ({
            text,
            area,
          })),
        }
      : {
          mode,
          draft,
          destinations: focusTaskDestinations(),
        },
  );
  let submit;
  const fields = portalEditor(
    mode === 'pick' ? 'Add to Today’s Focus' : 'New task in Focus',
    '',
    (_, submitter) => submit?.(submitter) ?? false,
    mode === 'pick' ? 'Add task' : 'Create task',
  );
  let active = true;
  const valid = () => active && dialog.open && currentFocusPanel(target);
  const session = {
    opening,
    pick(index) {
      return valid() && mode === 'pick' && Boolean(choices[index])
        ? addTodayTask(choices[index].source)
        : false;
    },
    create(text, selection) {
      if (!valid() || mode !== 'create') return false;
      const result = commitFocusTaskCreation(text, selection);
      if (result.unavailable) showUnavailableFocusDestination(result.text);
      return result.ok;
    },
    switchMode(text) {
      if (!valid()) return;
      if (mode === 'pick') createTodayTask(text);
      else chooseTodayTask(text);
    },
    close() {
      if (active) {
        active = false;
        dialog.close();
      }
    },
    invalidate() {
      active = false;
    },
  };
  submit = renderer.mount(
    {
      fields,
      secondary: document.querySelector('#edit-secondary-action'),
    },
    session,
  );
  fields.querySelector('input')?.focus();
  return session;
}
let initialized = false;
export function initializeFocusDialogModule() {
  if (initialized) return;
  initialized = true;
}
