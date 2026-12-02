import { useCallback, useSyncExternalStore } from 'react';
import type { HqBridge } from './contracts';

export function useNote(bridge: HqBridge, ownerId: string, cardId: string) {
  const getSnapshot = useCallback(() => bridge.getNote(ownerId, cardId), [bridge, ownerId, cardId]);
  return useSyncExternalStore(bridge.subscribe, getSnapshot);
}
