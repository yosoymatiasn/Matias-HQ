import { cacheActionRowProjection } from './action-row.js';
import { getFocusAudio } from '../state/focus-audio';
import {
  backgroundMusic,
  backgroundMusicLabel,
  clearMusicRestore,
  currentMusicPosition,
  defaultBackgroundMusic,
  favoriteFromPlayback,
  findMusicTask,
  findMusicTaskSource,
  finishedMusicTask,
  musicArtworkUrl,
  musicAutoplaySelection,
  musicBusy,
  musicCommand,
  musicDevice,
  musicDockExpanded,
  musicFallbackUri,
  musicFavoritesCard,
  musicMessage,
  musicNotesSelection,
  musicPending,
  musicPlayback,
  musicPreview,
  musicRestore,
  musicResume,
  musicSelection,
  musicStatus,
  musicTaskBookmark,
  musicTime,
  openMusicSettings,
  playbackMatchesMusic,
  rememberMusicPosition,
  saveMusicSession,
  setMusicAutoplaySelection,
  setMusicPreview,
  setMusicSeeking,
  showMusicDock,
  spotifyLink,
  syncMusicProgress,
  toggleCurrentMusicFavorite,
  toggleFocusTrack,
  updateMusicPlayback,
  watchMusicAlbumEnd,
} from './music.js';
import { DASHBOARD_PORTAL_ID } from './portal-cards.js';
import { navigateToHqTarget } from './search.js';
import { spotifyConnection, supportsSpotifySignIn } from './spotify-auth.js';
import { openTaskNotes } from './task-dates.js';
export let musicDockSnapshots;
export function musicProgressView() {
  const saved = musicResume?.bookmark,
    duration = musicPlayback?.duration ?? saved?.duration;
  const visible = !musicPending && duration > 0;
  const position = visible
    ? (musicPreview ?? (musicPlayback ? currentMusicPosition() : saved.position))
    : 0;
  return {
    visible,
    disabled: !visible || !musicPlayback || musicBusy || musicPlayback.disallows?.seeking === true,
    max: visible ? Math.ceil(duration / 1000) : 1,
    value: Math.floor(position / 1000),
    percent: visible ? `${(100 * position) / duration}%` : '0%',
    elapsed: musicTime(position),
    duration: musicTime(duration ?? 0),
    label: `${musicTime(position)} of ${musicTime(duration ?? 0)}`,
  };
}
/** @type {typeof import('../compat/runtime-contracts').musicDockView} */
export function musicDockView() {
  const track = !musicPending && musicPlayback?.track_window?.current_track;
  const paused = Boolean(musicPending) || musicPlayback?.paused !== false,
    resume = !musicPending && Boolean(musicResume || musicRestore?.failed),
    finished = !musicPending && finishedMusicTask(),
    idle = !musicPending && !musicSelection && !track;
  const action = finished
    ? 'Replay album'
    : idle
      ? `Play ${backgroundMusicLabel()}`
      : resume
        ? 'Resume music'
        : paused
          ? 'Play music'
          : 'Pause music';
  const choice = musicSelection?.uri,
    selected = musicPending?.uri ?? choice;
  const favorite = favoriteFromPlayback(musicPlayback),
    card = musicFavoritesCard();
  const selection = musicNotesSelection(),
    source = selection && findMusicTaskSource(selection.taskId, selection.uri);
  const isAlbum = Boolean(source && selection.uri.startsWith('spotify:album:'));
  const canAutoplay =
    isAlbum && Boolean(musicResume || playbackMatchesMusic(musicPlayback, selection.uri));
  const bookmark = isAlbum && musicTaskBookmark(source.task);
  const albumPosition =
    !bookmark?.finished && bookmark?.albumTrack
      ? `Track ${bookmark.albumTrack} of ${bookmark.albumTotal}`
      : '';
  return cacheActionRowProjection(musicDockSnapshots, 'dock', {
    open: musicDockExpanded,
    title:
      musicPending?.label ||
      track?.name ||
      musicResume?.bookmark.title ||
      musicSelection?.label ||
      backgroundMusicLabel(),
    secondary:
      track?.artists?.map((artist) => artist.name).join(', ') ||
      (finished
        ? 'Album finished'
        : idle
          ? 'Background music'
          : resume
            ? `Resume at ${musicTime((musicResume?.bookmark ?? musicRestore.bookmark).position)}`
            : (musicPending ?? musicSelection)?.taskId
              ? 'Listening task'
              : 'Spotify'),
    artwork: musicArtworkUrl(track) ?? '',
    message: musicMessage,
    link:
      spotifyLink(
        musicPending?.uri ?? (musicMessage ? (musicFallbackUri ?? choice) : track?.uri),
      ) || spotifyLink(choice ?? backgroundMusic()),
    action,
    playing: !paused && !resume,
    playDisabled:
      musicBusy ||
      (!musicPending &&
        !musicRestore?.failed &&
        musicPlayback?.disallows?.[paused ? 'resuming' : 'pausing'] === true),
    skipVisible: musicDockExpanded && Boolean(track),
    previousDisabled: musicBusy || musicPlayback?.disallows?.skipping_prev === true,
    nextDisabled: musicBusy || musicPlayback?.disallows?.skipping_next === true,
    canConnect: !spotifyConnection?.refreshToken && supportsSpotifySignIn(),
    connected: Boolean(spotifyConnection?.refreshToken),
    backgroundLabel:
      backgroundMusic() === defaultBackgroundMusic ? 'Back to jazz' : 'Background music',
    backgroundVisible: Boolean(selected && selected !== backgroundMusic()),
    busy: musicBusy,
    favorite: {
      visible: Boolean(favorite),
      saved: Boolean(favorite && card?.items.some((item) => item.id === favorite.id)),
      hasCard: Boolean(card),
    },
    task: {
      visible: Boolean(source),
      text: source?.task.text ?? '',
      href: source?.list.href ?? DASHBOARD_PORTAL_ID,
      albumPosition,
      autoplayVisible: canAutoplay,
      autoplayChecked: Boolean(canAutoplay && musicAutoplaySelection === selection),
      autoplayDisabled: musicBusy || Boolean(musicRestore) || !canAutoplay,
    },
    progress: musicProgressView(),
  });
}
/** @type {typeof import('../compat/runtime-contracts').runMusicDockAction} */
export function runMusicDockAction(action) {
  if (action === 'focus-toggle') {
    const { track } = getFocusAudio();
    if (track) void toggleFocusTrack(track);
  } else if (action === 'expand') showMusicDock(!musicDockExpanded);
  else if (action === 'settings') openMusicSettings();
  else if (action === 'notes') {
    const selection = musicNotesSelection();
    if (selection) openTaskNotes(() => findMusicTask(selection.taskId, selection.uri));
  } else if (action === 'task-source') {
    const selection = musicNotesSelection(),
      source = selection && findMusicTaskSource(selection.taskId, selection.uri);
    if (!source) return false;
    navigateToHqTarget({
      href: source.list.href ?? DASHBOARD_PORTAL_ID,
      cardId: source.list.cardId,
      itemId: source.task.id,
    });
    return true;
  } else if (action === 'favorite') toggleCurrentMusicFavorite();
  else if (action === 'background')
    void musicCommand('play', backgroundMusic(), backgroundMusicLabel());
  else if (action) void musicCommand(action);
  return false;
}
/** @type {typeof import('../compat/runtime-contracts').changeMusicAutoplay} */
export function changeMusicAutoplay(checked) {
  const view = musicDockView().task;
  if (view.autoplayDisabled) return;
  setMusicAutoplaySelection(checked ? musicSelection : undefined);
  if (musicResume) saveMusicSession(musicSelection, musicResume.bookmark, false);
  else rememberMusicPosition();
  window.hqBridge?.refreshMusicDock();
}
/** @type {typeof import('../compat/runtime-contracts').previewMusicSeek} */
export function previewMusicSeek(seconds) {
  setMusicPreview(Number(seconds) * 1000);
  syncMusicProgress();
}
/** @type {typeof import('../compat/runtime-contracts').cancelMusicSeek} */
export function cancelMusicSeek() {
  setMusicPreview(undefined);
  syncMusicProgress();
}
export async function commitMusicSeek() {
  const device = musicDevice,
    playback = musicPlayback;
  if (musicPreview === undefined || !device?.id || musicProgressView().disabled) return;
  const position = Math.min(musicPreview, playback.duration);
  setMusicPreview(undefined);
  setMusicSeeking(true);
  try {
    await device.player.seek(position);
    if (musicDevice === device) {
      clearMusicRestore();
      if (musicPlayback === playback)
        updateMusicPlayback({
          ...playback,
          position,
        });
      rememberMusicPosition(true);
    }
  } catch {
    musicStatus('Spotify could not change the playback position.');
  } finally {
    setMusicSeeking(false);
    watchMusicAlbumEnd();
  }
  syncMusicProgress();
}
let initialized = false;
export function initializeMusicDockModule() {
  if (initialized) return;
  initialized = true;
  musicDockSnapshots = new Map();
}
