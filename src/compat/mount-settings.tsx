import { flushSync } from 'react-dom';
import { createRoot } from '../app/react-root';
import type { Root } from 'react-dom/client';
import { CardSettings } from '../features/card-settings/CardSettings';
import type { HqBridge } from '../state/contracts';
import type { SettingsHosts } from '../state/card-settings';

/** The dialog has its own lifecycle: immediate board refreshes must not reset its controls. */
export function mountSettings(bridge: HqBridge) {
  let root: Root | undefined;
  let hosts: SettingsHosts | undefined;
  return bridge.attachSettingsRenderer({
    mount(next, session) {
      hosts = next;
      for (const host of Object.values(hosts)) host.dataset.reactOwned = '';
      hosts.fields.dataset.reactSettings = '';
      root = createRoot(hosts.fields);
      flushSync(() => root!.render(<CardSettings session={session} hosts={next} />));
    },
    unmount() {
      root?.unmount();
      root = undefined;
      if (hosts) {
        for (const host of Object.values(hosts)) delete host.dataset.reactOwned;
        delete hosts.fields.dataset.reactSettings;
      }
      hosts = undefined;
    },
  });
}
