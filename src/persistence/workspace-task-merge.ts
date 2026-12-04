import type { TaskV1, WorkspaceV1 } from './workspace-v1';

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function equalJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((value, i) => equalJson(value, right[i]));
  }
  if (!object(left) || !object(right)) return false;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && equalJson(left[key], right[key]))
  );
}

function taskLists(workspace: WorkspaceV1) {
  const lists = new Map<string, TaskV1[]>();
  function add(path: string[], items: TaskV1[] | undefined) {
    if (!Array.isArray(items)) return;
    const key = JSON.stringify(path);
    if (lists.has(key)) throw new Error('Ambiguous task list identity.');
    lists.set(key, items);
  }
  function cards(path: string[], board: WorkspaceV1['dashboard']) {
    for (const card of board?.cards ?? []) {
      if (card.type === 'tasks') add([...path, 'card', card.id], card.items);
    }
  }
  add(['tasks'], workspace.tasks);
  add(['priorities'], workspace.priorities);
  cards(['dashboard'], workspace.dashboard);
  cards(['profile'], workspace.profile);
  cards(['daily'], workspace.daily);
  if (!Array.isArray(workspace.pinboard)) cards(['pinboard'], workspace.pinboard);
  for (const area of workspace.areas) {
    const path = ['area', area.id];
    add([...path, 'tasks'], area.tasks);
    cards(path, { cards: area.cards ?? [] });
    for (const person of area.people ?? []) {
      const personPath = [...path, 'person', person.id];
      add([...personPath, 'reminders'], person.reminders);
      cards(personPath, { cards: person.cards ?? [] });
    }
  }
  return lists;
}

function parse(snapshot: string): WorkspaceV1 {
  const data = JSON.parse(snapshot) as WorkspaceV1;
  if (data?.version !== 1 || !Array.isArray(data.areas)) throw new Error('Invalid workspace.');
  return data;
}

function isPrefix(base: TaskV1[], current: TaskV1[]) {
  return current.length >= base.length && base.every((task, i) => equalJson(task, current[i]));
}

/** Rebase local task appends onto the cloud copy. Unknown or overlapping edits require review. */
export function mergeWorkspaceTaskAdditions(
  baseSnapshot: string,
  localSnapshot: string,
  cloudSnapshot: string,
): string | undefined {
  try {
    const base = parse(baseSnapshot);
    const local = parse(localSnapshot);
    const cloud = parse(cloudSnapshot);
    // This ID is regenerated on hydration and does not describe workspace content.
    delete base.restoreId;
    delete local.restoreId;
    const localLists = taskLists(local);
    const cloudLists = taskLists(cloud);
    let added = false;
    for (const [key, original] of taskLists(base)) {
      const next = localLists.get(key);
      if (!next || !isPrefix(original, next)) return undefined;
      if (next.length === original.length) continue;

      const latest = cloudLists.get(key);
      if (!latest || !isPrefix(original, latest)) return undefined;
      const ids = new Set(latest.map((item) => item.id));
      if (ids.size !== latest.length) return undefined;
      for (const item of next.slice(original.length)) {
        if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)) return undefined;
        ids.add(item.id);
        latest.push(item);
      }
      next.length = original.length;
      added = true;
    }
    if (added && equalJson(base, local)) return JSON.stringify(cloud);
  } catch {
    return undefined;
  }
  return undefined;
}
