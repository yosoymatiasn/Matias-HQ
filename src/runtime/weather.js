import { comparisonRenderers } from '../compat/rendering-mode';
import { save, state } from './app.js';
import { esc } from './html.js';
import { render } from './page-render.js';
import { dashboardWeatherPatch } from './dashboard-header.js';
import { nycValidDate } from './nyc-schedules.js';
import { phoneLayoutQuery } from './page-scroll.js';
import { bindReordering, reorderEntries } from './reorder.js';
/** @type {typeof import('../compat/runtime-contracts').weatherForecastDialog} */
export let weatherForecastDialog;
export let weatherForecastTitle;
export let weatherForecastStatus;
export let weatherForecastContent;
export let weatherDetailedForecast;
/** @type {typeof import('../compat/runtime-contracts').weatherLocationDialog} */
export let weatherLocationDialog;
export let weatherLocationForm;
export let weatherLocationStatus;
export let weatherLocationResults;
export let weatherSavedSection;
export let weatherSavedList;
export let weatherForecastCache;
export const dashboardWeatherCacheKey = 'matias-hq:last-dashboard-weather';
export let weatherFreshMs;
export let dashboardWeatherMaxAgeMs;
export let nwsForecastLinks;
export let weatherRegionNames;
export let weatherLocationSearch;
export let weatherLocationMatches;
export let weatherLocationMessage;
export let openWeatherForecastPlace;
export function validWeatherLocation(place) {
  if (
    typeof place?.name !== 'string' ||
    !place.name.trim() ||
    place.name.length > 120 ||
    !Number.isFinite(place.latitude) ||
    Math.abs(place.latitude) > 90 ||
    !Number.isFinite(place.longitude) ||
    Math.abs(place.longitude) > 180 ||
    (place.region !== undefined &&
      (typeof place.region !== 'string' || place.region.length > 200)) ||
    typeof place.timeZone !== 'string' ||
    place.timeZone.length > 64
  )
    return false;
  try {
    new Intl.DateTimeFormat('en-US', {
      timeZone: place.timeZone,
    });
    return true;
  } catch {
    return false;
  }
}
export function currentWeatherLocation() {
  return savedWeatherLocations()[0];
}
export function weatherDate(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${year}-${month}-${day}`;
}
export function weatherOffsetMinutes(timeZone, now) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    timeZoneName: 'longOffset',
  }).formatToParts(now);
  const offset = parts.find((part) => part.type === 'timeZoneName').value;
  if (offset === 'GMT') return 0;
  const [hours, minutes] = offset.slice(4).split(':').map(Number);
  return (offset[3] === '-' ? -1 : 1) * (hours * 60 + minutes);
}
export function weatherTimeDifference(minutes) {
  if (minutes === 0) return 'Same time';
  const magnitude = Math.abs(minutes);
  const hours = Math.floor(magnitude / 60);
  const remainder = magnitude % 60;
  const duration = [hours ? `${hours}h` : '', remainder ? `${remainder}m` : '']
    .filter(Boolean)
    .join(' ');
  return (minutes < 0 ? '−' : '+') + duration;
}
export function weatherForecastUrl({ latitude, longitude, timeZone }) {
  return (
    'https://api.open-meteo.com/v1/forecast?' +
    new URLSearchParams({
      latitude,
      longitude,
      timezone: timeZone,
      temperature_unit: 'fahrenheit',
      current: 'temperature_2m,apparent_temperature,weather_code',
      daily: 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max',
      hourly: 'temperature_2m,apparent_temperature,precipitation_probability,weather_code',
      forecast_days: '4',
      forecast_hours: '7',
    })
  );
}
export function weatherCondition(code) {
  if (code === 0 || code === 1) return 'Clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if ([56, 57, 66, 67].includes(code)) return 'Freezing rain';
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return 'Rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
  if ([95, 96, 97, 99].includes(code)) return 'Thunderstorms';
  return '';
}
export function weatherPackingNote(current, hourly, forecastCondition, chance) {
  const temperatures = [
    current.apparent_temperature ?? current.temperature_2m,
    ...(hourly?.apparent_temperature ?? []).slice(0, 6),
  ].filter(Number.isFinite);
  const coolest = Math.min(...temperatures);
  const warmest = Math.max(...temperatures);
  const condition = weatherCondition(current.weather_code);
  const hasWeather = (kind) => condition === kind || (chance >= 45 && forecastCondition === kind);
  const clothes =
    coolest <= 32
      ? 'Bundle up in a winter coat.'
      : coolest < 48
        ? 'Wear a warm jacket.'
        : coolest < 65 && warmest - coolest >= 15
          ? 'Dress in layers.'
          : coolest < 62
            ? 'Take a light layer.'
            : warmest >= 85
              ? 'Dress light.'
              : '';
  const extra = hasWeather('Thunderstorms')
    ? 'Check storm timing before heading out.'
    : hasWeather('Freezing rain')
      ? 'Watch for icy sidewalks.'
      : hasWeather('Snow')
        ? 'Wear shoes with grip.'
        : hasWeather('Rain')
          ? 'Bring an umbrella.'
          : chance >= 50
            ? 'Pack a waterproof layer.'
            : coolest <= 20
              ? 'Bring a hat and gloves.'
              : warmest >= 85
                ? 'Bring water.'
                : '';
  return [clothes, extra].filter(Boolean).join(' ');
}
export const weatherSymbols = {
  Clear: '☀︎',
  'Partly cloudy': '◐',
  Overcast: '☁︎',
  Fog: '≋',
  Rain: '☂︎',
  'Freezing rain': '☂︎',
  Snow: '❄︎',
  Thunderstorms: 'ϟ',
};
export function parseDashboardForecast({ current, daily, hourly }, received) {
  const date = daily?.time?.[0];
  const temperature = current?.temperature_2m;
  const high = daily?.temperature_2m_max?.[0];
  const low = daily?.temperature_2m_min?.[0];
  if (!nycValidDate(date) || ![temperature, high, low].every(Number.isFinite)) return;
  const probabilities = hourly?.precipitation_probability?.slice(0, 6);
  const peak = Array.isArray(probabilities)
    ? Math.max(
        0,
        ...probabilities.filter((value) => Number.isFinite(value) && value >= 0 && value <= 100),
      )
    : 0;
  const forecastCondition =
    peak >= 35 ? weatherCondition(hourly?.weather_code?.[probabilities.indexOf(peak)]) : '';
  const precipitation =
    forecastCondition === 'Snow'
      ? 'Snow'
      : ['Rain', 'Freezing rain', 'Thunderstorms'].includes(forecastCondition)
        ? 'Rain'
        : 'Precip.';
  const condition = weatherCondition(current.weather_code);
  return {
    date,
    received,
    condition,
    temperature: `${Math.round(temperature)}°F`,
    symbol: weatherSymbols[condition] ?? '',
    feelsLike: current.apparent_temperature,
    hourly,
    daily,
    note: weatherPackingNote(current, hourly, forecastCondition, peak),
    text: [
      condition,
      `H ${Math.round(high)}° / L ${Math.round(low)}°`,
      peak >= 35 ? `${precipitation} ${Math.round(peak)}%` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
export function showDashboardWeather(row, forecast, updated = '') {
  if (
    !window.hqBridge?.updateDashboardHeader(row, {
      city: currentWeatherLocation()?.name ?? '',
      ...dashboardWeatherPatch(forecast, updated),
    })
  ) {
    if (forecast) {
      row.querySelector('[data-weather-icon]').textContent = forecast.symbol;
      row.querySelector('[data-weather-temperature]').textContent = forecast.temperature;
    }
    const summary = row.querySelector('[data-weather-summary]');
    if (summary) summary.textContent = [forecast?.text, updated].filter(Boolean).join(' · ');
    row.querySelector('[data-weather-current]').hidden = !forecast;
  }
  const note = document.querySelector('[data-weather-note]');
  if (!note) return;
  const weatherNote = updated ? '' : (forecast?.note ?? '');
  if (window.hqBridge?.updateDashboardHero(note, { weatherNote })) return;
  note.textContent = weatherNote;
  note.hidden = !note.textContent;
}
export function weatherDegrees(value) {
  return Number.isFinite(value) ? `${Math.round(value)}°` : '—';
}
export function weatherPercent(value) {
  return Number.isFinite(value) ? `${Math.round(value)}%` : '—';
}

// Shared display projection: the network cache remains private to the weather service.
export function weatherForecastDisplay(forecast) {
  const { hourly, daily } = forecast;
  const hours = (hourly?.time ?? []).flatMap((time, index) => {
    if (
      index === 0 ||
      typeof time !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):00$/.test(time)
    )
      return [];
    const hour = Number(time.slice(11, 13)),
      condition = weatherCondition(hourly.weather_code?.[index]);
    return [
      Object.freeze({
        time,
        label: `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`,
        condition,
        symbol: weatherSymbols[condition] ?? '',
        temperature: weatherDegrees(hourly.temperature_2m?.[index]),
        precipitation: weatherPercent(hourly.precipitation_probability?.[index]),
      }),
    ];
  });
  const days = daily.time.flatMap((date, index) => {
    if (index === 0 || !nycValidDate(date)) return [];
    const label =
      index === 1
        ? 'Tomorrow'
        : new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
            weekday: 'long',
            timeZone: 'UTC',
          });
    return [
      Object.freeze({
        date,
        label,
        condition: weatherCondition(daily.weather_code?.[index]) || '—',
        high: weatherDegrees(daily.temperature_2m_max?.[index]),
        low: weatherDegrees(daily.temperature_2m_min?.[index]),
        precipitation: weatherPercent(daily.precipitation_probability_max?.[index]),
      }),
    ];
  });
  return Object.freeze({
    symbol: forecast.symbol,
    temperature: forecast.temperature,
    condition: forecast.condition,
    feelsLike: Number.isFinite(forecast.feelsLike) ? weatherDegrees(forecast.feelsLike) : null,
    high: weatherDegrees(daily.temperature_2m_max[0]),
    low: weatherDegrees(daily.temperature_2m_min[0]),
    hours: Object.freeze(hours),
    days: Object.freeze(days),
  });
}
export function renderWeatherForecast(forecast) {
  const f = weatherForecastDisplay(forecast);
  const hours = f.hours
    .map(
      (h) => `<li><time datetime="${h.time}">${h.label}</time>
    ${h.condition ? `<span class="weather-hour-symbol" role="img" aria-label="${esc(h.condition)}">${h.symbol}</span>` : ''}
    <strong>${h.temperature}</strong><span class="weather-hour-precip">${h.precipitation}</span></li>`,
    )
    .join('');
  const days = f.days
    .map(
      (d) =>
        `<tr><th scope="row">${d.label}</th><td>${esc(d.condition)}</td><td>${d.high} / ${d.low}</td><td>${d.precipitation}</td></tr>`,
    )
    .join('');
  return `<div class="weather-forecast-current"><span class="weather-forecast-symbol" aria-hidden="true">${f.symbol}</span><strong>${esc(f.temperature)}</strong>
    <div class="weather-current-conditions"><span>${esc(f.condition)}</span>${f.feelsLike !== null ? `<small>Feels like ${f.feelsLike}</small>` : ''}<small>Today · H ${f.high} / L ${f.low}</small></div></div>
    ${hours ? `<section class="weather-forecast-section" aria-labelledby="weather-hours-title"><h3 id="weather-hours-title">Next six hours</h3><p>Local time · Chance of precipitation</p><ul class="weather-hour-list">${hours}</ul></section>` : ''}
    <section class="weather-forecast-section" aria-labelledby="weather-days-title"><h3 id="weather-days-title">Next three days</h3><table class="weather-day-table" aria-labelledby="weather-days-title"><thead><tr><th scope="col">Day</th><th scope="col">Conditions</th><th scope="col">High / low</th><th scope="col" title="Highest hourly chance of precipitation">Peak precip.</th></tr></thead><tbody>${days}</tbody></table></section>`;
}
export function nwsForecastLink(place) {
  const lat = place.latitude.toFixed(4);
  const lon = place.longitude.toFixed(4);
  const key = `${lat},${lon}`;
  if (nwsForecastLinks.has(key)) return nwsForecastLinks.get(key);
  const lookup = fetch(`https://api.weather.gov/points/${key}`, {
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(8000),
  })
    .then(async (response) => {
      if (response.status === 404) return '';
      if (!response.ok) throw Error('NWS coverage check failed');
      const { properties } = await response.json();
      return properties?.forecast
        ? `https://forecast.weather.gov/MapClick.php?${new URLSearchParams({
            lat,
            lon,
          })}`
        : '';
    })
    .catch(() => {
      nwsForecastLinks.delete(key);
      return '';
    });
  nwsForecastLinks.set(key, lookup);
  return lookup;
}
export async function openWeatherForecast(place = currentWeatherLocation()) {
  if (!place || weatherForecastDialog.open) return;
  openWeatherForecastPlace = place;
  let detailedUrl = '',
    fallbackStatus = '';
  const pending = requestWeatherForecast(place);
  const show = (fallback = fallbackStatus) => {
    fallbackStatus = fallback;
    const forecast = cachedWeatherForecast(place, new Date());
    const view = Object.freeze({
      title: `${place.name} forecast`,
      status: forecast ? '' : fallback,
      detailedUrl,
      forecast: forecast ? weatherForecastDisplay(forecast) : null,
    });
    if (window.hqBridge?.tryWeatherForecast(view)) return;
    if (!comparisonRenderers) return;
    weatherForecastTitle.textContent = view.title;
    weatherForecastStatus.textContent = view.status;
    weatherForecastContent.innerHTML = forecast ? renderWeatherForecast(forecast) : '';
    weatherDetailedForecast.hidden = !detailedUrl;
    const link = weatherDetailedForecast.querySelector('a');
    if (detailedUrl) link.href = detailedUrl;
    else link.removeAttribute('href');
  };
  show(pending ? 'Loading forecast…' : 'Forecast unavailable right now.');
  weatherForecastDialog.showModal();
  if (navigator.onLine !== false) {
    void nwsForecastLink(place).then((link) => {
      if (!link || !weatherForecastDialog.open || openWeatherForecastPlace !== place) return;
      detailedUrl = link;
      show();
    });
  }
  if (pending) {
    await pending;
    if (weatherForecastDialog.open && openWeatherForecastPlace === place)
      show('Forecast unavailable right now.');
  }
}
export function weatherPlaceKey(place) {
  return `${place.latitude},${place.longitude},${place.timeZone}`;
}
export function cachedWeatherForecast(place, now) {
  const forecast = weatherForecastCache.get(weatherPlaceKey(place))?.forecast;
  if (
    forecast?.date === weatherDate(now, place.timeZone) &&
    now.getTime() - forecast.received < weatherFreshMs
  )
    return forecast;
}
export function rememberDashboardWeather(key, { date, received, symbol, temperature, text, note }) {
  try {
    localStorage.setItem(
      dashboardWeatherCacheKey,
      JSON.stringify({
        key,
        date,
        received,
        symbol,
        temperature,
        text,
        note,
      }),
    );
  } catch {
    // The in-memory forecast still works when browser storage is unavailable.
  }
}
export function lastDashboardWeather(key) {
  try {
    const snapshot = JSON.parse(localStorage.getItem(dashboardWeatherCacheKey));
    return snapshot?.key === key && typeof snapshot.text === 'string' ? snapshot : undefined;
  } catch {
    return undefined;
  }
}
export function showLastDashboardWeather(row, place, now) {
  const key = weatherPlaceKey(place);
  const entry = weatherForecastCache.get(key);
  const forecast = entry?.forecast ?? lastDashboardWeather(key);
  const age = now.getTime() - forecast?.received;
  if (
    forecast?.date !== weatherDate(now, place.timeZone) ||
    !(age >= 0 && age < dashboardWeatherMaxAgeMs)
  ) {
    showDashboardWeather(row);
    return;
  }
  const stale = entry?.failed || navigator.onLine === false || age >= weatherFreshMs;
  const updated = stale
    ? new Date(forecast.received).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: place.timeZone,
      })
    : '';
  showDashboardWeather(row, forecast, updated ? 'Updated ' + updated : '');
}
export function requestWeatherForecast(place, now = new Date()) {
  const key = weatherPlaceKey(place);
  const url = weatherForecastUrl(place);
  const date = weatherDate(now, place.timeZone);
  const stored = weatherForecastCache.get(key);
  if (document.hidden || navigator.onLine === false) return;
  if (stored?.date === date && (stored.pending || now.getTime() < stored.retryAt))
    return stored.pending;
  const entry = {
    date,
    retryAt: now.getTime() + 5 * 60_000,
    forecast: stored?.forecast,
    failed: stored?.failed,
  };
  weatherForecastCache.set(key, entry);
  entry.pending = (async () => {
    const response = await fetch(url, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return;
    const forecast = parseDashboardForecast(await response.json(), Date.now());
    if (forecast?.date !== weatherDate(new Date(), place.timeZone)) return;
    entry.forecast = forecast;
    entry.retryAt = forecast.received + 20 * 60_000;
    const home = currentWeatherLocation();
    if (home && weatherPlaceKey(home) === key) rememberDashboardWeather(key, forecast);
  })()
    .catch(() => {})
    .finally(() => {
      entry.failed = entry.forecast === stored?.forecast;
      entry.pending = undefined;
    });
  return entry.pending;
}
export async function refreshDashboardWeather(now = new Date()) {
  const row = document.querySelector('[data-dashboard-weather]');
  if (!row) return;
  const place = currentWeatherLocation();
  if (!place) return showDashboardWeather(row);
  showLastDashboardWeather(row, place, now);
  const pending = requestWeatherForecast(place, now);
  if (pending) {
    await pending;
    const currentRow = document.querySelector('[data-dashboard-weather]');
    const currentPlace = currentWeatherLocation();
    if (currentRow && currentPlace && weatherPlaceKey(currentPlace) === weatherPlaceKey(place)) {
      showLastDashboardWeather(currentRow, place, new Date());
    }
  }
}
export function savedWeatherLocations() {
  return state.preferences.savedWeatherLocations ?? [];
}
export function weatherPlaceName(place) {
  return `<span class="weather-location-name">${esc(place.name)}</span>${place.region ? `<small>${esc(place.region)}</small>` : ''}`;
}
export function renderWeatherMatches() {
  if (window.hqBridge?.refreshWeatherLocations()) return;
  weatherLocationResults.innerHTML = weatherLocationMatches
    .map((place, index) => {
      const saved = savedWeatherLocations().some(
        (item) => weatherPlaceKey(place) === weatherPlaceKey(item),
      );
      return `<li>
      <div class="weather-location-pick">${weatherPlaceName(place)}</div>
      <button type="button" class="text-button weather-place-action" data-weather-save="${index}"
        aria-label="${saved ? 'Saved' : 'Save'} ${esc(place.name)}${place.region ? ', ' + esc(place.region) : ''}"${saved ? ' disabled' : ''}>${saved ? 'Saved' : 'Save'}</button>
    </li>`;
    })
    .join('');
}
export function renderSavedWeather() {
  const places = savedWeatherLocations();
  if (window.hqBridge?.refreshWeatherLocations()) {
    for (const place of places) {
      const pending = requestWeatherForecast(place, new Date());
      if (pending)
        void pending.then(() => {
          if (weatherLocationDialog.open) window.hqBridge?.refreshWeatherLocations();
        });
    }
    return;
  }
  weatherSavedSection.hidden = !places.length;
  const home = places[0];
  const now = new Date();
  const base = home ? weatherOffsetMinutes(home.timeZone, now) : 0;
  weatherSavedList.innerHTML = places
    .map((place, index) => {
      const fullName = [place.name, place.region].filter(Boolean).join(', ');
      const isDefault = index === 0;
      const offset = isDefault ? 0 : weatherOffsetMinutes(place.timeZone, now) - base;
      const difference = weatherTimeDifference(offset);
      const offsetLabel = offset === 0 ? '0h' : difference;
      const hint = isDefault
        ? 'Default weather location'
        : `${difference} relative to ${home.name}`;
      return `<li${isDefault ? ' class="weather-default-row"' : ''} data-reorder-item="${esc(weatherPlaceKey(place))}" data-reorder-handle-only>
      <button type="button" class="portal-icon-button weather-place-grip" data-reorder-handle data-reorder-button data-reorder-immediate
        aria-label="Reorder ${esc(fullName)}" title="Drag or use arrow keys to reorder"${places.length > 1 ? '' : ' disabled'}><span aria-hidden="true">⠿</span></button>
      <button type="button" class="weather-location-pick weather-saved-pick" data-weather-saved-pick>
        <span class="weather-saved-name" title="${esc(fullName)}">${weatherPlaceName(place)}</span>
        <span class="weather-saved-reading" data-weather-saved-reading></span>
        <span class="${isDefault ? 'weather-place-default' : 'weather-time-difference'}" title="${esc(hint)}">
          <span aria-hidden="true">${isDefault ? 'Default' : offsetLabel}</span><span class="visually-hidden">${esc(hint)}</span>
        </span>
      </button>
      <button type="button" class="portal-icon-button weather-place-action" data-weather-remove
        aria-label="Remove ${esc(fullName)} from saved places" title="Remove saved place">×</button>
    </li>`;
    })
    .join('');
  weatherSavedList.querySelectorAll('[data-weather-saved-reading]').forEach((reading, index) => {
    const place = places[index];
    const display = () => {
      const forecast = cachedWeatherForecast(place, new Date());
      reading.textContent = forecast?.temperature ?? '';
      reading.title = forecast?.condition ?? '';
    };
    display();
    const pending = requestWeatherForecast(place, now);
    if (pending)
      void pending.then(() => {
        if (reading.isConnected) display();
      });
  });
}
export function setWeatherLocationStatus(message) {
  weatherLocationMessage = message;
  if (!window.hqBridge?.refreshWeatherLocations()) weatherLocationStatus.textContent = message;
}
export function currentWeatherSavedList() {
  return weatherLocationDialog.querySelector('[data-weather-saved-list]');
}
export function saveWeatherMatch(index) {
  const place = weatherLocationMatches[index];
  if (
    !place ||
    savedWeatherLocations().some((item) => weatherPlaceKey(place) === weatherPlaceKey(item))
  )
    return false;
  state.preferences.savedWeatherLocations = [
    ...savedWeatherLocations(),
    {
      ...place,
    },
  ];
  save();
  weatherLocationForm.reset();
  weatherLocationSearch = undefined;
  weatherLocationMatches = [];
  setWeatherLocationStatus('');
  renderWeatherMatches();
  renderSavedWeather();
  render();
  currentWeatherSavedList().querySelector('li:last-child [data-weather-saved-pick]')?.focus({
    preventScroll: true,
  });
  return true;
}
export function openSavedWeather(key) {
  const place = savedWeatherLocations().find((place) => weatherPlaceKey(place) === key);
  if (!place) return;
  weatherLocationDialog.close();
  void openWeatherForecast(place);
}
export function removeSavedWeather(key) {
  const places = savedWeatherLocations(),
    index = places.findIndex((place) => weatherPlaceKey(place) === key);
  if (index < 0) return;
  state.preferences.savedWeatherLocations = places.filter((_, i) => i !== index);
  save();
  renderWeatherMatches();
  renderSavedWeather();
  render();
  (
    currentWeatherSavedList().querySelector('[data-weather-saved-pick]') ??
    weatherLocationDialog.querySelector('[name=city]')
  ).focus({
    preventScroll: true,
  });
}
export function moveSavedWeather(sourceId, targetId, focus = false) {
  const places = savedWeatherLocations();
  const entries = places.map((place) => ({
    id: weatherPlaceKey(place),
    place,
  }));
  const ordered = reorderEntries(entries, sourceId, targetId);
  if (ordered === entries) return;
  state.preferences.savedWeatherLocations = ordered.map((entry) => entry.place);
  save();
  renderSavedWeather();
  render();
  const position = ordered.findIndex((entry) => entry.id === sourceId);
  const name = ordered[position].place.name;
  setWeatherLocationStatus(
    position === 0 ? `${name} is now the default.` : `${name} moved to position ${position + 1}.`,
  );
  if (focus)
    currentWeatherSavedList().children[position]?.querySelector('[data-reorder-handle]')?.focus();
}
export function clearWeatherLocationSearch() {
  weatherLocationSearch = undefined;
  weatherLocationMatches = [];
  renderWeatherMatches();
  setWeatherLocationStatus('');
}
export async function searchWeatherLocations(query, valid = () => weatherLocationDialog.open) {
  const city = query.trim();
  if (city.length < 2) return;
  const request = {};
  weatherLocationSearch = request;
  weatherLocationMatches = [];
  renderWeatherMatches();
  setWeatherLocationStatus('Searching…');
  try {
    const params = new URLSearchParams({
      name: city,
      count: '20',
      language: 'en',
    });
    const response = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + params, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error('City search failed');
    const { results } = await response.json();
    if (weatherLocationSearch !== request || !valid()) return;
    weatherLocationMatches = (results ?? [])
      .map(
        ({
          name,
          latitude,
          longitude,
          timezone: timeZone,
          admin1,
          country,
          country_code: code,
        }) => {
          const countryName =
            country || (/^[A-Z]{2}$/.test(code) ? weatherRegionNames?.of(code) : undefined);
          return {
            name,
            latitude,
            longitude,
            timeZone,
            region: [...new Set([admin1, countryName])]
              .filter((part) => part && part !== name)
              .join(', '),
          };
        },
      )
      .filter(validWeatherLocation);
    renderWeatherMatches();
    const count = weatherLocationMatches.length;
    setWeatherLocationStatus(
      count
        ? `${count} ${count === 1 ? 'match' : 'matches'}`
        : 'No matching cities. Try a nearby city or add the country.',
    );
  } catch {
    if (weatherLocationSearch === request && valid()) {
      setWeatherLocationStatus('City search is unavailable. Try again in a moment.');
    }
  }
}
export function setWeatherLocationSearch(next) {
  return (weatherLocationSearch = next);
}
let initialized = false;
export function initializeWeatherModule() {
  if (initialized) return;
  initialized = true;
  weatherForecastDialog = document.querySelector('#weather-forecast-dialog');
  weatherForecastTitle = weatherForecastDialog.querySelector('#weather-forecast-title');
  weatherForecastStatus = weatherForecastDialog.querySelector('[data-weather-forecast-status]');
  weatherForecastContent = weatherForecastDialog.querySelector('[data-weather-forecast-content]');
  weatherDetailedForecast = weatherForecastDialog.querySelector('[data-weather-detailed-forecast]');
  weatherLocationDialog = document.querySelector('#weather-location-dialog');
  weatherLocationForm = weatherLocationDialog.querySelector('[data-weather-location-search]');
  weatherLocationStatus = weatherLocationDialog.querySelector('[data-weather-location-status]');
  weatherLocationResults = weatherLocationDialog.querySelector('[data-weather-location-results]');
  weatherSavedSection = weatherLocationDialog.querySelector('[data-weather-saved-section]');
  weatherSavedList = weatherSavedSection.querySelector('[data-weather-saved-list]');
  weatherForecastCache = new Map();
  weatherFreshMs = 45 * 60_000;
  dashboardWeatherMaxAgeMs = 6 * 60 * 60_000;
  nwsForecastLinks = new Map();
  weatherRegionNames =
    typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames('en', {
          type: 'region',
          fallback: 'none',
        })
      : undefined;
  weatherLocationMatches = [];
  weatherLocationMessage = '';
  weatherForecastDialog.addEventListener('close', () => {
    if (weatherForecastDialog.open) return;
    openWeatherForecastPlace = undefined;
    window.hqBridge?.closeWeatherForecastView();
    document.querySelector('[data-open-weather-forecast]')?.focus({
      preventScroll: true,
    });
  });
  weatherLocationResults.addEventListener('click', (event) => {
    const action = event.target.closest('button');
    if (action) saveWeatherMatch(Number(action.dataset.weatherSave));
  });
  weatherSavedList.addEventListener('click', (event) => {
    const action = event.target.closest('button');
    if (!action || !action.matches('[data-weather-saved-pick], [data-weather-remove]')) return;
    const key = action.closest('[data-reorder-item]').dataset.reorderItem;
    if (action.hasAttribute('data-weather-saved-pick')) openSavedWeather(key);
    else removeSavedWeather(key);
  });
  bindReordering(weatherLocationDialog, (sourceId, targetId) => {
    if (!window.hqBridge?.tryMoveWeatherLocation(sourceId, targetId))
      moveSavedWeather(sourceId, targetId);
  });
  weatherSavedList.addEventListener('keydown', (event) => {
    if (
      !event.target.matches('[data-reorder-handle]') ||
      !['ArrowUp', 'ArrowDown'].includes(event.key)
    )
      return;
    event.preventDefault();
    const row = event.target.closest('[data-reorder-item]');
    const target = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
    if (target) moveSavedWeather(row.dataset.reorderItem, target.dataset.reorderItem, true);
  });
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-open-weather-forecast]')) {
      void openWeatherForecast();
      return;
    }
    if (!event.target.closest('[data-open-weather-location]')) return;
    weatherLocationForm.reset();
    weatherLocationMatches = [];
    weatherLocationResults.replaceChildren();
    setWeatherLocationStatus('');
    window.hqBridge?.tryWeatherLocations();
    weatherLocationDialog.showModal();
    renderSavedWeather();
    const initialFocus = window.matchMedia(phoneLayoutQuery).matches
      ? '[data-weather-saved-pick]'
      : '[name=city]';
    weatherLocationDialog.querySelector(initialFocus)?.focus({ preventScroll: true });
  });
  weatherLocationDialog.addEventListener('close', () => {
    if (weatherLocationDialog.open) return;
    weatherLocationSearch = undefined;
    window.hqBridge?.closeWeatherLocationsView();
    if (!weatherLocationDialog.open && !weatherForecastDialog.open)
      document.querySelector('[data-open-weather-location]')?.focus({
        preventScroll: true,
      });
  });
  weatherLocationForm.addEventListener('input', clearWeatherLocationSearch);
  weatherLocationForm.addEventListener('submit', (event) => {
    event.preventDefault();
    void searchWeatherLocations(weatherLocationForm.elements.city.value);
  });
}
