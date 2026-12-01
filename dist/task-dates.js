const taskNotesLimit = 5000;
const taskNotesDialog = document.querySelector('#task-notes');
const taskNotesInput = taskNotesDialog.querySelector('[data-task-notes-input]');
let findTaskForNotes;
const expandedTaskDetails = new Set();

function validTaskNotes(notes) {
  return notes === undefined || (typeof notes === 'string' && notes.length <= taskNotesLimit);
}

function validTaskContent(item) {
  return item && typeof item.id === 'string' && typeof item.text === 'string' &&
    validTaskNotes(item.notes) && validTaskLinks(item.links) &&
    (item.spotify === undefined || (typeof item.spotify === 'string' &&
      !item.spotify.startsWith('spotify:playlist:') && spotifyReferencePattern.test(item.spotify))) &&
    (item.spotifyProgress === undefined || (Boolean(item.spotify) && validMusicBookmark(item.spotifyProgress) &&
      (!item.spotify.startsWith('spotify:track:') || item.spotify === item.spotifyProgress.track)));
}

function validTaskItem(item) {
  return validTaskContent(item) && (item.dueDate === undefined || nycValidDate(item.dueDate)) &&
    validActionSchedule(item.schedule) && validRoutineReading(item) &&
    (item.taskKey === undefined || (typeof item.taskKey === 'string' && Boolean(item.taskKey)));
}

function appendTask(items, text) {
  const task = {id: uid(), text, done: false};
  items.push(task);
  return task;
}

function removeTaskWithUndo(type, area, card, id, items, index) {
  const [task, next] = items.slice(index, index + 2);
  const previous = items[index - 1];
  const date = day();
  const source = {type, area, card, id, taskKey: task.taskKey};
  const plan = todayPlan(date);
  const priority = todayPriorityFor(source, plan);
  const priorityIndex = priority ? plan.priorities.indexOf(priority) : -1;
  const restoreId = state.restoreId;
  items.splice(index, 1);
  if (priority) plan.priorities.splice(priorityIndex, 1);
  save();
  render();

  toast(storageOK ? 'Task deleted.' : 'Task removed here. Browser storage is unavailable.', () => {
    const destination = state.restoreId === restoreId && collection(type, area, card);
    if (!destination) return toast('The original task list is unavailable.');
    if (destination.some(item => item.id === id)) return toast('This task is already in the list.');
    const before = next ? destination.findIndex(item => item.id === next.id) : -1;
    const after = previous ? destination.findIndex(item => item.id === previous.id) : -1;
    const position = before >= 0 ? before : after >= 0 ? after + 1 : Math.min(index, destination.length);
    destination.splice(position, 0, task);
    const restoredPlan = todayPlan(date);
    if (priority && restoredPlan && !todayPriorityFor(source, restoredPlan) &&
        !restoredPlan.priorities.some(item => item.id === priority.id)) {
      restoredPlan.priorities.splice(priorityIndex, 0, priority);
    }
    save();
    render();
    if (storageOK) toast('Task restored.');
  });
}

function taskDetailsAttributes(key) {
  return `data-task-disclosure="${esc(key)}"${expandedTaskDetails.has(key) ? ' open' : ''}`;
}

document.addEventListener('toggle', event => {
  const details = event.target;
  const key = details.dataset?.taskDisclosure;
  if (!key || !details.isConnected) return;
  if (details.open) expandedTaskDetails.add(key);
  else expandedTaskDetails.delete(key);
}, true);

function taskRowAttributes(type, area, card, id) {
  return `data-task-row="${esc(type)}" data-area="${esc(area)}" data-card="${esc(card)}" data-id="${esc(id)}"`;
}

function taskRowTitle(text) {
  return `<button type="button" class="task-row-title" data-task-open data-reorder-button aria-haspopup="dialog">${esc(text)}</button>`;
}

function taskNotePreview(task) {
  return task?.notes?.trim() ? `<span class="task-note-preview">${esc(task.notes.replace(/\s+/g, ' '))}</span>` : '';
}

function usesInlineTaskEdit(type) {
  return type === 'area-task' || type === 'routine';
}

