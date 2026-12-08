import { comparisonRenderers } from '../compat/rendering-mode';
import { completionPriority, completionTarget } from './action-completion.js';
import { cacheActionRowProjection } from './action-row.js';
import { actionDate, actionOccurs, actionRepeat } from './action-schedule.js';
import { actionTextSource } from './action-text.js';
import { dialog, save } from './app.js';
import { render } from './page-render.js';
import { safePortalLink } from '../domain/obsidian-references';
import { portalEditor } from './portal-cards.js';
import { recurrenceLabel } from '../domain/recurrence';
import { routineReadingView } from './spanish-reading.js';
import {
  editTaskDate,
  taskDueDateView,
  updateTaskNotes,
  usesInlineTaskEdit,
} from './task-dates.js';
import {
  editStandalonePriority,
  focusPriorityMarkup,
  priorityStatus,
  resolveTodayTask,
  setTodayPriority,
} from './today-plan.js';
/** @type {typeof import('../compat/runtime-contracts').focusRowSnapshots} */
export let focusRowSnapshots;
/** @type {typeof import('../compat/runtime-contracts').focusTarget} */
export function focusTarget(id) {
  return completionTarget({
    dataset: {
      todayPriority: id,
    },
  });
}
/** @type {typeof import('../compat/runtime-contracts').readFocusRow} */
export function readFocusRow(target) {
  const priority = completionPriority(target);
  if (!priority) return null;
  const linked = resolveTodayTask(priority.source);
  const item = linked?.task ?? priority;
  const list = linked?.list;
  const source =
    list &&
    actionTextSource({
      dataset: {
        taskRow: list.type,
        area: list.areaId,
        card: list.cardId,
        id: item.id,
      },
    });
  const inline = usesInlineTaskEdit(list?.type);
  const occurrence =
    list && (priority.source?.occurrence ?? actionDate(list.type, list.areaId, list.cardId));
  const repeat = list && actionRepeat(item, list.type);
  const timing = !list
    ? null
    : repeat === 'once'
      ? taskDueDateView(item, target.day)
      : list.type === 'routine' && !item.schedule
        ? null
        : {
            kind: 'repeat',
            label: recurrenceLabel(
              item.schedule ?? {
                repeat,
              },
            ),
          };
  return cacheActionRowProjection(focusRowSnapshots, JSON.stringify(target), {
    source: source ?? undefined,
    text: item.text,
    notes: item.notes ?? '',
    inline,
    links: (item.links ?? []).map(({ name, url }) => ({
      name,
      url,
    })),
    buttons: {
      kind: 'focus',
      priority: target,
      details: inline ? source : undefined,
    },
    timing,
    occurrence,
    reading: list?.type === 'routine' ? routineReadingView(item, occurrence) : null,
    hasMusic: Boolean(item.spotify),
    linked: Boolean(linked),
    href: list?.href,
    name: list?.name,
    missing: Boolean(priority.source && !linked),
    unavailable: Boolean(list && !actionOccurs(item, list.type, occurrence)),
    cue: priority.cue,
    short: priority.short,
    shortDone: Boolean(priority.shortDone),
    status: priorityStatus(priority, linked),
  });
}
/** @type {typeof import('../compat/runtime-contracts').runFocusRow} */
export function runFocusRow(target, command) {
  const priority = completionPriority(target);
  if (!priority || dialog.open) return false;
  if (command === 'short') {
    if (!priority.short || priorityStatus(priority, resolveTodayTask(priority.source)) === 'done')
      return false;
    if (!setTodayPriority(priority.id, false, true)) return false;
    save();
    render();
    return true;
  }
  if (command === 'edit') {
    const linked = resolveTodayTask(priority.source);
    if (linked)
      editTaskDate(linked.list.type, linked.list.areaId, linked.list.cardId, linked.task.id);
    else editStandalonePriority(priority.id);
    return true;
  }
  return false;
}
/** @type {typeof import('../compat/runtime-contracts').restoreFocusRow} */
export function restoreFocusRow(host, target) {
  if (!comparisonRenderers) return;
  const priority = completionPriority(target);
  if (!priority) {
    host.replaceChildren();
    return;
  }
  const template = document.createElement('template');
  template.innerHTML = focusPriorityMarkup(priority);
  const original = template.content.firstElementChild;
  host.className = original.className;
  host.replaceChildren(...original.childNodes);
}
export function focusEditorOpening(id) {
  const target = focusTarget(id);
  const priority = target && completionPriority(target);
  if (!priority || resolveTodayTask(priority.source)) return null;
  return cacheActionRowProjection(new Map(), id, {
    target,
    initial: {
      text: priority.text,
      notes: priority.notes ?? '',
      links: (priority.links ?? []).map(({ name, url }) => ({
        name,
        url,
      })),
    },
  });
}
export function commitFocusEditor(opening, draft) {
  const current = completionPriority(opening.target);
  if (!current || resolveTodayTask(current.source))
    return {
      ok: false,
      field: 'source',
    };
  const text = draft.text.trim();
  if (!text)
    return {
      ok: false,
      field: 'text',
    };
  const links = [];
  for (const [linkIndex, raw] of draft.links.entries()) {
    const name = raw.name.trim(),
      url = raw.url.trim();
    if (!name && !url) continue;
    if (!name || !safePortalLink(url))
      return {
        ok: false,
        field: 'links',
        linkIndex,
      };
    links.push({
      name,
      url,
    });
  }
  current.text = text;
  if (links.length) current.links = links;
  else delete current.links;
  if (draft.notes !== opening.initial.notes) updateTaskNotes(current, draft.notes);
  return {
    ok: true,
  };
}
/** @type {typeof import('../compat/runtime-contracts').createFocusEditorSession} */
export function createFocusEditorSession(id, renderer) {
  const opening = focusEditorOpening(id);
  if (!opening) return null;
  let submit;
  const fields = portalEditor('Edit task', '', () => submit?.() ?? false);
  let active = true;
  const session = {
    opening,
    commit(draft) {
      return active && dialog.open
        ? commitFocusEditor(opening, draft)
        : {
            ok: false,
            field: 'source',
          };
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
  submit = renderer.mount(fields, session);
  fields.querySelector('[name="taskText"]')?.focus();
  return session;
}
let initialized = false;
export function initializeFocusControlsModule() {
  if (initialized) return;
  initialized = true;
  focusRowSnapshots = new Map();
}
