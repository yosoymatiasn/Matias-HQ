// Temporary adapter: text editing shares the existing source and Focus snapshot rules.
const actionTextSnapshots = new Map();
function actionTextSource(row) {
  const { taskRow: type, area: areaId, card: cardId, id: itemId } = row.dataset;
  if (!['priorities', 'tasks', 'area-task', 'routine', PERSON_TASK_TYPE].includes(type))
    return null;
  const task = collection(type, areaId, cardId)?.find((item) => item.id === itemId);
  return task
    ? Object.freeze({
        type,
        areaId,
        cardId,
        itemId,
        taskKey: task.taskKey,
        restoreId: state.restoreId,
      })
    : null;
}
function actionTextItem(source) {
  if (source.restoreId !== state.restoreId) return;
  const item = collection(source.type, source.areaId, source.cardId)?.find(
    (item) => item.id === source.itemId,
  );
  return item?.taskKey === source.taskKey ? item : undefined;
}
function readActionText(source) {
  const item = actionTextItem(source);
  if (!item) return null;
  const key = JSON.stringify(source);
  const previous = actionTextSnapshots.get(key);
  const notes = item.notes ?? '';
  if (previous?.text === item.text && previous.notes === notes) return previous;
  const next = Object.freeze({ text: item.text, notes });
  actionTextSnapshots.set(key, next);
  return next;
}
function commitActionText(source, field, raw, original, rendering = false) {
  const item = actionTextItem(source);
  if (!item || !['text', 'notes'].includes(field)) return false;
  const value = field === 'text' ? raw.replace(/[\r\n]+/g, ' ').trim() : raw.trim();
  if (value === original || value === (item[field] ?? '') || (field === 'text' && !value))
    return false;
  if (value.length > (field === 'text' ? 250 : taskNotesLimit)) return false;
  if (field === 'notes') updateTaskNotes(item, value);
  else {
    item.text = value;
    snapshotTodayTask(item, source.type, source.areaId, source.cardId);
  }
  save();
  if (!rendering)
    syncTaskTextRows(
      { taskRow: source.type, area: source.areaId, card: source.cardId, id: source.itemId },
      item,
      field,
    );
  return true;
}
function restoreActionText(host, source) {
  const item = actionTextItem(source);
  host.innerHTML = item
    ? taskTextEditor(item, 'text', source.type) + taskTextEditor(item, 'notes', source.type)
    : '';
}
