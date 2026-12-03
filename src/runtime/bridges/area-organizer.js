// @ts-check

import { dialog } from '../app.js';
import {
  adoptAreaOrganizerList,
  invalidateAreaOrganizerView,
  readAreaOrganizer,
  runAreaOrganizerAction,
} from '../area-organizer-view.js';

export function createAreaOrganizerBridge() {
  /** @type {import('../../state/area-organizer').AreaOrganizerRenderer | undefined} */
  let areaOrganizerRenderer;
  /** @type {HTMLElement | undefined} */
  let areaOrganizerHost;
  function closeAreaOrganizerView() {
    if (areaOrganizerHost) invalidateAreaOrganizerView();
    areaOrganizerRenderer?.unmount();
    areaOrganizerHost = undefined;
  }
  function refreshAreaOrganizer() {
    if (!areaOrganizerHost || !areaOrganizerRenderer) return false;
    const view = readAreaOrganizer();
    if (!view) return false;
    areaOrganizerRenderer.render(areaOrganizerHost, view);
    adoptAreaOrganizerList(areaOrganizerHost);
    return true;
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryAreaOrganizer" | "refreshAreaOrganizer" | "closeAreaOrganizerView" | "areaOrganizerAction" | "attachAreaOrganizerRenderer">} */
  const commands = {
    tryAreaOrganizer(host) {
      if (!areaOrganizerRenderer) return false;
      areaOrganizerHost = host;
      return refreshAreaOrganizer();
    },
    refreshAreaOrganizer,
    closeAreaOrganizerView,
    areaOrganizerAction: runAreaOrganizerAction,
    attachAreaOrganizerRenderer(next) {
      if (areaOrganizerHost) dialog.close();
      closeAreaOrganizerView();
      areaOrganizerRenderer = next;
      return () => {
        if (areaOrganizerRenderer !== next) return;
        if (areaOrganizerHost) dialog.close();
        closeAreaOrganizerView();
        areaOrganizerRenderer = undefined;
      };
    },
  };
  return commands;
}
