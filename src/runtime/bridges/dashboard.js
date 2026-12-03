// @ts-check
import { readDashboardHeader, restoreDashboardHeader } from '../dashboard-header.js';

export function createDashboardBridge() {
  /** @type {WeakMap<Element, (patch: import('../../state/page-view').DashboardHeroPatch) => void>} */
  const dashboardHeroListeners = new WeakMap();
  /** @type {WeakMap<HTMLElement,(patch:import('../../state/dashboard-header').DashboardHeaderPatch)=>void>} */
  const dashboardHeaderListeners = new WeakMap();
  /** @type {Pick<import('../../state/contracts').HqBridge, "attachDashboardHero" | "updateDashboardHero" | "readDashboardHeader" | "restoreDashboardHeader" | "attachDashboardHeader" | "updateDashboardHeader">} */
  const commands = {
    attachDashboardHero(host, update) {
      dashboardHeroListeners.set(host, update);
      return () => {
        if (dashboardHeroListeners.get(host) === update) dashboardHeroListeners.delete(host);
      };
    },
    updateDashboardHero(element, patch) {
      const host = element.closest('[data-react-dashboard-hero]');
      const update = host ? dashboardHeroListeners.get(host) : undefined;
      if (!update) return false;
      update(patch);
      return true;
    },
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
