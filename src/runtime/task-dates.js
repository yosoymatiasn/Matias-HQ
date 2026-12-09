import { comparisonRenderers } from '../compat/rendering-mode';
import { localDateOffset } from '../domain/calendar';
export { localDateOffset };
import {
  actionDetailsOpening,
  commitActionDetails,
  nativeActionDetailsDraft,
} from './action-details.js';
import {
  actionDate,
  actionDone,
  actionRepeat,
  actionScheduleField,
  nextActionDate,
  readActionSchedule,
  updateActionSchedule,
  validActionSchedule,
} from './action-schedule.js';
import { actionTextItem, actionTextSource } from './action-text.js';
import { collection, day, dialog, removeListItem, save, saveInlineEdits, state } from './app.js';
import { esc } from './html.js';
import { uid } from '../domain/id';
import { field } from './editor-routing.js';
import { render } from './page-render.js';
import { row } from './task-view.js';
import { toast } from './browser-feedback.js';
import { taskLogId } from './daily-history.js';
import {
  musicTaskField,
  musicTaskProgressMarkup,
  spotifyReferencePattern,
  validMusicTaskBookmark,
} from './music.js';
import { PERSON_TASK_TYPE, personTaskLists } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  DASHBOARD_PORTAL_ID,
  PROFILE_ROUTE,
  editorDisclosure,
  portalById,
  portalCardItems,
  portalCardLabel,
  portalEditor,
} from './portal-cards.js';
import { tabForCard } from './portal-tabs.js';
import { areaTabHref } from '../domain/area-routes';
import { validCalendarDate } from '../domain/recurrence';
import {
  readingRotationOptions,
  routineReadingField,
  validRoutineReading,
} from './spanish-reading.js';
import {
  bindTaskLinksField,
  readTaskLinks,
  taskLinksField,
  taskLinksMarkup,
  validTaskLinks,
} from './task-links.js';
import { queueTaskNotes } from './task-notes.js';
import {
  editStandalonePriority,
  resolveTodayTask,
  snapshotTodayTask,
  todayPlan,
  todayPriorityFor,
} from './today-plan.js';
export const taskNotesLimit = 5000;
/** @type {typeof import('../compat/runtime-contracts').taskNotesDialog} */
export let taskNotesDialog;
export let taskNotesInput;
export let findTaskForNotes;
export let expandedTaskDetails;
export function validTaskNotes(notes) {
  return notes === undefined || (typeof notes === 'string' && notes.length <= taskNotesLimit);
}
export function validTaskContent(item) {
  return (
    item &&
    typeof item.id === 'string' &&
    typeof item.text === 'string' &&
    validTaskNotes(item.notes) &&
    validTaskLinks(item.links) &&
    (item.spotify === undefined ||
      (typeof item.spotify === 'string' &&
        !item.spotify.startsWith('spotify:playlist:') &&
        spotifyReferencePattern.test(item.spotify))) &&
    (item.spotifyProgress === undefined ||
      validMusicTaskBookmark(item.spotify, item.spotifyProgress))
  );
}
export function validTaskItem(item) {
  return (
    validTaskContent(item) &&
    (item.dueDate === undefined || validCalendarDate(item.dueDate)) &&
    validActionSchedule(item.schedule) &&
    validRoutineReading(item) &&
    (item.taskKey === undefined || (typeof item.taskKey === 'string' && Boolean(item.taskKey)))
  );
}
export function appendTask(items, text) {
  const task = {
    id: uid(),
    text,
    done: false,
  };
  items.push(task);
  return task;
}
export function removeTaskWithUndo(type, area, card, id) {
  const findTasks = () => collection(type, area, card);
  const task = findTasks()?.find((item) => item.id === id);
  if (!task) return false;
  const date = day();
  const source = {
    type,
    area,
    card,
    id,
    taskKey: task.taskKey,
  };
  const plan = todayPlan(date);
  const priority = todayPriorityFor(source, plan);
  const priorityIndex = priority ? plan.priorities.indexOf(priority) : -1;
  return removeListItem(findTasks, id, type === 'routine' ? 'Step' : 'Task', {
    onRemove() {
      if (priority) plan.priorities.splice(priorityIndex, 1);
    },
    onRestore() {
      const restoredPlan = todayPlan(date);
      if (
        priority &&
        restoredPlan &&
        !todayPriorityFor(source, restoredPlan) &&
        !restoredPlan.priorities.some((item) => item.id === priority.id)
      ) {
        restoredPlan.priorities.splice(priorityIndex, 0, priority);
      }
    },
  });
}
export function taskDetailsAttributes(key) {
  return `data-task-disclosure="${esc(key)}"${expandedTaskDetails.has(key) ? ' open' : ''}`;
}
export function setTaskDetailsExpanded(key, open) {
  if (open) expandedTaskDetails.add(key);
  else expandedTaskDetails.delete(key);
}
export function taskRowAttributes(type, area, card, id) {
  return `data-task-row="${esc(type)}" data-area="${esc(area)}" data-card="${esc(card)}" data-id="${esc(id)}"`;
}
export function taskRowTitle(text) {
  return `<button type="button" class="task-row-title" data-task-open data-reorder-button aria-haspopup="dialog">${esc(text)}</button>`;
}
export function taskNotePreview(task) {
  return task?.notes?.trim()
    ? `<span class="task-note-preview">${esc(task.notes.replace(/\s+/g, ' '))}</span>`
    : '';
}
export function usesInlineTaskEdit(type) {
  return type === 'area-task' || type === 'routine';
}
export function taskRowText(item, inline, type, compactMusic = false) {
  const text = inline
    ? `<div data-action-text style="display: contents">${taskTextEditor(item, 'text', type)}${taskTextEditor(item, 'notes', type)}</div>`
    : taskRowTitle(item.text) + taskNotePreview(item);
  return text + taskLinksMarkup(item) + musicTaskProgressMarkup(item, compactMusic);
}
export function taskDetailsLabel(type) {
  return type === 'routine' ? 'Step details' : 'Task details';
}
export function taskRowDetailsButton(text, type) {
  const label = taskDetailsLabel(type);
  return `<button type="button" class="portal-icon-button task-row-details item-edit-button" data-task-open data-inline-task-details
    aria-label="${label} for ${esc(text)}" title="${label}" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>`;
}
export function taskTextEditor(item, field, type) {
  const note = field === 'notes';
  if (note && !item.notes?.trim()) return '';
  const fieldKind = type === 'routine' ? 'Step' : 'Task';
  const label = `${fieldKind} ${note ? 'note' : 'title'}`;
  const copy = note ? item.notes.replace(/\s+/g, ' ').trim() : item.text;
  return `<div class="task-text-editor" data-task-field="${field}">
    <button type="button" class="${note ? 'task-note-preview' : 'task-row-title'}" data-edit-task-text
      ${note ? '' : 'data-reorder-button'} aria-label="Edit ${note ? 'note for' : 'title of'} ${esc(item.text)}">${esc(copy)}</button>
    <textarea class="task-text-input inline-text-edit" rows="${note ? 2 : 1}"
      maxlength="${note ? taskNotesLimit : 250}" aria-label="${label}" hidden></textarea>
  </div>`;
}
export function taskAtRow({ taskRow: type, area, card, id }) {
  return collection(type, area, card)?.find((item) => item.id === id);
}
export function sameTaskRow(left, right) {
  return (
    left.taskRow === right.taskRow &&
    left.area === right.area &&
    left.card === right.card &&
    left.id === right.id
  );
}
export function inlineTaskSurface(row) {
  return row?.closest('section[data-reorder-item]')?.dataset.reorderItem;
}

