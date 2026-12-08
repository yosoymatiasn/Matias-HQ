import { useRef, useState } from 'react';
import { hqBeta } from '../../domain/release-mode';
import { spotifyLink, spotifyReference } from '../../domain/spotify-reference';
import { Disclosure } from '../../components/editor/Disclosure';
import type { MusicSettingsSession } from '../../state/music-settings';
function SpotifyLinkLauncher({ playlist }: { playlist: string }) {
  const [value, setValue] = useState('');
  const openLink = useRef<HTMLAnchorElement>(null);
  const hasLink = Boolean(value.trim());
  const link = hasLink ? spotifyLink(spotifyReference(value)) : playlist;

  return (
    <div className="music-link-launcher">
      <label>
        Spotify link
        <input
          name="spotifyLink"
          inputMode="url"
          maxLength={400}
          autoComplete="off"
          placeholder="Paste a track, album, or playlist link"
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            openLink.current?.click();
          }}
        />
      </label>
      {link ? (
        <a ref={openLink} href={link} target="_blank" rel="noopener noreferrer">
          {hasLink ? 'Open in Spotify' : 'Open background playlist in Spotify'}
        </a>
      ) : (
        <p className="music-setup-help" role="status">
          Paste a track, album, or playlist link from open.spotify.com.
        </p>
      )}
    </div>
  );
}

export function MusicSettings({ session }: { session: MusicSettingsSession }) {
  const { opening } = session;
  const [background, setBackground] = useState(opening.initial.background),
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
        <input
          name="background"
          type="text"
          inputMode="url"
          maxLength={400}
          placeholder="Paste a Spotify playlist link"
          autoComplete="off"
          value={background}
          onChange={(e) => setBackground(e.currentTarget.value)}
        />
      </label>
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
          <SpotifyLinkLauncher playlist={opening.initial.background} />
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
