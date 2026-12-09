import { routeHref } from '../app/navigation';
import { comparisonRenderers } from '../compat/rendering-mode';
import { hqBeta } from '../domain/release-mode';
import { pauseFocusAudio, toggleFocusAudio } from '../state/focus-audio';
import {
  spotifyBackgroundPlaylists,
  spotifyBackgroundPreset,
  spotifyLink,
  spotifyReference,
  spotifyReferencePattern,
} from '../domain/spotify-reference';
import { currentPortalId, removeListItem, save, state, storageOK } from './app.js';
import { esc } from './html.js';
import { render } from './page-render.js';
import { toast } from './browser-feedback.js';
import {
  cancelMusicSeek,
  changeMusicAutoplay,
  commitMusicSeek,
  previewMusicSeek,
  runMusicDockAction,
} from './music-dock.js';
import { commitFavoritePlacement, removeMusicFavoriteFromView } from './music-favorites.js';
import {
  applyMusicSettings,
  playMusicSettingsPlaylist,
  copyMusicRedirect,
  disconnectMusicSettings,
} from './music-settings.js';
import {
  DASHBOARD_PORTAL_ID,
  portalById,
  portalEditor,
  workspaceCardBoards,
} from './portal-cards.js';
import { sandboxPreview } from './sandbox.js';
import {
  beginSpotifySignIn,
  completeSpotifySignIn,
  putSpotifyConnection,
  spotifyAccessToken,
  spotifyConnection,
  spotifyRedirectUri,
  supportsSpotifySignIn,
} from './spotify-auth.js';
import { taskLists } from './task-dates.js';
export const defaultBackgroundMusic = spotifyBackgroundPlaylists[0].uri;
export { spotifyLink, spotifyReference, spotifyReferencePattern };
export const musicSessionKey = 'personal-hq-music-session-v1';
export const musicBackgroundSessionKey = 'personal-hq-music-background-v1';
export const musicDockOpenKey = 'personal-hq-music-dock-open-v1';
export const spotifyAddressHelp =
  'Open HQ at its HTTPS address or on 127.0.0.1 to connect Spotify.';
