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
    <div className="dashboard-check-in-nudge">
      <span>
        {missing === 1 ? '1 check-in is' : `${missing} check-ins are`} missing for yesterday.
      </span>
      <button
        type="button"
        className="text-button"
        data-open-daily-history="yesterday"
        aria-haspopup="dialog"
      >
        Log yesterday
      </button>
    </div>
  );
}
