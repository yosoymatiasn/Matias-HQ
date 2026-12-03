import { useCallback, useSyncExternalStore } from 'react';
import type { CardSource, HqBridge } from './contracts';

export function useReading(bridge: Pick<HqBridge, 'getReading' | 'subscribe'>, source: CardSource) {
  const getSnapshot = useCallback(() => bridge.getReading(source), [bridge, source]);
  return useSyncExternalStore(bridge.subscribe, getSnapshot);
}
