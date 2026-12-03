import type { WorkspaceV1 } from '../persistence/workspace-v1';

export function defaultAreaGroups() {
  return [
    {
      id: 'practice',
      name: 'Practice',
      collapsed: false,
    },
    {
      id: 'personal',
      name: 'Personal',
      collapsed: false,
    },
  ];
}
export function migrateAreaGroups(data: WorkspaceV1) {
  if (data.areaGroups !== undefined) return false;
  data.areaGroups = defaultAreaGroups();
  const assignments = new Map([
    ['acting', 'practice'],
    ['spanish', 'practice'],
    ['learning', 'practice'],
    ['music', 'practice'],
    ['health', 'personal'],
    ['finances', 'personal'],
    ['relationships', 'personal'],
    ['routines', 'personal'],
  ]);
  for (const area of data.areas) {
    if (area.groupId !== undefined) continue;
    const groupId = assignments.get(area.id) ?? assignments.get(area.name.trim().toLowerCase());
    if (groupId) area.groupId = groupId;
  }
  return true;
}
export function validAreaGroups(value: unknown) {
  const groups = value as WorkspaceV1['areaGroups'];
  if (groups === undefined) return true;
  return (
    Array.isArray(groups) &&
    groups.every(
      (group) =>
        group &&
        typeof group.id === 'string' &&
        group.id &&
        typeof group.name === 'string' &&
        group.name.trim() &&
        typeof group.collapsed === 'boolean',
    ) &&
    new Set(groups.map((group) => group.id)).size === groups.length
  );
}
