// @ts-check
import { projectNycPage } from '../nyc-page.js';
import { nycViewSnapshots } from '../nyc-view.js';

export function createNycPageBridge() {
  /** @type {((view: import('../../state/nyc-view').NycPageView) => void) | undefined} */
  let nycPageUpdate;
  /** @type {Pick<import('../../state/contracts').HqBridge, "attachNycPage" | "refreshNycPage">} */
  const commands = {
    attachNycPage(update) {
      nycPageUpdate = update;
      return () => {
        if (nycPageUpdate === update) nycPageUpdate = undefined;
      };
    },
    refreshNycPage() {
      if (!nycPageUpdate) return false;
      nycViewSnapshots.clear();
      nycPageUpdate(projectNycPage());
      return true;
    },
  };
  return commands;
}