/** @type {typeof import('../compat/runtime-contracts').musicDock} */
export let musicDock;
export let musicDetails;
/** @type {typeof import('../compat/runtime-contracts').musicSettings} */
export let musicSettings;
export let musicSeek;
export let musicAutoplay;
export let spotifySdk;
export let musicDevice;
export let musicPlayback;
export let musicStateTime;
export let musicPreview;
export let musicSelection;
export let musicResume;
export let musicStarting;
export let musicRestore;
export let musicBusy;
export let musicMessage;
export let musicFallbackUri;
export let musicPending;
export let musicAlbumEndTimer;
export let musicFinishedSelection;
export let musicAutoplaySelection;
export let musicAlbumPause;
export let musicSkippedTrack;
export let musicSeeking;
export let musicDockExpanded;
export let musicAlbumOrder;
export function validMusicFavorite(track) {
  return (
    /^spotify:track:/.test(track.id) &&
    spotifyReferencePattern.test(track.id) &&
    typeof track.title === 'string' &&
    Boolean(track.title.trim()) &&
    track.title.length <= 250 &&
    typeof track.artist === 'string' &&
    track.artist.length <= 250
  );
}
export function favoriteFromPlayback(playback) {
  const track = playback?.track_window?.current_track;
  const id = spotifyReference(track?.uri);
  if (!id?.startsWith('spotify:track:')) return;
  const title = track.name?.trim().slice(0, 250) || 'Spotify track';
  const artist = (track.artists ?? [])
    .map((artist) => artist.name)
    .filter(Boolean)
    .join(', ')
    .slice(0, 250);
  return {
    id,
    title,
    artist,
  };
}
export function musicFavoritesCard() {
  for (const { board } of workspaceCardBoards()) {
    const card = board.cards.find((card) => card.type === 'music-favorites');
    if (card) return card;
  }
}
export function placeMusicFavorites(track) {
  if (window.hqBridge?.tryFavoritePlacement(track)) return;
  if (!comparisonRenderers) return;
  const currentArea = currentPortalId();
  portalEditor(
    'Place Favorites',
    `<label>Add the Favorites card to
    <select name="favoriteDestination">
      ${workspaceCardBoards()
        .map(
          ({ id, label }) =>
            `<option value="${esc(id)}"${id === currentArea ? ' selected' : ''}>${esc(label)}</option>`,
        )
        .join('')}
    </select>
  </label>`,
    (fields) => commitFavoritePlacement(track, fields.favoriteDestination.value),
    'Save track',
  );
}
export function toggleCurrentMusicFavorite() {
  const track = favoriteFromPlayback(musicPlayback);
  if (!track) return;
  const card = musicFavoritesCard();
  if (!card) return placeMusicFavorites(track);
  if (card.items.some((item) => item.id === track.id)) return removeMusicFavorite(card, track.id);
  card.items.unshift(track);
  save();
  render();
  if (storageOK) toast('Saved to Favorites.');
}
export function removeMusicFavorite(card, id, areaId) {
  if (!card) return false;
  const findCard = () =>
    areaId
      ? portalById(areaId)?.cards.find(
          (entry) => entry.id === card.id && entry.type === 'music-favorites',
        )
      : workspaceCardBoards()
          .flatMap(({ board }) => board.cards)
          .find((entry) => entry.id === card.id && entry.type === 'music-favorites');
  return removeListItem(() => findCard()?.items, id, 'Track', {
    removed: 'Removed from Favorites.',
    restored: 'Restored to Favorites.',
  });
}
export function syncMusicFavoriteButton() {
  if (window.hqBridge?.refreshMusicDock()) return;
  const track = favoriteFromPlayback(musicPlayback);
  const button = musicDock.querySelector('[data-music-action="favorite"]');
  button.hidden = !track;
  const card = musicFavoritesCard();
  const saved = track && card?.items.some((item) => item.id === track.id);
  if (card) button.removeAttribute('aria-haspopup');
  else button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-pressed', String(Boolean(saved)));
  button.querySelector('[data-music-favorite-label]').textContent = saved
    ? 'Saved to Favorites'
    : 'Save to Favorites';
  button.setAttribute(
    'aria-label',
    saved ? 'Saved to Favorites. Remove from Favorites' : 'Save to Favorites',
  );
  button.title = saved ? 'Remove from Favorites' : 'Save to Favorites';
}
export function renderMusicFavorites(card, portalId) {
  if (!card.items.length)
    return '<p class="empty">Save a track from the Spotify player to keep it here.</p>';
  return `<ul class="music-favorite-list">${card.items
    .map(
      (track) => `<li>
    <button type="button" class="music-favorite-track" data-play-music="${esc(track.id)}" data-music-label="${esc(track.title)}"
      aria-label="Play ${esc(track.title)}${track.artist ? ` by ${esc(track.artist)}` : ''}">
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 11 7-11 7z"/></svg>
      <span><strong>${esc(track.title)}</strong>${track.artist ? `<small>${esc(track.artist)}</small>` : ''}</span>
    </button>
    <button type="button" class="portal-icon-button row-remove music-favorite-remove" data-remove-music-favorite="${esc(track.id)}"
      data-favorite-area="${esc(portalId)}" data-favorite-card="${esc(card.id)}" aria-label="Remove ${esc(track.title)} from Favorites" title="Remove from Favorites"></button>
  </li>`,
    )
    .join('')}</ul>`;
}
export function musicTaskField(task) {
  return `<label>Spotify song or album
    <input type="text" inputmode="url" name="taskMusic" maxlength="400" value="${esc(spotifyLink(task.spotify))}" placeholder="Paste a Spotify link">
  </label>${
    task.spotify?.startsWith('spotify:album:')
      ? `<label class="task-album-finished">
    <input type="checkbox" name="albumFinished"${task.spotifyProgress?.finished ? ' checked' : ''}> Album finished
  </label>`
      : ''
  }`;
}
export function updateMusicAttachment(task, value) {
  const input = value.trim();
  const reference = spotifyReference(input);
  if (input && !/^spotify:(album|track):/.test(reference ?? '')) {
    toast('Paste a Spotify song or album link.');
    return false;
  }
  if (reference !== task.spotify) delete task.spotifyProgress;
  if (reference) task.spotify = reference;
  else delete task.spotify;
  return true;
}
export function musicTaskButton(task) {
  if (!task?.spotify) return '';
  const { text, label, playing } = musicTaskButtonState(task);
  return `<button type="button" class="task-music-button" data-play-music="${esc(task.spotify)}"
    data-music-task="${esc(task.id)}" data-music-label="${esc(task.text)}"
    ${playing ? 'data-music-playing' : ''} aria-label="${esc(label)}" title="${esc(label)}">${text}</button>`;
}
export function musicTaskIsPlaying(id, reference) {
  return (
    musicSelection?.taskId === id &&
    musicSelection?.uri === reference &&
    musicPlayback?.paused === false &&
    !musicRestore?.failed &&
    playbackMatchesMusic(musicPlayback, reference)
  );
}
export function albumBookmarkMatches(reference, bookmark) {
  const order = musicAlbumOrder.get(reference);
  return !order?.complete || Boolean(bookmark?.albumTrack || order.indices.has(bookmark?.track));
}
export function savedMusicTaskBookmark(task) {
  const bookmark = task?.spotifyProgress;
  if (bookmark?.finished || (bookmark && albumBookmarkMatches(task.spotify, bookmark)))
    return bookmark;
}
export function musicTaskBookmark(task) {
  const saved = savedMusicTaskBookmark(task);
  if (
    musicSelection?.taskId !== task.id ||
    musicSelection?.uri !== task.spotify ||
    musicStarting ||
    musicRestore ||
    !playbackMatchesMusic(musicPlayback, task.spotify)
  )
    return saved;
  return playbackMusicBookmark(task.spotify, saved) ?? saved;
}
export function musicTaskProgressLabel(task, bookmark) {
  if (bookmark.finished) return 'Album finished';
  if (!task.spotify.startsWith('spotify:album:')) return '';
  const order = bookmark.albumTrack ? `Track ${bookmark.albumTrack} of ${bookmark.albumTotal}` : '';
  return [order, bookmark.title].filter(Boolean).join(' · ');
}
export function musicTaskProgressMarkup(task, compact) {
  if (!task.spotify) return '';
  const bookmark = musicTaskBookmark(task);
  return `<div class="task-listening-progress${compact ? ' task-listening-compact' : ''}" data-task-listening-progress${bookmark ? '' : ' hidden'}>
    <span class="task-listening-track" data-listening-track>${bookmark ? esc(musicTaskProgressLabel(task, bookmark)) : ''}</span>
    <progress aria-label="Track position" max="${bookmark?.duration ?? 1}" value="${bookmark?.position ?? 0}"${bookmark?.finished ? ' hidden' : ''}></progress>
    <span class="task-listening-time" data-listening-time>${musicTaskElapsed(bookmark)}</span>
  </div>`;
}
export function musicTaskElapsed(bookmark) {
  return bookmark && !bookmark.finished
    ? `${musicTime(bookmark.position)} / ${musicTime(bookmark.duration)}`
    : '';
}
export function syncMusicTaskProgress(row, task) {
  const progress = row?.querySelector('[data-task-listening-progress]');
  if (!progress) return;
  const bookmark = musicTaskBookmark(task);
  progress.hidden = !bookmark;
  if (!bookmark) return;
  const track = progress.querySelector('[data-listening-track]');
  const label = musicTaskProgressLabel(task, bookmark);
  if (track.textContent !== label) track.textContent = label;
  const meter = progress.querySelector('progress');
  meter.hidden = Boolean(bookmark.finished);
  meter.max = bookmark.duration ?? 1;
  meter.value = bookmark.position ?? 0;
  const time = progress.querySelector('[data-listening-time]');
  const elapsed = musicTaskElapsed(bookmark);
  if (time.textContent !== elapsed) time.textContent = elapsed;
}
export function musicTaskButtonState(task) {
  if (hqBeta && !spotifyConnection?.refreshToken) {
    return {
      text: 'Spotify',
      label: `Open in Spotify: ${task.text}`,
    };
  }
  if (musicTaskIsPlaying(task.id, task.spotify)) {
    return {
      text: 'Pause',
      label: `Pause ${task.text}`,
      playing: true,
    };
  }
  const bookmark = savedMusicTaskBookmark(task);
  if (bookmark?.finished)
    return {
      text: 'Replay',
      label: `Replay ${task.text}`,
    };
  return bookmark
    ? {
        text: 'Resume',
        label: `Resume ${task.text} · ${bookmark.title || 'Track'} at ${musicTime(bookmark.position)}`,
      }
    : {
        text: 'Play',
        label: `Play on Spotify: ${task.text}`,
      };
}
export function syncMusicTaskButton(button, task) {
  if (button.dataset.reactActionMusic !== undefined) {
    window.hqBridge?.notifyActionMusic();
    return;
  }
  const { text, label, playing } = musicTaskButtonState(task);
  if (button.textContent !== text) button.textContent = text;
  if (button.title !== label) {
    button.title = label;
    button.setAttribute('aria-label', label);
  }
  button.toggleAttribute('data-music-playing', Boolean(playing));
  syncMusicTaskProgress(button.closest('[data-task-row]'), task);
}
export function syncPlayingTaskButtons() {
  for (const button of document.querySelectorAll('[data-music-task]')) {
    const { musicTask: id, playMusic: reference } = button.dataset;
    if (!button.hasAttribute('data-music-playing') && musicSelection?.taskId !== id) continue;
    const task = findMusicTask(id, reference);
    if (task) syncMusicTaskButton(button, task);
  }
}
export function validMusicBookmark(bookmark) {
  return Boolean(
    bookmark &&
    /^spotify:track:/.test(bookmark.track) &&
    spotifyReferencePattern.test(bookmark.track) &&
    Number.isSafeInteger(bookmark.position) &&
    Number.isSafeInteger(bookmark.duration) &&
    bookmark.position >= 0 &&
    bookmark.position <= bookmark.duration &&
    bookmark.duration > 0 &&
    typeof bookmark.title === 'string' &&
    bookmark.title.length <= 250 &&
    (bookmark.finished === undefined ||
      (bookmark.finished === true &&
        bookmark.position === bookmark.duration &&
        Number.isSafeInteger(bookmark.albumTrack) &&
        bookmark.albumTrack === bookmark.albumTotal)) &&
    ((bookmark.albumTrack === undefined && bookmark.albumTotal === undefined) ||
      (Number.isSafeInteger(bookmark.albumTrack) &&
        Number.isSafeInteger(bookmark.albumTotal) &&
        bookmark.albumTrack > 0 &&
        bookmark.albumTrack <= bookmark.albumTotal)),
  );
}
export function validMusicTaskBookmark(reference, bookmark) {
  if (reference?.startsWith('spotify:album:')) {
    return (
      validMusicBookmark(bookmark) ||
      (bookmark?.finished === true && Object.keys(bookmark).length === 1)
    );
  }
  return validMusicBookmark(bookmark) && !bookmark.finished && reference === bookmark.track;
}
export function readMusicSession(key = musicSessionKey) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (
      saved &&
      typeof saved.uri === 'string' &&
      spotifyReferencePattern.test(saved.uri) &&
      validMusicBookmark(saved.bookmark) &&
      (!saved.uri.startsWith('spotify:track:') || saved.uri === saved.bookmark.track) &&
      typeof saved.label === 'string' &&
      typeof saved.playing === 'boolean' &&
      Number.isFinite(saved.updated) &&
      (saved.taskId === undefined || typeof saved.taskId === 'string') &&
      (saved.autoplay === undefined || typeof saved.autoplay === 'boolean')
    )
      return saved;
  } catch {}
}
export function setMusicAlbumFinished(task, finished) {
  if (finished)
    task.spotifyProgress = {
      finished: true,
    };
  else delete task.spotifyProgress;
  if (musicSelection?.taskId === task.id && musicSelection.uri === task.spotify) {
    musicSelection = musicPlayback
      ? {
          uri: task.spotify,
          label: task.text,
        }
      : undefined;
    musicResume = undefined;
    musicFinishedSelection = undefined;
    musicAutoplaySelection = undefined;
    clearMusicRestore();
    watchMusicAlbumEnd();
    syncMusicDock();
  }
  const saved = readMusicSession();
  if (saved?.taskId === task.id && saved.uri === task.spotify) {
    try {
      sessionStorage.removeItem(musicSessionKey);
    } catch {}
  }
}
export function findMusicTaskSource(id, reference) {
  if (!id) return;
  const matches = (item) => item.id === id && item.spotify === reference;
  for (const list of taskLists(state)) {
    const task = list.items.find(matches);
    if (task)
      return {
        list,
        task,
      };
  }
}
export function findMusicTask(id, reference) {
  return findMusicTaskSource(id, reference)?.task;
}
export function playbackMatchesMusic(playback, reference) {
  const track = playback?.track_window?.current_track;
  if (!track || !reference) return false;
  if (reference.startsWith('spotify:track:')) return track.uri === reference;
  if (reference.startsWith('spotify:album:')) {
    const context = playback.context?.uri;
    if (context && context !== reference) return false;
    if (track.album?.uri === reference || musicAlbumTrackNumber(reference, track)) return true;
    return context === reference && !track.album?.uri;
  }
  return (
    playback.context?.uri === reference ||
    (!playback.context?.uri && track.album?.uri === reference)
  );
}
export function musicNotesSelection() {
  if (
    musicPending ||
    !musicSelection?.taskId ||
    !(musicResume || finishedMusicTask() || playbackMatchesMusic(musicPlayback, musicSelection.uri))
  )
    return;
  return musicSelection;
}
export function syncMusicTaskContext() {
  if (window.hqBridge?.refreshMusicDock()) return;
  const selection = musicNotesSelection();
  const source = selection && findMusicTaskSource(selection.taskId, selection.uri);
  musicDock.querySelector('[data-music-action="notes"]').hidden = !source;
  const context = musicDock.querySelector('[data-music-task-context]');
  context.hidden = !source;
  const isAlbum = Boolean(source && selection.uri.startsWith('spotify:album:'));
  const canAutoplay =
    isAlbum && Boolean(musicResume || playbackMatchesMusic(musicPlayback, selection.uri));
  musicDock.querySelector('[data-music-autoplay-option]').hidden = !canAutoplay;
  musicAutoplay.checked = Boolean(canAutoplay && musicAutoplaySelection === selection);
  musicAutoplay.disabled = musicBusy || Boolean(musicRestore) || !canAutoplay;
  const bookmark = isAlbum && musicTaskBookmark(source.task);
  const trackPosition = musicDock.querySelector('[data-music-album-track]');
  const number =
    !bookmark?.finished && bookmark?.albumTrack
      ? `Track ${bookmark.albumTrack} of ${bookmark.albumTotal}`
      : '';
  if (trackPosition.textContent !== number) trackPosition.textContent = number;
  trackPosition.hidden = !number;
  if (!source) return;
  const link = context.querySelector('a');
  if (link.textContent !== source.task.text) link.textContent = source.task.text;
  link.href = routeHref(source.list.href ?? DASHBOARD_PORTAL_ID);
}
export function currentMusicPosition() {
  const duration = musicPlayback?.duration ?? 0;
  const elapsed = musicPlayback?.paused === false ? performance.now() - musicStateTime : 0;
  return Math.round(Math.max(0, Math.min(duration, (musicPlayback?.position ?? 0) + elapsed)));
}
export function musicAlbumTrackNumber(reference, track) {
  const indices = musicAlbumOrder.get(reference)?.indices;
  return indices?.get(track?.uri) ?? indices?.get(track?.linked_from?.uri);
}
function musicBookmarkAlbumTrackNumber(order, bookmark) {
  if (!order?.complete) return;
  return (
    order.indices.get(bookmark.track) ??
    (bookmark.albumTotal === order.total ? bookmark.albumTrack : undefined)
  );
}
function musicBookmarkMatchesTrack(reference, bookmark, track) {
  if (!track) return false;
  if (track.uri === bookmark.track) return true;
  if (!reference.startsWith('spotify:album:')) return false;
  if (track.linked_from?.uri === bookmark.track) return true;
  const savedTrackNumber = musicBookmarkAlbumTrackNumber(musicAlbumOrder.get(reference), bookmark);
  return Boolean(savedTrackNumber && musicAlbumTrackNumber(reference, track) === savedTrackNumber);
}
export function playbackMusicBookmark(reference, previous) {
  const track = musicPlayback?.track_window?.current_track;
  const bookmark = {
    track: track?.uri,
    title: (track?.name ?? '').slice(0, 250),
    position: currentMusicPosition(),
    duration: musicPlayback?.duration,
  };
  const order = musicAlbumOrder.get(reference);
  const trackNumber = musicAlbumTrackNumber(reference, track);
  if (trackNumber) {
    bookmark.albumTrack = trackNumber;
    bookmark.albumTotal = order.total;
  } else if (previous?.albumTrack && previous.track === bookmark.track) {
    bookmark.albumTrack = previous.albumTrack;
    bookmark.albumTotal = previous.albumTotal;
  }
  if (validMusicBookmark(bookmark)) return bookmark;
}
export function loadVisibleMusicAlbumOrders() {
  if (!spotifyConnection?.refreshToken || sandboxPreview) return;
  for (const {
    dataset: { musicTask, playMusic },
  } of document.querySelectorAll('[data-music-task]')) {
    if (!playMusic.startsWith('spotify:album:')) continue;
    const bookmark = findMusicTask(musicTask, playMusic)?.spotifyProgress;
    if (bookmark && !bookmark.finished && !bookmark.albumTrack) void loadMusicAlbumOrder(playMusic);
  }
}
export function loadMusicAlbumOrder(reference) {
  if (!reference?.startsWith('spotify:album:') || sandboxPreview) return;
  const cached = musicAlbumOrder.get(reference);
  if (cached && (cached.complete || cached.pending || cached.retryAfter > Date.now()))
    return cached.pending;
  const order = {
    indices: new Map(),
    tracks: [],
    total: 0,
  };
  musicAlbumOrder.set(reference, order);
  order.pending = fetchMusicAlbumOrder(reference, order);
  return order.pending;
}
export async function fetchMusicAlbumOrder(reference, order) {
  try {
    const token = await spotifyAccessToken();
    const id = reference.slice('spotify:album:'.length);
    let offset = 0;
    do {
      const url = `https://api.spotify.com/v1/albums/${id}/tracks?limit=50&offset=${offset}`;
      const response = await fetch(url, {
        headers: {
          Authorization: 'Bearer ' + token,
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) break;
      const { items, total } = await response.json();
      if (
        !Array.isArray(items) ||
        !items.length ||
        !Number.isSafeInteger(total) ||
        total < offset + items.length
      )
        break;
      order.total = total;
      items.forEach((track, index) => {
        const number = offset + index + 1;
        if (track?.uri) {
          order.indices.set(track.uri, number);
          order.tracks.push({
            uri: track.uri,
            title: track.name,
            duration: track.duration_ms,
            number,
          });
        }
        if (track?.linked_from?.uri) order.indices.set(track.linked_from.uri, number);
      });
      offset += items.length;
    } while (offset < order.total);
    order.complete = order.total > 0 && offset === order.total;
  } catch {
    // A track title and position are still available from the player.
  }
  delete order.pending;
  if (!order.complete) order.retryAfter = Date.now() + 60_000;
  else recoverMusicAlbumBookmarks(reference, order);
  if (musicSelection?.uri === reference) {
    if (!musicStarting && musicPlayback) verifyMusicRestore(musicPlayback);
    rememberMusicPosition(true);
    syncPlayingTaskButtons();
    syncMusicTaskContext();
    watchMusicAlbumEnd();
  }
}
export function recoverMusicAlbumBookmarks(reference, order) {
  let changed = false;
  for (const { items } of taskLists(state)) {
    for (const task of items) {
      if (task.spotify !== reference) continue;
      const bookmark = task.spotifyProgress;
      if (!bookmark || bookmark.finished || bookmark.albumTrack) continue;
      let albumTrack = order.indices.get(bookmark.track);
      let track = bookmark.track;
      if (!albumTrack && bookmark.title) {
        const matches = order.tracks.filter(
          (entry) =>
            entry.title === bookmark.title && Math.abs(entry.duration - bookmark.duration) <= 2000,
        );
        if (matches.length === 1) {
          albumTrack = matches[0].number;
          track = matches[0].uri;
        }
      }
      if (!albumTrack) continue;
      task.spotifyProgress = {
        ...bookmark,
        track,
        albumTrack,
        albumTotal: order.total,
      };
      changed = true;
    }
  }
  if (changed) save();
  for (const button of document.querySelectorAll('[data-music-task]')) {
    if (button.dataset.playMusic !== reference) continue;
    const task = findMusicTask(button.dataset.musicTask, reference);
    if (task) syncMusicTaskButton(button, task);
  }
}
export function rememberMusicPosition(writeTask = false) {
  if (!musicPlayback || musicStarting || musicRestore) return;
  const track = musicPlayback.track_window?.current_track;
  const context = musicPlayback.context?.uri;
  const selection = playbackMatchesMusic(musicPlayback, musicSelection?.uri)
    ? musicSelection
    : {
        uri:
          spotifyReferencePattern.test(context ?? '') &&
          playbackMatchesMusic(musicPlayback, context)
            ? context
            : track?.uri,
        label: (track?.name ?? '').slice(0, 250),
      };
  const task = writeTask && findMusicTask(selection.taskId, selection.uri);
  const bookmark = playbackMusicBookmark(selection.uri, task?.spotifyProgress);
  if (!bookmark) return;
  saveMusicSession(selection, bookmark, musicPlayback.paused === false);
  if (!task) return;
  const previous = task.spotifyProgress;
  if (
    previous?.track === bookmark.track &&
    previous.position === bookmark.position &&
    previous.albumTrack === bookmark.albumTrack &&
    previous.albumTotal === bookmark.albumTotal &&
    !previous.finished
  )
    return;
  writeMusicTaskBookmark(task, bookmark);
}
export function writeMusicTaskBookmark(task, bookmark) {
  task.spotifyProgress = bookmark;
  save();
  for (const button of document.querySelectorAll('[data-music-task]')) {
    if (button.dataset.musicTask !== task.id || button.dataset.playMusic !== task.spotify) continue;
    syncMusicTaskButton(button, task);
  }
}
export function saveMusicSession(selection, bookmark, playing) {
  const snapshot = {
    ...selection,
    bookmark,
    updated: Date.now(),
    playing,
    autoplay: selection === musicAutoplaySelection && !bookmark.finished,
  };
  try {
    const serialized = JSON.stringify(snapshot);
    sessionStorage.setItem(musicSessionKey, serialized);
    if (selection.uri === backgroundMusic() && !selection.taskId)
      sessionStorage.setItem(musicBackgroundSessionKey, serialized);
  } catch {}
}
export function clearMusicRestore() {
  clearTimeout(musicRestore?.timer);
  musicRestore = undefined;
}
export function verifyMusicRestore(playback) {
  const restore = musicRestore;
  if (
    !restore ||
    !playbackMatchesMusic(playback, restore.selection.uri) ||
    !musicBookmarkMatchesTrack(
      restore.selection.uri,
      restore.bookmark,
      playback.track_window.current_track,
    ) ||
    !Number.isFinite(playback.position)
  )
    return;
  if (playback.position >= restore.position - 2500) {
    clearMusicRestore();
    musicMessage = '';
    return;
  }
  if (restore.seekIssued || restore.failed || playback.disallows?.seeking) return;
  restore.seekIssued = true;
  musicMessage = 'Restoring your saved position…';
  restore.device.player.seek(restore.position).catch(() => {
    if (musicRestore !== restore) return;
    restore.failed = true;
    musicStatus('Spotify didn’t reach the saved position. Use Resume to try again.');
  });
}
export function finishedMusicTask() {
  return (
    !musicPlayback &&
    !musicResume &&
    findMusicTask(musicSelection?.taskId, musicSelection?.uri)?.spotifyProgress?.finished
  );
}
export function finalMusicAlbumTrack() {
  if (
    musicPlayback?.paused !== false ||
    musicStarting ||
    musicRestore ||
    musicSeeking ||
    !musicSelection?.taskId
  )
    return;
  const { uri, taskId } = musicSelection;
  const track = musicPlayback.track_window?.current_track;
  if (
    !track ||
    track.uri === musicSkippedTrack ||
    !uri.startsWith('spotify:album:') ||
    !playbackMatchesMusic(musicPlayback, uri)
  )
    return;
  const task = findMusicTask(taskId, uri);
  if (!task) return;
  const bookmark = playbackMusicBookmark(uri, task.spotifyProgress);
  if (
    bookmark?.albumTrack &&
    bookmark.albumTrack === bookmark.albumTotal &&
    (musicAlbumOrder.get(uri)?.complete || task.spotifyProgress?.track === bookmark.track)
  )
    return {
      task,
      bookmark,
    };
}
export function watchMusicAlbumEnd() {
  clearTimeout(musicAlbumEndTimer);
  const final = finalMusicAlbumTrack();
  const device = musicDevice;
  if (!final || !device?.id) return;
  const playback = musicPlayback;
  // The SDK's state-change event can arrive late. Check the device at the expected end too.
  musicAlbumEndTimer = setTimeout(
    async () => {
      try {
        const latest = await device.player.getCurrentState();
        if (
          latest &&
          musicDevice === device &&
          musicPlayback === playback &&
          finalMusicAlbumTrack()
        )
          updateMusicPlayback(latest);
      } catch {}
    },
    Math.max(350, final.bookmark.duration - final.bookmark.position),
  );
}
export function finishMusicAlbum(playback) {
  const final = playback && finalMusicAlbumTrack();
  if (!final || final.bookmark.duration - final.bookmark.position > 1200) return false;
  const nextTrack = playback.track_window?.current_track;
  if (!nextTrack || !Number.isFinite(playback.position)) return false;
  const matching = playbackMatchesMusic(playback, musicSelection.uri);
  const sameTrack = nextTrack.uri === final.bookmark.track;
  const previousTracks = playback.track_window.previous_tracks ?? [];
  const followedFinalTrack =
    !sameTrack && previousTracks.some((track) => track.uri === final.bookmark.track);
  const startedOver =
    playback.position < 1200 && playback.position + 1200 < final.bookmark.position;
  const reachedEnd = playback.paused && sameTrack && playback.position >= final.bookmark.duration;
  const wentPastEnd =
    followedFinalTrack || (startedOver && (!matching || !sameTrack || playback.paused));
  if (!reachedEnd && !wentPastEnd) return false;
  const selection = musicSelection;
  const device = musicDevice;
  const bookmark = {
    ...final.bookmark,
    position: final.bookmark.duration,
    finished: true,
  };
  musicFinishedSelection = selection;
  musicPlayback = undefined;
  musicPreview = undefined;
  musicMessage = '';
  saveMusicSession(selection, bookmark, false);
  writeMusicTaskBookmark(final.task, bookmark);
  if (musicAutoplaySelection === selection) {
    updateMusicPlayback(playback);
    return true;
  }
  if (playback.paused === false && device?.id) {
    musicAlbumPause = device.player
      .pause()
      .catch(() => {
        if (musicDevice !== device || musicSelection !== selection) return;
        musicFinishedSelection = undefined;
        musicSelection = undefined;
        updateMusicPlayback(playback);
        musicStatus('Album finished. Spotify couldn’t pause playback.');
      })
      .finally(() => {
        musicAlbumPause = undefined;
      });
  }
  syncMusicDock();
  return true;
}
export function backgroundMusic() {
  return state.preferences.music?.background ?? defaultBackgroundMusic;
}
export function backgroundMusicLabel() {
  return spotifyBackgroundPreset(backgroundMusic())?.title ?? 'Background playlist';
}
/** @type {typeof import('../compat/runtime-contracts').showMusicDock} */
export function showMusicDock(open) {
  if (hqBeta && !spotifyConnection?.refreshToken) open = false;
  musicDockExpanded = Boolean(open);
  musicDock.classList.toggle('music-open', open);
  if (!sandboxPreview) {
    try {
      sessionStorage.setItem(musicDockOpenKey, open ? '1' : '0');
    } catch {}
  }
  if (window.hqBridge?.refreshMusicDock()) return;
  musicDetails.hidden = !open;
  const toggle = musicDock.querySelector('[data-music-action="expand"]');
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-label', open ? 'Hide music controls' : 'Show music controls');
  toggle.title = open ? 'Hide music controls' : 'Show music controls';
  for (const control of musicDock.querySelectorAll('.music-skip'))
    control.hidden = !open || !musicPlayback;
  if (open) syncMusicProgress();
}
export function musicTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
export function syncMusicProgress() {
  if (window.hqBridge?.refreshMusicDock()) return;
  const saved = musicResume?.bookmark;
  const duration = musicPlayback?.duration ?? saved?.duration;
  const row = musicDock.querySelector('[data-music-progress]');
  row.hidden = Boolean(musicPending) || !(duration > 0);
  musicSeek.disabled =
    row.hidden || !musicPlayback || musicBusy || musicPlayback.disallows?.seeking === true;
  if (row.hidden || !musicDockExpanded) return;
  const position = musicPreview ?? (musicPlayback ? currentMusicPosition() : saved.position);
  musicSeek.max = String(Math.ceil(duration / 1000));
  if (musicPreview === undefined) musicSeek.value = String(Math.floor(position / 1000));
  musicSeek.style.setProperty('--music-position', `${(100 * position) / duration}%`);
  musicSeek.setAttribute('aria-valuetext', `${musicTime(position)} of ${musicTime(duration)}`);
  musicDock.querySelector('[data-music-elapsed]').textContent = musicTime(position);
  musicDock.querySelector('[data-music-duration]').textContent = musicTime(duration);
}
export function updateMusicPlayback(playback) {
  if (hqBeta && playback?.paused === false) pauseFocusAudio(true);
  if (musicStarting) {
    const { selection, bookmark } = musicStarting;
    const track = playback?.track_window?.current_track;
    // Keep the SDK update if the requested album's track list is still loading.
    const waitingForAlbumTracks =
      playback?.context?.uri === selection.uri && musicAlbumOrder.get(selection.uri)?.pending;
    if (
      track &&
      ((waitingForAlbumTracks && !musicStarting.playback) ||
        (playbackMatchesMusic(playback, selection.uri) &&
          (!bookmark || musicBookmarkMatchesTrack(selection.uri, bookmark, track))))
    ) {
      musicStarting.playback = playback;
    }
    return;
  }
  if (musicFinishedSelection && musicFinishedSelection === musicSelection) {
    const track = playback?.track_window?.current_track;
    const finalTrack = findMusicTask(musicSelection.taskId, musicSelection.uri)?.spotifyProgress
      ?.track;
    if (
      musicAutoplaySelection !== musicSelection ||
      playback?.paused !== false ||
      !track ||
      track.uri === finalTrack
    ) {
      syncMusicDock();
      return;
    }
    // Spotify can report the album end and the next track in separate updates.
    musicSelection = {
      uri: track.uri,
      label: track.name,
    };
    musicFinishedSelection = undefined;
    musicAutoplaySelection = undefined;
  }
  clearTimeout(musicAlbumEndTimer);
  if (finishMusicAlbum(playback)) return;
  const trackChanged =
    musicPlayback?.track_window?.current_track?.uri !== playback?.track_window?.current_track?.uri;
  if (trackChanged) musicPreview = undefined;
  if (trackChanged || (musicSkippedTrack && playback?.position < 1200))
    musicSkippedTrack = undefined;
  if (
    !playback ||
    (playbackMatchesMusic(musicPlayback, musicSelection?.uri) &&
      !playbackMatchesMusic(playback, musicSelection.uri))
  )
    rememberMusicPosition(true);
  musicPlayback = playback;
  musicStateTime = performance.now();
  if (playback) {
    musicResume = undefined;
    verifyMusicRestore(playback);
    if (!playback.paused && !musicRestore && !musicPending) musicMessage = '';
    if (musicSelection?.taskId && playbackMatchesMusic(playback, musicSelection.uri))
      void loadMusicAlbumOrder(musicSelection.uri);
    rememberMusicPosition(trackChanged || playback.paused);
  }
  watchMusicAlbumEnd();
  syncMusicDock();
}
export function musicArtworkUrl(track) {
  const source = track?.album?.images?.[0]?.url;
  if (typeof source === 'string' && source.startsWith('https://')) return source;
}
/** @type {typeof import('../compat/runtime-contracts').syncMusicDock} */
export function syncMusicDock() {
  if (window.hqBridge?.refreshMusicDock()) {
    syncPlayingTaskButtons();
    return;
  }
  const track = !musicPending && musicPlayback?.track_window?.current_track;
  const paused = Boolean(musicPending) || musicPlayback?.paused !== false;
  const resume = !musicPending && Boolean(musicResume || musicRestore?.failed);
  const finished = !musicPending && finishedMusicTask();
  const idle = !musicPending && !musicSelection && !track;
  const action = finished
    ? 'Replay album'
    : idle
      ? `Play ${backgroundMusicLabel()}`
      : resume
        ? 'Resume music'
        : paused
          ? 'Play music'
          : 'Pause music';
  const play = musicDock.querySelector('[data-music-action="toggle"]');
  play.classList.toggle('is-playing', !paused && !resume);
  play.title = action;
  play.setAttribute('aria-label', action);
  play.disabled =
    musicBusy ||
    (!musicPending &&
      !musicRestore?.failed &&
      musicPlayback?.disallows?.[paused ? 'resuming' : 'pausing'] === true);
  const choice = musicSelection?.uri;
  const title = musicDock.querySelector('[data-music-title]');
  title.textContent =
    musicPending?.label ||
    track?.name ||
    musicResume?.bookmark.title ||
    musicSelection?.label ||
    backgroundMusicLabel();
  title.title = title.textContent;
  const secondary = musicDock.querySelector('[data-music-secondary]');
  secondary.textContent =
    track?.artists?.map((artist) => artist.name).join(', ') ||
    (finished
      ? 'Album finished'
      : idle
        ? 'Background music'
        : resume
          ? `Resume at ${musicTime((musicResume?.bookmark ?? musicRestore.bookmark).position)}`
          : (musicPending ?? musicSelection)?.taskId
            ? 'Listening task'
            : 'Spotify');
  const artwork = musicDock.querySelector('[data-music-artwork]');
  const source = musicArtworkUrl(track);
  if (source && artwork.getAttribute('src') !== source) {
    artwork.hidden = false;
    artwork.src = source;
  } else if (!source) {
    artwork.hidden = true;
    artwork.removeAttribute('src');
  }
  const status = musicDock.querySelector('[data-music-status]');
  if (status.textContent !== musicMessage) status.textContent = musicMessage;
  status.hidden = !musicMessage;
  const link = musicDock.querySelector('[data-music-link]');
  link.href =
    spotifyLink(musicPending?.uri ?? (musicMessage ? (musicFallbackUri ?? choice) : track?.uri)) ||
    spotifyLink(choice ?? backgroundMusic());
  const settings = musicDock.querySelector('[data-music-action="settings"]');
  const canConnect = !spotifyConnection?.refreshToken && supportsSpotifySignIn();
  settings.querySelector('[data-music-connect-label]').hidden = !canConnect;
  settings.querySelector('[data-music-settings-icon]').hidden = canConnect;
  const settingsLabel = canConnect ? 'Connect Spotify' : 'Music settings';
  settings.setAttribute('aria-label', settingsLabel);
  settings.title = settingsLabel;
  const background = musicDock.querySelector('[data-music-action="background"]');
  background.textContent =
    backgroundMusic() === defaultBackgroundMusic ? 'Back to jazz' : 'Background music';
  const selected = musicPending?.uri ?? choice;
  background.hidden = !selected || selected === backgroundMusic();
  background.disabled = musicBusy;
  syncMusicTaskContext();
  syncMusicFavoriteButton();
  syncPlayingTaskButtons();
  for (const control of musicDock.querySelectorAll('.music-skip')) {
    const direction = control.dataset.musicAction === 'next' ? 'next' : 'prev';
    control.hidden = !musicDockExpanded || !track;
    control.disabled = musicBusy || musicPlayback?.disallows?.[`skipping_${direction}`] === true;
  }
  syncMusicProgress();
}
export function musicStatus(message = '') {
  musicMessage = message;
  syncMusicDock();
}
export function loadSpotifySdk() {
  if (window.Spotify?.Player) return Promise.resolve();
  spotifySdk ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timeout = setTimeout(fail, 15_000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      reject(Error('Could not load the Spotify player.'));
    }
    window.onSpotifyWebPlaybackSDKReady = () => {
      clearTimeout(timeout);
      resolve();
    };
    script.onerror = fail;
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    script.async = true;
    document.head.append(script);
  }).catch((error) => {
    spotifySdk = undefined;
    throw error;
  });
  return spotifySdk;
}
export function disconnectMusicPlayer() {
  const device = musicDevice;
  musicDevice = undefined;
  musicPlayback = undefined;
  musicPreview = undefined;
  clearTimeout(musicAlbumEndTimer);
  musicSkippedTrack = undefined;
  clearMusicRestore();
  device?.player?.disconnect();
}
export async function connectMusicPlayer() {
  if (musicDevice?.id) return musicDevice;
  if (musicDevice?.connecting) return musicDevice.connecting;
  disconnectMusicPlayer();
  const device = {};
  musicDevice = device;
  device.connecting = (async () => {
    await loadSpotifySdk();
    if (musicDevice !== device) throw Error('Spotify connection changed.');
    await spotifyAccessToken();
    if (musicDevice !== device) throw Error('Spotify connection changed.');
    const player = new window.Spotify.Player({
      name: 'Personal HQ',
      getOAuthToken: (callback) =>
        spotifyAccessToken()
          .then(callback)
          .catch((error) => musicStatus(error.message)),
    });
    device.player = player;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error('Spotify could not connect to this browser.')),
        15_000,
      );
      const fail = (message) => {
        clearTimeout(timeout);
        if (musicDevice !== device) return;
        if (device.connecting) reject(Error(message));
        else musicStatus(message);
      };
      player.addListener('ready', ({ device_id }) => {
        clearTimeout(timeout);
        device.id = device_id;
        resolve(device);
      });
      player.addListener('not_ready', () => {
        if (musicDevice !== device) return;
        rememberMusicPosition(true);
        device.id = undefined;
        musicPlayback = undefined;
        musicPreview = undefined;
        musicStatus('Spotify is offline. Try again when connected.');
      });
      player.addListener('player_state_changed', (playback) => {
        if (musicDevice !== device) return;
        updateMusicPlayback(playback);
      });
      player.addListener('autoplay_failed', () => {
        if (musicDevice === device) musicStatus('Tap play again to start audio in this browser.');
      });
      player.addListener('initialization_error', () =>
        fail('This browser could not start the Spotify player.'),
      );
      player.addListener('authentication_error', () =>
        fail('Spotify could not authenticate. Reconnect in Music settings.'),
      );
      player.addListener('account_error', () => fail('In-app playback requires Spotify Premium.'));
      player.addListener('playback_error', () => fail('Spotify could not play this item.'));
      player
        .connect()
        .then((connected) => {
          if (!connected) fail('Spotify could not connect to this browser.');
        })
        .catch(() => fail('Spotify could not connect to this browser.'));
    });
  })()
    .catch((error) => {
      if (musicDevice === device) disconnectMusicPlayer();
      throw error;
    })
    .finally(() => {
      device.connecting = undefined;
    });
  return device.connecting;
}
/** @param {import('../state/focus-audio').FocusTrackId} track */
export function toggleFocusTrack(track) {
  if (!hqBeta) return;
  return toggleFocusAudio(track, () => {
    if (musicBusy) throw Error('Spotify is busy.');
    showMusicDock(false);
    const device = musicDevice;
    if (!device?.player || musicPlayback?.paused !== false) return;
    rememberMusicPosition(true);
    return device.player.pause().then(() => {
      if (device === musicDevice && musicPlayback?.paused === false)
        updateMusicPlayback({ ...musicPlayback, paused: true });
    });
  });
}
export async function musicCommand(action, reference, label, taskId) {
  if (hqBeta && !spotifyConnection?.refreshToken && action === 'play') {
    const link = spotifyLink(reference);
    if (link) {
      pauseFocusAudio(true);
      window.open(link, '_blank', 'noopener,noreferrer');
    }
    return;
  }
  if (musicBusy) return;
  musicFallbackUri = reference;
  const requested = reference
    ? {
        uri: reference,
        label,
        taskId,
      }
    : undefined;
  const pending = musicPending;
  const selection = requested ??
    pending ??
    musicSelection ?? {
      uri: backgroundMusic(),
      label: backgroundMusicLabel(),
    };
  const sameTask =
    taskId &&
    taskId === musicSelection?.taskId &&
    reference === musicSelection.uri &&
    !musicRestore?.failed &&
    playbackMatchesMusic(musicPlayback, reference);
  const background =
    selection.uri === backgroundMusic() && readMusicSession(musicBackgroundSessionKey);
  const backgroundBookmark = background?.uri === selection.uri ? background.bookmark : undefined;
  if (!spotifyConnection?.refreshToken) {
    musicPending = selection;
    showMusicDock(true);
    musicStatus(supportsSpotifySignIn() ? 'Connect Spotify to play in HQ.' : spotifyAddressHelp);
    return;
  }
  if (navigator.onLine === false) {
    musicPending = selection;
    showMusicDock(true);
    musicStatus('Spotify playback needs an internet connection.');
    return;
  }
  if (hqBeta) pauseFocusAudio(true);
  musicBusy = true;
  musicStatus(musicDevice?.id ? '' : 'Connecting to Spotify…');
  try {
    // Call during the original click so Safari can grant audio playback.
    const activation = musicDevice?.player?.activateElement();
    if (musicPlayback) rememberMusicPosition(true);
    await activation;
    await musicAlbumPause;
    const device = await connectMusicPlayer();
    musicStatus();
    if (((action === 'toggle' && !pending) || sameTask) && musicPlayback && !musicRestore?.failed) {
      musicPending = undefined;
      await device.player.togglePlay();
    } else if (action === 'next' || action === 'previous') {
      musicSkippedTrack = musicPlayback?.track_window?.current_track?.uri;
      clearTimeout(musicAlbumEndTimer);
      try {
        await (action === 'next' ? device.player.nextTrack() : device.player.previousTrack());
      } catch (error) {
        musicSkippedTrack = undefined;
        watchMusicAlbumEnd();
        throw error;
      }
      clearMusicRestore();
    } else {
      const { uri } = selection;
      const task = findMusicTask(selection.taskId, uri);
      const taskProgress = task?.spotifyProgress;
      const sessionBookmark =
        requested || pending || taskProgress?.finished
          ? undefined
          : (musicRestore?.bookmark ?? musicResume?.bookmark);
      const albumOrderLoading = loadMusicAlbumOrder(uri);
      const progress = sessionBookmark ?? taskProgress ?? backgroundBookmark;
      if (albumOrderLoading && progress && !progress.finished) await albumOrderLoading;
      const saved = sessionBookmark ?? savedMusicTaskBookmark(task) ?? backgroundBookmark;
      const bookmark = saved?.finished || !albumBookmarkMatches(uri, saved) ? undefined : saved;
      const token = await spotifyAccessToken();
      if (device !== musicDevice || !device.id)
        throw Error('Spotify player disconnected. Try again.');
      const start = {
        selection,
        bookmark,
      };
      musicStarting = start;
      const body = uri.startsWith('spotify:track:')
        ? {
            uris: [uri],
          }
        : {
            context_uri: uri,
          };
      if (bookmark) {
        if (body.context_uri) {
          // Resolve the saved slot against this account's playable album catalog.
          const order = musicAlbumOrder.get(uri);
          const trackNumber = musicBookmarkAlbumTrackNumber(order, bookmark);
          const track = order?.tracks?.find((entry) => entry.number === trackNumber);
          body.offset = { uri: track?.uri ?? bookmark.track };
        }
        body.position_ms = Math.min(bookmark.position, Math.max(0, bookmark.duration - 1000));
      }
      const response = await fetch(
        'https://api.spotify.com/v1/me/player/play?device_id=' + encodeURIComponent(device.id),
        {
          method: 'PUT',
          headers: {
            Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        },
      );
      if (response.status === 401) {
        if (spotifyConnection?.accessToken === token)
          putSpotifyConnection({
            ...spotifyConnection,
            expiresAt: 0,
          });
        throw Error('Spotify authorization expired. Press play to retry.');
      }
      if (!response.ok)
        throw Error(
          response.status === 429
            ? 'Spotify is busy. Try again shortly.'
            : 'Spotify could not start playback. Try Open in Spotify.',
        );
      if (device !== musicDevice) return;
      musicSelection = selection;
      musicPending = undefined;
      musicFinishedSelection = undefined;
      musicAutoplaySelection =
        bookmark &&
        musicAutoplaySelection?.taskId === selection.taskId &&
        musicAutoplaySelection?.uri === uri
          ? selection
          : undefined;
      musicSkippedTrack = undefined;
      musicResume = bookmark
        ? {
            bookmark,
          }
        : undefined;
      musicPlayback = undefined;
      musicPreview = undefined;
      clearTimeout(musicAlbumEndTimer);
      musicSkippedTrack = undefined;
      musicStarting = undefined;
      clearMusicRestore();
      if (bookmark) {
        const restore = {
          device,
          selection,
          bookmark,
          position: body.position_ms,
        };
        musicRestore = restore;
        saveMusicSession(selection, bookmark, true);
        restore.timer = setTimeout(async () => {
          if (musicRestore !== restore || musicDevice !== device) return;
          try {
            const playback = await device.player.getCurrentState();
            if (musicRestore === restore && playback) updateMusicPlayback(playback);
          } catch {}
          if (musicRestore !== restore) return;
          restore.failed = true;
          musicStatus('Spotify didn’t reach the saved position. Use Resume to try again.');
        }, 8000);
      }
      if (start.playback) updateMusicPlayback(start.playback);
    }
  } catch (error) {
    if (requested || pending || !musicPlayback) musicPending = selection;
    showMusicDock(true);
    musicStatus(
      error instanceof TypeError ? 'Spotify is unreachable. Check your connection.' : error.message,
    );
  } finally {
    musicStarting = undefined;
    musicBusy = false;
    syncMusicDock();
  }
}
export function openMusicSettings() {
  if (window.hqBridge?.tryMusicSettings()) {
    musicSettings.showModal();
    return;
  }
  if (!comparisonRenderers) return;
  const form = musicSettings.querySelector('form');
  const current = spotifyConnection;
  const connected = Boolean(current?.refreshToken);
  form.elements.clientId.value = current?.clientId ?? '';
  form.querySelector('[data-music-playlist-choices]').hidden = hqBeta && !connected;
  form.querySelector('[value="save"]').hidden = hqBeta && !connected;
  form.querySelector('[value="play"]').hidden = !hqBeta || !connected;
  const playlist = backgroundMusic();
  const preset = spotifyBackgroundPreset(playlist);
  const presets = form.elements.backgroundPreset;
  presets.replaceChildren(
    ...spotifyBackgroundPlaylists.map(({ title, uri }) => new Option(title, uri)),
    new Option('Custom playlist', 'custom'),
  );
  presets.value = preset?.uri ?? 'custom';
  form.elements.background.value = preset ? '' : spotifyLink(playlist);
  musicSettings.querySelector('[data-music-custom-playlist]').hidden = Boolean(preset);
  const supported = supportsSpotifySignIn();
  musicSettings.querySelector('[data-music-redirect]').textContent = supported
    ? spotifyRedirectUri()
    : spotifyAddressHelp;
  musicSettings.querySelector('[data-copy-music-redirect]').hidden = !supported;
  musicSettings.querySelector('[data-music-connection]').textContent = current?.refreshToken
    ? 'Connected in this browser at this HQ address.'
    : 'Spotify is disconnected at this HQ address.';
  musicSettings.querySelector('[data-music-disconnect]').hidden = !current?.refreshToken;
  musicSettings.querySelector('[value="connect"]').textContent = current?.refreshToken
    ? 'Reconnect Spotify'
    : 'Connect Spotify';
  musicSettings.querySelector('[value="connect"]').disabled = !supported;
  musicSettings.querySelector('[data-music-settings-message]').textContent = '';
  musicSettings.showModal();
}
export function initializeMusic() {
  const saved = readMusicSession();
  if (saved && spotifyConnection?.refreshToken) {
    const { uri, label, taskId, bookmark } = saved;
    musicSelection = {
      uri,
      label,
      taskId,
    };
    const task = findMusicTask(taskId, uri);
    if (!bookmark.finished && !task?.spotifyProgress?.finished) {
      musicResume = {
        bookmark,
      };
      if (saved.autoplay && task && uri.startsWith('spotify:album:'))
        musicAutoplaySelection = musicSelection;
    }
  }
  if (!sandboxPreview) {
    try {
      if (sessionStorage.getItem(musicDockOpenKey) === '1') showMusicDock(true);
    } catch {}
  }
  syncMusicDock();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        '--music-dock-height',
        `${musicDock.offsetHeight}px`,
      );
    }).observe(musicDock);
  }
  musicDock.querySelector('[data-music-artwork]').addEventListener('error', (event) => {
    event.currentTarget.hidden = true;
  });
  musicAutoplay.addEventListener('change', () => changeMusicAutoplay(musicAutoplay.checked));
  musicSeek.addEventListener('input', () => previewMusicSeek(musicSeek.value));
  musicSeek.addEventListener('blur', () => {
    if (musicDock.dataset.reactMusicDock === undefined) cancelMusicSeek();
  });
  musicSeek.addEventListener('change', commitMusicSeek);
  setInterval(() => {
    if (document.hidden || musicPlayback?.paused !== false) return;
    if (musicDockExpanded) syncMusicProgress();
    if (musicSelection?.taskId) syncPlayingTaskButtons();
  }, 1000);
  setInterval(() => {
    if (musicPlayback?.paused === false) rememberMusicPosition(true);
  }, 10_000);
  window.addEventListener('pagehide', () => rememberMusicPosition(true));
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) {
      rememberMusicPosition(true);
      return;
    }
    const device = musicDevice;
    const playback = musicPlayback;
    if (document.hidden || !device?.id) return;
    try {
      const latest = await device.player.getCurrentState();
      if (musicDevice === device && musicPlayback === playback) updateMusicPlayback(latest);
    } catch {}
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-react-favorite-action]')) return;
    const remove = event.target.closest('[data-remove-music-favorite]');
    if (remove) {
      const { removeMusicFavorite: id, favoriteArea, favoriteCard } = remove.dataset;
      const owner = portalById(favoriteArea);
      const card = owner?.cards.find(
        (card) => card.id === favoriteCard && card.type === 'music-favorites',
      );
      const pin = remove.closest('[data-dashboard-pin]')?.dataset.dashboardPin;
      removeMusicFavoriteFromView(card, id, favoriteArea, pin, event.detail === 0);
      return;
    }
    const task = event.target.closest('[data-play-music]');
    if (task) {
      const uri = spotifyReference(task.dataset.playMusic);
      if (uri) {
        showMusicDock(true);
        const { musicTask: id, musicLabel: label } = task.dataset;
        void musicCommand('play', uri, label, id);
      }
      return;
    }
    const { musicAction: action } = event.target.closest('[data-music-action]')?.dataset ?? {};
    if (event.target.closest('[data-react-music-action]')) return;
    if (runMusicDockAction(action)) event.preventDefault();
  });
  musicDock.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !musicDockExpanded) return;
    event.preventDefault();
    showMusicDock(false);
    musicDock.querySelector('[data-music-action="expand"]').focus();
  });
  musicSettings.addEventListener('change', (event) => {
    if (musicSettings.dataset.reactMusicSettings !== undefined) return;
    if (event.target.name === 'backgroundPreset')
      musicSettings.querySelector('[data-music-custom-playlist]').hidden =
        event.target.value !== 'custom';
  });
  musicSettings.addEventListener('submit', async (event) => {
    if (musicSettings.dataset.reactMusicSettings !== undefined) return;
    const action = event.submitter?.value;
    if (action === 'cancel') return;
    event.preventDefault();
    const { clientId, background, backgroundPreset } = event.target.elements;
    const message = musicSettings.querySelector('[data-music-settings-message]');
    const result = applyMusicSettings(
      {
        clientId: clientId.value,
        background: backgroundPreset.value === 'custom' ? background.value : backgroundPreset.value,
      },
      action,
    );
    if (!result.ok) {
      message.textContent = result.error;
      return;
    }
    if (action !== 'connect') {
      musicSettings.close();
      if (action === 'play') playMusicSettingsPlaylist();
      return;
    }
    try {
      event.submitter.disabled = true;
      if (hqBeta) pauseFocusAudio(true);
      await beginSpotifySignIn(clientId.value.trim(), musicPending);
    } catch (error) {
      message.textContent = error.message;
      event.submitter.disabled = false;
    }
  });
  musicSettings.querySelector('[data-copy-music-redirect]').addEventListener('click', async () => {
    musicSettings.querySelector('[data-music-settings-message]').textContent =
      await copyMusicRedirect();
  });
  musicSettings
    .querySelector('[data-music-disconnect]')
    .addEventListener('click', disconnectMusicSettings);
  musicSettings.addEventListener('close', () => {
    if (!musicSettings.open) window.hqBridge?.closeMusicSettingsView();
  });
  if (sandboxPreview) return;
  completeSpotifySignIn()
    .then((result) => {
      if (!result) {
        const isReload = performance.getEntriesByType?.('navigation')[0]?.type === 'reload';
        if (musicResume && saved?.playing && isReload && Date.now() - saved.updated < 60_000) {
          void musicCommand('restore');
        }
        return;
      }
      const { message, selection } = result;
      if (
        spotifyReferencePattern.test(selection?.uri ?? '') &&
        typeof selection.label === 'string' &&
        (!selection.taskId || findMusicTask(selection.taskId, selection.uri))
      )
        musicPending = selection;
      showMusicDock(true);
      musicStatus(message);
      render();
      if (spotifyConnection?.refreshToken)
        void connectMusicPlayer().catch((error) => musicStatus(error.message));
    })
    .catch((error) => {
      showMusicDock(true);
      musicStatus(error.message);
    });
}
export function setMusicAutoplaySelection(next) {
  return (musicAutoplaySelection = next);
}
export function setMusicPreview(next) {
  return (musicPreview = next);
}
export function setMusicSeeking(next) {
  return (musicSeeking = next);
}
export function setMusicSelection(next) {
  return (musicSelection = next);
}
export function setMusicResume(next) {
  return (musicResume = next);
}
export function setMusicPending(next) {
  return (musicPending = next);
}
export function setMusicFinishedSelection(next) {
  return (musicFinishedSelection = next);
}
let initialized = false;
export function initializeMusicModule() {
  if (initialized) return;
  initialized = true;
  musicDock = document.querySelector('#music-dock');
  if (hqBeta) musicDock.setAttribute('aria-label', 'Music');
  musicDetails = musicDock.querySelector('#music-details');
  musicSettings = document.querySelector('#music-settings');
  musicSeek = musicDock.querySelector('[data-music-seek]');
  musicAutoplay = musicDock.querySelector('[data-music-autoplay]');
  musicStateTime = 0;
  musicBusy = false;
  musicMessage = '';
  musicDockExpanded = false;
  musicAlbumOrder = new Map();
}
