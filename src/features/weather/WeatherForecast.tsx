import type { ForecastDisplay, WeatherForecastView } from '../../state/weather-forecast';
function ForecastContent({ forecast: f }: { forecast: ForecastDisplay }) {
  return (
    <>
      <div className="weather-forecast-current">
        <span className="weather-forecast-symbol" aria-hidden="true">
          {f.symbol}
        </span>
        <strong>{f.temperature}</strong>
        <div className="weather-current-conditions">
          <span>{f.condition}</span>
          {f.feelsLike !== null && <small>Feels like {f.feelsLike}</small>}
          <small>
            Today · H {f.high} / L {f.low}
          </small>
        </div>
      </div>
      {f.clothingNote && <p className="weather-clothing-note">{f.clothingNote}</p>}
      {f.hours.length > 0 && (
        <section className="weather-forecast-section" aria-labelledby="weather-hours-title">
          <h3 id="weather-hours-title">Next six hours</h3>
          <p>Local time · Chance of precipitation</p>
          <ul className="weather-hour-list">
            {f.hours.map((h, i) => (
              <li key={i}>
                <time dateTime={h.time}>{h.label}</time>
                {h.condition && (
                  <span className="weather-hour-symbol" role="img" aria-label={h.condition}>
                    {h.symbol}
                  </span>
                )}
                <strong>{h.temperature}</strong>
                <span className="weather-hour-precip">{h.precipitation}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="weather-forecast-section" aria-labelledby="weather-days-title">
        <h3 id="weather-days-title">Next three days</h3>
        <table className="weather-day-table" aria-labelledby="weather-days-title">
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Conditions</th>
              <th scope="col">High / low</th>
              <th scope="col" title="Highest hourly chance of precipitation">
                Peak precip.
              </th>
            </tr>
          </thead>
          <tbody>
            {f.days.map((d, i) => (
              <tr key={i}>
                <th scope="row">{d.label}</th>
                <td>{d.condition}</td>
                <td>
                  {d.high} / {d.low}
                </td>
                <td>{d.precipitation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
export function WeatherForecast({ view }: { view: WeatherForecastView }) {
  return (
    <>
      <div className="panel-head">
        <h2 id="weather-forecast-title">{view.title}</h2>
        <form method="dialog">
          <button type="submit" className="portal-icon-button" aria-label="Close forecast">
            ×
          </button>
        </form>
      </div>
      <p className="quiet-message" data-weather-forecast-status role="status">
        {view.status}
      </p>
      <div data-weather-forecast-content>
        {view.forecast && <ForecastContent forecast={view.forecast} />}
      </div>
      <p
        className="weather-forecast-external"
        data-weather-detailed-forecast
        hidden={!view.detailedUrl}
      >
        <a
          href={view.detailedUrl || undefined}
          target="_blank"
          rel="noopener noreferrer"
          title="National Weather Service"
        >
          Detailed forecast <span aria-hidden="true">↗</span>
        </a>
      </p>
      <p className="weather-forecast-credit">
        Weather data from{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
        </a>
      </p>
    </>
  );
}
