import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { day, queueInlineEdit, save, state } from './app.js';
import { checkInAnswer, checkInNote, isCheckInCard, nextCheckInAnswer } from '../domain/check-ins';
import { hqCardOwners } from '../persistence/media-validation';
import {
  dailyEntry,
  dailyHistoryDialog,
  deleteHistoryInput,
  historyDate,
  openHistoryCheckRows,
  refreshHistoryInputs,
  renderHistoryLog,
  runHistoryAction,
  updateHistoryDayMarker,
  writeHistoryInput,
  writeCheckInNote,
} from './daily-history.js';
import {
  historyViewProjections,
  historyViewSnapshot,
  setHistoryViewSnapshot,
} from './history-view.js';
function standaloneCheckInIds() {
  const ids = new Set();
  for (const owner of hqCardOwners(state))
    for (const card of owner.cards ?? [])
      if (isCheckInCard(card) && card.checkInIds.length === 1) ids.add(card.checkInIds[0]);
  return ids;
}
export function legacyHistoryInputs(inputs = state.dailyInputs) {
  const ids = standaloneCheckInIds();
  return inputs.filter(({ id, type }) => type === 'number' || !ids.has(id));
}
// Dated log commands share the retained inline queue, v1 records and undo transaction.
export function historyLogProjection(editingNote = false, noteURL = '', showUnlogged = false) {
  const entry = state.dayHistory?.[historyDate];
  const ids = standaloneCheckInIds();
  return {
    editingNote,
    showUnlogged,
    noteURL: noteURL || '',
    note: entry?.note ?? '',
    inputsVersion: 0,
    inputs: state.dailyInputs.map(({ id, name, unit, type, hidden }) => ({
      id,
      name,
      unit,
      type,
      hidden,
      legacy: type === 'number' || !ids.has(id),
      value: Object.hasOwn(entry?.inputs ?? {}, id) ? entry.inputs[id] : undefined,
      note: checkInNote(state.dayHistory, historyDate, id),
    })),
  };
}
export function updateHistoryLogValue(date, field, value, property = 'value') {
  if (!historyViewSnapshot || historyViewSnapshot.date !== date) return;
  const log = historyViewSnapshot.log;
  setHistoryViewSnapshot(
    cacheActionRowProjection(historyViewProjections, 'view', {
      ...historyViewSnapshot,
      log:
        field === null
          ? {
              ...log,
              note: value ?? '',
            }
          : {
              ...log,
              inputs: log.inputs.map((input) =>
                input.id === field
                  ? {
                      ...input,
                      [property]: value,
                    }
                  : input,
              ),
            },
    }),
  );
}
export function refreshHistoryLogProjection() {
  if (!historyViewSnapshot || historyViewSnapshot.date !== historyDate) return;
  const log = historyViewSnapshot.log;
  setHistoryViewSnapshot(
    cacheActionRowProjection(historyViewProjections, 'view', {
      ...historyViewSnapshot,
      openChecks: openHistoryCheckRows(),
      log: {
        ...log,
        inputs: historyLogProjection().inputs,
        inputsVersion: log.inputsVersion + 1,
      },
    }),
  );
  window.hqBridge?.updateHistoryView(historyViewSnapshot);
}
export function queueHistoryNote(date, value) {
  const restoreId = state.restoreId;
  queueInlineEdit(`history-note:${date}`, () => {
    if (state.restoreId !== restoreId) return false;
    if (value.trim()) dailyEntry(date).note = value;
    else if (state.dayHistory?.[date]) delete state.dayHistory[date].note;
    return true;
  });
  updateHistoryLogValue(date, null, value);
  updateHistoryDayMarker(date);
}
export function queueHistoryNumber(date, id, value) {
  if (value !== undefined && !Number.isFinite(value)) return;
  const restoreId = state.restoreId;
  queueInlineEdit(JSON.stringify(['history-input', date, id]), () => {
    if (
      state.restoreId !== restoreId ||
      !state.dailyInputs.some((input) => input.id === id && input.type === 'number')
    )
      return false;
    writeHistoryInput(date, id, value);
    return true;
  });
  updateHistoryLogValue(date, id, value);
  updateHistoryDayMarker(date);
}
export function chooseHistoryInput(date, id, value) {
  writeHistoryInput(date, id, value);
  save();
  updateHistoryLogValue(date, id, value);
  updateHistoryDayMarker(date);
}
export function respondToCheckIn(date, action) {
  const metric = state.dailyInputs.find((input) => input.id === action.id);
  if (date > day() || !metric || metric.hidden || metric.type !== 'check') return false;
  if (action.kind === 'choice') {
    if (action.value !== undefined && typeof action.value !== 'boolean') return false;
    chooseHistoryInput(date, action.id, action.value);
    return true;
  }
  const { id, value } = action;
  if (typeof value !== 'string' || value.length > 2000) return false;
  const restoreId = state.restoreId;
  queueInlineEdit(JSON.stringify(['check-in-note', date, id]), () => {
    if (
      state.restoreId !== restoreId ||
      !state.dailyInputs.some((input) => input.id === id && input.type === 'check')
    )
      return false;
    writeCheckInNote(date, id, value.trim() ? value : undefined);
    return true;
  });
  updateHistoryLogValue(date, id, value, 'note');
  updateHistoryDayMarker(date);
  return true;
}
/** @type {import('../state/contracts').HqBridge['checkInCardAction']} */
export function checkInCardAction(source, target, action) {
  const card = window.hqBridge?.getCheckInCard(source);
  if (
    target.restoreId !== state.restoreId ||
    (action.kind === 'checkInNote' && target.date !== card?.date) ||
    !card?.rows.some(
      ({ id, recent }) => id === action.id && recent.some(({ date }) => date === target.date),
    )
  )
    return false;
  return respondToCheckIn(
    target.date,
    action.kind === 'cycle'
      ? {
          kind: 'choice',
          id: action.id,
          value: nextCheckInAnswer(checkInAnswer(state.dayHistory, target.date, action.id)),
        }
      : action,
  );
}
export function setHistoryInputVisibility(id, visible) {
  if (!legacyHistoryInputs().some((input) => input.id === id)) return false;
  state.dailyInputs = state.dailyInputs.map((metric) =>
    metric.id === id
      ? {
          ...metric,
          hidden: !visible,
        }
      : metric,
  );
  save();
  refreshHistoryInputs();
  return true;
}
export function historyLogCurrent(target) {
  return (
    dailyHistoryDialog.open && target.date === historyDate && target.restoreId === state.restoreId
  );
}
/** @type {typeof import('../compat/runtime-contracts').historyLogAction} */
export function historyLogAction(target, action) {
  if (!historyLogCurrent(target)) return false;
  const metric = 'id' in action ? state.dailyInputs.find((input) => input.id === action.id) : null;
  switch (action.kind) {
    case 'note':
      queueHistoryNote(target.date, action.value);
      return true;
    case 'number':
      if (
        !metric ||
        metric.hidden ||
        metric.type !== 'number' ||
        (action.value !== undefined && !Number.isFinite(action.value))
      )
        return false;
      queueHistoryNumber(target.date, action.id, action.value);
      return true;
    case 'choice':
    case 'checkInNote':
      return respondToCheckIn(target.date, action);
    case 'visibility':
      if (!metric || target.date !== day()) return false;
      return setHistoryInputVisibility(action.id, action.visible);
    case 'mode':
      runHistoryAction({
        historyNoteMode: action.editing ? 'edit' : 'read',
      });
      return true;
  }
  return false;
}
export async function removeHistoryLogInput(target, id) {
  if (!historyLogCurrent(target) || target.date !== day()) return false;
  const metric = legacyHistoryInputs().find((input) => input.id === id);
  if (!metric) return false;
  const removed = await deleteHistoryInput(
    id,
    () => historyLogCurrent(target) && legacyHistoryInputs().includes(metric),
  );
  if (removed && historyLogCurrent(target))
    (
      dailyHistoryDialog.querySelector('.history-manage > summary') ??
      dailyHistoryDialog.querySelector('#history-check-ins-title')
    )?.focus({ preventScroll: true });
  return removed;
}
/** @type {typeof import('../compat/runtime-contracts').restoreHistoryLog} */
export function restoreHistoryLog(host, data) {
  if (!comparisonRenderers) return;
  const inputs = Object.fromEntries(
    data.log.inputs
      .filter((input) => input.value !== undefined)
      .map((input) => [input.id, input.value]),
  );
  host.innerHTML = renderHistoryLog(
    {
      note: data.log.note,
      inputs,
      checkInNotes: Object.fromEntries(data.log.inputs.map(({ id, note }) => [id, note])),
    },
    data.log.inputs,
    data.date === data.today,
    data.log.editingNote,
    data.log.noteURL,
    data.log.showUnlogged,
  );
}