// Capture the placement before React unmounts a row; detached nodes lose their ancestors.
export function findInlineTaskRow(reference, surface) {
  const rows = [...document.querySelectorAll('[data-inline-task-row]')].filter((row) =>
    sameTaskRow(row.dataset, reference),
  );
  return (
    (surface &&
      rows.find(
        (row) => row.closest('section[data-reorder-item]')?.dataset.reorderItem === surface,
      )) ||
    rows[0]
  );
}
export function syncTaskNotePreview(row, task) {
  if (row.dataset.reactActionRow !== undefined || row.querySelector('[data-react-action-text]'))
    return;
  const preview = row.querySelector('.task-note-preview');
  if (!task.notes?.trim()) {
    (preview?.closest('[data-task-field]') ?? preview)?.remove();
  } else if (preview) {
    preview.textContent = task.notes.replace(/\s+/g, ' ').trim();
  } else if (row.hasAttribute('data-inline-task-row')) {
    row
      .querySelector('[data-task-field="text"]')
      ?.insertAdjacentHTML('afterend', taskTextEditor(task, 'notes', row.dataset.taskRow));
  } else {
    row.querySelector('.task-row-title')?.insertAdjacentHTML('afterend', taskNotePreview(task));
  }
}
export let taskTextEdit;
/** @type {typeof import('../compat/runtime-contracts').finishTaskTextEdit} */
export function finishTaskTextEdit({
  cancel = false,
  restoreFocus = false,
  rendering = false,
} = {}) {
  window.hqBridge?.finishActionTextEdit({
    cancel,
    restoreFocus,
    rendering,
  });
  if (!taskTextEdit) return;
  const { row, editor, input, button, original, restoreId } = taskTextEdit;
  const { taskRow: type, area, card } = row.dataset;
  const { taskField: field } = editor.dataset;
  taskTextEdit = undefined;
  const item = taskAtRow(row.dataset);
  const value = field === 'text' ? input.value.replace(/[\r\n]+/g, ' ').trim() : input.value.trim();
  const changed =
    !cancel &&
    state.restoreId === restoreId &&
    item &&
    value !== original &&
    value !== (item[field] ?? '') &&
    (field === 'notes' || value);
  if (changed) {
    if (field === 'notes') updateTaskNotes(item, value);
    else {
      item.text = value;
      snapshotTodayTask(item, type, area, card);
    }
    save();
  }
  if (rendering) return;
  input.hidden = true;
  editor.removeAttribute('data-editing');
  if (changed) syncTaskTextRows(row.dataset, item, field);
  if (restoreFocus)
    (button.isConnected ? button : row.querySelector('.task-row-title'))?.focus({
      preventScroll: true,
    });
}
export function syncTaskTextRows(reference, item, field) {
  for (const current of document.querySelectorAll('[data-task-row]')) {
    if (!sameTaskRow(current.dataset, reference) || current.dataset.reactActionRow !== undefined)
      continue;
    if (field === 'notes') syncTaskNotePreview(current, item);
    else {
      const title = current.querySelector('.task-row-title');
      if (title && !title.closest('[data-react-action-text]')) title.textContent = item.text;
      current
        .querySelector(
          '[data-action-text]:not([data-react-action-text]) [data-edit-task-text].task-row-title',
        )
        ?.setAttribute('aria-label', `Edit title of ${item.text}`);
      current
        .querySelector(
          '[data-action-text]:not([data-react-action-text]) [data-edit-task-text].task-note-preview',
        )
        ?.setAttribute('aria-label', `Edit note for ${item.text}`);
      current
        .querySelector('[data-inline-task-details]:not([data-react-action-button])')
        ?.setAttribute('aria-label', `${taskDetailsLabel(reference.taskRow)} for ${item.text}`);
      current
        .querySelector('input[type="checkbox"]:not([data-react-completion] input)')
        ?.setAttribute('aria-label', `Complete ${item.text}`);
      current
        .querySelector('[data-focus-task]:not([data-react-action-button])')
        ?.setAttribute('aria-label', `Focus for today: ${item.text}`);
      current
        .querySelector('[data-remove-today]:not([data-react-action-button])')
        ?.setAttribute('aria-label', `Remove from Today’s Focus: ${item.text}`);
    }
  }
}
export let quickTaskDate;
/** @type {typeof import('../compat/runtime-contracts').closeQuickTaskDate} */
export function closeQuickTaskDate() {
  if (!quickTaskDate) return;
  const { form, button, onOpenChange } = quickTaskDate;
  quickTaskDate = undefined;
  if (onOpenChange) onOpenChange(false);
  else button.setAttribute('aria-expanded', 'false');
  form.hidePopover();
  window.hqBridge?.unmountQuickDate(form);
  form.remove();
}
export function saveQuickTaskDate(reference, value) {
  const item = taskAtRow(reference);
  const { taskRow: type, area, card } = reference;
  if (!item || actionRepeat(item, type) !== 'once' || (value && !validCalendarDate(value)))
    return false;
  if ((item.dueDate ?? '') !== value) {
    updateActionSchedule(item, type, area, card, {
      schedule: {
        repeat: 'once',
      },
      dueDate: value,
    });
    snapshotTodayTask(item, type, area, card);
    save();
  }
  return true;
}
/** @type {typeof import('../compat/runtime-contracts').openQuickTaskDate} */
export function openQuickTaskDate(button, onOpenChange) {
  const row = button.closest('[data-inline-task-row]');
  const reference = row.dataset;
  const source = actionTextSource(row);
  const surface = inlineTaskSurface(row);
  const item = taskAtRow(reference);
  if (!item?.dueDate || actionRepeat(item, reference.taskRow) !== 'once') return;
  const wasOpen = quickTaskDate?.button === button && quickTaskDate.form.matches(':popover-open');
  closeQuickTaskDate();
  if (wasOpen) return;
  const form = document.createElement('form');
  if (!form.showPopover)
    return editTaskDate(reference.taskRow, reference.area, reference.card, reference.id);
  form.className = 'task-date-popover';
  form.setAttribute('popover', 'auto');
  form.setAttribute('role', 'dialog');
  form.setAttribute('aria-label', 'Change due date');
  const fallback = `<label>Due date<input type="date" name="dueDate" value="${esc(item.dueDate)}" autofocus></label>
    <div class="task-date-actions">
      <button type="submit" class="text-button" value="clear" formnovalidate>Clear date</button>
      <button type="submit" class="primary">Save</button>
    </div>`;
  document.body.append(form);
  quickTaskDate = {
    form,
    button,
    onOpenChange,
  };
  if (onOpenChange) onOpenChange(true);
  else button.setAttribute('aria-expanded', 'true');
  form.addEventListener('toggle', (event) => {
    if (event.newState === 'closed' && quickTaskDate?.form === form) closeQuickTaskDate();
  });
  const save = (value) => {
    if (
      quickTaskDate?.form !== form ||
      !source ||
      !actionTextItem(source) ||
      !saveQuickTaskDate(reference, value)
    )
      return false;
    closeQuickTaskDate();
    render();
    findInlineTaskRow(reference, surface)
      ?.querySelector(value ? '[data-task-date-trigger]' : '[data-inline-task-details]')
      ?.focus({
        preventScroll: true,
      });
    return true;
  };
  if (
    !window.hqBridge?.mountQuickDate(form, {
      dueDate: item.dueDate,
      save,
    })
  ) {
    form.innerHTML = fallback;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      save(event.submitter?.value === 'clear' ? '' : form.elements.dueDate.value);
    });
  }
  form.showPopover({
    source: button,
  });
  const bounds = button.getBoundingClientRect();
  const viewport = document.documentElement;
  form.style.left =
    Math.max(8, Math.min(bounds.left, viewport.clientWidth - form.offsetWidth - 8)) + 'px';
  const below = bounds.bottom + 6;
  const above = bounds.top - form.offsetHeight - 6;
  form.style.top =
    Math.max(8, below + form.offsetHeight <= viewport.clientHeight - 8 ? below : above) + 'px';
}
export function taskNotesField(task) {
  return `<label class="task-notes-field">Notes
    <textarea name="taskNotes" rows="3" maxlength="${taskNotesLimit}">${esc(task.notes)}</textarea>
  </label>`;
}
export function updateTaskNotes(task, value) {
  const notes = value.trim();
  if (notes) task.notes = notes;
  else delete task.notes;
}
export function openTaskNotes(findTask) {
  const task = findTask();
  if (!task || taskNotesDialog.open) return;
  window.hqBridge?.closeTaskNotesView();
  findTaskForNotes = findTask;
  if (window.hqBridge?.tryTaskNotes(findTask)) {
    taskNotesDialog.showModal();
    taskNotesDialog.querySelector('[data-task-notes-input]').focus();
    return;
  }
  if (!comparisonRenderers) return;
  taskNotesDialog.querySelector('[data-task-notes-name]').textContent = task.text;
  taskNotesInput.value = task.notes ?? '';
  taskNotesDialog.showModal();
}
export function shortTaskDate(date) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...(date.slice(0, 4) === day().slice(0, 4)
      ? {}
      : {
          year: 'numeric',
        }),
  });
}
export function taskDueDateView(item, today = day()) {
  const due = item.dueDate;
  if (!due) return null;
  const date = shortTaskDate(due);
  const urgency = item.done
    ? ''
    : due < today
      ? 'overdue'
      : due === today
        ? 'today'
        : due === localDateOffset(today, 1)
          ? 'tomorrow'
          : '';
  const label =
    {
      overdue: 'Overdue',
      today: 'Due today',
      tomorrow: 'Due tomorrow',
    }[urgency] ?? `Due ${date}`;
  return {
    kind: 'deadline',
    date: due,
    shortDate: date,
    label,
    urgency,
  };
}
export function taskDueDate(item, today = day()) {
  const data = taskDueDateView(item, today);
  if (!data) return '';
  return `<time class="task-deadline" datetime="${esc(data.date)}" title="Due ${esc(data.shortDate)}">
    <span class="task-deadline-label"${data.urgency ? ` data-urgency="${data.urgency}"` : ''}>${esc(data.label)}</span>
    ${data.urgency === 'overdue' ? `<span class="task-deadline-date">${esc(data.shortDate)}</span>` : ''}
  </time>`;
}
export function moveAreaTask(areaId, cardId, destinationId, itemId, anchorId, edge) {
  const area = portalById(areaId);
  const source = area?.cards.find((card) => card.type === 'tasks' && card.id === cardId);
  const destination = area?.cards.find(
    (card) => card.type === 'tasks' && card.id === destinationId,
  );
  if (!source || !destination || source === destination) return false;
  const from = portalCardItems(area, source);
  const to = portalCardItems(area, destination);
  const index = from.findIndex((task) => task.id === itemId);
  if (index < 0) return false;
  const anchor =
    edge === 'append' || anchorId === undefined ? -1 : to.findIndex((task) => task.id === anchorId);
  const [task] = from.splice(index, 1);
  if (to.some((item) => item.id === task.id)) task.id = uid();
  to.splice(anchor < 0 ? to.length : anchor + (edge === 'after' ? 1 : 0), 0, task);
  const today = state.dayHistory?.[day()];
  const oldLogId = taskLogId('area-task', areaId, cardId, itemId);
  const logged = today?.tasks.find((entry) => entry.id === oldLogId);
  if (logged) logged.id = taskLogId('area-task', areaId, destinationId, task.id);
  if (actionDone(task, 'area-task', areaId, destinationId))
    expandedTaskDetails.add(JSON.stringify(['completed', 'area-task', areaId, destinationId]));
  toast(`Moved to ${destination.title}.`);
  return true;
}
export function editTaskDate(type, areaId, cardId, id) {
  if (window.hqBridge?.tryActionDetails(type, areaId, cardId, id)) return;
  if (!comparisonRenderers) return;
  const opening = actionDetailsOpening(type, areaId, cardId, id);
  if (!opening) return;
  const item = collection(type, areaId, cardId)?.find((entry) => entry.id === id);
  if (!item) return;
  const routine = type === 'routine';
  const reminder = type === PERSON_TASK_TYPE || areaId === PINBOARD_ROUTE;
  const area =
    type === 'area-task' && areaId !== DASHBOARD_PORTAL_ID && areaId !== PROFILE_ROUTE
      ? portalById(areaId)
      : undefined;
  const destinations = area
    ? area.cards.filter((card) => card.type === 'tasks' && card.id !== cardId)
    : [];
  const moveField = destinations.length
    ? `<label>Move to<select name="taskDestination">
    <option value="">Keep in this card</option>
    ${destinations
      .map((card) => {
        const tab = tabForCard(area, card);
        return `<option value="${esc(card.id)}">${esc(tab ? `${portalCardLabel(card)} · ${tab.title}` : portalCardLabel(card))}</option>`;
      })
      .join('')}
  </select></label>`
    : '';
  const rotations = routine ? readingRotationOptions() : [];
  const linksField = taskLinksField(item);
  const musicLabel = item.spotify?.startsWith('spotify:album:')
    ? 'Spotify album attached'
    : item.spotify
      ? 'Spotify track attached'
      : 'Add Spotify link';
  const musicField = editorDisclosure(musicLabel, musicTaskField(item));
  const scheduleField = actionScheduleField(item, type);
  const deleteAction = `<button type="button" class="text-button item-remove-action" data-delete-edited-task>Delete ${routine ? 'step' : reminder ? 'reminder' : 'task'}</button>`;
  const additional = editorDisclosure(
    'Additional actions',
    linksField + (routine ? routineReadingField(item, rotations) : '') + moveField,
  );
  const editor = portalEditor(
    routine ? 'Routine step' : reminder ? 'Edit reminder' : 'Edit task',
    `
    ${field(routine ? 'Step' : reminder ? 'Reminder' : 'Task', 'taskText', item.text)}
    ${taskNotesField(item)}
    ${scheduleField}
    ${musicField}
    ${additional}`,
    (fields) => {
      const schedule = readActionSchedule(fields);
      const scheduleError = editor.querySelector('[data-action-schedule-error]');
      scheduleError.textContent = schedule
        ? ''
        : 'Check the selected days, due date, and date range.';
      if (!schedule) {
        scheduleError.closest('details').open = true;
        return false;
      }
      const links = readTaskLinks(editor);
      if (!links) return false;
      const result = commitActionDetails(
        opening,
        nativeActionDetailsDraft(fields, links, schedule),
      );
      if (!result.ok && result.field === 'music') {
        editor.querySelector('details:has([name="taskMusic"])').open = true;
        fields.taskMusic.focus();
      }
      return result.ok;
    },
    'Save changes',
    {
      secondaryAction: deleteAction,
      focusHeading: !routine,
    },
  );
  const deleteButton = dialog.querySelector('[data-delete-edited-task]');
  deleteButton?.addEventListener('click', (event) => {
    dialog.close('deleted');
    if (removeTaskWithUndo(type, areaId, cardId, id) && event.detail === 0) {
      document.querySelector('#toast-undo').focus({
        preventScroll: true,
      });
    }
  });
  bindTaskLinksField(editor);
}
export function taskLists(data) {
  const lists = [
    {
      type: 'priorities',
      areaId: '',
      cardId: '',
      name: 'Other priorities',
      items: data.priorities,
    },
    {
      type: 'tasks',
      areaId: '',
      cardId: '',
      name: 'Next actions',
      items: data.tasks,
    },
    ...personTaskLists(data),
  ];
  for (const [areaId, portal] of [
    [DASHBOARD_PORTAL_ID, data.dashboard],
    [PROFILE_ROUTE, data.profile],
    [PINBOARD_ROUTE, data.pinboard],
    ...data.areas.map((area) => [area.id, area]),
  ]) {
    if (!portal) continue;
    for (const card of portal.cards.filter((card) => ['tasks', 'routine'].includes(card.type))) {
      lists.push({
        type: card.type === 'routine' ? 'routine' : 'area-task',
        areaId,
        cardId: card.id,
        cardName: portalCardLabel(card),
        name:
          areaId === DASHBOARD_PORTAL_ID
            ? portalCardLabel(card)
            : areaId === PROFILE_ROUTE
              ? 'Profile'
              : areaId === PINBOARD_ROUTE
                ? 'Pinboard'
                : portal.name,
        href: [DASHBOARD_PORTAL_ID, PROFILE_ROUTE, PINBOARD_ROUTE].includes(areaId)
          ? areaId
          : areaTabHref(portal, tabForCard(portal, card)?.id),
        routineSourceAreaId: card.routineSourceAreaId,
        items: portalCardItems(portal, card),
      });
    }
  }
  return lists;
}
export function upcomingTaskEntries(
  taskScopes,
  today,
  days,
  { hideFocused, routines, now, currentDailyOnly },
) {
  const end = localDateOffset(today, days);
  const lists = taskLists(state);
  const priorities = hideFocused ? (todayPlan(today)?.priorities ?? []) : [];
  const focused = new Map(
    priorities.flatMap((priority) => {
      const linked = resolveTodayTask(priority.source, lists);
      return linked
        ? [
            [
              linked.task,
              priority.source.occurrence ??
                actionDate(linked.list.type, linked.list.areaId, linked.list.cardId, now),
            ],
          ]
        : [];
    }),
  );
  const selected = lists.filter(
    (list) =>
      (list.type === 'routine') === routines &&
      (!taskScopes.length ||
        taskScopes.some(
          ([area, card, type]) =>
            (list.areaId === area ||
              (!card &&
                (list.routineSourceAreaId === area ||
                  (list.type === PERSON_TASK_TYPE && list.href === area)))) &&
            (!card || (list.cardId === card && list.type === type)),
        )),
  );
  const upcoming = selected.flatMap((list) =>
    list.items.flatMap((item) => {
      const { type, areaId, cardId } = list;
      const repeat = actionRepeat(item, type);
      const repeats = repeat !== 'once';
      const current = actionDate(type, areaId, cardId, now);
      const daily =
        repeat === 'daily' || (repeat === 'weekly' && new Set(item.schedule.days).size === 7);
      const through = currentDailyOnly && daily ? current : end;
      const date = nextActionDate(item, type, areaId, cardId, current, through);
      if (!date || date > end || (focused.has(item) && (!repeats || focused.get(item) === date)))
        return [];
      return [
        {
          item,
          list,
          date,
        },
      ];
    }),
  );
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  return upcoming;
}
export function renderUpcomingTaskRows(taskScopes, today, days, options) {
  const { now } = options;
  return upcomingTaskEntries(taskScopes, today, days, options).map(({ item, list, date }) => {
    const { type, areaId, cardId, name, href } = list;
    return row(item, false, type, areaId, cardId, {
      date,
      today,
      now,
      name,
      href,
    });
  });
}
let initialized = false;
export function initializeTaskDatesModule() {
  if (initialized) return;
  initialized = true;
  taskNotesDialog = document.querySelector('#task-notes');
  taskNotesInput = taskNotesDialog.querySelector('[data-task-notes-input]');
  expandedTaskDetails = new Set();
  document.addEventListener(
    'toggle',
    (event) => {
      const details = event.target;
      const key = details.dataset?.taskDisclosure;
      if (!key || !details.isConnected || details.dataset.reactTaskDisclosure !== undefined) return;
      setTaskDetailsExpanded(key, details.open);
    },
    true,
  );
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-task-open]');
    if (
      !button ||
      button.dataset.reactActionButton !== undefined ||
      event.defaultPrevented ||
      dialog.open
    )
      return;
    const row = event.target.closest('[data-task-row]');
    if (!row) return;
    const { taskRow: type, area, card, id } = row.dataset;
    if (type === 'focus') editStandalonePriority(id);
    else editTaskDate(type, area, card, id);
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-edit-task-text]');
    if (!button || event.defaultPrevented || button.closest('[data-react-action-text]')) return;
    const editor = button.parentElement;
    const row = editor.closest('[data-inline-task-row]');
    const item = taskAtRow(row.dataset);
    if (!item) return;
    finishTaskTextEdit();
    const input = button.nextElementSibling;
    const original = item[editor.dataset.taskField] ?? '';
    taskTextEdit = {
      row,
      editor,
      input,
      button,
      original,
      restoreId: state.restoreId,
    };
    input.value = original;
    input.hidden = false;
    input.focus({
      preventScroll: true,
    });
    input.setSelectionRange(original.length, original.length);
    editor.setAttribute('data-editing', '');
  });
  document.addEventListener('focusout', (event) => {
    if (event.target === taskTextEdit?.input) finishTaskTextEdit();
  });
  document.addEventListener('keydown', (event) => {
    if (event.target !== taskTextEdit?.input || event.isComposing) return;
    const title = taskTextEdit.editor.dataset.taskField === 'text';
    if (
      event.key !== 'Escape' &&
      !(event.key === 'Enter' && (title || event.metaKey || event.ctrlKey))
    )
      return;
    event.preventDefault();
    finishTaskTextEdit({
      cancel: event.key === 'Escape',
      restoreFocus: true,
    });
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-task-date-trigger]');
    if (button && !event.defaultPrevented) openQuickTaskDate(button);
  });
  taskNotesInput.addEventListener('input', () =>
    queueTaskNotes(findTaskForNotes, taskNotesInput.value),
  );
  taskNotesDialog.addEventListener('close', () => {
    if (taskNotesDialog.open) return;
    const task = findTaskForNotes?.();
    findTaskForNotes = undefined;
    saveInlineEdits();
    window.hqBridge?.closeTaskNotesView();
    if (!task) return;
    for (const row of document.querySelectorAll('[data-task-row]')) {
      if (taskAtRow(row.dataset) === task) syncTaskNotePreview(row, task);
    }
  });
}
