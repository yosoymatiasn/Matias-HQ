import { useSyncExternalStore } from 'react';
import {
  focusTracks,
  getFocusAudio,
  setFocusVolume,
  subscribeFocusAudio,
} from '../../state/focus-audio';
import type { FocusTrackId } from '../../state/focus-audio';

export function FocusTracks({ toggle }: { toggle(track: FocusTrackId): void }) {
  const audio = useSyncExternalStore(subscribeFocusAudio, getFocusAudio);
  return (
    <section className="focus-music" aria-label="Focus music">
      <ul className="focus-music-tracks">
        {focusTracks.map(({ id, title, description }) => {
          const playing = id === audio.track && audio.status === 'playing';
          const loading = id === audio.track && audio.status === 'loading';
          const label = playing ? 'Pause' : loading ? 'Cancel' : 'Play';
          return (
            <li key={id}>
              <button
                type="button"
                data-active={playing || loading || undefined}
                aria-label={label + ' ' + title}
                onClick={() => toggle(id)}
              >
                <span className="focus-track-info">
                  <strong>{title}</strong>
                  <small>{description}</small>
                </span>
                <span className="focus-track-action">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {audio.deviceVolume ? (
        <p className="music-setup-help">Use your device’s volume controls.</p>
      ) : (
        <label className="focus-music-volume">
          Volume
          <input
            type="range"
            min="0"
            max="100"
            value={audio.volume}
            onChange={(event) => setFocusVolume(event.currentTarget.valueAsNumber)}
          />
        </label>
      )}
      {audio.error && (
        <p className="music-setup-help" role="alert">
          {audio.error}
        </p>
      )}
    </section>
  );
}
