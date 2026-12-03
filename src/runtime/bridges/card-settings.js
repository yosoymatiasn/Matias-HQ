// @ts-check
import { openSourceCardSettings } from '../card-controls.js';
import { createCardSettingsSession } from '../card-settings.js';

export function createCardSettingsBridge() {
  /** @type {import('../../state/card-settings').SettingsRenderer | undefined} */
  let settingsRenderer;
  /** @type {import('../../state/card-settings').CardSettingsSession | undefined} */
  let settingsSession;
  /** @type {Pick<import('../../state/contracts').HqBridge, "openCardSettings" | "tryCardSettings" | "closeCardSettingsView" | "attachSettingsRenderer">} */
  const commands = {
    openCardSettings: openSourceCardSettings,
    tryCardSettings(source, pinId, opener) {
      if (!settingsRenderer) return false;
      const result = createCardSettingsSession(source, pinId, opener);
      if (!result) return false;
      settingsSession = result.session;
      settingsRenderer.mount(result.hosts, result.session);
      return true;
    },
    closeCardSettingsView() {
      settingsSession = undefined;
      settingsRenderer?.unmount();
    },
    attachSettingsRenderer(next) {
      settingsSession?.close();
      settingsRenderer?.unmount();
      settingsRenderer = next;
      return () => {
        if (settingsRenderer !== next) return;
        settingsSession?.close();
        next.unmount();
        settingsRenderer = undefined;
        settingsSession = undefined;
      };
    },
  };
  return commands;
}
