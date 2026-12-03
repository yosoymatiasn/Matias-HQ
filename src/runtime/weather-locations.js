import { state } from './app.js';
import {
  cachedWeatherForecast,
  clearWeatherLocationSearch,
  moveSavedWeather,
  openSavedWeather,
  removeSavedWeather,
  saveWeatherMatch,
  savedWeatherLocations,
  searchWeatherLocations,
  setWeatherLocationSearch,
  weatherLocationDialog,
  weatherLocationMatches,
  weatherLocationMessage,
  weatherOffsetMinutes,
  weatherPlaceKey,
  weatherTimeDifference,
} from './weather.js';
export function weatherLocationsView() {
  const places = savedWeatherLocations(),
    home = places[0],
    now = new Date();
  const base = home ? weatherOffsetMinutes(home.timeZone, now) : 0;
  return Object.freeze({
    status: weatherLocationMessage,
    matches: Object.freeze(
      weatherLocationMatches.map((place, index) => {
        const saved = places.some((item) => weatherPlaceKey(item) === weatherPlaceKey(place));
        return Object.freeze({
          index,
          name: place.name,
          region: place.region ?? '',
          saved,
          label: `${saved ? 'Saved' : 'Save'} ${place.name}${place.region ? ', ' + place.region : ''}`,
        });
      }),
    ),
    saved: Object.freeze(
      places.map((place, index) => {
        const isDefault = index === 0,
          offset = isDefault ? 0 : weatherOffsetMinutes(place.timeZone, now) - base,
          difference = weatherTimeDifference(offset),
          forecast = cachedWeatherForecast(place, now);
        return Object.freeze({
          key: weatherPlaceKey(place),
          name: place.name,
          region: place.region ?? '',
          fullName: [place.name, place.region].filter(Boolean).join(', '),
          isDefault,
          offsetLabel: offset === 0 ? '0h' : difference,
          hint: isDefault ? 'Default weather location' : `${difference} relative to ${home.name}`,
          temperature: forecast?.temperature ?? '',
          condition: forecast?.condition ?? '',
        });
      }),
    ),
  });
}
/** @type {typeof import('../compat/runtime-contracts').createWeatherLocationsSession} */
export function createWeatherLocationsSession(renderer) {
  const restoreId = state.restoreId;
  let active = true;
  const valid = () => active && state.restoreId === restoreId;
  const canAct = () => valid() && weatherLocationDialog.open;
  const session = {
    refresh() {
      if (!valid()) return false;
      renderer.render(weatherLocationDialog, session, weatherLocationsView());
      return true;
    },
    queryChanged() {
      if (canAct()) clearWeatherLocationSearch();
    },
    async search(city) {
      if (canAct()) await searchWeatherLocations(city, canAct);
    },
    save(index) {
      return canAct() && Number.isInteger(index) && saveWeatherMatch(index);
    },
    remove(key) {
      if (canAct()) removeSavedWeather(key);
    },
    open(key) {
      if (canAct()) openSavedWeather(key);
    },
    move(source, target, focus = false) {
      if (canAct()) moveSavedWeather(source, target, focus);
    },
    invalidate() {
      active = false;
      setWeatherLocationSearch(undefined);
    },
  };
  session.refresh();
  return session;
}
let initialized = false;
export function initializeWeatherLocationsModule() {
  if (initialized) return;
  initialized = true;
}
