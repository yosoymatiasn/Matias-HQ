// @ts-check

import {
  cancelMusicSeek,
  changeMusicAutoplay,
  commitMusicSeek,
  musicDockView,
  previewMusicSeek,
  runMusicDockAction,
} from '../music-dock.js';
import { createMusicSettingsSession } from '../music-settings.js';
import {
  musicDock,
  musicDockExpanded,
  musicSettings,
  showMusicDock,
  syncMusicDock,
} from '../music.js';

export function createMusicControlsBridge() {
  /** @type {import('../../state/music-dock').MusicDockRenderer | undefined} */
  let musicDockRenderer;
  function refreshMusicDock() {
    if (!musicDockRenderer) return false;
    musicDockRenderer.render(musicDock, musicDockView());
    return true;
  }
  /** @type {import('../../state/music-settings').MusicSettingsRenderer | undefined} */
  let musicSettingsRenderer;
  /** @type {import('../../state/music-settings').MusicSettingsSession | undefined} */
  let musicSettingsSession;
  function closeMusicSettingsView() {
    musicSettingsSession?.invalidate();
    musicSettingsSession = undefined;
    musicSettingsRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "refreshMusicDock" | "runMusicDockAction" | "changeMusicAutoplay" | "previewMusicSeek" | "cancelMusicSeek" | "commitMusicSeek" | "attachMusicDockRenderer" | "tryMusicSettings" | "closeMusicSettingsView" | "attachMusicSettingsRenderer">} */
  const commands = {
    refreshMusicDock,
    runMusicDockAction,
    changeMusicAutoplay,
    previewMusicSeek,
    cancelMusicSeek,
    commitMusicSeek,
    attachMusicDockRenderer(next) {
      const previous = musicDockRenderer;
      musicDockRenderer = undefined;
      previous?.unmount();
      musicDockRenderer = next;
      refreshMusicDock();
      return () => {
        if (musicDockRenderer !== next) return;
        musicDockRenderer = undefined;
        next.unmount();
        cancelMusicSeek();
        showMusicDock(musicDockExpanded);
        syncMusicDock();
      };
    },
    tryMusicSettings() {
      if (!musicSettingsRenderer) return false;
      closeMusicSettingsView();
      musicSettingsSession = createMusicSettingsSession(musicSettingsRenderer);
      return true;
    },
    closeMusicSettingsView,
    attachMusicSettingsRenderer(next) {
      musicSettings.close();
      closeMusicSettingsView();
      musicSettingsRenderer = next;
      return () => {
        if (musicSettingsRenderer !== next) return;
        musicSettings.close();
        closeMusicSettingsView();
        musicSettingsRenderer = undefined;
      };
    },
  };
  return commands;
}
