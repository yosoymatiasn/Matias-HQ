// @ts-check
import { DASHBOARD_PORTAL_ID } from '../portal-cards.js';
import { createUpcomingFilterSession, editUpcomingSettings } from '../upcoming.js';

export function createUpcomingEditorBridge() {
  /** @type {import('../../state/upcoming-filters').UpcomingFilterRenderer | undefined} */
  let upcomingFilterRenderer;
  /** @type {import('../../state/upcoming-filters').UpcomingFilterSession | undefined} */
  let upcomingFilterSession;
  function closeUpcomingFilterView() {
    upcomingFilterSession?.invalidate();
    upcomingFilterSession = undefined;
    upcomingFilterRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryUpcomingFilters" | "closeUpcomingFilterView" | "attachUpcomingFilterRenderer" | "openUpcomingFilters">} */
  const commands = {
    tryUpcomingFilters(portalId, opener) {
      if (!upcomingFilterRenderer) return false;
      upcomingFilterSession = createUpcomingFilterSession(portalId, opener, upcomingFilterRenderer);
      return true;
    },
    closeUpcomingFilterView,
    attachUpcomingFilterRenderer(next) {
      upcomingFilterSession?.close();
      closeUpcomingFilterView();
      upcomingFilterRenderer = next;
      return () => {
        if (upcomingFilterRenderer !== next) return;
        upcomingFilterSession?.close();
        closeUpcomingFilterView();
        upcomingFilterRenderer = undefined;
      };
    },
    openUpcomingFilters: (opener) => editUpcomingSettings(DASHBOARD_PORTAL_ID, opener),
  };
  return commands;
}
