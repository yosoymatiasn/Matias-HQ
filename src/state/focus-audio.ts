import { focusTrackUrls } from '../features/music/focus-tracks/urls';

export const focusTracks = [
  { id: 'quiet-keys', title: 'Quiet Keys', description: 'Soft electric piano' },
  { id: 'slow-current', title: 'Slow Current', description: 'Slow ambient chords' },
  { id: 'coffee-house-bump', title: 'Coffee House Bump', description: 'Coffeehouse jazz' },
] as const;

export type FocusTrackId = (typeof focusTracks)[number]['id'];

type FocusAudioView = Readonly<{
  track?: FocusTrackId;
  status: 'idle' | 'loading' | 'playing' | 'paused';
  volume: number;
  deviceVolume: boolean;
  error?: string;
}>;

const listeners = new Set<() => void>();
let view: FocusAudioView = { status: 'idle', volume: 45, deviceVolume: false };
let audio: HTMLAudioElement | undefined;
let loadedTrack: FocusTrackId | undefined;
let request = 0;

export const getFocusAudio = () => view;
export function subscribeFocusAudio(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(update: Partial<FocusAudioView>) {
  view = Object.freeze({ ...view, ...update });
  listeners.forEach((listener) => listener());
}

function setPlayerVolume(player: HTMLAudioElement, volume: number) {
  try {
    player.volume = volume;
    return player.volume === volume;
  } catch {
    return false;
  }
}

function createAudio() {
  const player = new Audio();
  player.preload = 'none';
  player.loop = true;
  if (!setPlayerVolume(player, 0.5)) publish({ deviceVolume: true });
  player.addEventListener('pause', () => {
    if (view.status === 'playing' && player.paused) publish({ status: 'paused' });
  });
  player.addEventListener('play', () => {
    if (view.track && view.status === 'paused' && !player.paused)
      publish({ status: 'playing', error: undefined });
  });
  player.addEventListener('error', () => {
    if (view.status === 'playing' && player.error)
      publish({ status: 'paused', error: 'Could not play this track. Try again.' });
  });
  return player;
}

export function setFocusVolume(volume: number) {
  if (view.deviceVolume || !Number.isFinite(volume) || volume < 0 || volume > 100) return;
  if (audio && !setPlayerVolume(audio, volume / 100)) {
    publish({ deviceVolume: true });
    return;
  }
  publish({ volume });
}

export function pauseFocusAudio(release = false) {
  if (!view.track) return;
  request++;
  audio?.pause();
  publish({
    status: release ? 'idle' : 'paused',
    track: release ? undefined : view.track,
    error: undefined,
  });
}

export async function toggleFocusAudio(
  track: FocusTrackId,
  beforePlay: () => void | Promise<void>,
) {
  const source = focusTrackUrls[track];
  if (!source) return;
  if (view.track === track && (view.status === 'playing' || view.status === 'loading')) {
    pauseFocusAudio();
    return;
  }
  const pending = ++request;
  audio?.pause();
  publish({ track, status: 'loading', error: undefined });
  try {
    const transition = beforePlay();
    if (transition) await transition;
  } catch {
    if (pending === request)
      publish({ status: 'paused', error: 'Could not pause Spotify. Try again.' });
    return;
  }
  if (pending !== request) return;
  const player = (audio ??= createAudio());
  setFocusVolume(view.volume);
  if (loadedTrack !== track || player.error) {
    loadedTrack = track;
    player.src = source;
  }
  try {
    await player.play();
    if (pending === request) publish({ status: 'playing' });
  } catch {
    if (pending === request)
      publish({ status: 'paused', error: 'Could not play this track. Tap Play to try again.' });
  }
}
