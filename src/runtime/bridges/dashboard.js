// @ts-check
import { readDashboardHeader, restoreDashboardHeader } from '../dashboard-header.js';

export function createDashboardBridge() {
  /** @type {WeakMap<HTMLElement,(patch:import('../../state/dashboard-header').DashboardHeaderPatch)=>void>} */
  const dashboardHeaderListeners = new WeakMap();
  /** @type {Pick<import('../../state/contracts').HqBridge, "readDashboardHeader" | "restoreDashboardHeader" | "attachDashboardHeader" | "updateDashboardHeader">} */
  const commands = {
    readDashboardHeader,
    restoreDashboardHeader,
    attachDashboardHeader(host, update) {
      dashboardHeaderListeners.set(host, update);
      return () => {
        if (dashboardHeaderListeners.get(host) === update) dashboardHeaderListeners.delete(host);
      };
    },
    updateDashboardHeader(element, patch) {
      const host = /** @type {HTMLElement|null} */ (
        element.closest('[data-react-dashboard-header]')
      );
      const update = host ? dashboardHeaderListeners.get(host) : undefined;
      if (!update) return false;
      update(patch);
      return true;
    },
  };
  return commands;
}
