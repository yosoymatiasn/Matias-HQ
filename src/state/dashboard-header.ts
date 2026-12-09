/** Display-only subscription: authoritative weather/cache/timers remain in their services. */
export interface DashboardHeaderView {
  readonly date: string;
  readonly dateTime: string;
  readonly weekday: string;
  readonly monthDay: string;
  readonly clock: string;
  readonly clockTime: string;
  readonly city: string;
  readonly weatherVisible: boolean;
  readonly symbol: string;
  readonly temperature: string;
  readonly summary: string;
}
export type DashboardHeaderPatch = Partial<
  Pick<
    DashboardHeaderView,
    'clock' | 'clockTime' | 'city' | 'weatherVisible' | 'symbol' | 'temperature' | 'summary'
  >
>;
export function createDashboardHeaderStore(initial: DashboardHeaderView) {
  let snapshot: DashboardHeaderView = Object.freeze({ ...initial });
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update(patch: DashboardHeaderPatch) {
      if (
        Object.entries(patch).every(
          ([key, value]) => snapshot[key as keyof DashboardHeaderView] === value,
        )
      )
        return;
      snapshot = Object.freeze({ ...snapshot, ...patch });
      for (const listener of [...listeners]) listener();
    },
  };
}
