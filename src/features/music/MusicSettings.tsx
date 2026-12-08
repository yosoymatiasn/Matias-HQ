import { useState } from 'react';
import type { FormEvent } from 'react';
import { hqBeta } from '../../domain/release-mode';
import {
  spotifyBackgroundPlaylists,
  spotifyBackgroundPreset,
} from '../../domain/spotify-reference';
import { Disclosure } from '../../components/editor/Disclosure';
import type { MusicSettingsSession } from '../../state/music-settings';
import { FocusTracks } from './FocusTracks';
export function MusicSettings({ session }: { session: MusicSettingsSession }) {
  const { opening } = session;
  const savedPreset = spotifyBackgroundPreset(opening.initial.background);
  const [backgroundPreset, setBackgroundPreset] = useState<string>(savedPreset?.uri ?? 'custom'),
    [customBackground, setCustomBackground] = useState(
      savedPreset ? '' : opening.initial.background,
    ),
    [clientId, setClientId] = useState(opening.initial.clientId),
    [message, setMessage] = useState(''),
    [playlistMessage, setPlaylistMessage] = useState(''),
    [connecting, setConnecting] = useState(false);
  const playlists = (
    <>
      <label>
        Background playlist
        <select
          name="backgroundPreset"
          value={backgroundPreset}
          onChange={(event) => setBackgroundPreset(event.currentTarget.value)}
        >
          {spotifyBackgroundPlaylists.map(({ title, uri }) => (
            <option key={uri} value={uri}>
              {title}
            </option>
          ))}
          <option value="custom">Custom playlist</option>
        </select>
      </label>
      <div hidden={backgroundPreset !== 'custom'} data-music-custom-playlist>
        <label>
          Spotify playlist link
          <input
            name="background"
            type="text"
            inputMode="url"
            maxLength={400}
            placeholder="Paste a Spotify playlist link"
            autoComplete="off"
            value={customBackground}
            onChange={(event) => setCustomBackground(event.currentTarget.value)}
          />
        </label>
      </div>
    </>
  );
  const settings = (
    <>
      <p className="music-setup-help" data-music-connection>
        {opening.connectionLabel}
      </p>
      {!hqBeta && playlists}
      <label>
        Spotify Client ID
        <input
          name="clientId"
          type="text"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={32}
          autoComplete="off"
          value={clientId}
          onChange={(e) => setClientId(e.currentTarget.value)}
        />
      </label>
      <p className="music-setup-help">
        Create an app in the{' '}
        <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener noreferrer">
          Spotify developer dashboard ↗
        </a>
        , enable Web API and Web Playback SDK, and add this redirect URI.
      </p>
      <div className="music-redirect-row">
        <code className="music-redirect" data-music-redirect>
          {opening.redirect}
        </code>
        <button
          type="button"
          className="text-button"
          data-copy-music-redirect
          hidden={!opening.supported}
          onClick={() =>
            void session.copyRedirect().then((result) => {
              if (result) setMessage(result);
            })
          }
        >
          Copy
        </button>
      </div>
      <p className="music-setup-help" data-music-settings-message role="status">
        {message}
      </p>
      {(!hqBeta || opening.connected) && (
        <button
          type="button"
          className="text-button"
          data-music-disconnect
          hidden={!opening.connected}
          onClick={() => session.disconnect()}
        >
          Disconnect Spotify
        </button>
      )}
    </>
  );
  const connectButton = (
    <button
      type="submit"
      value="connect"
      className="primary"
      disabled={!opening.supported || connecting}
    >
      {opening.connectLabel}
    </button>
  );
  const saveButton = (
    <button type="submit" value="save">
      Save playlist
    </button>
  );
  const closeButton = (
    <button type="submit" value="cancel">
      Close
    </button>
  );
  const submit = async (
    event: FormEvent<HTMLFormElement>,
    fallback: 'connect' | 'save' | 'play',
  ) => {
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? fallback;
    if (action === 'cancel') return;
    event.preventDefault();
    if (action !== 'save' && action !== 'connect' && action !== 'play') return;
    if (action === 'connect') {
      setConnecting(true);
      setMessage('');
    } else if (hqBeta) {
      setPlaylistMessage('');
    } else {
      setMessage('');
    }
    const background = backgroundPreset === 'custom' ? customBackground : backgroundPreset;
    const result = await session.submit(action, { background, clientId });
    if (!result.ok) {
      setConnecting(false);
      if (result.error) {
        if (hqBeta && action !== 'connect') setPlaylistMessage(result.error);
        else setMessage(result.error);
      }
    }
  };
  if (!hqBeta)
    return (
      <form method="dialog" onSubmit={(event) => void submit(event, 'save')}>
        <h2 id="music-settings-title">Music settings</h2>
        {settings}
        <div className="dialog-actions">
          {closeButton}
          {saveButton}
          {connectButton}
        </div>
      </form>
    );
  return (
    <>
      <h2 id="music-settings-title">Music</h2>
      <FocusTracks toggle={session.toggleFocusTrack} />
      {opening.connected && (
        <section className="music-playlists" aria-labelledby="music-playlists-title">
          <h3 id="music-playlists-title">Spotify playlists</h3>
          <form method="dialog" onSubmit={(event) => void submit(event, 'play')}>
            {playlists}
            <p className="music-setup-help" role="status">
              {playlistMessage}
            </p>
            <div className="dialog-actions">
              <button type="submit" value="play" className="primary">
                Play playlist
              </button>
              {saveButton}
            </div>
          </form>
        </section>
      )}
      <Disclosure
        label="Advanced Spotify setup"
        summary={opening.connected ? 'Connected' : undefined}
      >
        <form method="dialog" onSubmit={(event) => void submit(event, 'connect')}>
          {settings}
          <div className="dialog-actions">{connectButton}</div>
        </form>
      </Disclosure>
      <form method="dialog">
        <div className="dialog-actions">{closeButton}</div>
      </form>
    </>
  );
}
