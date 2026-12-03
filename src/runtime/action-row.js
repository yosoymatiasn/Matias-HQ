import { comparisonRenderers } from '../compat/rendering-mode';
import { completionPriority } from './action-completion.js';
import { actionDate, actionDone, actionOccurs, actionRepeat } from './action-schedule.js';
import { actionTextItem, actionTextSource } from './action-text.js';
import { row } from './task-view.js';
import {
  musicTaskBookmark,
  musicTaskButtonState,
  musicTaskElapsed,
  musicTaskProgressLabel,
} from './music.js';
import { recurrenceLabel } from './recurrence.js';
import { routineReadingView } from './spanish-reading.js';
import { taskDueDateView, usesInlineTaskEdit } from './task-dates.js';
/** @type {typeof import('../compat/runtime-contracts').actionRowSnapshots} */
export let actionRowSnapshots;
/** @type {typeof import('../compat/runtime-contracts').actionMusicSnapshots} */
export let actionMusicSnapshots;
export let actionMusicVersion;
/** @type {typeof import('../compat/runtime-contracts').invalidateActionMusic} */
export function invalidateActionMusic() {
  actionMusicVersion++;
}
/** @type {typeof import('../compat/runtime-contracts').actionRowTarget} */
export function actionRowTarget(host) {
  if (host.dataset.actionRowView === undefined) return null;
  const source = actionTextSource(host);
  if (!source) return null;
  const upcoming = JSON.parse(host.dataset.actionRowView);
  return Object.freeze({
    source,
    upcoming: upcoming ? Object.freeze(upcoming) : undefined,
  });
}
export function cacheActionRowProjection(cache, key, next) {
  const serialized = JSON.stringify(next);
  const previous = cache.get(key);
  if (previous?.serialized === serialized) return previous.value;
  const freeze = (value) => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  const value = freeze(next);
  cache.set(key, {
    serialized,
    value,
  });
  return value;
}
/** @type {typeof import('../compat/runtime-contracts').readActionRow} */
export function readActionRow(target) {
  const item = actionTextItem(target.source);
  if (!item) return null;
  const { type, areaId: area, cardId: card } = target.source;
  const upcoming = target.upcoming;
  const today = actionDate(type, area, card, upcoming?.now ? new Date(upcoming.now) : undefined);
  const occurrence = upcoming?.date ?? today;
  const repeats = actionRepeat(item, type) !== 'once';
  const available =
    upcoming && repeats ? occurrence === today : actionOccurs(item, type, occurrence);
  const inline = Boolean(upcoming || usesInlineTaskEdit(type));
  const displayToday =
    type === 'routine' && repeats && occurrence === today ? today : upcoming?.today;
  const timing = upcoming
    ? taskDueDateView(
        {
          dueDate: occurrence,
        },
        displayToday,
      )
    : repeats
      ? type === 'routine' && !item.schedule
        ? null
        : {
            kind: 'repeat',
            label: recurrenceLabel(
              item.schedule ?? {
                repeat: actionRepeat(item, type),
              },
            ),
          }
      : taskDueDateView(item);
  return cacheActionRowProjection(actionRowSnapshots, JSON.stringify(target), {
    done: actionDone(item, type, area, card, occurrence),
    text: item.text,
    notes: item.notes ?? '',
    inline,
    occurrence,
    completion:
      upcoming && !available
        ? null
        : {
            kind: 'task',
            source: target.source,
            occurrence: repeats ? occurrence : undefined,
            inputId: upcoming ? undefined : 'c-' + item.id,
          },
    buttons: {
      kind: 'source',
      source: target.source,
      allowFocus: !upcoming || available,
    },
    links: (item.links ?? []).map(({ name, url }) => ({
      name,
      url,
    })),
    timing,
    dateButton: Boolean(!upcoming && inline && item.dueDate && !repeats),
    reading:
      type === 'routine' && (!upcoming || available) ? routineReadingView(item, occurrence) : null,
    hasMusic: Boolean(item.spotify),
  });
}
/** @type {typeof import('../compat/runtime-contracts').readActionMusic} */
export function readActionMusic(source) {
  const item = source.kind === 'focus' ? completionPriority(source) : actionTextItem(source);
  if (!item?.spotify) return null;
  const key = JSON.stringify(source);
  const previous = actionMusicSnapshots.get(key);
  // Playback time advances between reads; sample once per publication, not per React read.
  if (previous?.version === actionMusicVersion) return previous.value;
  const button = musicTaskButtonState(item),
    bookmark = musicTaskBookmark(item);
  const value = cacheActionRowProjection(actionMusicSnapshots, key, {
    reference: item.spotify,
    taskText: item.text,
    text: button.text,
    label: button.label,
    playing: Boolean(button.playing),
    progress: bookmark
      ? {
          label: musicTaskProgressLabel(item, bookmark),
          duration: bookmark.duration ?? 1,
          position: bookmark.position ?? 0,
          finished: Boolean(bookmark.finished),
          elapsed: musicTaskElapsed(bookmark),
        }
      : null,
  });
  actionMusicSnapshots.get(key).version = actionMusicVersion;
  return value;
}
/** @type {typeof import('../compat/runtime-contracts').restoreActionRow} */
export function restoreActionRow(host, target) {
  if (!comparisonRenderers) return;
  const item = actionTextItem(target.source);
  if (!item) {
    host.replaceChildren();
    return;
  }
  const { type, areaId: area, cardId: card } = target.source;
  const upcoming = target.upcoming && {
    ...target.upcoming,
    now: target.upcoming.now ? new Date(target.upcoming.now) : undefined,
  };
  const done = actionDone(item, type, area, card, upcoming?.date);
  const template = document.createElement('template');
  template.innerHTML = row(item, done, type, area, card, upcoming);
  const original = template.content.firstElementChild;
  host.className = original.className;
  host.replaceChildren(...original.childNodes);
}
let initialized = false;
export function initializeActionRowModule() {
  if (initialized) return;
  initialized = true;
  actionRowSnapshots = new Map();
  actionMusicSnapshots = new Map();
  actionMusicVersion = 0;
}
