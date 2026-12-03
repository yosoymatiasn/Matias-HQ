import { currentWeatherLocation } from './weather.js';
export // Read the existing initial presentation once at the compatibility boundary.
function readDashboardHeader(host) {
  const date = host.querySelector('.app-date-time time'),
    clock = host.querySelector('[data-dashboard-clock]');
  return Object.freeze({
    date: date.textContent,
    dateTime: date.getAttribute('datetime'),
    clock: clock.textContent,
    clockTime: clock.getAttribute('datetime'),
    city: currentWeatherLocation()?.name ?? '',
    weatherVisible: !host.querySelector('[data-weather-current]').hidden,
    symbol: host.querySelector('[data-weather-icon]').textContent,
    temperature: host.querySelector('[data-weather-temperature]').textContent,
    summary: host.querySelector('[data-weather-summary]')?.textContent ?? '',
  });
}
/** @type {typeof import('../compat/runtime-contracts').restoreDashboardHeader} */
export function restoreDashboardHeader(host, view) {
  const clock = host.querySelector('[data-dashboard-clock]');
  clock.textContent = view.clock;
  clock.dateTime = view.clockTime;
  host.querySelector('[data-weather-current]').hidden = !view.weatherVisible;
  host.querySelector('[data-weather-icon]').textContent = view.symbol;
  host.querySelector('[data-weather-temperature]').textContent = view.temperature;
  const summary = host.querySelector('[data-weather-summary]');
  if (summary) summary.textContent = view.summary;
}
export function dashboardWeatherPatch(forecast, updated) {
  return {
    weatherVisible: Boolean(forecast),
    ...(forecast
      ? {
          symbol: forecast.symbol,
          temperature: forecast.temperature,
        }
      : {}),
    summary: [forecast?.text, updated].filter(Boolean).join(' · '),
  };
}
let initialized = false;
export function initializeDashboardHeaderModule() {
  if (initialized) return;
  initialized = true;
}
