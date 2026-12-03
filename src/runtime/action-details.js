import { actionRepeat, updateActionSchedule, validActionSchedule } from './action-schedule.js';
import { actionTextItem, actionTextSource } from './action-text.js';
import { dialog } from './app.js';
import { setMusicAlbumFinished, spotifyLink, updateMusicAttachment } from './music.js';
import { safePortalLink } from './obsidian-references.js';
import { PERSON_TASK_TYPE } from './people.js';
import { PINBOARD_ROUTE } from './pinboard.js';
import {
  DASHBOARD_PORTAL_ID,
  PROFILE_ROUTE,
  portalById,
  portalCardLabel,
  portalEditor,
} from './portal-cards.js';
import { tabForCard } from './portal-tabs.js';
import { readRecurrenceFields, recurrenceLabel, validCalendarDate } from './recurrence.js';
import { readingRotationOptions } from './spanish-reading.js';
import { moveAreaTask, removeTaskWithUndo, shortTaskDate, updateTaskNotes } from './task-dates.js';
import { snapshotTodayTask } from './today-plan.js';
export // Shared action-edit transaction. Renderers supply drafts; this module owns source writes.
function actionDetailsOpening(type, areaId, cardId, id) {
  const source = actionTextSource({
    dataset: {
      taskRow: type,
      area: areaId,
      card: cardId,
      id,
    },
  });
  const item = source && actionTextItem(source);
  if (!item) return null;
  const routine = type === 'routine';
  const reminder = type === PERSON_TASK_TYPE || areaId === PINBOARD_ROUTE;
  const area =
    type === 'area-task' && areaId !== DASHBOARD_PORTAL_ID && areaId !== PROFILE_ROUTE
      ? portalById(areaId)
      : undefined;
  const rotations = routine ? readingRotationOptions() : [];
  const repeat = actionRepeat(item, type);
  const schedule = item.schedule ?? {
    repeat,
  };
  const opening = {
    source,
    title: routine ? 'Routine step' : reminder ? 'Edit reminder' : 'Edit task',
    noun: routine ? 'Step' : reminder ? 'Reminder' : 'Task',
    initial: {
      text: item.text,
      notes: item.notes ?? '',
      schedule,
      dueDate: item.dueDate ?? '',
      music: spotifyLink(item.spotify),
      albumFinished: item.spotify?.startsWith('spotify:album:')
        ? Boolean(item.spotifyProgress?.finished)
        : undefined,
      links: item.links ?? [],
      readingRotation:
        routine && (rotations.length || item.readingRotation)
          ? item.readingRotation
            ? JSON.stringify([item.readingRotation.areaId, item.readingRotation.cardId])
            : ''
          : undefined,
      destinationId: '',
    },
    originalSpotify: item.spotify,
    scheduleSummary:
      repeat !== 'once'
        ? recurrenceLabel(schedule)
        : item.dueDate
          ? 'Due ' + shortTaskDate(item.dueDate)
          : routine
            ? 'One time'
            : '',
    musicSummary: item.spotify?.startsWith('spotify:album:')
      ? 'Spotify album attached'
      : item.spotify
        ? 'Spotify track attached'
        : 'Add Spotify link',
    destinations: (area?.cards ?? [])
      .filter((card) => card.type === 'tasks' && card.id !== cardId)
      .map((card) => {
        const tab = tabForCard(area, card);
        return {
          value: card.id,
          label: tab ? `${portalCardLabel(card)} · ${tab.title}` : portalCardLabel(card),
        };
      }),
    rotations,
  };
  // Copy before freezing: projections must never freeze live workspace collections.
  const freeze = (value) => {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  return freeze(structuredClone(opening));
}
export function commitActionDetails(opening, draft) {
  const current = actionTextItem(opening.source);
  if (!current)
    return {
      ok: false,
      field: 'source',
    };
  const { type, areaId, cardId, itemId: id } = opening.source;
  const text = draft.text.trim();
  if (!validActionSchedule(draft.schedule) || (draft.dueDate && !validCalendarDate(draft.dueDate)))
    return {
      ok: false,
      field: 'schedule',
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
  const previousRotation = current.readingRotation;
  const previousValue = previousRotation
    ? JSON.stringify([previousRotation.areaId, previousRotation.cardId])
    : '';
  const rotationValue = draft.readingRotation;
  const rotation =
    rotationValue &&
    opening.rotations
      .flatMap((group) => group.rotations)
      .find((option) => option.value === rotationValue);
  if (rotationValue && rotationValue !== previousValue && !rotation)
    return {
      ok: false,
      field: 'rotation',
    };
  if (
    draft.destinationId &&
    !portalById(areaId)?.cards.some(
      (card) => card.type === 'tasks' && card.id === draft.destinationId,
    )
  )
    return {
      ok: false,
      field: 'destination',
    };
  if (!text)
    return {
      ok: false,
      field: 'text',
    };
  if (!updateMusicAttachment(current, draft.music))
    return {
      ok: false,
      field: 'music',
    };
  if (
    draft.albumFinished !== undefined &&
    current.spotify === opening.originalSpotify &&
    draft.albumFinished !== opening.initial.albumFinished
  )
    setMusicAlbumFinished(current, draft.albumFinished);
  current.text = text;
  if (draft.notes !== opening.initial.notes) updateTaskNotes(current, draft.notes);
  if (links.length) current.links = links;
  else delete current.links;
  if (type === 'routine' && rotationValue !== undefined && rotationValue !== previousValue) {
    if (rotation)
      current.readingRotation = {
        areaId: rotation.areaId,
        cardId: rotation.cardId,
      };
    else delete current.readingRotation;
    delete current.routineReadingPick;
  }
  updateActionSchedule(current, type, areaId, cardId, {
    schedule: structuredClone(draft.schedule),
    dueDate: draft.dueDate,
  });
  snapshotTodayTask(current, type, areaId, cardId);
  if (draft.destinationId) moveAreaTask(areaId, cardId, draft.destinationId, id);
  return {
    ok: true,
  };
}
export function nativeActionDetailsDraft(fields, links) {
  return {
    text: fields.taskText.value,
    notes: fields.taskNotes.value,
    schedule: readRecurrenceFields(fields),
    dueDate: fields.dueDate.value,
    music: fields.taskMusic.value,
    albumFinished: fields.albumFinished?.checked,
    links,
    readingRotation: fields.readingRotation?.value,
    destinationId: fields.taskDestination?.value ?? '',
  };
}
/** @type {typeof import('../compat/runtime-contracts').createActionDetailsSession} */
export function createActionDetailsSession(type, areaId, cardId, id, renderer) {
  const opening = actionDetailsOpening(type, areaId, cardId, id);
  if (!opening) return null;
  let submit;
  const fields = portalEditor(opening.title, '', () => submit?.() ?? false);
  let active = true;
  const session = {
    opening,
    commit(draft) {
      return active && dialog.open
        ? commitActionDetails(opening, draft)
        : {
            ok: false,
            field: 'source',
          };
    },
    remove(keyboard) {
      if (!active || !dialog.open || !actionTextItem(opening.source)) return;
      active = false;
      dialog.close('deleted');
      if (removeTaskWithUndo(type, areaId, cardId, id) && keyboard)
        document.querySelector('#toast-undo').focus({
          preventScroll: true,
        });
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
  fields.querySelector('[name="taskText"]')?.focus();
  return session;
}
let initialized = false;
export function initializeActionDetailsModule() {
  if (initialized) return;
  initialized = true;
}
