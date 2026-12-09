import { routeHref } from '../../app/navigation';
import type { MusicServices } from './services';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties } from 'react';
import { hqBeta } from '../../domain/release-mode';
import { focusTracks, getFocusAudio, subscribeFocusAudio } from '../../state/focus-audio';

import type { MusicDockAction, MusicDockView } from '../../state/music-dock';
function Artwork({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      data-music-artwork
      alt=""
      referrerPolicy="no-referrer"
      src={src || undefined}
      hidden={!src || failed}
      onError={() => setFailed(true)}
    />
  );
}
function Progress({ bridge, view }: { bridge: MusicServices; view: MusicDockView['progress'] }) {
  const input = useRef<HTMLInputElement>(null);
  // React's onChange follows input events; the player commits only the native change event.
  useLayoutEffect(() => {
    const node = input.current!;
    const commit = () => void bridge.commitMusicSeek();
    node.addEventListener('change', commit);
    return () => node.removeEventListener('change', commit);
  }, [bridge]);
  return (
    <div className="music-progress" data-music-progress hidden={!view.visible}>
      <time data-music-elapsed>{view.elapsed}</time>
      <input
        ref={input}
        type="range"
        data-music-seek
        aria-label="Playback position"
        min="0"
        max={view.max}
        value={view.value}
        disabled={view.disabled}
        aria-valuetext={view.label}
        style={{ '--music-position': view.percent } as CSSProperties}
        onInput={(e) => bridge.previewMusicSeek(Number(e.currentTarget.value))}
        onChange={() => {}}
        onBlur={() => bridge.cancelMusicSeek()}
      />
      <time data-music-duration>{view.duration}</time>
    </div>
  );
}
export function MusicDock({ bridge, view: v }: { bridge: MusicServices; view: MusicDockView }) {
  const action = (name: MusicDockAction) => ({
    'data-music-action': name,
    'data-react-music-action': true,
    onClick: (e: React.MouseEvent) => {
      if (bridge.runMusicDockAction(name)) e.preventDefault();
    },
  });
  const focus = useSyncExternalStore(subscribeFocusAudio, getFocusAudio);
  const focusTrack = focusTracks.find((track) => track.id === focus.track);
  const focusPlaying = focus.status === 'playing';
  const focusLoading = focus.status === 'loading';
  const focusAction = focusPlaying ? 'Pause' : focusLoading ? 'Cancel' : 'Play';
  if (hqBeta && (!v.connected || focusPlaying || focusLoading)) {
    return (
      <>
        <div className="music-summary">
          <button
            type="button"
            className="music-identity"
            {...action('settings')}
            aria-label="Music"
            aria-haspopup="dialog"
          >
            <span className="music-cover" aria-hidden="true">
              ♫
            </span>
            <span className="music-reading">
              <strong>{focusTrack?.title ?? 'Music'}</strong>
            </span>
          </button>
          {focusTrack && (
            <div className="music-transport">
              <button
                type="button"
                className={'music-play' + (focusPlaying || focusLoading ? ' is-playing' : '')}
                {...action('focus-toggle')}
                aria-label={focusAction + ' ' + focusTrack.title}
              >
                <span aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        {v.message && (
          <p className="music-status" role="status">
            {v.message}
          </p>
        )}
      </>
    );
  }
  const expand = v.open ? 'Hide music controls' : 'Show music controls',
    settings = v.canConnect ? 'Connect Spotify' : 'Music settings';
  return (
    <>
      <div className="music-summary">
        <button
          type="button"
          className="music-identity"
          {...action('expand')}
          aria-label={expand}
          aria-controls="music-details"
          aria-describedby="music-playing"
          aria-expanded={v.open}
          title={expand}
        >
          <span className="music-cover" aria-hidden="true">
            <span>♫</span>
            <Artwork key={v.artwork} src={v.artwork} />
          </span>
          <span className="music-reading" id="music-playing">
            <strong data-music-title title={v.title}>
              {v.title}
            </strong>
            <span className="music-meta">
              <small data-music-secondary>{v.secondary}</small>
              <small data-music-album-track hidden={!v.task.albumPosition}>
                {v.task.albumPosition}
              </small>
            </span>
          </span>
          <span className="music-chevron" aria-hidden="true" />
        </button>
        <div className="music-transport">
          <button
            type="button"
            className="music-skip music-previous"
            {...action('previous')}
            aria-label="Previous track"
            title="Previous track"
            hidden={!v.skipVisible}
            disabled={v.previousDisabled}
          >
            <span aria-hidden="true" />
          </button>
          <button
            type="button"
            className={'music-play' + (v.playing ? ' is-playing' : '')}
            {...action('toggle')}
            aria-label={v.action}
            title={v.action}
            disabled={v.playDisabled}
          >
            <span aria-hidden="true" />
          </button>
          <button
            type="button"
            className="music-skip"
            {...action('next')}
            aria-label="Next track"
            title="Next track"
            hidden={!v.skipVisible}
            disabled={v.nextDisabled}
          >
            <span aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="music-status" data-music-status role="status" hidden={!v.message}>
        {v.message}
      </p>
      <div id="music-details" hidden={!v.open}>
        <Progress bridge={bridge} view={v.progress} />
        <div className="music-task-context" data-music-task-context hidden={!v.task.visible}>
          <p>
            Listening for{' '}
            <a {...action('task-source')} href={routeHref(v.task.href)}>
              {v.task.text}
            </a>
          </p>
          <button
            type="button"
            className="music-note"
            {...action('notes')}
            aria-label="Task notes"
            hidden={!v.task.visible}
          >
            Notes
          </button>
        </div>
        <div className="music-listen-options">
          <label
            className="music-autoplay"
            data-music-autoplay-option
            hidden={!v.task.autoplayVisible}
          >
            <input
              type="checkbox"
              data-music-autoplay
              checked={v.task.autoplayChecked}
              disabled={v.task.autoplayDisabled}
              onChange={(e) => bridge.changeMusicAutoplay(e.currentTarget.checked)}
            />{' '}
            Keep playing after this album
          </label>
          <button
            type="button"
            className="music-background"
            {...action('background')}
            hidden={!v.backgroundVisible}
            disabled={v.busy}
          >
            {v.backgroundLabel}
          </button>
        </div>
        <div className="music-tools">
          <button
            type="button"
            className="music-favorite"
            {...action('favorite')}
            aria-pressed={v.favorite.saved}
            hidden={!v.favorite.visible}
            aria-haspopup={v.favorite.hasCard ? undefined : 'dialog'}
            aria-label={
              v.favorite.saved ? 'Saved to Favorites. Remove from Favorites' : 'Save to Favorites'
            }
            title={v.favorite.saved ? 'Remove from Favorites' : 'Save to Favorites'}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m12 3 2.75 5.6 6.2.9-4.5 4.4 1.06 6.2L12 17.2 6.49 20.1l1.06-6.2-4.5-4.4 6.2-.9z" />
            </svg>
            <span data-music-favorite-label>
              {v.favorite.saved ? 'Saved to Favorites' : 'Save to Favorites'}
            </span>
          </button>
          <a data-music-link href={v.link} target="_blank" rel="noopener noreferrer">
            Open in Spotify ↗
          </a>
          <button
            type="button"
            className="music-settings-action"
            {...action('settings')}
            aria-label={settings}
            title={settings}
          >
            <span
              className="music-settings-icon"
              data-music-settings-icon
              aria-hidden="true"
              hidden={v.canConnect}
            >
              ⚙︎
            </span>
            <span data-music-connect-label hidden={!v.canConnect}>
              Connect Spotify
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
