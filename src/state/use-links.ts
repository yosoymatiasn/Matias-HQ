import { useCallback, useSyncExternalStore } from 'react';
import type { CardSource, HqBridge } from './contracts';

export function useLinks(bridge: Pick<HqBridge, 'getLinks' | 'subscribe'>, source: CardSource) {
  const getSnapshot = useCallback(() => bridge.getLinks(source), [bridge, source]);
  return useSyncExternalStore(bridge.subscribe, getSnapshot);
}