function taskRowText(item, inline, type) {
  const text = inline ? taskTextEditor(item, 'text', type) + taskTextEditor(item, 'notes', type)
    : taskRowTitle(item.text) + taskNotePreview(item);
  return text + taskLinksMarkup(item) + musicTaskProgressMarkup(item);
}

function taskDetailsLabel(type) {
  return type === 'routine' ? 'Step details' : 'Task details';
}

function taskRowDetailsButton(text, type) {
  const label = taskDetailsLabel(type);
  return `<button type="button" class="portal-icon-button task-row-details" data-task-open data-inline-task-details
    aria-label="${label} for ${esc(text)}" title="${label}" aria-haspopup="dialog"><span aria-hidden="true">✎</span></button>`;
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-task-open]');
  if (!button || event.defaultPrevented || dialog.open) return;
  const row = event.target.closest('[data-task-row]');
  if (!row) return;
  const {taskRow: type, area, card, id} = row.dataset;
  if (type === 'focus') editStandalonePriority(id);
  else editTaskDate(type, area, card, id);
});

function taskTextEditor(item, field, type) {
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

function taskAtRow({taskRow: type, area, card, id}) {
  return collection(type, area, card)?.find(item => item.id === id);
}

function sameTaskRow(left, right) {
  return left.taskRow === right.taskRow && left.area === right.area && left.card === right.card && left.id === right.id;
}

function findInlineTaskRow(reference, origin) {
  const rows = [...document.querySelectorAll('[data-inline-task-row]')].filter(row => sameTaskRow(row.dataset, reference));
  const surface = origin?.closest('section[data-reorder-item]')?.dataset.reorderItem;
  return (surface && rows.find(row => row.closest('section[data-reorder-item]')?.dataset.reorderItem === surface)) || rows[0];
}

let taskTextEdit;

function finishTaskTextEdit({cancel = false, restoreFocus = false, rendering = false} = {}) {
  if (!taskTextEdit) return;
  const {row, editor, input, button, original, restoreId} = taskTextEdit;
  const {taskRow: type, area, card} = row.dataset;
  const {taskField: field} = editor.dataset;
  taskTextEdit = undefined;
  const item = taskAtRow(row.dataset);
  const value = field === 'text' ? input.value.replace(/[\r\n]+/g, ' ').trim() : input.value.trim();
  const changed = !cancel && state.restoreId === restoreId && item && value !== original &&
    value !== (item[field] ?? '') && (field === 'notes' || value);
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

  if (changed) for (const current of document.querySelectorAll('[data-task-row]')) {
    if (!sameTaskRow(current.dataset, row.dataset)) continue;
    if (field === 'notes') {
      const preview = current.querySelector('.task-note-preview');
      if (value) {
        if (preview) preview.textContent = value.replace(/\s+/g, ' ');
      } else {
        const container = preview?.closest('[data-task-field]');
        (container ?? preview)?.remove();
      }
    } else {
      const title = current.querySelector('.task-row-title');
      if (title) title.textContent = value;
      current.querySelector('[data-edit-task-text].task-row-title')?.setAttribute('aria-label', `Edit title of ${value}`);
      current.querySelector('[data-edit-task-text].task-note-preview')?.setAttribute('aria-label', `Edit note for ${value}`);
      current.querySelector('[data-inline-task-details]')?.setAttribute('aria-label', `${taskDetailsLabel(type)} for ${value}`);
      current.querySelector('input[type="checkbox"]')?.setAttribute('aria-label', `Complete ${value}`);
      current.querySelector('[data-focus-task]')?.setAttribute('aria-label', `Focus for today: ${value}`);
      current.querySelector('[data-remove-today]')?.setAttribute('aria-label', `Remove from Today’s Focus: ${value}`);
    }
  }
  if (restoreFocus) (button.isConnected ? button : row.querySelector('.task-row-title'))?.focus({preventScroll: true});
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-edit-task-text]');
  if (!button || event.defaultPrevented) return;
  const editor = button.parentElement;
  const row = editor.closest('[data-inline-task-row]');
  const item = taskAtRow(row.dataset);
  if (!item) return;
  finishTaskTextEdit();
  const input = button.nextElementSibling;
  const original = item[editor.dataset.taskField] ?? '';
  taskTextEdit = {row, editor, input, button, original, restoreId: state.restoreId};
  input.value = original;
  input.hidden = false;
  input.focus({preventScroll: true});
  input.setSelectionRange(original.length, original.length);
  editor.setAttribute('data-editing', '');
});
document.addEventListener('focusout', event => {
  if (event.target === taskTextEdit?.input) finishTaskTextEdit();
});
document.addEventListener('keydown', event => {
  if (event.target !== taskTextEdit?.input || event.isComposing) return;
  const title = taskTextEdit.editor.dataset.taskField === 'text';
  if (event.key !== 'Escape' && !(event.key === 'Enter' && (title || event.metaKey || event.ctrlKey))) return;
  event.preventDefault();
  finishTaskTextEdit({cancel: event.key === 'Escape', restoreFocus: true});
});

