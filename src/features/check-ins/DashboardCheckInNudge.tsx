import { useSyncExternalStore } from 'react';
import type { HqBridge } from '../../state/contracts';

export function DashboardCheckInNudge({
  bridge,
}: {
  bridge: Pick<HqBridge, 'subscribe' | 'getMissingYesterdayCheckIns'>;
}) {
  const missing = useSyncExternalStore(bridge.subscribe, bridge.getMissingYesterdayCheckIns);
  if (!missing) return null;
  return (
    <footer className="dashboard-check-in-nudge">
      <button
        type="button"
        className="text-button"
        data-open-daily-history="yesterday"
        aria-haspopup="dialog"
      >
        {missing === 1 ? 'Log yesterday’s check-in' : `Log yesterday’s ${missing} check-ins`}
      </button>
    </footer>
  );
}
