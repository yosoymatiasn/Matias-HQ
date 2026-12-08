import { useState } from 'react';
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
    [connecting, setConnecting] = useState(false);
  const settings = (
    <>
      <p className="music-setup-help" data-music-connection>
        {opening.connectionLabel}
      </p>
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
  const settingsActions = (
    <>
      <button type="submit" value="save">
        Save playlist
      </button>
      <button
        type="submit"
        value="connect"
        className="primary"
        disabled={!opening.supported || connecting}
      >
        {opening.connectLabel}
      </button>
    </>
  );
  return (
    <form
      method="dialog"
      onSubmit={async (e) => {
        const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'save';
        if (action === 'cancel') return;
        e.preventDefault();
        if (action !== 'save' && action !== 'connect') return;
        if (action === 'connect') setConnecting(true);
        const background = backgroundPreset === 'custom' ? customBackground : backgroundPreset;
        const result = await session.submit(action, { background, clientId });
        if (!result.ok) {
          setConnecting(false);
          if (result.error) setMessage(result.error);
        }
      }}
    >
      <h2 id="music-settings-title">{hqBeta ? 'Music' : 'Music settings'}</h2>
      {hqBeta ? (
        <>
          <FocusTracks toggle={session.toggleFocusTrack} />
          <Disclosure
            label="Advanced Spotify setup"
            summary={opening.connected ? 'Connected' : undefined}
          >
            {settings}
            <div className="dialog-actions">{settingsActions}</div>
          </Disclosure>
        </>
      ) : (
        settings
      )}
      <div className="dialog-actions">
        <button type="submit" value="cancel">
          Close
        </button>
        {!hqBeta && settingsActions}
      </div>
    </form>
  );
}