let quickTaskDate;

function closeQuickTaskDate() {
  if (!quickTaskDate) return;
  const {form, button} = quickTaskDate;
  quickTaskDate = undefined;
  button.setAttribute('aria-expanded', 'false');
  form.hidePopover();
  form.remove();
}

function saveQuickTaskDate(reference, value) {
  const item = taskAtRow(reference);
  const {taskRow: type, area, card} = reference;
  if (!item || actionRepeat(item, type) !== 'once' || (value && !nycValidDate(value))) return false;
  if ((item.dueDate ?? '') !== value) {
    updateActionSchedule(item, type, area, card, {schedule: {repeat: 'once'}, dueDate: value});
    snapshotTodayTask(item, type, area, card);
    save();
  }
  return true;
}

function openQuickTaskDate(button) {
  const row = button.closest('[data-inline-task-row]');
  const reference = row.dataset;
  const item = taskAtRow(reference);
  if (!item?.dueDate || actionRepeat(item, reference.taskRow) !== 'once') return;
  const wasOpen = quickTaskDate?.button === button && quickTaskDate.form.matches(':popover-open');
  closeQuickTaskDate();
  if (wasOpen) return;
  const form = document.createElement('form');
  if (!form.showPopover) return editTaskDate(reference.taskRow, reference.area, reference.card, reference.id);
  form.className = 'task-date-popover';
  form.setAttribute('popover', 'auto');
  form.setAttribute('role', 'dialog');
  form.setAttribute('aria-label', 'Change due date');
  form.innerHTML = `<label>Due date<input type="date" name="dueDate" value="${esc(item.dueDate)}" autofocus></label>
    <div class="task-date-actions">
      <button type="submit" class="text-button" value="clear" formnovalidate>Clear date</button>
      <button type="submit" class="primary">Save</button>
    </div>`;
  document.body.append(form);
  quickTaskDate = {form, button};
  button.setAttribute('aria-expanded', 'true');
  form.addEventListener('toggle', event => {
    if (event.newState === 'closed' && quickTaskDate?.form === form) closeQuickTaskDate();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = event.submitter?.value === 'clear' ? '' : form.elements.dueDate.value;
    if (!saveQuickTaskDate(reference, value)) return;
    closeQuickTaskDate();
    render();
    findInlineTaskRow(reference, row)?.querySelector(value ? '[data-task-date-trigger]' : '[data-inline-task-details]')
      ?.focus({preventScroll: true});
  });
  form.showPopover({source: button});
  const bounds = button.getBoundingClientRect();
  const viewport = document.documentElement;
  form.style.left = Math.max(8, Math.min(bounds.left, viewport.clientWidth - form.offsetWidth - 8)) + 'px';
  const below = bounds.bottom + 6;
  const above = bounds.top - form.offsetHeight - 6;
  form.style.top = Math.max(8, below + form.offsetHeight <= viewport.clientHeight - 8 ? below : above) + 'px';
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-task-date-trigger]');
  if (button && !event.defaultPrevented) openQuickTaskDate(button);
});

function taskNotesField(task) {
  return `<label class="task-notes-field">Notes
    <textarea name="taskNotes" rows="3" maxlength="${taskNotesLimit}">${esc(task.notes)}</textarea>
  </label>`;
}

