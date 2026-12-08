import { cacheActionRowProjection } from './action-row.js';
import { dialog, state } from './app.js';
import { toast } from './browser-feedback.js';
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
  focusTaskChoices,
  chooseTodayTask,
  createTodayTask,
  linkTodayTask,
} from './today-plan.js';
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
export function createFocusDialogSession(requestedMode, draft, renderer) {
  const target = focusPanelTarget();
  const choices = focusTaskChoices();
  const canReturnToPicker = choices.length > 0;
  const mode = canReturnToPicker ? requestedMode : 'create';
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
          canReturnToPicker,
          destinations: focusTaskDestinations(),
        },
  );
  let submit;
  const fields = portalEditor(
    mode === 'pick'
      ? 'Add to Today’s Focus'
      : canReturnToPicker
        ? 'New task in Focus'
        : 'Add a task to Focus',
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
      else if (canReturnToPicker) chooseTodayTask(text);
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
