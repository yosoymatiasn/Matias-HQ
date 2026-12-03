import { validCardGridSlots } from './card-layout.js';
import { taskLogId } from './daily-history.js';
import { commonPortalCardTypes, portalCardTints, validPortalCards } from './portal-cards.js';
import { validTaskItem } from './task-dates.js';
export const PINBOARD_ROUTE = '#pinboard';
export const legacyPinboardTask = 'pinboard-task';
export function validPinboard(board) {
  if (board === undefined) return true;
  if (!board) return false;
  if (!Array.isArray(board)) {
    return (
      Array.isArray(board.cards) &&
      validPortalCards(board.cards, true) &&
      validCardGridSlots(board.slots) &&
      board.cards.every((card) => commonPortalCardTypes.includes(card.type))
    );
  }
  // Early backups stored canvas pieces. Validate their content before converting it.
  return (
    board.every((piece) => {
      if (
        !piece ||
        typeof piece.id !== 'string' ||
        !piece.id ||
        typeof piece.text !== 'string' ||
        !Number.isSafeInteger(piece.x) ||
        !Number.isSafeInteger(piece.y)
      )
        return false;
      if (piece.kind === 'note')
        return Boolean(piece.text.trim()) && Object.hasOwn(portalCardTints, piece.tint);
      if (piece.kind === 'reminder') return typeof piece.done === 'boolean' && validTaskItem(piece);
      return (
        piece.kind === 'photo' &&
        typeof piece.image === 'string' &&
        /^data:image\/jpeg;base64,[a-z0-9+/]+=*$/i.test(piece.image)
      );
    }) && new Set(board.map((piece) => piece.id)).size === board.length
  );
}
export function initializePinboardCards(data) {
  const existing = data.pinboard;
  if (existing && !Array.isArray(existing)) return false;
  const cards = [];
  const reminders = {
    id: 'pinboard-reminders',
    type: 'tasks',
    title: 'Reminders',
    items: [],
  };
  const photos = {
    id: 'pinboard-photos',
    type: 'photos',
    title: 'Photos',
    items: [],
  };
  for (const piece of [...(existing ?? [])].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (piece.kind === 'note') {
      cards.push({
        id: 'pinboard-note-' + piece.id,
        type: 'notes',
        title: 'Note',
        items: [],
        note: piece.text,
        tint: piece.tint,
      });
    } else if (piece.kind === 'reminder') {
      if (!reminders.items.length) cards.push(reminders);
      const { kind, x, y, ...task } = piece;
      reminders.items.push(task);
    } else {
      if (!photos.items.length) cards.push(photos);
      photos.items.push({
        id: piece.id,
        title: piece.text,
        detail: '',
        image: piece.image,
        url: '',
      });
    }
  }
  const completedIds = new Map(
    reminders.items.map(({ id }) => [
      taskLogId(legacyPinboardTask, PINBOARD_ROUTE, '', id),
      taskLogId('area-task', PINBOARD_ROUTE, reminders.id, id),
    ]),
  );
  for (const entry of Object.values(data.dayHistory ?? {})) {
    for (const priority of entry.plan?.priorities ?? []) {
      const source = priority.source;
      if (source?.type === legacyPinboardTask && source.area === PINBOARD_ROUTE) {
        source.type = 'area-task';
        source.card = reminders.id;
      }
    }
    for (const task of entry.tasks) {
      if (completedIds.has(task.id)) task.id = completedIds.get(task.id);
    }
  }
  data.pinboard = {
    cards,
  };
  return true;
}
let initialized = false;
export function initializePinboardModule() {
  if (initialized) return;
  initialized = true;
}