function updateTaskNotes(task, value) {
  const notes = value.trim();
  if (notes) task.notes = notes;
  else delete task.notes;
}

function openTaskNotes(findTask) {
  const task = findTask();
  if (!task || taskNotesDialog.open) return;
  findTaskForNotes = findTask;
  taskNotesDialog.querySelector('[data-task-notes-name]').textContent = task.text;
  taskNotesInput.value = task.notes ?? '';
  taskNotesDialog.showModal();
}

taskNotesInput.addEventListener('input', () => {
  const findTask = findTaskForNotes;
  const task = findTask?.();
  if (!task) return;
  const value = taskNotesInput.value;
  queueInlineEdit(JSON.stringify(['task-notes', task.id]), () => {
    const current = findTask();
    if (!current) return false;
    updateTaskNotes(current, value);
    return true;
  });
});

taskNotesDialog.addEventListener('close', () => {
  findTaskForNotes = undefined;
  saveInlineEdits();
});

function localDateOffset(date, offset) {
  const calendar = new Date(date + 'T12:00:00Z');
  calendar.setUTCDate(calendar.getUTCDate() + offset);
  return calendar.toISOString().slice(0, 10);
}

function shortTaskDate(date) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', timeZone: 'UTC',
    ...(date.slice(0, 4) === day().slice(0, 4) ? {} : {year: 'numeric'}),
  });
}

function taskDueDate(item, today = day()) {
  const due = item.dueDate;
  if (!due) return '';
  const date = shortTaskDate(due);
  const urgency = item.done ? '' : due < today ? 'overdue'
    : due === today ? 'today' : due === localDateOffset(today, 1) ? 'tomorrow' : '';
  const label = {overdue: 'Overdue', today: 'Due today', tomorrow: 'Due tomorrow'}[urgency] ?? `Due ${date}`;
  return `<time class="task-deadline" datetime="${esc(due)}" title="Due ${esc(date)}">
    <span class="task-deadline-label"${urgency ? ` data-urgency="${urgency}"` : ''}>${esc(label)}</span>
    ${urgency === 'overdue' ? `<span class="task-deadline-date">${esc(date)}</span>` : ''}
  </time>`;
}

function moveAreaTask(areaId, cardId, destinationId, itemId, anchorId, edge) {
  const area = portalById(areaId);
  const source = area?.cards.find(card => card.type === 'tasks' && card.id === cardId);
  const destination = area?.cards.find(card => card.type === 'tasks' && card.id === destinationId);
  if (!source || !destination || source === destination) return false;
  const from = portalCardItems(area, source);
  const to = portalCardItems(area, destination);
  const index = from.findIndex(task => task.id === itemId);
  if (index < 0) return false;
  const anchor = edge === 'append' || anchorId === undefined ? -1 : to.findIndex(task => task.id === anchorId);
  const [task] = from.splice(index, 1);
  if (to.some(item => item.id === task.id)) task.id = uid();
  to.splice(anchor < 0 ? to.length : anchor + (edge === 'after' ? 1 : 0), 0, task);
  const today = state.dayHistory?.[day()];
  const oldLogId = taskLogId('area-task', areaId, cardId, itemId);
  const logged = today?.tasks.find(entry => entry.id === oldLogId);
  if (logged) logged.id = taskLogId('area-task', areaId, destinationId, task.id);
  if (actionDone(task, 'area-task', areaId, destinationId)) expandedTaskDetails.add(JSON.stringify(['completed', 'area-task', areaId, destinationId]));
  toast(`Moved to ${destination.title}.`);
  return true;
}

