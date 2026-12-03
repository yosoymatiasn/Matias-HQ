import { comparisonRenderers } from '../compat/rendering-mode';
import { cacheActionRowProjection } from './action-row.js';
import { day, queueInlineEdit, save, state } from './app.js';
import { uid } from '../domain/id';
import {
  dailyEntry,
  dailyHistoryDialog,
  deleteHistoryInput,
  historyDate,
  refreshHistoryInputs,
  renderDailyHistory,
  renderHistoryLog,
  runHistoryAction,
  updateHistoryDayMarker,
  writeHistoryInput,
} from './daily-history.js';
import {
  historyViewProjections,
  historyViewSnapshot,
  setHistoryViewSnapshot,
} from './history-view.js';
export // Dated log commands share the retained inline queue, v1 records and undo transaction.
function historyLogProjection(editingNote = false, noteURL = '', checkInSetup = false) {
  const entry = state.dayHistory?.[historyDate];
  return {
    editingNote,
    checkInSetup,
    noteURL: noteURL || '',
    note: entry?.note ?? '',
    inputsVersion: 0,
    inputs: state.dailyInputs.map(({ id, name, unit, type, hidden }) => ({
      id,
      name,
      unit,
      type,
      hidden,
      value: Object.hasOwn(entry?.inputs ?? {}, id) ? entry.inputs[id] : undefined,
    })),
  };
}
export function updateHistoryLogValue(date, field, value) {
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
                      value,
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
export function setHistoryInputVisibility(id, visible) {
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
}
export function addHistoryInput({ name, type, unit }) {
  const id = uid();
  state.dailyInputs.push({
    id,
    name: name.trim(),
    type,
    unit: type === 'number' ? unit.trim() : '',
  });
  save();
  renderDailyHistory();
  dailyHistoryDialog
    .querySelector(
      `[data-history-input="${id}"], [data-history-choice="${id}"][data-history-value="yes"]`,
    )
    ?.focus();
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
      if (!metric || metric.hidden || metric.type !== 'check') return false;
      chooseHistoryInput(target.date, action.id, action.value);
      return true;
    case 'visibility':
      if (!metric || target.date !== day()) return false;
      setHistoryInputVisibility(action.id, action.visible);
      return true;
    case 'mode':
      runHistoryAction({
        historyNoteMode: action.editing ? 'edit' : 'read',
      });
      return true;
    case 'add':
      if (
        target.date !== day() ||
        !action.name.trim() ||
        action.name.length > 250 ||
        action.unit.length > 500 ||
        !['number', 'check'].includes(action.type)
      )
        return false;
      addHistoryInput(action);
      return true;
  }
  return false;
}
export async function removeHistoryLogInput(target, id) {
  if (!historyLogCurrent(target) || target.date !== day()) return false;
  const metric = state.dailyInputs.find((input) => input.id === id);
  const removed = await deleteHistoryInput(
    id,
    () => historyLogCurrent(target) && state.dailyInputs.includes(metric),
  );
  if (removed && historyLogCurrent(target))
    dailyHistoryDialog.querySelector('.history-manage > summary')?.focus({
      preventScroll: true,
    });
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
    },
    data.log.inputs,
    data.date === data.today,
    data.log.editingNote,
    data.log.noteURL,
    data.log.checkInSetup,
  );
}
