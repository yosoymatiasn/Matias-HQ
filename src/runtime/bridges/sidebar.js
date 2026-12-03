// @ts-check
import { exportHqBackup } from '../backup.js';
import {
  importSidebarBackup,
  openSidebarEditor,
  readSidebarSnapshot,
  restoreLegacySidebar,
  toggleSidebarGroup,
  toggleSidebarPin,
} from '../sidebar-controls.js';

export function createSidebarBridge() {
  let sidebarActiveHref = '#home';
  /** @type {(() => void) | undefined} */
  let sidebarRenderer;
  /** @type {Pick<import('../../state/contracts').HqBridge, "getSidebar" | "toggleSidebarGroup" | "toggleSidebarPin" | "openSidebarEditor" | "exportBackup" | "importBackup" | "restoreLegacySidebar" | "renderSidebar" | "attachSidebarRenderer">} */
  const commands = {
    getSidebar: () => readSidebarSnapshot(sidebarActiveHref),
    toggleSidebarGroup,
    toggleSidebarPin,
    openSidebarEditor,
    exportBackup: exportHqBackup,
    importBackup: importSidebarBackup,
    restoreLegacySidebar,
    renderSidebar(activeHref) {
      sidebarActiveHref = activeHref;
      if (!sidebarRenderer) return false;
      sidebarRenderer();
      return true;
    },
    attachSidebarRenderer(next) {
      sidebarRenderer = next;
      next();
      return () => {
        if (sidebarRenderer === next) sidebarRenderer = undefined;
      };
    },
  };
  return commands;
}