function editTaskDate(type, areaId, cardId, id) {
  const item = collection(type, areaId, cardId)?.find(entry => entry.id === id);
  if (!item) return;
  const routine = type === 'routine';
  const reminder = type === PERSON_TASK_TYPE || areaId === PINBOARD_ROUTE;
  const area = type === 'area-task' && areaId !== DASHBOARD_PORTAL_ID && areaId !== PROFILE_ROUTE ? portalById(areaId) : undefined;
  const destinations = area ? area.cards.filter(card => card.type === 'tasks' && card.id !== cardId) : [];
  const moveField = destinations.length ? `<label>Move to<select name="taskDestination">
    <option value="">Keep in this card</option>
    ${destinations.map(card => {
      const tab = tabForCard(area, card);
      return `<option value="${esc(card.id)}">${esc(tab ? `${portalCardLabel(card)} · ${tab.title}` : portalCardLabel(card))}</option>`;
    }).join('')}
  </select></label>` : '';
  const originalNotes = item.notes ?? '';
  const rotations = routine ? readingRotationOptions() : [];
  const linksField = taskLinksField(item);
  const musicField = musicTaskField(item);
  const scheduleField = actionScheduleField(item, type);
  const deleteAction = `<button type="button" class="text-button task-details-delete" data-delete-edited-task>Delete ${routine ? 'step' : 'task'}</button>`;
  const additional = editorDisclosure('Additional actions', linksField +
    (routine ? routineReadingField(item, rotations) : '') + musicField + moveField);
  const editor = portalEditor(routine ? 'Routine step' : reminder ? 'Edit reminder' : 'Edit task', `
    ${field(routine ? 'Step' : reminder ? 'Reminder' : 'Task', 'taskText', item.text)}
    ${taskNotesField(item)}
    ${scheduleField}
    ${additional}`, fields => {
    const current = collection(type, areaId, cardId)?.find(entry => entry.id === id);
    if (!current) return false;
    const text = fields.taskText.value.trim();
    const destinationId = fields.taskDestination?.value;
    const schedule = readActionSchedule(fields);
    const scheduleError = editor.querySelector('[data-action-schedule-error]');
    scheduleError.textContent = schedule ? '' : 'Choose at least one day for a weekly repeat or enter a valid due date.';
    if (!schedule) {
      scheduleError.closest('details').open = true;
      return false;
    }
    const links = readTaskLinks(editor);
    const rotationValue = fields.readingRotation?.value;
    const previousRotation = current.readingRotation;
    const previousValue = previousRotation ? JSON.stringify([previousRotation.areaId, previousRotation.cardId]) : '';
    const rotation = rotationValue && rotations.flatMap(group => group.rotations).find(option => option.value === rotationValue);
    if (rotationValue && rotationValue !== previousValue && !rotation) return false;
    if (destinationId && !portalById(areaId)?.cards.some(card =>
      card.type === 'tasks' && card.id === destinationId)) return false;
    if (!text || !links) return false;
    if (!updateMusicAttachment(current, fields.taskMusic.value)) {
      editor.querySelector('details:has([name="taskMusic"])').open = true;
      fields.taskMusic.focus();
      return false;
    }
    current.text = text;
    if (fields.taskNotes.value !== originalNotes) updateTaskNotes(current, fields.taskNotes.value);
    if (links.length) current.links = links;
    else delete current.links;
    if (routine && rotationValue !== undefined && rotationValue !== previousValue) {
      if (rotation) current.readingRotation = {areaId: rotation.areaId, cardId: rotation.cardId};
      else delete current.readingRotation;
      delete current.routineReadingPick;
    }
    updateActionSchedule(current, type, areaId, cardId, schedule);
    snapshotTodayTask(current, type, areaId, cardId);
    if (destinationId) moveAreaTask(areaId, cardId, destinationId, id);
  }, 'Save changes', {secondaryAction: usesInlineTaskEdit(type) ? deleteAction : ''});
  const deleteButton = dialog.querySelector('[data-delete-edited-task]');
  deleteButton?.addEventListener('click', event => {
    const items = collection(type, areaId, cardId);
    const index = items?.findIndex(task => task.id === id) ?? -1;
    if (index < 0) return;
    dialog.close();
    removeTaskWithUndo(type, areaId, cardId, id, items, index);
    if (event.detail === 0) document.querySelector('#toast-undo').focus({preventScroll: true});
  });
  bindTaskLinksField(editor);
}

