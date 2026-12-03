import { useCallback, useSyncExternalStore } from 'react';
import type { HqBridge } from './contracts';

export function useNote(
  bridge: Pick<HqBridge, 'getNote' | 'subscribe'>,
  ownerId: string,
  cardId: string,
) {
  const getSnapshot = useCallback(() => bridge.getNote(ownerId, cardId), [bridge, ownerId, cardId]);
  return useSyncExternalStore(bridge.subscribe, getSnapshot);
}
