import { hqBeta } from '../domain/release-mode';
import { pauseFocusAudio } from '../state/focus-audio';
import { save, state } from './app.js';
import {
  backgroundMusic,
  backgroundMusicLabel,
  defaultBackgroundMusic,
  disconnectMusicPlayer,
  musicBackgroundSessionKey,
  musicCommand,
  musicPending,
  musicSessionKey,
  musicSettings,
  musicStatus,
  rememberMusicPosition,
  setMusicAutoplaySelection,
  setMusicFinishedSelection,
  setMusicPending,
  setMusicResume,
  setMusicSelection,
  spotifyAddressHelp,
  spotifyLink,
  spotifyReference,
  showMusicDock,
  syncMusicDock,
  toggleFocusTrack,
} from './music.js';
import {
  beginSpotifySignIn,
  putSpotifyConnection,
  spotifyClientIdPattern,
  spotifyConnection,
  spotifyRedirectUri,
  supportsSpotifySignIn,
} from './spotify-auth.js';
export function musicSettingsOpening() {
  const supported = supportsSpotifySignIn(),
    connected = Boolean(spotifyConnection?.refreshToken);
  return Object.freeze({
    initial: Object.freeze({
      clientId: String(spotifyConnection?.clientId ?? ''),
      background: spotifyLink(backgroundMusic()),
    }),
    supported,
    connected,
    redirect: supported ? spotifyRedirectUri() : spotifyAddressHelp,
    connectionLabel: connected
      ? 'Connected in this browser at this HQ address.'
      : 'Spotify is disconnected at this HQ address.',
    connectLabel: connected ? 'Reconnect Spotify' : 'Connect Spotify',
  });
}
export function applyMusicSettings(draft, action) {
  const clientIdError = {
    ok: false,
    error: 'Enter the Client ID from your Spotify developer dashboard.',
  };
  const validClientId = action !== 'connect' || spotifyClientIdPattern.test(draft.clientId.trim());
  if (hqBeta && action === 'connect') return validClientId ? { ok: true } : clientIdError;
  if (hqBeta && !spotifyConnection?.refreshToken)
    return { ok: false, error: 'Connect Spotify to use playlists in HQ.' };
  const uri =
    draft.background.trim() || hqBeta ? spotifyReference(draft.background) : defaultBackgroundMusic;
  if (!uri?.startsWith('spotify:playlist:'))
    return {
      ok: false,
      error: 'Paste a Spotify playlist link for background music.',
    };
  if (!validClientId) return clientIdError;
  state.preferences.music = { ...state.preferences.music, background: uri };
  save();
  syncMusicDock();
  return {
    ok: true,
  };
}
export function playMusicSettingsPlaylist() {
  showMusicDock(true);
  void musicCommand('play', backgroundMusic(), backgroundMusicLabel());
}
export async function copyMusicRedirect() {
  try {
    await navigator.clipboard.writeText(spotifyRedirectUri());
    return 'Redirect URI copied.';
  } catch {
    return 'Select and copy the redirect URI above.';
  }
}
export function disconnectMusicSettings() {
  rememberMusicPosition(true);
  disconnectMusicPlayer();
  setMusicSelection(undefined);
  setMusicResume(undefined);
  setMusicPending(undefined);
  setMusicFinishedSelection(undefined);
  setMusicAutoplaySelection(undefined);
  try {
    sessionStorage.removeItem(musicSessionKey);
    sessionStorage.removeItem(musicBackgroundSessionKey);
  } catch {}
  const saved = putSpotifyConnection({
    clientId: spotifyConnection?.clientId,
  });
  musicSettings.close();
  if (hqBeta) {
    showMusicDock(false);
    window.hqBridge?.notifyActionMusic();
  }
  musicStatus(
    saved
      ? 'Spotify disconnected.'
      : 'Spotify disconnected for this page. This browser could not update the saved connection.',
  );
}
/** @type {typeof import('../compat/runtime-contracts').createMusicSettingsSession} */
export function createMusicSettingsSession(renderer) {
  const restoreId = state.restoreId;
  let active = true,
    connecting = false;
  const valid = () => active && musicSettings.open && state.restoreId === restoreId;
  const session = {
    opening: musicSettingsOpening(),
    async submit(action, draft) {
      if (!valid() || (action === 'connect' && connecting))
        return {
          ok: false,
        };
      const result = applyMusicSettings(draft, action);
      if (!result.ok) return result;
      if (action !== 'connect') {
        active = false;
        musicSettings.close();
        if (action === 'play') playMusicSettingsPlaylist();
        return result;
      }
      connecting = true;
      if (hqBeta) pauseFocusAudio(true);
      try {
        await beginSpotifySignIn(draft.clientId.trim(), musicPending);
        return {
          ok: true,
        };
      } catch (error) {
        connecting = false;
        return valid()
          ? {
              ok: false,
              error: error.message,
            }
          : {
              ok: false,
            };
      }
    },
    toggleFocusTrack(track) {
      if (valid()) void toggleFocusTrack(track);
    },
    async copyRedirect() {
      if (!valid()) return;
      const message = await copyMusicRedirect();
      return valid() ? message : undefined;
    },
    disconnect() {
      if (valid()) {
        active = false;
        disconnectMusicSettings();
      }
    },
    invalidate() {
      active = false;
    },
  };
  renderer.mount(musicSettings, session);
  return session;
}