function taskLists(data) {
  const lists = [
    {type: 'priorities', areaId: '', cardId: '', name: 'Other priorities', items: data.priorities},
    {type: 'tasks', areaId: '', cardId: '', name: 'Next actions', items: data.tasks},
    ...personTaskLists(data),
  ];
  for (const [areaId, portal] of [[DASHBOARD_PORTAL_ID, data.dashboard], [PROFILE_ROUTE, data.profile],
    [PINBOARD_ROUTE, data.pinboard], [DAILY_ROUTINES_ID, data.daily], ...data.areas.map(area => [area.id, area])]) {
    if (!portal) continue;
    const daily = areaId === DAILY_ROUTINES_ID;
    for (const card of portal.cards.filter(card => ['tasks', 'routine'].includes(card.type))) {
      lists.push({type: card.type === 'routine' ? 'routine' : 'area-task', areaId, cardId: card.id, cardName: portalCardLabel(card),
        name: daily || areaId === DASHBOARD_PORTAL_ID ? portalCardLabel(card) : areaId === PROFILE_ROUTE ? 'Profile' :
          areaId === PINBOARD_ROUTE ? 'Pinboard' : portal.name,
        href: daily ? dailyRoutineURL(card.id) : [DASHBOARD_PORTAL_ID, PROFILE_ROUTE, PINBOARD_ROUTE].includes(areaId)
          ? areaId : portalTabURL(areaId, tabForCard(portal, card)?.id),
        routineSourceAreaId: card.routineSourceAreaId,
        items: portalCardItems(portal, card)});
    }
  }
  return lists;
}

function renderUpcomingTaskGroups(taskScope, today, days, hideFocused, routines, now) {
  const tomorrow = localDateOffset(today, 1);
  const end = localDateOffset(today, days);
  const due = [];
  const later = [];
  const lists = taskLists(state);
  const priorities = hideFocused ? todayPlan(today)?.priorities ?? [] : [];
  const focused = new Map(priorities.flatMap(priority => {
    const linked = resolveTodayTask(priority.source, lists);
    return linked ? [[linked.task, priority.source.occurrence ?? actionDate(linked.list.type, linked.list.areaId, linked.list.cardId, now)]] : [];
  }));
  const [area, card, type] = taskScope;
  const selected = lists.filter(list => (list.type === 'routine') === routines &&
    (!area || list.areaId === area || (!card && (list.routineSourceAreaId === area ||
      (list.type === PERSON_TASK_TYPE && list.href === area)))) &&
    (!card || (list.cardId === card && list.type === type)));
  const upcoming = selected.flatMap(list => list.items.flatMap(item => {
    const date = nextActionDate(item, list.type, list.areaId, list.cardId, today);
    const repeats = actionRepeat(item, list.type) !== 'once';
    if (!date || date > end || (focused.has(item) && (!repeats || focused.get(item) === date))) return [];
    return [{item, list, date, repeats}];
  }));
  upcoming.sort((a, b) => a.date.localeCompare(b.date));
  for (const {item, list, date, repeats} of upcoming) {
    const {type, areaId, cardId, name, href} = list;
    const rows = date <= tomorrow ? due : later;
    const available = !repeats || date === actionDate(type, areaId, cardId, now);
    rows.push(`<li class="upcoming-task" ${taskRowAttributes(type, areaId, cardId, item.id)} data-inline-task-row>
      <input type="checkbox" aria-label="Complete ${esc(item.text)}" data-toggle="${type}"
        data-area="${esc(areaId)}" data-card="${esc(cardId)}" data-id="${esc(item.id)}"${repeats ? ` data-action-date="${date}"` : ''}${available ? '' : ' disabled title="Scheduled for another day"'}>
      <div class="task-row-copy">
        ${taskRowText(item, true, type)}
        ${type === 'routine' && available ? routineReadingMarkup(item, areaId, cardId, date) : ''}
        <div class="task-row-meta">
          ${href ? `<a href="${esc(href)}">${esc(name)}</a>` : `<span>${esc(name)}</span>`}
          ${available ? todayTaskAction(item, type, areaId, cardId) : ''}
          ${musicTaskButton(item)}
        </div>
      </div>
      <div class="upcoming-task-actions">
        ${taskDueDate({dueDate: date}, today)}
        ${taskRowDetailsButton(item.text, type)}
      </div>
    </li>`);
  }
  return {due, later};
}
