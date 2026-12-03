// @ts-check

import { createWeatherLocationsSession } from '../weather-locations.js';
import { weatherForecastDialog, weatherLocationDialog } from '../weather.js';

export function createWeatherBridge() {
  /** @type {import('../../state/weather-locations').WeatherLocationsRenderer | undefined} */
  let weatherLocationsRenderer;
  /** @type {import('../../state/weather-locations').WeatherLocationsSession | undefined} */
  let weatherLocationsSession;
  function closeWeatherLocationsView() {
    weatherLocationsSession?.invalidate();
    weatherLocationsSession = undefined;
    weatherLocationsRenderer?.unmount();
  }
  /** @type {import('../../state/weather-forecast').WeatherForecastRenderer | undefined} */
  let weatherForecastRenderer;
  function closeWeatherForecastView() {
    weatherForecastRenderer?.unmount();
  }
  /** @type {Pick<import('../../state/contracts').HqBridge, "tryWeatherLocations" | "refreshWeatherLocations" | "tryMoveWeatherLocation" | "closeWeatherLocationsView" | "attachWeatherLocationsRenderer" | "tryWeatherForecast" | "closeWeatherForecastView" | "attachWeatherForecastRenderer">} */
  const commands = {
    tryWeatherLocations() {
      if (!weatherLocationsRenderer) return false;
      closeWeatherLocationsView();
      weatherLocationsSession = createWeatherLocationsSession(weatherLocationsRenderer);
      return true;
    },
    refreshWeatherLocations() {
      return weatherLocationsSession?.refresh() ?? false;
    },
    tryMoveWeatherLocation(source, target) {
      if (!weatherLocationsSession) return false;
      weatherLocationsSession.move(source, target);
      return true;
    },
    closeWeatherLocationsView,
    attachWeatherLocationsRenderer(next) {
      weatherLocationDialog.close();
      closeWeatherLocationsView();
      weatherLocationsRenderer = next;
      return () => {
        if (weatherLocationsRenderer !== next) return;
        weatherLocationDialog.close();
        closeWeatherLocationsView();
        weatherLocationsRenderer = undefined;
      };
    },
    tryWeatherForecast(view) {
      if (!weatherForecastRenderer) return false;
      weatherForecastRenderer.render(weatherForecastDialog, view);
      return true;
    },
    closeWeatherForecastView,
    attachWeatherForecastRenderer(next) {
      weatherForecastDialog.close();
      closeWeatherForecastView();
      weatherForecastRenderer = next;
      return () => {
        if (weatherForecastRenderer !== next) return;
        weatherForecastDialog.close();
        closeWeatherForecastView();
        weatherForecastRenderer = undefined;
      };
    },
  };
  return commands;
}
