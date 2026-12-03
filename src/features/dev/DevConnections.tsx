export function DevConnections() {
  return (
    <details className="dev-connections">
      <summary>APIs &amp; connections</summary>
      <dl>
        <div>
          <dt>Spotify</dt>
          <dd>
            The Web API starts playback and the Web Playback SDK streams audio in HQ. Connect in
            <strong>Music settings</strong> using your Spotify app’s Client ID and the redirect URL
            shown there.
          </dd>
          <dd className="dev-connection-links">
            <a
              href="https://developer.spotify.com/dashboard"
              target="_blank"
              rel="noopener noreferrer"
            >
              Developer dashboard
            </a>
            <a
              href="https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback"
              target="_blank"
              rel="noopener noreferrer"
            >
              Playback API
            </a>
            <a
              href="https://developer.spotify.com/documentation/web-api/reference/get-an-albums-tracks"
              target="_blank"
              rel="noopener noreferrer"
            >
              Album tracks API
            </a>
            <a
              href="https://developer.spotify.com/documentation/web-playback-sdk"
              target="_blank"
              rel="noopener noreferrer"
            >
              Player SDK
            </a>
            <a
              href="https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow"
              target="_blank"
              rel="noopener noreferrer"
            >
              Sign-in (PKCE)
            </a>
          </dd>
        </div>
        <div>
          <dt>Open-Meteo</dt>
          <dd>
            Forecasts power the weather header and clothing tip. Geocoding powers city search. Both
            use public endpoints without an API key.
          </dd>
          <dd className="dev-connection-links">
            <a href="https://open-meteo.com/en/docs" target="_blank" rel="noopener noreferrer">
              Forecast API
            </a>
            <a
              href="https://open-meteo.com/en/docs/geocoding-api"
              target="_blank"
              rel="noopener noreferrer"
            >
              Geocoding API
            </a>
          </dd>
        </div>
        <div>
          <dt>National Weather Service</dt>
          <dd>
            The Points API checks whether the selected location has an NWS forecast for the detailed
            weather link.
          </dd>
          <dd className="dev-connection-links">
            <a
              href="https://www.weather.gov/documentation/services-web-api"
              target="_blank"
              rel="noopener noreferrer"
            >
              NWS API docs
            </a>
          </dd>
        </div>
        <div>
          <dt>Obsidian</dt>
          <dd>
            Daily history and note links open files in your local vault through
            <code>obsidian://</code> links.
          </dd>
          <dd className="dev-connection-links">
            <a href="https://obsidian.md/help/uri" target="_blank" rel="noopener noreferrer">
              Obsidian URI docs
            </a>
          </dd>
        </div>
        <div>
          <dt>Trello and Google Calendar</dt>
          <dd>
            The Trello board above and the calendar in your profile menu are shortcuts. They open
            those apps without syncing data to HQ.
          </dd>
          <dd className="dev-connection-links">
            <a href="https://calendar.google.com/" target="_blank" rel="noopener noreferrer">
              Google Calendar
            </a>
          </dd>
        </div>
        <div>
          <dt>Google Fonts</dt>
          <dd>
            Loads DM Sans and Libre Caslon Display. HQ uses fallback fonts if the stylesheet is
            unavailable.
          </dd>
          <dd className="dev-connection-links">
            <a
              href="https://developers.google.com/fonts/docs/getting_started"
              target="_blank"
              rel="noopener noreferrer"
            >
              Fonts CSS docs
            </a>
          </dd>
        </div>
      </dl>
    </details>
  );
}
