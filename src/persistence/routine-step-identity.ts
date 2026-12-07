import { hqCardOwners } from './media-validation';
import type { CompletionV1, SourceV1, TaskV1, WorkspaceV1 } from './workspace-v1';

interface RoutineList {
  areaId: string;
  cardId: string;
  items: TaskV1[];
}

interface RoutineStep {
  areaId: string;
  cardId: string;
  item: TaskV1;
}

function unique<T>(matches: T[]) {
  return matches.length === 1 ? matches[0] : undefined;
}

function recordedStep(matches: RoutineStep[], source: CompletionV1['completionSource']) {
  if (
    typeof source?.boardId !== 'string' ||
    !source.boardId ||
    typeof source.cardId !== 'string' ||
    !source.cardId
  )
    return;
  return unique(
    matches.filter(({ areaId, cardId }) => areaId === source.boardId && cardId === source.cardId),
  );
}

function focusedStep(matches: RoutineStep[], source: SourceV1) {
  if (source.taskKey) return unique(matches.filter(({ item }) => item.taskKey === source.taskKey));
  return unique(
    matches.filter(
      ({ areaId, cardId }) =>
        areaId === source.area && (source.card === undefined || source.card === cardId),
    ),
  );
}

function reserveId(prefix: string, key: string[], reserved: Set<string>) {
  const parts = JSON.stringify(key);
  let hash = 2166136261;
  for (let i = 0; i < parts.length; i++) {
    hash = Math.imul(hash ^ parts.charCodeAt(i), 16777619);
  }
  const base = prefix + (hash >>> 0).toString(36);
  let id = base;
  for (let suffix = 2; reserved.has(id); suffix++) id = base + '-' + suffix;
  reserved.add(id);
  return id;
}

function reserveTaskKeys(data: WorkspaceV1, reserved: Set<string>) {
  const reserve = (tasks: TaskV1[]) => {
    for (const { taskKey } of tasks) if (taskKey) reserved.add(taskKey);
  };
  reserve(data.tasks);
  reserve(data.priorities);
  for (const area of data.areas) {
    reserve(area.tasks);
    reserve(area.routine);
    for (const person of area.people ?? []) reserve(person.reminders ?? []);
  }
  for (const { cards } of hqCardOwners(data)) {
    for (const card of cards ?? []) {
      if (card.type === 'routine' || card.type === 'tasks') reserve(card.items ?? []);
    }
  }
}

function repairHistory(
  data: WorkspaceV1,
  collisions: Map<string, RoutineStep[]>,
  reserved: Set<string>,
) {
  for (const [date, entry] of Object.entries(data.dayHistory ?? {})) {
    const matchesById = new Map<string, Set<string | undefined>>();
    const assigned = new Set<string>();
    for (const row of entry.routines) {
      const oldId = row.id;
      const matches = collisions.get(oldId);
      if (!matches) continue;
      const step = recordedStep(matches, row.completionSource);
      const id = step?.item.id;
      const candidates = matchesById.get(oldId) ?? new Set();
      candidates.add(id);
      matchesById.set(oldId, candidates);

      // Distinct saved snapshots need distinct IDs even when they share no usable source.
      const snapshotId =
        id && !assigned.has(id)
          ? id
          : assigned.has(oldId)
            ? reserveId('archived-routine-', [date, oldId], reserved)
            : oldId;
      assigned.add(snapshotId);
      if (snapshotId !== oldId) {
        row.legacyRoutineStepId ??= oldId;
        row.id = snapshotId;
      }
    }

    const ids = data.completions[date];
    for (const [oldId, candidates] of matchesById) {
      const id = unique([...candidates]);
      if (!id) continue;
      // Move a proven marker into the active ID. The snapshot retains its old ID as evidence.
      ids?.forEach((marker, index) => {
        if (marker === oldId) ids[index] = id;
      });
      for (const highlight of entry.highlights ?? []) {
        if (highlight.source?.kind === 'routine' && highlight.source.id === oldId)
          highlight.source.id = id;
      }
    }
  }
}

/** Repair only colliding routine IDs while the original board and card IDs are still available. */
export function repairRoutineStepIds(data: WorkspaceV1, lists: RoutineList[]): boolean {
  const collisions = new Map<string, RoutineStep[]>();
  for (const { areaId, cardId, items } of lists) {
    for (const item of items) {
      const matches = collisions.get(item.id) ?? [];
      matches.push({ areaId, cardId, item });
      collisions.set(item.id, matches);
    }
  }
  const reserved = new Set(collisions.keys());
  for (const [id, matches] of collisions) if (matches.length === 1) collisions.delete(id);
  if (!collisions.size) return false;

  const focusSources = [
    data.focus?.source,
    ...Object.values(data.dayHistory ?? {}).flatMap(
      (entry) => entry.plan?.priorities.map((priority) => priority.source) ?? [],
    ),
  ];
  for (const source of focusSources) if (source) reserved.add(source.id);
  for (const ids of Object.values(data.completions)) for (const id of ids) reserved.add(id);
  for (const entry of Object.values(data.dayHistory ?? {})) {
    for (const { id } of entry.routines) reserved.add(id);
    for (const { source } of entry.highlights ?? []) {
      if (source?.kind === 'routine') reserved.add(source.id);
    }
  }
  reserveTaskKeys(data, reserved);

  for (const [oldId, matches] of collisions) {
    for (const { areaId, cardId, item } of matches) {
      item.id = reserveId('repaired-routine-', [oldId, areaId, cardId], reserved);
    }
  }
  for (const source of focusSources) {
    if (source?.type !== 'routine') continue;
    const matches = collisions.get(source.id);
    const step = matches && focusedStep(matches, source);
    if (!step) continue;
    source.id = step.item.id;
    // A legacy Focus link needs a stable key for later card moves.
    source.taskKey = step.item.taskKey ??= step.item.id;
  }
  repairHistory(data, collisions, reserved);
  return true;
}
