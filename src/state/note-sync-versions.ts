import { useSyncExternalStore } from 'react';

export interface NoteSyncVersion {
  id: string;
  text: string;
  syncedText: string;
  syncedVersion: number;
  pending: boolean;
  ownerId: string;
  cardId: string;
  choose(useDeviceEdit: boolean): Promise<void>;
}

let current: NoteSyncVersion[] = [];
const listeners = new Set<() => void>();

export function publishNoteSyncVersions(versions: NoteSyncVersion[]) {
  current = versions;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useNoteSyncVersions(ownerId: string, cardId: string) {
  const versions = useSyncExternalStore(subscribe, () => current);
  return versions.filter((entry) => entry.ownerId === ownerId && entry.cardId === cardId);
}
